/* =====================================================================
   POLICÍA A PIE Y PERSECUCIONES
   La patrulla de la Policía Local ya no te para "por arte de magia":
     - REGISTRO: si vas caliente y te ven, el zeta se para, baja un agente
       y viene andando a por ti ("¡Eh, tú! ¡Quieto ahí!"). Si te quedas
       quieto, te cachea (police.js: doCacheo). Si sales corriendo, se
       convierte en persecución (desobediencia).
     - PERSECUCIÓN: si te pillan cometiendo un delito (vender, mangar,
       pegar, reventar un piso, la manta...), el agente sale corriendo
       detrás de ti y el coche te sigue por las calles con la sirena.
       A los pocos segundos piden refuerzos por radio (otro zeta).
     - ESCAPAR: que no te vean durante un rato (LOSE_T). Meterse en un
       portal o un local despista mucho más rápido... salvo que te hayan
       visto entrar: entonces te esperan en la puerta. De noche y en zonas
       de poca visibilidad te pierden antes. G = tirar el género.
     - CONSECUENCIAS: si te cogen, detención: te requisan todo, multa
       gorda (más si has corrido) y −3 de reputación. Si escapas, +1 de
       reputación (en el barrio se comenta) pero quedas FICHADO un rato:
       si otra patrulla te ve, persecución directa.

   Estado (todo serializable, viaja al online):
     world.cops[]  agentes a pie: { id, kind: "cop", carId, mode, target, x, y, fx, fy, ... }
                   mode: "stop" (viene a registrarte) | "chase" (corre detrás) | "back" (vuelve al coche)
     car.mode      undefined (patrulla normal) | "parked" (esperando a sus agentes)
                   | "chase" (conduce detrás de ti) | "return" (vuelve a su carril)
     car.crew      agentes que quedan dentro del coche (empieza con 2)
     p.wanted      null | { kind: "stop" | "chase", crime, t, lost, lx, ly, ... }
     p.fichado     segundos que la Local te tiene fichado tras escaparte
   Eventos: { type: "chaseEnd", id, how: "escape" | "caught" | "cacheo" } (para la música).
   ===================================================================== */
import { T, COLS, ROWS } from "../config.js";
import { GRID, ROAD, SOLID, LANES, VIS } from "../data/map.js";
import { POLICE, NARRATOR } from "../data/characters.js";
import { dist } from "../util.js";
import { hitsMap } from "./map.js";
import { addFloat, emptyInv } from "./world.js";
import { isInside, STREET, streetPos } from "./areas.js";
import { playerZone, nightNow, invTotal, invSeverity } from "./player.js";
import { startArrest } from "./jail.js";
import { openDialog } from "./dialog.js";
import { confiscate, doCacheo, inCone } from "./police.js";
import { random, rand, pick } from "./random.js";
import { pinchar, pushNews } from "./movil.js";

export const CHASE = {
  walk: 95,          // agente que viene a registrarte (andando con prisa)
  run: 134,          // agente corriendo (el jugador va a 150: si no te atascas, le sacas ventaja)
  back: 85,          // agente volviendo al coche
  car: 178,          // zeta persiguiendo por la calzada
  catchR: 17,        // a esta distancia el agente te echa el guante
  carCatchR: 30,     // el coche te cierra el paso si estás en la calzada
  jumpR: 150,        // a esta distancia del jugador se baja un agente del coche
  sightMin: 150,     // durante la persecución te ven desde más lejos que en patrulla
  sightMul: 1.4,
  loseT: 9,          // segundos sin verte para darte por perdido
  insideFast: 2.4,   // dentro de un local sin que te vean entrar: te pierden 2,4× más rápido
  insideSeen: 0.5,   // si te han visto entrar, esperan en la puerta: 0,5×
  sawEnterR: 110,    // te ven entrar si hay un agente o el coche a menos de esto
  stopRun: 80,       // durante un registro, alejarte esto del sitio = salir corriendo
  backupT: 7,        // a los 7 s llegan refuerzos (otro zeta)
  fichadoT: 90,      // tras escapar, segundos que te tienen fichado
  fineBase: 55,      // multa de una detención tras persecución
  fineRun: 25,       // extra por resistencia (si has corrido más de 4 s)
};

