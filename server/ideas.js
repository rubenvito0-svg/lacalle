/* =====================================================================
   BUZÓN DE IDEAS
   Los jugadores mandan ideas desde el menú de inicio o el de pausa
   (src/menu/ideas.js) con POST /api/ideas. Se guardan:
     DATABASE_URL (Postgres) → tabla "ideas" (sobrevive a reinicios)
     si no, fichero JSON (IDEAS_FILE, por defecto server/data/ideas.json)
   Si existe DISCORD_WEBHOOK_URL, cada idea nueva se avisa además en Discord.
   El administrador las ve en su panel (F9 → Buzón) y las marca.
   ===================================================================== */
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkToken, getAccount } from "./accounts.js";

export const CATS = { misiones: "🎯 Misiones", barrios: "🏙️ Barrios", online: "🌐 Online", fallos: "🐛 Fallos", otros: "💬 Otros" };
export const STATES = ["nueva", "leida", "apuntada", "descartada"];
const MAX_LEN = 500;
const PER_HOUR = 3;           // ideas por hora por jugador (o conexión, si no tiene cuenta)
const PER_DAY_ALL = 300;      // tope total al día, por si alguien se pone pesado con muchas conexiones

const clean = (v, n) => String(v || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);

/* ---------- Almacén ---------- */
async function makeStore() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2 });
    await pool.query("create table if not exists ideas (id bigserial primary key, datos jsonb not null)");
    return {
      async add(d) { const r = await pool.query("insert into ideas (datos) values ($1) returning id", [d]); return Number(r.rows[0].id); },
      async list(n) { const r = await pool.query("select id, datos from ideas order by id desc limit $1", [n]); return r.rows.map(x => ({ id: Number(x.id), ...x.datos })); },
      async setState(id, st) { const r = await pool.query("update ideas set datos = jsonb_set(datos, '{estado}', to_jsonb($2::text)) where id = $1", [id, st]); return r.rowCount > 0; },
    };
  }
  const file = process.env.IDEAS_FILE || resolve(dirname(fileURLToPath(import.meta.url)), "data", "ideas.json");
  let data = [];
  try { data = JSON.parse(await readFile(file, "utf8")); } catch {}
  let writing = Promise.resolve();
  const flush = () => (writing = writing.then(async () => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file + ".tmp", JSON.stringify(data));
    await rename(file + ".tmp", file);
  }).catch(e => console.error("No se pudieron guardar las ideas", e)));
  return {
    async add(d) { const id = (data.at(-1)?.id || 0) + 1; data.push({ id, ...d }); await flush(); return id; },
    async list(n) { return data.slice(-n).reverse(); },
    async setState(id, st) { const i = data.find(x => x.id === id); if (!i) return false; i.estado = st; await flush(); return true; },
  };
}
let storeP = null;
const store = () => (storeP ||= makeStore().catch(e => { storeP = null; throw e; }));

/* ---------- Límites (en memoria) ---------- */
const hits = new Map();
let dayCount = 0, dayStart = Date.now();
function limited(who) {
  const now = Date.now();
  if (now - dayStart > 864e5) { dayStart = now; dayCount = 0; }
  if (dayCount >= PER_DAY_ALL) return "El buzón está a reventar por hoy. Prueba mañana.";
  const list = (hits.get(who) || []).filter(t => now - t < 3600e3);
  if (list.length >= PER_HOUR) { hits.set(who, list); return `Ya has mandado ${PER_HOUR} ideas esta hora. Guárdate las demás para luego.`; }
  list.push(now); hits.set(who, list); dayCount++;
  return null;
}

/* ---------- Aviso a Discord ---------- */
function toDiscord(idea) {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url || !/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(url)) return;
  fetch(url, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: "Buzón de La Calle",
      allowed_mentions: { parse: [] },          // que nadie pueda hacer @everyone desde el juego
      embeds: [{
        title: `${CATS[idea.cat] || idea.cat} · idea #${idea.id}`,
        description: idea.texto,
        color: 0xff8a3d,
        footer: { text: `${idea.user}${idea.cuenta || idea.donde === "Discord" ? "" : " (sin cuenta)"} · desde ${idea.donde}` },
        timestamp: new Date(idea.fecha).toISOString(),
      }],
    }),
  }).catch(e => console.error("Discord", e.message));
}

/* ---------- API ---------- */
// POST /api/ideas { token?, cat, texto, donde }
// discordUser: solo lo pasa el bot (server/discord.js) con el nombre de quien usó /idea; nunca viene de la web
export async function sendIdea(b, ip, discordUser = null) {
  const texto = clean(b.texto, MAX_LEN);
  if (texto.length < 5) return { error: "Cuéntanos un poco más (mínimo 5 letras)." };
  const cat = CATS[b.cat] ? b.cat : "otros";
  const donde = discordUser ? "Discord" : b.donde === "pausa" ? "pausa" : "inicio";
  const key = discordUser ? null : checkToken(b.token);
  const acc = key ? await getAccount(key) : null;
  const err = limited(discordUser ? "d:" + ip : acc ? "u:" + key : "ip:" + ip);
  if (err) return { error: err };
  const idea = { user: acc ? acc.user : discordUser ? discordUser.slice(0, 32) + " (Discord)" : "Anónimo", cuenta: !!acc, cat, texto, donde, fecha: Date.now(), estado: "nueva" };
  idea.id = await (await store()).add(idea);
  console.log(`Idea #${idea.id} de ${idea.user} (${cat})`);
  toDiscord(idea);
  return { ok: true, id: idea.id };
}

// Panel de admin (por WebSocket; server/index.js comprueba que es admin)
export async function ideasAdmin(m) {
  const s = await store();
  if (m.cmd === "idea") {
    const id = Math.round(Number(m.id)), st = String(m.estado || "");
    if (!STATES.includes(st) || !(await s.setState(id, st))) return { ok: false, msg: "No se pudo marcar" };
  }
  return { ok: true, ideas: await s.list(150), ...(m.cmd === "idea" ? { msg: "Idea marcada" } : {}) };
}
