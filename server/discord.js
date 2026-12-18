/* =====================================================================
   EL PREGONERO — el bot de La Calle en Discord
   Vive dentro del servidor online (lo arranca server/index.js) y se
   conecta a Discord por su "gateway" (WebSocket), así que no hace falta
   ningún servicio más. Solo se enciende si existe DISCORD_BOT_TOKEN.

   Qué hace:
     · Sale como "Jugando a La Calle · N en el barrio" (se actualiza solo).
     · Comandos de barra en el servidor de Discord:
         /online     quién está ahora mismo en el barrio y por dónde anda
         /jugar      el enlace para entrar a jugar
         /novedades  lo último que ha llegado al juego (src/data/novedades.js)
         /idea       manda una idea al buzón (igual que desde el juego)
         /rangos     qué significa cada rango del Discord
     · Al publicar una versión con una novedad nueva, la anuncia en #anuncios
       (mira los últimos mensajes del canal para no repetirla).
     · A quien entra al Discord le da el rango "Vecino" y le saluda en #general.
     · Al conectarse prepara el servidor si le falta algo (no toca lo que ya
       esté): crea los rangos, da "Jefe del Barrio" al dueño del servidor y
       "Vecino" a todos, y pone el logo de La Calle como foto del servidor y
       del propio bot si aún no tienen.

   Variables (en Render, a mano):
     DISCORD_BOT_TOKEN   token del bot (Developer Portal → El Pregonero → Bot)
     DISCORD_GUILD_ID    id del servidor de Discord "La Calle"
   Los canales (#anuncios, #general) y el rango "Vecino" se buscan por nombre.
   Si alguien los renombra, el bot sigue funcionando y solo se salta esa parte.
   ===================================================================== */
import WebSocket from "ws";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NOVEDADES } from "../src/data/novedades.js";
import { CATS, sendIdea } from "./ideas.js";

const API = "https://discord.com/api/v10";
const GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json";
const INTENTS = (1 << 0) | (1 << 1);          // GUILDS + GUILD_MEMBERS (este último hay que activarlo en el portal)
const COLOR = 0xff8a3d;                       // el naranja de La Calle (el mismo del buzón)
const NO_PINGS = { parse: [] };               // que nada de lo que escriba el bot haga @everyone

// [nombre, explicación, color, permisos] — de más a menos importante
const P = { ADMIN: 1n << 3n, KICK: 1n << 1n, BAN: 1n << 2n, MSGS: 1n << 13n, NICKS: 1n << 27n, TIMEOUT: 1n << 40n };
const RANGOS = [
  ["👑 Jefe del Barrio", "El que manda. Ha hecho el juego y tiene la última palabra.", 0xf1c40f, P.ADMIN],
  ["🛡️ Segurata", "Moderadores: cuidan que el Discord no se líe más que la calle.", 0x3498db, P.KICK | P.BAN | P.MSGS | P.NICKS | P.TIMEOUT],
  ["😎 Colega del Barrio", "Gente de confianza que ayuda, prueba cosas nuevas y da buenas ideas.", 0x2ecc71, 0n],
  ["🏠 Vecino", "Todo el que entra al Discord. Bienvenido al barrio.", COLOR, 0n],
];
const LOGO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "logo", "la-calle-1024.png");

const COMMANDS = [
  { name: "online", description: "Quién está ahora mismo en el barrio" },
  { name: "jugar", description: "El enlace para entrar a jugar a La Calle" },
  { name: "novedades", description: "Lo último que ha llegado al juego" },
  { name: "rangos", description: "Qué significa cada rango del Discord" },
  { name: "idea", description: "Manda una idea al buzón del juego", options: [
    { type: 3, name: "texto", description: "Tu idea (máximo 500 letras)", required: true, min_length: 5, max_length: 500 },
    { type: 3, name: "tema", description: "De qué va", required: false,
      choices: Object.entries(CATS).map(([value, name]) => ({ name, value })) },
  ] },
];

/**
 * Arranca el bot.
 * ctx = { site, who: () => [{ name, where, gang, admin }], count: () => número de conectados }
 */