const COP_LOOKS = [
  { beard: "none", build: "normal", skin: "#e0b48f", hair: "#2a1d14" },
  { beard: "mustache", build: "fuerte", skin: "#d2a07a", hair: "#3a2a1c" },
  { beard: "none", build: "delgado", skin: "#c68f68", hair: "#1d1d1d" },
  { beard: "full", build: "barriga", skin: "#e6be98", hair: "#5a4030" },
];
const SHOUT_STOP = ["¡Eh, tú! ¡Quieto ahí!", "¡Oiga! ¡Un momento!", "¡Tú, el de ahí! ¡Alto!"];
const SHOUT_CHASE = ["¡Alto! ¡Policía!", "¡Alto! ¡Policía Local!"];
const SHOUT_RUN = ["¡Que se escapa!", "¡Ven aquí!", "¡No corras!", "¡Párate!"];
const SHOUT_LOST = ["¿Dónde se ha metido?", "Lo hemos perdido...", "Central, se nos ha escapado."];

const cops = world => world.cops || (world.cops = []);
const carById = (world, id) => world.cars.find(c => c.id === id);
const visR = (world, p) => VIS[playerZone(p).vis].policeR * (nightNow(world) ? 0.75 : 1);
export const sightR = (world, p) => Math.max(CHASE.sightMin * (nightNow(world) ? 0.8 : 1), visR(world, p) * CHASE.sightMul);
const shout = (world, e, text) => addFloat(world, e, -30, text, "#4d8dff");

/* ---------- Rejilla: caminos para agentes (aceras y calles) y coches (solo calzada) ---------- */
const N = COLS * ROWS;
const walkable = new Uint8Array(N), drivable = new Uint8Array(N), laneAt = new Int16Array(N).fill(-1);
for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
  const t = GRID[j][i];
  walkable[j * COLS + i] = SOLID.has(t) ? 0 : 1;
  drivable[j * COLS + i] = t === ROAD ? 1 : 0;
}
LANES.forEach((L, li) => {
  const k = Math.floor(L.c / T);
  if (L.axis === "h") { for (let i = 0; i < COLS; i++) if (drivable[k * COLS + i] && laneAt[k * COLS + i] < 0) laneAt[k * COLS + i] = li; }
  else for (let j = 0; j < ROWS; j++) if (drivable[j * COLS + k] && laneAt[j * COLS + k] < 0) laneAt[j * COLS + k] = li;
});
const prev = new Int32Array(N), stamp = new Int32Array(N), queue = new Int32Array(N);
let curStamp = 0;
const tileOf = (x, y) => Math.max(0, Math.min(ROWS - 1, Math.floor(y / T))) * COLS + Math.max(0, Math.min(COLS - 1, Math.floor(x / T)));
const centerOf = k => ({ x: (k % COLS) * T + T / 2, y: Math.floor(k / COLS) * T + T / 2 });

// Búsqueda en anchura: devuelve las casillas del camino (sin la de salida), o null.
// goal: número de casilla o función (casilla → ¿es meta?)
function bfs(from, goal, pass, maxNodes = N) {
  if (++curStamp > 2e9) { stamp.fill(0); curStamp = 1; }
  const isGoal = typeof goal === "function" ? goal : k => k === goal;
  let head = 0, tail = 0, found = -1;
  queue[tail++] = from; stamp[from] = curStamp; prev[from] = -1;
  while (head < tail && head < maxNodes) {
    const k = queue[head++];
    if (isGoal(k)) { found = k; break; }
    const i = k % COLS;
    const nb = [i > 0 ? k - 1 : -1, i < COLS - 1 ? k + 1 : -1, k - COLS, k + COLS];
    for (const n of nb) {
      if (n < 0 || n >= N || stamp[n] === curStamp || !pass[n]) continue;
      stamp[n] = curStamp; prev[n] = k; queue[tail++] = n;
    }
  }
  if (found < 0) return null;
  const path = [];
  for (let k = found; k !== from && k >= 0; k = prev[k]) path.push(k);
  return path.reverse();
}

