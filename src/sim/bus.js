/* =====================================================================
   AUTOBUSES: las paradas funcionan.
   - Los buses de línea paran en todas las marquesinas de su carril: frenan,
     abren las puertas un rato (a veces se sube alguien de la parada) y siguen.
   - En una parada (E) eliges a qué barrio vas. Llega un bus por tu carril,
     para, abre puertas y, si estás cerca, subes (se cobra el billete). Ves
     un trozo del viaje desde dentro y, con un fundido, bajas en la parada
     principal de ese barrio, con el bus abriendo puertas.
   Estado del jugador (serializable):
     p.bus = { from, to, phase: "espera" | "dentro", t, car }   viaje en curso
     p.off = true mientras va dentro (no se dibuja ni le ve la Local)
   Coches: c.dwell (s con las puertas abiertas), c.doors (0/1), c.ride (id
   del jugador al que viene a buscar), c.temp (se quita al salir del mapa).
   ===================================================================== */
import { T, W, H } from "../config.js";
import { LANES } from "../data/map.js";
import { BUS_STOPS, HUBS, STOPS_BY_LANE, FARE, RIDE_TIME, WAIT_MAX, BOARD_R, LEAVE_R, DWELL, RIDE_LINES } from "../data/bus.js";
import { dist } from "../util.js";
import { openDialog, opt } from "./dialog.js";
import { addFloat } from "./world.js";
import { rand, random, pick } from "./random.js";

const EMT = { name: "Parada de la EMT", color: "#d94a3a" };
const along = c => (c.axis === "h" ? c.x : c.y);
const fmt = v => v.toFixed(2).replace(".", ",") + " €";

/* ---------- Hablar con la parada ---------- */
export function talkBusStop(world, p, s) {
  const speaker = { name: `${s.name} · ${s.streetShort}`, color: s.lineColor };
  if (p.wanted) return openDialog(p, speaker, "¿Esperar al bus con la Local detrás? Corre, que el 2 no pasa hasta dentro de un rato.");
  if (p.bus) {
    const to = BUS_STOPS[p.bus.to];
    return openDialog(p, speaker, `Ya estás esperando el bus para ${to.districtName}. Quédate cerca de la marquesina, que ahora viene.`,
      [opt("Vale, espero", "none"), opt("Mejor me voy andando", "busCancel")]);
  }
  const options = HUBS.filter(h => h.stop !== s.idx).map(h => {
    const here = h.district === s.district;
    return opt(`${h.name}${here ? " (otra parada)" : ""}`, "busGo", { from: s.idx, to: h.stop });
  });
  options.push(opt("Nada, solo miraba el horario", "none"));
  const panel = `Marquesina de la línea ${s.line}, ${s.streetShort}. En la pantallita: «Próximo bus: 1 min». ` +
    `Billete sencillo: ${fmt(FARE)}, se paga al subir. ¿A dónde vas?`;
  openDialog(p, speaker, panel, options);
}

/* ---------- Pedir el bus ---------- */
function busGo(world, p, { from, to }) {
  const s = BUS_STOPS[from], dest = BUS_STOPS[to];
  if (!s || !dest || p.bus) return;
  if (p.money < FARE) return openDialog(p, EMT, `No llevas ni ${fmt(FARE)} para el billete. Toca patear, campeón.`);
  const car = spawnBus(world, s, { ride: p.id });
  if (!car) return openDialog(p, EMT, "Hoy esta línea va fatal. Mejor andando.");
  p.bus = { from, to, phase: "espera", t: 0, car: car.id };
  addFloat(world, p, -26, `Esperando el ${s.line}...`, s.lineColor);
}

function busCancel(world, p) {
  const car = p.bus && world.cars.find(c => c.id === p.bus.car);
  if (car) { car.ride = null; car.temp = true; }
  p.bus = null;
  addFloat(world, p, -24, "Pues andando", "#ddd");
}