export function startDiscordBot(ctx) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!token || !guildId) { console.log("Discord: sin DISCORD_BOT_TOKEN / DISCORD_GUILD_ID, el Pregonero se queda en casa"); return; }

  const rest = async (method, path, body) => {
    for (let tries = 0; tries < 3; tries++) {
      const r = await fetch(API + path, {
        method, headers: { authorization: "Bot " + token, "content-type": "application/json", "user-agent": "DiscordBot (lacalle, 1.0)" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await sleep(((j.retry_after || 1) * 1000) + 100); continue; }
      if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
      return r.status === 204 ? null : r.json();
    }
    throw new Error(`${method} ${path}: demasiados reintentos`);
  };
  const safe = p => p.catch(e => console.error("Discord", e.message));

  let appId = null, channels = [], roles = [];
  const channel = name => channels.find(c => c.type === 0 && c.name === name);
  const role = name => roles.find(r => r.name.replace(/^[^\p{L}]+/u, "").toLowerCase() === name);

  async function loadGuild() {
    [channels, roles] = await Promise.all([rest("GET", `/guilds/${guildId}/channels`), rest("GET", `/guilds/${guildId}/roles`)]);
  }

  // Deja el servidor preparado sin pisar nada que ya exista (se puede ejecutar mil veces)
  async function setup(me) {
    const guild = await rest("GET", `/guilds/${guildId}`);
    for (const [name, , color, perms] of RANGOS) {
      if (roles.some(r => r.name === name)) continue;
      roles.push(await rest("POST", `/guilds/${guildId}/roles`, { name, color, permissions: String(perms), hoist: perms > 0n || name.includes("Colega"), mentionable: false }));
      console.log("Discord: creado el rango", name);
    }
    const jefe = roles.find(r => r.name === RANGOS[0][0]), vecino = roles.find(r => r.name === RANGOS[3][0]);
    const members = await rest("GET", `/guilds/${guildId}/members?limit=1000`);
    for (const m of members) {
      if (m.user.bot) continue;
      if (m.user.id === guild.owner_id && !m.roles.includes(jefe.id)) await rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${jefe.id}`);
      if (!m.roles.includes(vecino.id)) await rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${vecino.id}`);
    }
    if (!guild.icon || !me.avatar) {
      const img = "data:image/png;base64," + (await readFile(LOGO)).toString("base64");
      if (!guild.icon) { await rest("PATCH", `/guilds/${guildId}`, { icon: img }); console.log("Discord: puesta la foto del servidor"); }
      if (!me.avatar) await rest("PATCH", "/users/@me", { avatar: img });
    }
  }

  // Anuncia en #anuncios la novedad más reciente si aún no está anunciada
  async function announce() {
    const n = NOVEDADES.find(x => !x.pronto);
    const ch = channel("anuncios");
    if (!n || !ch) return;
    const last = await rest("GET", `/channels/${ch.id}/messages?limit=30`);
    if (last.some(m => m.embeds?.some(e => e.footer?.text?.includes(`#${n.id}`)))) return;
    const otras = NOVEDADES.filter(x => !x.pronto && x.fecha === n.fecha && x !== n).slice(0, 5);
    await rest("POST", `/channels/${ch.id}/messages`, {
      allowed_mentions: NO_PINGS,
      embeds: [{
        title: "📢 ¡Novedad en el barrio! " + n.titulo, description: n.texto, color: COLOR, url: ctx.site,
        fields: otras.length ? [{ name: "Y también", value: otras.map(x => "• " + x.titulo).join("\n") }] : [],
        footer: { text: `La Calle · #${n.id}` }, timestamp: new Date(n.fecha + "T12:00:00Z").toISOString(),
      }],
      components: [playButton()],
    });
    console.log("Discord: anunciada la novedad", n.id);
  }

  const playButton = () => ({ type: 1, components: [{ type: 2, style: 5, label: "Jugar a La Calle", url: ctx.site, emoji: { name: "🎮" } }] });

  async function onCommand(it) {
    const reply = (data, ephemeral = false) => rest("POST", `/interactions/${it.id}/${it.token}/callback`,
      { type: 4, data: { allowed_mentions: NO_PINGS, ...data, ...(ephemeral ? { flags: 64 } : {}) } });
    const opt = n => it.data.options?.find(o => o.name === n)?.value;
    switch (it.data.name) {
      case "online": {
        const list = ctx.who();
        if (!list.length) return reply({ content: "El barrio está más vacío que la Plaça de la Llum un lunes de agosto. ¡Entra tú y estrena la calle! " + ctx.site });
        const lines = list.slice(0, 25).map(p => `${p.admin ? "👑" : "•"} **${esc(p.name)}**${p.gang ? ` [${esc(p.gang)}]` : ""}${p.where ? ` — ${esc(p.where)}` : ""}`);
        if (list.length > 25) lines.push(`…y ${list.length - 25} más`);
        return reply({ embeds: [{ title: `🏙️ ${list.length} en el barrio ahora mismo`, description: lines.join("\n"), color: COLOR }], components: [playButton()] });
      }
      case "jugar":
        return reply({ embeds: [{ title: "La Calle", description: "Búscate la vida en un barrio de València. Gratis, en el navegador y con los colegas.", color: COLOR, url: ctx.site, image: { url: ctx.site + "/og.png" } }], components: [playButton()] });
      case "novedades": {
        const ns = NOVEDADES.filter(x => !x.pronto).slice(0, 5);
        const pronto = NOVEDADES.filter(x => x.pronto).slice(0, 3);
        return reply({ embeds: [{
          title: "🗞️ Lo último en La Calle", color: COLOR,
          fields: [...ns.map(x => ({ name: `${x.titulo} · ${x.fecha.split("-").reverse().join("/")}`, value: cut(x.texto, 300) })),
            ...(pronto.length ? [{ name: "🔜 En camino", value: pronto.map(x => "• " + x.titulo).join("\n") }] : [])],
        }] });
      }
      case "rangos":
        return reply({ embeds: [{ title: "Los rangos del barrio", color: COLOR, description: RANGOS.map(([n, d]) => `**${n}** — ${d}`).join("\n") }] }, true);
      case "idea": {
        const user = it.member?.nick || it.member?.user?.global_name || it.member?.user?.username || it.user?.username || "Alguien";
        const uid = it.member?.user?.id || it.user?.id || "?";
        const out = await sendIdea({ texto: opt("texto"), cat: opt("tema") || "otros" }, uid, user);
        return reply({ content: out.error ? "❌ " + out.error : `📮 ¡Apuntada! Es la idea #${out.id}. El Jefe del Barrio la leerá en #buzón-de-ideas.` }, true);
      }
    }
  }

  async function onMemberJoin(m) {
    if (m.guild_id !== guildId || m.user?.bot) return;
    const vecino = role("vecino");
    if (vecino) await safe(rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${vecino.id}`));
    const ch = channel("general");
    if (ch) await safe(rest("POST", `/channels/${ch.id}/messages`, {
      content: `¡Ey, <@${m.user.id}>! Bienvenido a La Calle 🏙️ Aquí se habla del juego, se buscan colegas para jugar y se cuentan las movidas del barrio. Pasa por #anuncios para ver lo último y usa \`/jugar\` cuando quieras entrar.`,
      allowed_mentions: { users: [m.user.id] },
    }));
  }

  /* ---------- Gateway: conexión con latido y reconexión ---------- */
  let ws = null, seq = null, sessionId = null, resumeUrl = null, beat = null, acked = true, lastCount = -1, backoff = 1000;
  const send = (op, d) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ op, d }));
  const presence = () => {
    const n = ctx.count();
    return { since: null, afk: false, status: "online",
      activities: [{ type: 0, name: "La Calle", state: n ? `${n} en el barrio` : "El barrio te espera" }] };
  };

  function connect() {
    const url = resumeUrl && sessionId ? resumeUrl + "/?v=10&encoding=json" : GATEWAY;
    ws = new WebSocket(url);
    ws.on("message", raw => {
      let p; try { p = JSON.parse(raw); } catch { return; }
      if (p.s != null) seq = p.s;
      if (p.op === 10) {                                   // HELLO: empezar a latir e identificarse
        clearInterval(beat); acked = true;
        beat = setInterval(() => { if (!acked) return ws.terminate(); acked = false; send(1, seq); }, p.d.heartbeat_interval);
        if (sessionId) send(6, { token, session_id: sessionId, seq });
        else send(2, { token, intents: INTENTS, properties: { os: "linux", browser: "lacalle", device: "lacalle" }, presence: presence() });
      } else if (p.op === 11) acked = true;
      else if (p.op === 1) send(1, seq);
      else if (p.op === 7) ws.close(4000);                 // Discord pide reconectar
      else if (p.op === 9) { if (!p.d) { sessionId = null; resumeUrl = null; } setTimeout(() => ws.close(4000), 1500); }
      else if (p.op === 0) onDispatch(p.t, p.d);
    });
    ws.on("close", code => {
      clearInterval(beat);
      if ([4004, 4010, 4011, 4012, 4013, 4014].includes(code)) {   // token o intents mal: no insistir
        console.error(`Discord: el gateway ha cerrado con ${code}.` + (code === 4014 ? " Activa SERVER MEMBERS INTENT en el portal del bot." : ""));
        return;
      }
      setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 60000);
    });
    ws.on("error", e => console.error("Discord gateway", e.message));
  }

  function onDispatch(t, d) {
    if (t === "READY") {
      sessionId = d.session_id; resumeUrl = d.resume_gateway_url; appId = d.application.id; backoff = 1000;
      console.log(`Discord: el Pregonero está en la calle como ${d.user.username}`);
      safe((async () => {
        await loadGuild();
        await safe(setup(d.user));
        await rest("PUT", `/applications/${appId}/guilds/${guildId}/commands`, COMMANDS);
        await announce();
      })());
    } else if (t === "RESUMED") backoff = 1000;
    else if (t === "INTERACTION_CREATE" && d.type === 2) safe(onCommand(d));
    else if (t === "GUILD_MEMBER_ADD") safe(onMemberJoin(d));
    else if (["CHANNEL_CREATE", "CHANNEL_UPDATE", "CHANNEL_DELETE", "GUILD_ROLE_CREATE", "GUILD_ROLE_UPDATE", "GUILD_ROLE_DELETE"].includes(t)) safe(loadGuild());
  }

  // El estado ("N en el barrio") se cambia solo cuando cambia el número, como mucho cada 30 s
  setInterval(() => { const n = ctx.count(); if (n !== lastCount) { lastCount = n; send(3, presence()); } }, 30000);
  connect();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const esc = s => String(s).replace(/([*_`~|>\\])/g, "\\$1");