// La casilla transitable más cercana a un punto (en anillos de hasta r casillas)
function nearestTile(x, y, pass, r = 6) {
  const ci = Math.floor(x / T), cj = Math.floor(y / T);
  let best = -1, bd = Infinity;
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS || !pass[j * COLS + i]) continue;
    const d = Math.hypot(i * T + T / 2 - x, j * T + T / 2 - y);
    if (d < bd) { bd = d; best = j * COLS + i; }
  }
  return best;
}

// ¿Se puede ir andando en línea recta? (muestras cada medio metro)
function clearLine(a, b) {
  const d = dist(a, b), n = Math.ceil(d / 12);
  for (let s = 1; s < n; s++) {
    const x = a.x + (b.x - a.x) * s / n, y = a.y + (b.y - a.y) * s / n;
    if (!walkable[tileOf(x, y)]) return false;
  }
  return true;
}

/* ---------- Agentes a pie ---------- */
function spawnCop(world, car, target, mode) {
  if (!(car.crew > 0)) return null;
  car.crew--;
  // se baja por el lado de la acera más cercana al jugador
  const side = car.axis === "h" ? { x: 0, y: Math.sign((target.y - car.y) || 1) * 18 } : { x: Math.sign((target.x - car.x) || 1) * 18, y: 0 };
  let x = car.x + side.x, y = car.y + side.y;
  if (hitsMap(x, y, 7)) { x = car.x; y = car.y; }
  const list = cops(world);
  const n = (world.copSeq = (world.copSeq || 0) + 1);
  const cop = {
    id: `cop-${n}`, kind: "cop", name: "Agente de la Local", color: "#9fc3e8",
    look: { ...COP_LOOKS[n % COP_LOOKS.length], top: "jacket", jacket: "#1b2b55", pants: "#1a2238", shoes: "#111111",
      hairStyle: "cap", capColor: "#1b2b55", height: 1.02 },
    carId: car.id, target: target.id, mode, area: STREET, x, y, fx: 0, fy: 1, path: null, pathT: 0, shoutT: 2,
    delay: mode === "chase" ? 0.9 : 0.5,   // lo que tarda en abrir la puerta y bajarse
  };
  list.push(cop);
  return cop;
}

// Mueve un agente hacia (gx, gy) por aceras y calles, sin atravesar edificios
function moveCop(world, cop, gx, gy, speed, dt) {
  const goal = { x: gx, y: gy };
  const d = dist(cop, goal);
  if (d < 2) return true;
  let tx = gx, ty = gy;
  if (d > 40 && !clearLine(cop, goal)) {
    cop.pathT -= dt;
    if (!cop.path || cop.pathT <= 0) {
      const gk = walkable[tileOf(gx, gy)] ? tileOf(gx, gy) : nearestTile(gx, gy, walkable, 3);
      cop.path = gk >= 0 ? bfs(tileOf(cop.x, cop.y), gk, walkable, 5000) : null;
      cop.pathT = 0.5;
    }
    // siguiente casilla del camino que aún no ha alcanzado
    while (cop.path && cop.path.length) {
      const c = centerOf(cop.path[0]);
      if (dist(cop, c) < 10 || (cop.path.length > 1 && clearLine(cop, centerOf(cop.path[1])))) cop.path.shift();
      else { tx = c.x; ty = c.y; break; }
    }
  } else cop.path = null;
  const dx = tx - cop.x, dy = ty - cop.y, dd = Math.hypot(dx, dy) || 1;
  const step = Math.min(dd, speed * dt);
  const vx = dx / dd * step, vy = dy / dd * step;
  if (!hitsMap(cop.x + vx, cop.y, 7)) cop.x += vx;
  if (!hitsMap(cop.x, cop.y + vy, 7)) cop.y += vy;
  cop.fx = dx / dd; cop.fy = dy / dd;
  return false;
}