export const BUS_OPTIONS = { busGo, busCancel };

/* ---------- Buses ---------- */
let seq = 0;
// Un bus nuevo en el carril de la parada: viene de atrás (o ya parado en ella, si "parked")
function spawnBus(world, s, { ride = null, parked = false } = {}) {
  const L = LANES[s.lane];
  if (!L) return null;
  const len = L.axis === "h" ? W : H;
  const pos = parked ? s.along : Math.max(-40, Math.min(len + 40, s.along - L.dir * 15 * T));
  const c = {
    id: `bus-${Date.now() % 1e6}-${seq++}`, lane: s.lane, axis: L.axis, dir: L.dir, model: "bus", line: s.line,
    x: L.axis === "h" ? pos : L.c, y: L.axis === "h" ? L.c : pos,
    speed: 80, v: parked ? 0 : 80, color: "#c43b3b", stopT: 0, honkCd: 0, hidden: 0, hold: 0,
    temp: true, ride, target: s.idx, doors: 0, dwell: 0,
  };
  if (parked) { c.dwell = DWELL.bajada; c.doors = 1; c.lastStop = s.idx; c.target = null; }
  world.cars.push(c);
  return c;
}

// Próxima parada de un bus de línea en su carril (por delante y no la última en la que paró)
function nextStopOf(c) {
  if (c.ride) return BUS_STOPS[c.target];
  const list = STOPS_BY_LANE[c.lane];
  if (!list) return null;
  const a = along(c);
  let best = null, bd = Infinity;
  for (const s of list) {
    const d = (s.along - a) * c.dir;
    if (d > -2 && d < bd && s.idx !== c.lastStop) { bd = d; best = s; }
  }
  return best;
}

/* Lo llama updateCar (sim/update.js) para los buses. Devuelve true si ya se ha
   ocupado él del coche este fotograma (parado en la parada). maxV: tope de
   velocidad para ir frenando antes de la marquesina. */
export function busStep(world, c, dt) {
  if (c.dwell > 0) {
    c.v = 0; c.doors = 1;
    c.dwell -= dt;
    if (c.ride) boardIfNear(world, c);
    if (c.dwell <= 0) leaveStop(world, c);
    return { handled: true };
  }
  c.doors = 0;
  const s = nextStopOf(c);
  if (!s || (c.target == null && c.ride)) return { handled: false };
  const rem = (s.along - along(c)) * c.dir;
  if (rem > 8 * T) return { handled: false };
  if (rem <= 2) {                                   // en la marquesina: para y abre
    if (c.axis === "h") c.x = s.along; else c.y = s.along;
    c.v = 0; c.lastStop = s.idx;
    c.dwell = c.ride ? DWELL.ride : DWELL.normal;
    addFloat(world, c, -40, "Pssshh", "#cfe3ff");
    if (!c.ride) boardLocals(world, s);
    return { handled: true };
  }
  return { handled: false, maxV: Math.sqrt(2 * 180 * rem) + 6 };
}

// Al irse de la parada: el bus que venía a por ti se va sin ti si no has subido
function leaveStop(world, c) {
  c.doors = 0; c.dwell = 0;
  if (c.ride) {
    const p = world.players[c.ride];
    if (p && p.bus && p.bus.car === c.id && p.bus.phase === "espera") {
      addFloat(world, BUS_STOPS[p.bus.from], -30, "El bus se va sin ti...", "#ffb3a0");
      p.bus = null;
    }
    if (!p || !p.bus || p.bus.car !== c.id) c.ride = null;
  }
  c.target = null;
}

