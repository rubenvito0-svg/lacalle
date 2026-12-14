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
     cliente → servidor  { t: "hello", name, token? }
                         { t: "act", a: { type: "move" | "interact" | "choose" | "closeDialog", ... } }
                         { t: "restart" }
     servidor → cliente  { t: "welcome", id, token, seed }
                         { t: "snap", ... }   (ver snapshot.js)
                         { t: "full", reason }
   ===================================================================== */
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { WebSocketServer } from "ws";

import { createWorld, addPlayer } from "../src/sim/world.js";
import { dispatch } from "../src/sim/actions.js";
import { tick } from "../src/sim/update.js";
import { buildSnapshot } from "./snapshot.js";

const PORT = Number(process.env.PORT) || 8080;
const TICK_HZ = 20, SNAP_HZ = 15;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 24;
const KEEP_OFFLINE_S = 10 * 60;      // si te desconectas, tu personaje te espera 10 minutos
const MAX_MSGS_PER_S = 60;           // protección básica contra inundar el servidor
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/* ---------- Mundo ---------- */
const seed = Number(process.env.SEED) || (Date.now() | 0);
const world = createWorld(seed);
world.online = true;                 // el barrio no se para cuando alguien abre un diálogo
const sessions = new Map();          // token → { id, ws, offlineT, cache }
let nextId = 1;

const cleanName = s => String(s || "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16) || null;

function spawn(sess, name) {
  const p = addPlayer(world, sess.id);
  p.name = name;
  return p;
}

/* ---------- Ficheros del juego ---------- */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".svg": "image/svg+xml" };
// Solo se sirve lo que necesita el navegador (nada de server/ ni ficheros ocultos)
const PUBLIC = [/^\/index\.html$/, /^\/src\/.+\.js$/, /^\/lanzador\/.+\.(png|ico)$/, /^\/assets\/.+/];

const server = http.createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") path = "/index.html";
  if (path === "/salud") { res.writeHead(200, { "content-type": "text/plain" }); res.end("ok " + onlineCount()); return; }
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT) || !PUBLIC.some(r => r.test(path))) { res.writeHead(404); res.end("No existe"); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error();
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    let body = await readFile(file);
    // La página servida desde aquí abre el juego directamente en modo online
    if (path === "/index.html") body = String(body).replace("<head>", "<head>\n<script>window.LACALLE_ONLINE = true;</script>");
    res.end(body);
  } catch { res.writeHead(404); res.end("No existe"); }
});

/* ---------- Conexiones ---------- */
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 4096 });
const onlineCount = () => [...sessions.values()].filter(s => s.ws).length;

wss.on("connection", ws => {
  let sess = null, budget = MAX_MSGS_PER_S, lastRefill = Date.now();

  ws.on("message", raw => {
    const now = Date.now();
    budget = Math.min(MAX_MSGS_PER_S, budget + (now - lastRefill) / 1000 * MAX_MSGS_PER_S);
    lastRefill = now;
    if (--budget < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;

    if (m.t === "hello" && !sess) {
      const old = typeof m.token === "string" && sessions.get(m.token);
      if (old && world.players[old.id]) {            // vuelve alguien que se había ido
        if (old.ws) { old.ws.send(JSON.stringify({ t: "kicked", reason: "Has entrado desde otra pestaña" })); old.ws.close(); }
        sess = old; sess.ws = ws; sess.offlineT = 0; sess.cache = new Map();
        const p = world.players[sess.id];
        if (p.status === "offline") p.status = p.prevStatus || "playing";
      } else {
        if (onlineCount() >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: "full", reason: "El barrio está lleno" })); ws.close(); return; }
        const token = randomBytes(16).toString("hex");
        sess = { id: "p" + nextId++, token, ws, offlineT: 0, cache: new Map() };
        sessions.set(token, sess);
        spawn(sess, cleanName(m.name) || "Vecino " + sess.id.slice(1));
      }
      ws.send(JSON.stringify({ t: "welcome", id: sess.id, token: sess.token, seed }));
      return;
    }
    if (m.t === "ping") { ws.send(JSON.stringify({ t: "pong", c: m.c })); return; }
    if (!sess) return;
    if (m.t === "act" && m.a && typeof m.a.type === "string") dispatch(world, sess.id, m.a);
    else if (m.t === "restart") {
      const name = world.players[sess.id]?.name;
      delete world.players[sess.id];
      sess.cache = new Map();
      spawn(sess, name);
    }
  });

  ws.on("close", () => {
    if (!sess || sess.ws !== ws) return;
    sess.ws = null;
    const p = world.players[sess.id];
    if (p) { p.prevStatus = p.status; p.status = "offline"; p.move = { dx: 0, dy: 0 }; }   // la simulación ignora a los "offline"
  });
});

/* ---------- Bucle ---------- */
const DT = 1 / TICK_HZ;
let snapAcc = 0;
setInterval(() => {
  tick(world, DT);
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
}, 1000 / TICK_HZ);

server.listen(PORT, () => console.log(`La Calle online en http://localhost:${PORT}/ (semilla ${seed})`));