/* ---------- Coches de patrulla fuera de su carril ---------- */
function setHeading(c, dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy)) { c.axis = "h"; c.dir = dx >= 0 ? 1 : -1; }
  else { c.axis = "v"; c.dir = dy >= 0 ? 1 : -1; }
}
// Avanza por el camino de casillas; devuelve true al acabarlo
function drive(c, speed, dt) {
  if (!c.path || !c.path.length) { c.v = 0; return true; }
  let left = speed * dt;
  while (left > 0 && c.path.length) {
    const t = centerOf(c.path[0]);
    const dx = t.x - c.x, dy = t.y - c.y, d = Math.hypot(dx, dy);
    if (d < 0.5) { c.path.shift(); continue; }
    const s = Math.min(d, left);
    c.x += dx / d * s; c.y += dy / d * s; left -= s;
    setHeading(c, dx, dy);
  }
  c.v = speed;
  return !c.path.length;
}

// Lo que hace un zeta que no está patrullando. Devuelve true si se ha ocupado del coche
// (update.js no lo mueve por su carril).
export function updatePoliceCar(world, c, dt) {
  if (!c.mode) return false;
  if (c.mode === "parked") {
    c.v = 0;
    if (!cops(world).some(k => k.carId === c.id)) {
      if (c.offLane) { c.mode = "return"; c.path = null; }
      else { c.mode = undefined; c.crew = 2; }
    }
    return true;
  }
  if (c.mode === "chase") {
    const p = world.players[c.target], w = p && p.wanted;
    if (!w || w.kind !== "chase") { c.mode = "parked"; return true; }
    c.offLane = true;
    c.pathT = (c.pathT || 0) - dt;
    const gx = w.seen ? p.x : w.lx, gy = w.seen ? p.y : w.ly;
    if (!c.path || c.pathT <= 0) {
      const gk = nearestTile(gx, gy, drivable, 6);
      c.path = gk >= 0 ? bfs(tileOf(c.x, c.y), gk, drivable) : null;
      c.pathT = 0.6;
    }
    // cerca y con el jugador fuera de la calzada (o perdido): se baja otro agente
    const d = dist(c, { x: gx, y: gy });
    drive(c, d < 60 ? CHASE.car * 0.5 : CHASE.car, dt);
    if (d < CHASE.jumpR && c.crew > 0 && (!w.seen || !drivable[tileOf(p.x, p.y)] || d < 70) &&
        !cops(world).some(k => k.carId === c.id && k.mode === "chase" && k.target === p.id && (w.t < 8 || dist(k, p) < d))) {
      const k = spawnCop(world, c, p, "chase");
      if (k) shout(world, k, pick(world, SHOUT_RUN));
    }
    return true;
  }
  if (c.mode === "return") {
    // vuelve a la calzada más cercana que sea un carril, y sigue patrullando por él
    if (!c.path) { c.path = bfs(tileOf(c.x, c.y), k => laneAt[k] >= 0, drivable) || []; }
    if (drive(c, 90, dt)) {
      const li = laneAt[tileOf(c.x, c.y)];
      if (li >= 0) {
        const L = LANES[li];
        c.lane = li; c.axis = L.axis; c.dir = L.dir;
        if (L.axis === "h") c.y = L.c; else c.x = L.c;
      }
      c.mode = undefined; c.offLane = false; c.path = null; c.crew = 2; c.v = 0; c.target = undefined;
    }
    return true;
  }
  return false;
}

