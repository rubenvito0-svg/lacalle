/* =====================================================================
   SERVIDOR ONLINE DE LA CALLE
   Un solo barrio compartido. El servidor es la única autoridad:
     - ejecuta la misma simulación que el juego local (src/sim),
     - recibe ACCIONES de cada jugador y las pasa a dispatch(),
     - avanza el mundo con tick() a TICK_HZ,
     - manda a cada jugador lo que tiene cerca a SNAP_HZ.
   También sirve los ficheros del juego (index.html, src/...), así que
   todo va en una sola dirección: https://lacalle.<host>/?online

   Protocolo (JSON por WebSocket en /ws):
     cliente → servidor  { t: "hello", token, newChar? }   (token: de /api/entrar o /api/registro)
                         { t: "act", a: { type: "move" | "interact" | "choose" | "closeDialog", ... } }
                         { t: "restart" }  · { t: "who" } (quién está conectado: menú de pausa)
     servidor → cliente  { t: "welcome", id, seed }  · { t: "auth" | "kicked" | "full", reason }
                         { t: "idle", left, reason }  (aviso: llevas 9 min sin hacer nada; a los 10, "kicked")
                         { t: "snap", ... }   (ver snapshot.js)
                         { t: "full", reason }  · { t: "who", list: [{ name, shirt, gang, admin, where, me }] }
   ===================================================================== */
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { WebSocketServer } from "ws";

import { createWorld, addPlayer, migratePlayer } from "../src/sim/world.js";
import { dispatch } from "../src/sim/actions.js";
import { tick } from "../src/sim/update.js";
import { hitsArea } from "../src/sim/areas.js";
import { PLAYER_SPEED, PH } from "../src/config.js";
import { buildSnapshot } from "./snapshot.js";
import { register, login, me, checkToken, getAccount, savePlayer, getSys, putSys } from "./accounts.js";
import { homesState, loadHomesState } from "../src/sim/properties.js";
import { isAdmin, bannedFor, adminCommand } from "./admin.js";
import { sendIdea, ideasAdmin } from "./ideas.js";
import { startDiscordBot } from "./discord.js";
import { playerZone } from "../src/sim/player.js";
import { moveMods } from "../src/sim/consumo.js";
import { GANGS } from "../src/data/gangs.js";

const PORT = Number(process.env.PORT) || 8080;
const TICK_HZ = 20, SNAP_HZ = 15;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 24;
const KEEP_OFFLINE_S = 10 * 60;      // si te desconectas, tu personaje te espera 10 minutos
const IDLE_KICK_S = Number(process.env.IDLE_KICK_S) || 10 * 60;        // 10 minutos sin tocar nada (ni moverte, ni hablar, ni abrir menús) y fuera
const IDLE_WARN_S = IDLE_KICK_S - 60; // un minuto antes se avisa
const MAX_MSGS_PER_S = 60;           // protección básica contra inundar el servidor
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "public");

/* ---------- Para buscadores (Google) y para compartir en redes ---------- */
// Dirección pública del juego (cámbiala en Render con SITE_URL si usas un dominio propio)
const SITE = (process.env.SITE_URL || "https://lacalle.onrender.com").replace(/\/$/, "");
const escAttr = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SEO_TITLE = "La Calle — juego online gratis en un barrio de València";
const SEO_DESC = "Juego online y gratis en las calles de un barrio de València: haz recados, compra y vende, esquiva a la Policía Local y juega con tus amigos desde el navegador.";
const SEO_HEAD = `
<script>window.LACALLE_ONLINE = true;</script>
<meta name="description" content="${escAttr(SEO_DESC)}">
<link rel="canonical" href="${SITE}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="La Calle">
<meta property="og:title" content="${escAttr(SEO_TITLE)}">
<meta property="og:description" content="Búscate la vida en un barrio de València. Juego online gratis, en el navegador y con amigos.">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${SITE}/">
<meta property="og:locale" content="es_ES">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#14120f">
${process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${escAttr(process.env.GOOGLE_SITE_VERIFICATION)}">` : ""}
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "VideoGame", name: "La Calle", url: SITE + "/", image: SITE + "/og.png",
  description: SEO_DESC, inLanguage: "es", genre: ["Simulación", "Mundo abierto", "Multijugador"],
  gamePlatform: "Navegador web", playMode: ["SinglePlayer", "MultiPlayer"], applicationCategory: "Game",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  contentLocation: { "@type": "Place", name: "València, España" },
})}</script>`;
const SEO_NOSCRIPT = `<noscript><h1>La Calle</h1><p>${SEO_DESC}</p><p>Necesitas activar JavaScript para jugar. <a href="/sobre">Qué es La Calle</a></p></noscript>`;
const ROBOTS = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ws\nDisallow: /buzon\n\nSitemap: ${SITE}/sitemap.xml\n`;
const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>${SITE}/sobre</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>
  <url><loc>${SITE}/roadmap</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>