function boardIfNear(world, c) {
  const p = world.players[c.ride];
  if (!p || !p.bus || p.bus.car !== c.id || p.bus.phase !== "espera") return;
  const s = BUS_STOPS[p.bus.from];
  if (p.dialog || p.wanted || (p.area || "street") !== "street" || dist(p, s) > BOARD_R) return;
  if (p.money < FARE) { addFloat(world, p, -26, "Sin billete no subes", "#ffb3a0"); return; }
  p.money -= FARE;
  p.bus.phase = "dentro"; p.bus.t = 0;
  p.off = true;
  p.x = c.x; p.y = c.y;
  addFloat(world, c, -44, `Billete picado: −${fmt(FARE)}`, "#ffe08a");
  c.dwell = Math.min(c.dwell, 1.2);                 // cierra puertas y arranca
}

// Gente de la parada que se sube a este bus (vuelve a aparecer al rato)
function boardLocals(world, s) {
  for (const l of world.locals) {
    if (l.role !== "parada" || l.off || Math.abs(l.x - s.x) > 1.6 * T || Math.abs(l.y - s.y) > 1.6 * T) continue;
    if (random(world) < 0.45) { l.off = true; l.busBack = world.time + rand(world, 25, 60); }
  }
}

/* ---------- Cada fotograma ---------- */
export function tickBus(world, dt) {
  // los que se subieron a un bus vuelven a esperar al rato (otros vecinos, se entiende)
  for (const l of world.locals) if (l.busBack && world.time >= l.busBack) { l.off = false; l.busBack = null; }
  for (const p of Object.values(world.players)) {
    const b = p.bus;
    if (!b) continue;
    b.t += dt;
    const car = world.cars.find(c => c.id === b.car);
    if (b.phase === "espera") {
      const s = BUS_STOPS[b.from];
      if (p.status !== "playing" || p.wanted || (p.area || "street") !== "street" || dist(p, s) > LEAVE_R) {
        if (car) { car.ride = null; }
        p.bus = null;
        if (p.status === "playing") addFloat(world, p, -24, "Ya no esperas el bus", "#ddd");
        continue;
      }
      // si el bus se ha quedado atascado, llega otro
      if (!car || b.t > WAIT_MAX) {
        if (car) car.ride = null;
        const nc = spawnBus(world, s, { ride: p.id });
        b.car = nc.id; b.t = 0;
      }
      continue;
    }
    // dentro: vas donde va el bus y, al rato, fundido y bajas en tu parada
    if (car) { p.x = car.x; p.y = car.y; }
    if (b.t >= RIDE_TIME || !car) arrive(world, p, car);
  }
  // los buses de paso se quitan al salir del mapa
  world.cars = world.cars.filter(c => !c.temp || c.ride || (c.x > -60 && c.y > -60 && c.x < W + 60 && c.y < H + 60));
}

function arrive(world, p, car) {
  const to = BUS_STOPS[p.bus.to];
  if (car) { car.ride = null; car.temp = true; }
  const bus = spawnBus(world, to, { parked: true });     // el bus ya en tu parada, con las puertas abiertas
  if (bus) { bus.line = to.line; }
  p.x = to.waitX; p.y = to.waitY;
  p.fx = to.axis === "v" ? -to.side : 0; p.fy = to.axis === "h" ? -to.side : 0;   // mirando a la calzada
  p.off = false;
  p.bus = null;
  if (car) world.cars = world.cars.filter(c => c !== car);
  openDialog(p, { name: `Línea ${to.line} · ${to.districtName}`, color: to.lineColor },
    `${pick(world, RIDE_LINES)} Te bajas en ${to.streetShort}, en ${to.districtName}.`);
  p.dialog.fx = "bus";            // render/fundido.js: fundido con el rótulo del viaje
  p.dialog.line = to.line; p.dialog.dest = to.districtName; p.dialog.lineColor = to.lineColor;
  addFloat(world, p, -28, `¡${to.districtName}!`, to.lineColor);
}

// Por si una partida se guardó a medio viaje: se baja en su destino
export function fixBusOnLoad(world) {
  for (const p of Object.values(world.players)) {
    if (p.bus && p.bus.phase === "dentro") { p.bus.t = RIDE_TIME; }
    if (!p.bus) p.off = false;
  }
}