/* ---------- Empezar un registro o una persecución ---------- */
const crewOf = c => (c.crew == null ? (c.crew = 2) : c.crew);

// La patrulla te ve caliente: se para y baja un agente a registrarte
export function policeStop(world, p, car) {
  if (p.wanted || !car || car.hidden > 0) return;
  if (p.fichado > 0) { startChase(world, p, car, "darse a la fuga"); return; }
  crewOf(car);
  if (car.mode === "chase" || car.mode === "return") return;
  const cop = spawnCop(world, car, p, "stop");
  if (!cop) return;
  car.mode = "parked"; car.v = 0;
  p.cacheoCd = 25;
  p.wanted = { kind: "stop", crime: null, t: 0, lost: 0, lx: p.x, ly: p.y, ax: p.x, ay: p.y, seen: true, inside: isInside(p), sawEnter: false, car: car.id };
  shout(world, cop, pick(world, SHOUT_STOP));
}

// Te han pillado haciendo algo: ¡a correr! (car puede ser un coche o un agente a pie)
export function startChase(world, p, by, crime = "un delito") {
  const w = p.wanted;
  if (w && w.kind === "chase") { w.lost = 0; w.seen = true; w.lx = p.x; w.ly = p.y; return; }
  const car = by && by.kind === "cop" ? carById(world, by.carId) : by;
  p.heat = 100;
  p.manta = null;
  p.wanted = { kind: "chase", crime, t: 0, lost: 0, lx: p.x, ly: p.y, seen: true, inside: isInside(p), sawEnter: true,
    car: car ? car.id : null, backup: false };
  // los agentes que ya estaban fuera (p. ej. viniendo a registrarte) pasan a correr
  let any = false;
  for (const k of cops(world)) if (k.target === p.id && k.mode !== "back" && k.mode !== "boarding") { k.mode = "chase"; any = true; shout(world, k, pick(world, SHOUT_CHASE)); }
  if (car) {
    crewOf(car);
    car.mode = "chase"; car.target = p.id; car.path = null; car.pathT = 0; car.hold = 0;
    if (!any && dist(car, p) < CHASE.jumpR + 40) { const k = spawnCop(world, car, p, "chase"); if (k) shout(world, k, pick(world, SHOUT_CHASE)); any = true; }
    if (!any) shout(world, car, pick(world, SHOUT_CHASE));
  }
  world.events.push({ type: "sound", name: "sirena", x: (car || p).x, y: (car || p).y, area: STREET });
}

// Alguien ha llamado a la Local (un hurto o un piso que sale mal): la patrulla más cercana
// viene al sitio. Si sigues ahí dentro, te esperan en la puerta; si sales, te ven.
export function alertPolice(world, p, crime, chance = 0.75) {
  if (p.wanted && p.wanted.kind === "chase") return;
  if (random(world) > chance) return;
  const at = streetPos(p);
  let best = null, bd = Infinity;
  for (const c of world.cars) {
    if (!c.police || c.hidden > 0 || c.mode) continue;
    const d = dist(c, at);
    if (d < bd && d < 45 * T) { bd = d; best = c; }
  }
  if (!best) return;
  crewOf(best);
  p.heat = Math.max(p.heat, 80);
  p.wanted = { kind: "chase", crime, t: 0, lost: 0, lx: at.x, ly: at.y, seen: false, inside: isInside(p), sawEnter: true,
    car: best.id, backup: true, alert: true };
  best.mode = "chase"; best.target = p.id; best.path = null; best.pathT = 0; best.hold = 0;
  world.events.push({ type: "sound", name: "sirena", x: best.x, y: best.y, area: STREET });
  addFloat(world, p, -46, "¡Han llamado a la Local!", "#4d8dff");
}

/* ---------- Final ---------- */
function release(world, p) {
  for (const k of cops(world)) if (k.target === p.id) { k.mode = "back"; k.path = null; }
  for (const c of world.cars) if (c.police && c.target === p.id && c.mode) { c.mode = "parked"; c.path = null; }
  p.wanted = null;
}