</urlset>
`;

/* ---------- Mundo ---------- */
const seed = Number(process.env.SEED) || (Date.now() | 0);
// Versión publicada (Render da el commit). Si cambia, los navegadores se recargan solos.
const VERSION = (process.env.RENDER_GIT_COMMIT || "").slice(0, 7) || "dev-" + Date.now().toString(36);
const world = createWorld(seed);
world.online = true;                 // el barrio no se para cuando alguien abre un diálogo
const sessions = new Map();          // cuenta → { key, id, user, ws, offlineT, cache }
const SAVE_EVERY_S = 60;

// Mercado de viviendas (sim/properties.js): dueños, alquileres y ventas sobreviven a los reinicios
try {
  if (loadHomesState(world, await getSys("viviendas"))) console.log("Viviendas: mercado recuperado", Object.keys(world.homes).length, "con dueño o inquilino");
  else console.log("Viviendas: mercado nuevo (la casa de el boss, a nombre de Ruxen)");
} catch (e) { console.error("Viviendas: no se pudo leer el mercado", e); }
let homesKey = "";
const saveHomes = () => {
  const data = homesState(world), key = JSON.stringify(data);
  if (key === homesKey) return Promise.resolve();
  homesKey = key;
  return putSys("viviendas", data).catch(e => { homesKey = ""; console.error("Viviendas: no se pudo guardar", e); });
};

// Marcas de tiempo del jugador que van con el reloj del mundo (world.time). Al reiniciar el
// servidor (cada despliegue) el reloj vuelve a 0: si se guardaran, un "pegaste en el segundo
// 9000" dejaba sin poder pegar (ni moverte, si era "en el suelo") hasta que el mundo llegara ahí.
const CLOCKED = ["act", "say", "punchAt", "bumpCd", "multaCd"];
// Campos del jugador que no se guardan (son del momento)
const TRANSIENT = new Set(["move", "dialog", "nearId", "lastTarget", "prevStatus", "status", "id", "name", "invisible", "wanted",
  "offer", "five", "chatAt", "waypoint", "cacheoPend", "charlaMsgs", "bus", "off",   // bus/off: viaje en autobús (sim/bus.js)   // ofertas, chat y charla (sim/social.js, sim/charla.js)
  ...CLOCKED]);
const playerSave = p => Object.fromEntries(Object.entries(p).filter(([k]) => !TRANSIENT.has(k)));

// Crea el personaje de una cuenta: el guardado si lo hay (y no pide uno nuevo) o uno nuevo
function spawn(sess, saved) {
  const p = addPlayer(world, sess.id);
  if (saved) {
    Object.assign(p, saved); migratePlayer(p, saved.mapV || 1); p.dialog = null;   // guardados de antes de ensanchar las calles
    for (const k of CLOCKED) delete p[k];   // guardados viejos que aún traen marcas del reloj de otro servidor
    if (p.favorAt > world.time) p.favorAt = null;
  }
  p.name = sess.user;               // los demás te ven con tu nombre de usuario
  return p;
}
const save = sess => {
  const p = world.players[sess.id];
  if (p) return savePlayer(sess.key, playerSave(p)).catch(e => console.error("Guardado", e));
};

/* ---------- Ficheros del juego ---------- */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".svg": "image/svg+xml" };
// Solo se sirve lo que necesita el navegador (nada de server/ ni ficheros ocultos)
const PUBLIC = [/^\/index\.html$/, /^\/src\/.+\.js$/, /^\/lanzador\/.+\.(png|ico)$/, /^\/assets\/.+/];

const server = http.createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") path = "/index.html";
  if (path.startsWith("/api/")) return api(req, res, path);
  if (path === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); res.end(ROBOTS); return; }
  if (path === "/sitemap.xml") { res.writeHead(200, { "content-type": "application/xml; charset=utf-8" }); res.end(SITEMAP); return; }
  // Archivo de verificación de Google Search Console (propiedad de Rubén)
  if (path === "/google08845127a4b30102.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(await readFile(join(PUBLIC_DIR, "google08845127a4b30102.html")));
    return;
  }
  // Buzón de ideas fuera del juego (solo administradores: la página pide entrar con la cuenta)
  if (path === "/buzon") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" });
    res.end(await readFile(join(PUBLIC_DIR, "buzon.html")));
    return;
  }
  if (path === "/og.png" || path === "/sobre") {
    try {
      const f = path === "/og.png" ? "og.png" : "sobre.html";
      let body = await readFile(join(PUBLIC_DIR, f));
      if (f.endsWith(".html")) body = String(body).replaceAll("%SITE%", SITE);
      res.writeHead(200, { "content-type": f.endsWith(".png") ? "image/png" : "text/html; charset=utf-8", "cache-control": "public, max-age=3600" });
      res.end(body);
    } catch { res.writeHead(404); res.end("No existe"); }
    return;
  }
  // Hoja de ruta pública (server/public/roadmap.html + roadmap-datos.js, que también lee el bot de Discord)
  if (path === "/roadmap" || path === "/roadmap-datos.js") {
    const js = path.endsWith(".js");
    res.writeHead(200, { "content-type": js ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8", "cache-control": "no-cache" });
    res.end(await readFile(join(PUBLIC_DIR, js ? "roadmap-datos.js" : "roadmap.html")));
    return;
  }
  if (path === "/salud") { res.writeHead(200, { "content-type": "text/plain" }); res.end("ok " + onlineCount()); return; }
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT) || !PUBLIC.some(r => r.test(path))) { res.writeHead(404); res.end("No existe"); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error();
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    let body = await readFile(file);
    // La página servida desde aquí abre el juego directamente en modo online
    // y lleva título, descripción y datos para Google y para compartir en redes
    // (después de <meta charset>, que tiene que ir al principio)
    if (path === "/index.html") body = (/<meta charset[^>]*>/i.test(String(body))
        ? String(body).replace(/<meta charset[^>]*>/i, m => m + SEO_HEAD)
        : String(body).replace("<head>", "<head>" + SEO_HEAD))
      .replace(/<title>[^<]*<\/title>/, `<title>${SEO_TITLE}</title>`).replace(/<body([^>]*)>/, `<body$1>${SEO_NOSCRIPT}`);
    res.end(body);
  } catch { res.writeHead(404); res.end("No existe"); }
});

/* ---------- Cuentas: POST /api/registro, /api/entrar, /api/yo · Buzón: POST /api/ideas ---------- */
async function api(req, res, path) {
  // El buzón de ideas también se usa desde el juego en local (Calle.html), que vive en otra dirección
  const cors = path === "/api/ideas" ? { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" } : {};
  const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store", ...cors }); res.end(JSON.stringify(obj)); };
  if (req.method === "OPTIONS" && path === "/api/ideas") { res.writeHead(204, { ...cors, "access-control-allow-methods": "POST" }); res.end(); return; }
  if (req.method !== "POST") return send(405, { error: "Usa POST" });
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > 4096) return send(413, { error: "Demasiado largo" }); }
  let b; try { b = JSON.parse(raw || "{}"); } catch { return send(400, { error: "Petición rara" }); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  try {
    let out;
    if (path === "/api/registro") out = await register(b.usuario, b.clave, ip);
    else if (path === "/api/entrar") out = await login(b.usuario, b.clave, ip);
    else if (path === "/api/yo") out = await me(b.token);
    else if (path === "/api/ideas") out = await sendIdea(b, ip);
    else if (path === "/api/buzon") {          // página /buzon: listar y marcar ideas (solo admin)
      const key = checkToken(b.token);
      if (!key) out = { error: "Sesión caducada: vuelve a entrar." };
      else if (!isAdmin(key)) out = { error: "Esta cuenta no es de administrador." };
      else { const acc = await getAccount(key); const r = await ideasAdmin(b); out = r.ok ? { ...r, user: acc && acc.user } : { error: r.msg }; }
    }
    else return send(404, { error: "No existe" });
    send(out.error ? 400 : 200, out);
  } catch (e) { console.error(e); send(500, { error: "Error del servidor" }); }
}

/* ---------- Conexiones ---------- */
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 4096 });
const onlineCount = () => [...sessions.values()].filter(s => s.ws).length;

wss.on("connection", ws => {
  let sess = null, helloing = false, budget = MAX_MSGS_PER_S, lastRefill = Date.now();
  ws.alive = true;
  ws.send(JSON.stringify({ t: "hi", version: VERSION }));   // lo primero: qué versión del juego tiene este servidor
  ws.on("pong", () => { ws.alive = true; });

  ws.on("message", raw => {
    try { onMessage(raw); } catch (e) { console.error("Fallo con un mensaje", e); }
  });
  const onMessage = raw => {
    const now = Date.now();
    budget = Math.min(MAX_MSGS_PER_S, budget + (now - lastRefill) / 1000 * MAX_MSGS_PER_S);
    lastRefill = now;
    if (--budget < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;

    if (m.t === "hello" && !sess && !helloing) {
      helloing = true;
      const key = checkToken(m.token);
      if (!key) { ws.send(JSON.stringify({ t: "auth", reason: "Vuelve a iniciar sesión" })); ws.close(); return; }
      hello(ws, key, !!m.newChar).then(s => { sess = s; }).catch(e => { console.error(e); ws.close(); });
      return;
    }
    if (m.t === "ping") { ws.send(JSON.stringify({ t: "pong", c: m.c })); return; }
    if (!sess) return;
    if (m.t !== "who") { sess.lastActive = now; sess.idleWarned = false; }   // todo cuenta como estar ahí menos el ping y el "who" automático del menú de pausa (ver "Inactivos")
    if (m.t === "pos") { movePlayer(sess, m); return; }
    if (m.t === "who") { ws.send(JSON.stringify({ t: "who", list: whoList(sess) })); return; }   // menú de pausa (src/menu/pause.js)
    if (m.t === "admin" && (m.cmd === "ideas" || m.cmd === "idea")) {   // buzón de ideas (server/ideas.js)
      if (!isAdmin(sess.key)) { ws.send(JSON.stringify({ t: "admin", ok: false, msg: "No eres administrador" })); return; }
      ideasAdmin(m).then(r => ws.send(JSON.stringify({ t: "admin", ...r })))
        .catch(e => { console.error(e); ws.send(JSON.stringify({ t: "admin", ok: false, msg: "Error leyendo el buzón" })); });
      return;
    }
    if (m.t === "admin") { ws.send(JSON.stringify({ t: "admin", ...adminCommand(adminCtx, sess, m) })); return; }
    if (m.t === "act" && m.a && typeof m.a.type === "string") {
      if (m.a.type === "move") return;   // online el movimiento llega con "pos" (ver movePlayer)
      dispatch(world, sess.id, m.a);
      const p = world.players[sess.id];
      if (p) p.name = sess.user;      // el nombre es el de la cuenta
    } else if (m.t === "restart") {
      const look = world.players[sess.id]?.look;
      delete world.players[sess.id];
      sess.cache = new Map();
      const p = spawn(sess, null);
      if (look) p.look = look;
      save(sess);
    }
  };

  ws.on("close", () => {
    if (!sess || sess.ws !== ws) return;
    sess.ws = null;
    const p = world.players[sess.id];
    if (p) { p.prevStatus = p.status; p.status = "offline"; p.move = { dx: 0, dy: 0 }; }   // la simulación ignora a los "offline"
    save(sess);
  });
});

// Entrar con una cuenta: recupera el personaje que está en el barrio, el guardado o uno nuevo.
// Solo puede haber una conexión por cuenta: entrar desde otro sitio echa a la anterior.
async function hello(ws, key, newChar) {
  const acc = await getAccount(key);
  if (ws.readyState !== 1) return null;          // se fue mientras buscábamos la cuenta
  if (!acc) { ws.send(JSON.stringify({ t: "auth", reason: "La cuenta no existe" })); ws.close(); return null; }
  const ban = bannedFor(key);
  if (ban) { ws.send(JSON.stringify({ t: "kicked", reason: `Un administrador te ha echado. Podrás volver en ${ban} min` })); ws.close(); return null; }
  let sess = sessions.get(key);
  if (sess && sess.ws) { sess.ws.send(JSON.stringify({ t: "kicked", reason: "Has entrado con tu cuenta desde otro sitio" })); sess.ws.close(); }
  if (!sess) {
    if (onlineCount() >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: "full", reason: "El barrio está lleno" })); ws.close(); return null; }
    sess = { key, id: "u:" + key, user: acc.user, ws: null, offlineT: 0, cache: new Map() };
    sessions.set(key, sess);
  }
  sess.ws = ws; sess.offlineT = 0; sess.cache = new Map(); sess.lastActive = Date.now(); sess.idleWarned = false;
  let p = world.players[sess.id];
  if (p && newChar) { delete world.players[sess.id]; p = null; }
  if (p) { if (p.status === "offline") p.status = p.prevStatus || "playing"; }
  else { p = spawn(sess, newChar ? null : acc.player); save(sess); }
  ws.send(JSON.stringify({ t: "welcome", id: sess.id, seed, version: VERSION, admin: isAdmin(key) }));
  return sess;
}

// Quién está conectado, para el menú de pausa: nombre, colores, banda (si la lleva a la vista), admin y barrio
function whoList(me) {
  const out = [];
  for (const s of sessions.values()) {
    const p = world.players[s.id];
    if (!s.ws || !p || p.status === "offline" || (p.invisible && s !== me)) continue;
    const g = p.gang && !p.gangHide && GANGS[p.gang];
    let where = "";
    try { const z = playerZone(p); where = z.district || z.name || ""; } catch {}
    out.push({ name: s.user, shirt: p.look && p.look.shirt, admin: isAdmin(s.key), me: s === me, where,
      gang: g ? { name: g.short || g.name, tag: g.tag, color: (g.colors && g.colors.accent) || "#ffb347" } : null });
  }
  return out.sort((a, b) => (b.me - a.me) || (b.admin - a.admin) || a.name.localeCompare(b.name)).slice(0, 60);
}

// Contexto para las órdenes de administrador (server/admin.js)
const adminCtx = {
  world, sessions,
  broadcast: obj => { const s = JSON.stringify(obj); for (const ws of wss.clients) if (ws.readyState === 1) ws.send(s); },
  kick: (s, reason) => { if (s.ws) { s.ws.send(JSON.stringify({ t: "kicked", reason })); s.ws.close(); } },
};

// Latido: si una conexión no contesta (ventana cerrada de golpe, portátil dormido,
// wifi caída), se corta a los ~20 s y su personaje desaparece del barrio
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 10000);

// Inactivos: quien lleva 10 minutos conectado sin hacer nada deja sitio en el barrio.
// El navegador solo manda "pos" si te mueves, así que estar quieto no cuenta; el "ping"
// automático y el "who" que pide el menú de pausa cada 2,5 s tampoco. A falta de un minuto se le avisa; a los 10, se le saca (su personaje
// se queda guardado y puede volver a entrar cuando quiera).
setInterval(() => {
  const now = Date.now();
  for (const s of sessions.values()) {
    if (!s.ws || s.ws.readyState !== 1 || !s.lastActive) continue;
    const idle = (now - s.lastActive) / 1000;
    if (idle >= IDLE_KICK_S) {
      adminCtx.kick(s, "💤 Te has quedado dormido en el banco: llevabas 10 minutos sin hacer nada y te hemos sacado del barrio para dejar sitio. Tu personaje está guardado");
    } else if (idle >= IDLE_WARN_S && !s.idleWarned) {
      s.idleWarned = true;
      s.ws.send(JSON.stringify({ t: "idle", left: Math.round(IDLE_KICK_S - idle),
        reason: "💤 ¿Sigues ahí? Llevas 9 minutos sin hacer nada. Muévete o pulsa algo, o en 1 minuto te sacamos del barrio" }));
    }
  }
}, 5000);

// Al publicar una versión nueva, Render apaga este servidor (SIGTERM): se avisa a
// todos para que vean la animación de actualización y se guarda a todo el mundo
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  const msg = JSON.stringify({ t: "update" });
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
  await Promise.race([Promise.all([...sessions.values()].map(s => save(s)).concat(saveHomes())), new Promise(r => setTimeout(r, 5000))]);
  process.exit(0);
}
// Último recurso: que un error suelto no apague el barrio. Queda en los registros de Render.
process.on("uncaughtException", e => console.error("Error no capturado", e));
process.on("unhandledRejection", e => console.error("Promesa rechazada sin capturar", e));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// Movimiento online: el navegador mueve a su jugador al instante y manda dónde está.
// El servidor solo lo acepta si es posible: no más rápido de lo que se puede andar
// y sin atravesar paredes. Si no, lo ignora y el navegador vuelve a la posición buena.
function movePlayer(sess, m) {
  const p = world.players[sess.id];
  // "Saldo" de distancia: crece con el tiempo real a la velocidad de andar (con margen)
  // y cada movimiento lo gasta. Así da igual que los mensajes lleguen a trompicones.
  const now = performance.now();
  const dtReal = Math.min(1, (now - (sess.lastPos || now)) / 1000);
  sess.lastPos = now;
  const sp = PLAYER_SPEED * Math.max(1, p ? moveMods(world, p).speed : 1);   // café, coca... (sim/consumo.js)
  sess.budget = Math.min(sp * 0.75, (sess.budget ?? sp * 0.5) + sp * 1.2 * dtReal);
  if (!p || p.status !== "playing" || p.dialog) return;
  if (m.area !== p.area) return;                       // aún no se ha enterado de que ha cruzado una puerta
  let x = Number(m.x), y = Number(m.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
  const maxD = sess.budget + 4;
  if (d > maxD) { x = p.x + dx / d * maxD; y = p.y + dy / d * maxD; }   // demasiado rápido: solo lo que da tiempo
  if (hitsArea(p.area, x, y, PH)) return;
  sess.budget = Math.max(0, sess.budget - Math.hypot(x - p.x, y - p.y));
  p.x = x; p.y = y;
  const fx = Math.sign(Number(m.fx) || 0), fy = Math.sign(Number(m.fy) || 0);
  if (fx || fy) { p.fx = fx; p.fy = fy; }
}

/* ---------- Bucle ---------- */
const DT = 1 / TICK_HZ;
let snapAcc = 0, saveAcc = 0, homesAcc = 0;
// El servidor gratuito va a tirones: se mide el tiempo real y se dan los pasos que tocan
let lastTick = performance.now(), tickAcc = 0;
let tickErrors = 0;
setInterval(() => {
  const now = performance.now();
  tickAcc = Math.min(0.25, tickAcc + (now - lastTick) / 1000);
  lastTick = now;
  if (tickAcc < DT) return;
  // Un fallo en la simulación no debe tumbar el servidor entero (502 para todos): se apunta y se sigue
  while (tickAcc >= DT) {
    tickAcc -= DT;
    try { tick(world, DT); } catch (e) { tickErrors++; if (tickErrors <= 20 || tickErrors % 1000 === 0) console.error("Fallo en tick", tickErrors, e); }
  }
  snapAcc += DT;
  if (snapAcc >= 1 / SNAP_HZ) {
    snapAcc = 0;
    for (const s of sessions.values()) {
      if (!s.ws || s.ws.readyState !== 1) continue;
      if (s.ws.bufferedAmount > 256 * 1024) continue;   // conexión lenta: se salta una instantánea
      const snap = buildSnapshot(world, s.id, s.cache);
      if (snap) s.ws.send(JSON.stringify(snap));
    }
    world.events.length = 0;   // los eventos ya se han repartido
  }
  // Quien lleva mucho rato desconectado deja el barrio
  for (const [token, s] of sessions) {
    if (s.ws) continue;
    s.offlineT += DT;
    if (s.offlineT > KEEP_OFFLINE_S) { delete world.players[s.id]; sessions.delete(token); }
  }
  // Guardado periódico de quien está jugando
  saveAcc += DT;
  if (saveAcc >= SAVE_EVERY_S) {
    saveAcc = 0;
    for (const s of sessions.values()) if (s.ws) save(s);
  }
  // El mercado de viviendas, más a menudo (una compra entre jugadores no se puede perder)
  homesAcc += DT;
  if (homesAcc >= 10) { homesAcc = 0; saveHomes(); }
}, 1000 / TICK_HZ / 2);   // se mira el doble de a menudo para no perder pasos

server.listen(PORT, () => console.log(`La Calle online en http://localhost:${PORT}/ (semilla ${seed})`));

// El Pregonero: el bot de Discord (server/discord.js). Solo arranca si hay DISCORD_BOT_TOKEN.
startDiscordBot({
  site: SITE,
  count: onlineCount,
  who: () => whoList(null).map(p => ({ name: p.name, where: p.where, admin: p.admin, gang: p.gang && p.gang.name })),
});
