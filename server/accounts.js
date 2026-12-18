/* =====================================================================
   CUENTAS DE JUGADOR (usuario y contraseña) y guardado del personaje.
   - Las contraseñas se guardan con scrypt + sal (nunca en claro).
   - Al entrar se da una "ficha" firmada (HMAC) que vale 30 días; con
     SESSION_SECRET fija en Render, sigue valiendo aunque el servidor se reinicie.
   - Dónde se guarda:
       DATABASE_URL (Postgres, p. ej. Neon gratis) → sobrevive a reinicios.
       si no, un fichero JSON (DATA_FILE, por defecto server/data/cuentas.json):
       sirve en tu PC; en Render gratis se borra cuando el servidor se duerme.
   ===================================================================== */
import { scrypt, randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const scryptP = promisify(scrypt);
const SECRET = process.env.SESSION_SECRET || randomBytes(32).toString("hex");
const TOKEN_DAYS = 30;

export const USER_RE = /^[\p{L}\p{N}_.-]{3,16}$/u;
export const keyOf = u => String(u).toLowerCase();

/* ---------- Almacén ---------- */
async function makeStore() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });
    await pool.query("create table if not exists cuentas (clave text primary key, datos jsonb not null)");
    console.log("Cuentas: base de datos Postgres");
    return {
      async get(k) { const r = await pool.query("select datos from cuentas where clave = $1", [k]); return r.rows[0]?.datos || null; },
      async put(k, v) { await pool.query("insert into cuentas (clave, datos) values ($1, $2) on conflict (clave) do update set datos = excluded.datos", [k, v]); },
    };
  }
  const file = process.env.DATA_FILE || resolve(dirname(fileURLToPath(import.meta.url)), "data", "cuentas.json");
  let data = {};
  try { data = JSON.parse(await readFile(file, "utf8")); } catch {}
  let writing = Promise.resolve();
  console.log("Cuentas: fichero " + file + " (sin DATABASE_URL se pierden si el servidor se borra)");
  return {
    async get(k) { return data[k] || null; },
    async put(k, v) {
      data[k] = v;
      writing = writing.then(async () => {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file + ".tmp", JSON.stringify(data));
        await rename(file + ".tmp", file);
      }).catch(e => console.error("No se pudo guardar", e));
      return writing;
    },
  };
}
const storeP = makeStore();

/* ---------- Límites contra abusos (en memoria) ---------- */
const hits = new Map();   // "tipo:ip" → [instantes]
function limited(kind, ip, max, windowMs) {
  const k = kind + ":" + ip, now = Date.now();
  const list = (hits.get(k) || []).filter(t => now - t < windowMs);
  if (list.length >= max) { hits.set(k, list); return true; }
  list.push(now); hits.set(k, list);
  return false;
}

/* ---------- Contraseñas y fichas ---------- */
async function hash(pass, salt = randomBytes(16).toString("hex")) {
  const h = await scryptP(pass, salt, 64);
  return { salt, hash: h.toString("hex") };
}
const sign = s => createHmac("sha256", SECRET).update(s).digest("base64url");
export function makeToken(key) {
  const body = Buffer.from(JSON.stringify({ k: key, e: Date.now() + TOKEN_DAYS * 864e5 })).toString("base64url");
  return body + "." + sign(body);
}
export function checkToken(token) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(body, "base64url").toString()); return d.e > Date.now() ? d.k : null; } catch { return null; }
}

/* ---------- API ---------- */
const fail = msg => ({ error: msg });

export async function register(user, pass, ip) {
  user = String(user || "").trim(); pass = String(pass || "");
  if (!USER_RE.test(user)) return fail("El usuario debe tener de 3 a 16 letras, números, punto, guion o guion bajo.");
  if (pass.length < 6 || pass.length > 72) return fail("La contraseña debe tener entre 6 y 72 caracteres.");
  const store = await storeP, key = keyOf(user);
  if (await store.get(key)) return fail("Ese usuario ya existe.");
  if (limited("reg", ip, 3, 864e5)) return fail("Desde esta conexión ya se han creado varias cuentas hoy. Prueba mañana.");
  await store.put(key, { user, pass: await hash(pass), created: Date.now(), player: null });
  return { token: makeToken(key), user, hasChar: false };
}

export async function login(user, pass, ip) {
  if (limited("login", ip, 10, 10 * 60e3)) return fail("Demasiados intentos. Espera unos minutos.");
  const store = await storeP, acc = await store.get(keyOf(user || ""));
  if (!acc) return fail("Usuario o contraseña incorrectos.");
  const { hash: h } = await hash(String(pass || ""), acc.pass.salt);
  const a = Buffer.from(h, "hex"), b = Buffer.from(acc.pass.hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return fail("Usuario o contraseña incorrectos.");
  return { token: makeToken(keyOf(acc.user)), user: acc.user, hasChar: !!acc.player };
}

// Para "recordar sesión": con una ficha válida no hace falta volver a escribir la contraseña
export async function me(token) {
  const key = checkToken(token);
  if (!key) return fail("Sesión caducada");
  const acc = await (await storeP).get(key);
  return acc ? { token, user: acc.user, hasChar: !!acc.player } : fail("Sesión caducada");
}

export async function getAccount(key) { return (await storeP).get(key); }

// Datos del barrio que no son de nadie en concreto (p. ej. el mercado de viviendas).
// Se guardan en el mismo almacén con claves "sys:..." (los usuarios no pueden llevar ":").
export async function getSys(name) { return (await storeP).get("sys:" + name); }
export async function putSys(name, data) { return (await storeP).put("sys:" + name, data); }

// Guarda el personaje (dinero, mochila, reputación...) en la cuenta
export async function savePlayer(key, player) {
  const store = await storeP, acc = await store.get(key);
  if (!acc) return;
  acc.player = player;
  await store.put(key, acc);
}