// Te han cogido
function arrest(world, p, by) {
  const w = p.wanted;
  const extra = w.t > 4 ? CHASE.fineRun : 0;
  const sev = invSeverity(p.inv);
  const { lost, had, paid } = confiscate(world, p, CHASE.fineBase + extra);
  p.rep = Math.max(0, p.rep - 3);
  p.heat = 40; p.cacheoCd = 30; p.fichado = 0;
  p.arrests = (p.arrests || 0) + 1;
  if (p.move) { p.move.dx = 0; p.move.dy = 0; }
  if (by) shout(world, by, "¡Al suelo! ¡Las manos donde las vea!");
  addFloat(world, p, -26, "¡Detenido!", "#ff6b6b");
  world.events.push({ type: "chaseEnd", id: p.id, how: "caught", x: p.x, y: p.y, area: STREET });
  const crime = w.crime || "un delito";
  release(world, p);
  // el agente que te ha cogido se queda a tu lado mientras te esposan. Si te ha cerrado el
  // paso el coche, el agente a pie más cercano viene a esposarte (antes se volvía al coche
  // y desaparecía delante de tus narices)
  let guard = by && by.kind === "cop" ? by : null;
  if (!guard) {
    let bd = 260;
    for (const k of cops(world)) if (k.mode === "back" && k.target === p.id && dist(k, p) < bd) { bd = dist(k, p); guard = k; }
  }
  if (guard) { guard.mode = "hold"; guard.target = p.id; guard.path = null; guard.delay = 0; }
  // Escena de la detención (unos segundos, con música) y luego al calabozo (sim/jail.js)
  startArrest(world, p, { crime, sev, ran: !!extra, lost: had ? lost : "", paid,
    text: `Te reducen contra el capó del zeta. Detenido por ${crime}${extra ? " y resistencia a la autoridad" : ""}. ` +
      (had ? `Te requisan ${lost}` : "No llevabas nada encima") + ` y te cae una multa de ${paid} € (−3 reputación).` });
}

// Les has dado esquinazo
function escape(world, p) {
  const w = p.wanted;
  const fame = w.t >= 8;
  if (fame) p.rep += 1;
  p.fichado = CHASE.fichadoT;
  pinchar(world, p);   // y ya que estamos, te pinchan el móvil (sim/movil.js): mejor un prepago para los tratos
  pushNews(world, `La Policía Local pierde a un sospechoso a la carrera en ${playerZone(p).name}`);
  p.heat = Math.max(p.heat, 70);
  p.escapes = (p.escapes || 0) + 1;
  for (const k of cops(world)) if (k.target === p.id) { shout(world, k, pick(world, SHOUT_LOST)); break; }
  addFloat(world, p, -26, "¡Les has dado esquinazo!", "#7fe08a");
  if (fame) addFloat(world, p, -46, "+1 reputación", "#7fe08a");
  world.events.push({ type: "chaseEnd", id: p.id, how: "escape", x: p.x, y: p.y, area: p.area || STREET });
  release(world, p);
  p.notices.push({ speaker: NARRATOR, text: "Te has librado de la Local" + (fame ? " y en el barrio ya se comenta (+1 reputación)" : "") +
    `. Pero te tienen fichado: durante un rato, si otra patrulla te ve, irá directa a por ti. Mejor no dejarse ver.` });
}

/* ---------- Tirar el género (tecla G) ---------- */
export function ditchGoods(world, p) {
  if (!p.wanted || invTotal(p) <= 0) { if (p.wanted) addFloat(world, p, -24, "No llevas nada", "#ddd"); return; }
  p.inv = emptyInv(); p.cut = 0;
  addFloat(world, p, -26, "Tiras el género", "#ffb347");
  world.events.push({ type: "sound", name: "caida", x: p.x, y: p.y, area: p.area || STREET });
  const w = p.wanted;
  // Tirarlo delante del agente que viene a registrarte canta mucho
  if (w.kind === "stop") {
    const k = cops(world).find(k => k.target === p.id && dist(k, p) < 140);
    if (k && !isInside(p)) startChase(world, p, k, "intentar deshacerse de pruebas");
  }
}

/* ---------- Avance ---------- */
function seenBy(world, p) {
  if (isInside(p)) return null;
  const R = sightR(world, p);
  for (const k of cops(world)) if (k.target === p.id && k.mode === "chase" && dist(k, p) <= R) return k;
  for (const c of world.cars) if (c.police && c.mode === "chase" && c.target === p.id && dist(c, p) <= R) return c;
  // una patrulla cualquiera que pasa por ahí y te ve corriendo: se une
  const r = visR(world, p);
  for (const c of world.cars) {
    if (!c.police || c.hidden > 0 || c.mode || !inCone(c, p, r)) continue;
    crewOf(c);
    c.mode = "chase"; c.target = p.id; c.path = null; c.pathT = 0; c.hold = 0;
    return c;
  }
  return null;
}

function tickWanted(world, p, dt) {
  const w = p.wanted;
  w.t += dt;
  const inside = isInside(p);
  const near = (r) => cops(world).some(k => k.target === p.id && dist(k, p) < r) ||
    world.cars.some(c => c.police && c.target === p.id && c.mode === "chase" && dist(c, p) < r);

  if (w.kind === "stop") {
    // se ha metido en un local o se aleja: está huyendo
    const moved = Math.hypot(p.x - w.ax, p.y - w.ay);
    if ((inside && !w.inside) || moved > CHASE.stopRun) {
      const k = cops(world).find(k => k.target === p.id);
      startChase(world, p, k || carById(world, w.car), "desobediencia a la autoridad");
      if (inside) p.wanted.sawEnter = true;
      return;
    }
    if (w.t > 25) release(world, p);   // por si acaso (el agente no llega)
    return;
  }

  // Al entrar en un local: ¿te han visto meterte?
  if (inside && !w.inside) { w.sawEnter = near(CHASE.sawEnterR); w.lx = p.x; w.ly = p.y; }
  if (!inside && w.inside) w.lost = Math.min(w.lost, CHASE.loseT * 0.5);
  w.inside = inside;

  const by = seenBy(world, p);
  w.seen = !!by;
  if (by) { w.lost = 0; w.lx = p.x; w.ly = p.y; }
  else {
    const k = (inside ? (w.sawEnter ? CHASE.insideSeen : CHASE.insideFast) : 1) * (w.alert && w.t < 12 ? 0.6 : 1);
    w.lost += dt * k;
    if (w.lost >= CHASE.loseT) { escape(world, p); return; }
  }

  // ¿Te cogen? (el primer segundo no: es lo que tardas en reaccionar y salir por patas)
  if (!inside && w.t > 1) {
    const downed = p.act && p.act.type === "down" && p.act.until > world.time;
    for (const k of cops(world)) {
      if (k.target !== p.id || k.mode !== "chase") continue;
      if (!(k.delay > 0) && dist(k, p) <= CHASE.catchR + (downed ? 14 : 0)) { arrest(world, p, k); return; }
    }
    if (drivable[tileOf(p.x, p.y)]) for (const c of world.cars) {
      if (c.police && c.mode === "chase" && c.target === p.id && dist(c, p) <= CHASE.carCatchR) { arrest(world, p, c); return; }
    }
  }

  // Refuerzos por radio: el zeta libre más cercano se une
  if (!w.backup && w.t > CHASE.backupT) {
    w.backup = true;
    let best = null, bd = Infinity;
    for (const c of world.cars) {
      if (!c.police || c.hidden > 0 || c.mode) continue;
      const d = dist(c, p);
      if (d < bd && d < 40 * T) { bd = d; best = c; }
    }
    if (best) {
      crewOf(best);
      best.mode = "chase"; best.target = p.id; best.path = null; best.pathT = 0; best.hold = 0;
      shout(world, best, "¡Central, vamos para allá!");
    }
  }
}

// Punto de la puerta del coche por el lado en el que está el agente
const BOARD_T = 0.45;
function doorOf(car, k) {
  if (car.axis === "h") return { x: car.x, y: car.y + Math.sign((k.y - car.y) || 1) * 15 };
  return { x: car.x + Math.sign((k.x - car.x) || 1) * 15, y: car.y };
}

function tickCop(world, k, dt) {
  const p = world.players[k.target];
  const car = carById(world, k.carId);
  k.shoutT -= dt;
  if (!car) { k.dead = true; return; }
  if (k.mode === "hold") {               // custodiando al detenido durante la escena de la detención
    if (p && p.arrest && p.status === "playing") { k.fx = p.x - k.x; k.fy = p.y - k.y; if (dist(k, p) > 18) moveCop(world, k, p.x, p.y, CHASE.walk, dt); return; }
    k.mode = "back"; k.path = null;
  }
  if (!p || p.status !== "playing" || (k.mode !== "back" && k.mode !== "boarding" && !p.wanted)) { k.mode = "back"; }

  if (k.mode === "back") {
    // Vuelve a la puerta del coche (no al centro: si no, se "esfumaba" al lado del zeta)
    const door = doorOf(car, k);
    if (moveCop(world, k, door.x, door.y, CHASE.back, dt) || dist(k, door) < 6) { k.mode = "boarding"; k.boardT = BOARD_T; k.path = null; }
    return;
  }
  if (k.mode === "boarding") {           // se sube: entra despacio en el coche (la carrocería lo tapa) y entonces sí se va
    k.boardT -= dt;
    const dx = car.x - k.x, dy = car.y - k.y, d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, 40 * dt);
    k.x += dx / d * step; k.y += dy / d * step; k.fx = dx / d; k.fy = dy / d;
    if (k.boardT <= 0) { k.dead = true; car.crew = (car.crew || 0) + 1; }
    return;
  }
  if (k.delay > 0) { k.delay -= dt; k.fx = p.x - k.x; k.fy = p.y - k.y; return; }
  const w = p.wanted;
  if (k.mode === "stop") {
    if (dist(k, p) <= CHASE.catchR + 6) {
      k.fx = p.x - k.x; k.fy = p.y - k.y;
      world.events.push({ type: "chaseEnd", id: p.id, how: "cacheo", x: p.x, y: p.y, area: STREET });
      p.wanted = null;
      doCacheo(world, p, car);
      k.mode = "back"; k.path = null;
      car.mode = "parked";
      return;
    }
    moveCop(world, k, p.x, p.y, CHASE.walk, dt);
    return;
  }
  // chase: corre a por ti si te ve; si no, a donde te vio por última vez (y espera en la puerta)
  const gx = w.seen ? p.x : w.lx, gy = w.seen ? p.y : w.ly;
  moveCop(world, k, gx, gy, w.seen ? CHASE.run : CHASE.run * 0.8, dt);
  if (w.seen && k.shoutT <= 0 && dist(k, p) < 200) { shout(world, k, pick(world, SHOUT_RUN)); k.shoutT = rand(world, 3.5, 6); }
}

export function tickPolice(world, dt) {
  const list = cops(world);
  for (const id in world.players) {
    const p = world.players[id];
    if (p.fichado > 0) p.fichado = Math.max(0, p.fichado - dt);
    if (!p.wanted) continue;
    if (p.status !== "playing") { release(world, p); continue; }
    tickWanted(world, p, dt);
  }
  for (const k of list) tickCop(world, k, dt);
  if (list.some(k => k.dead)) world.cops = list.filter(k => !k.dead);
}
