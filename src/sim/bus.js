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
import { movilRobado, tieneApps } from "./movil.js";
import { addFloat } from "./world.js";
import { rand, random, randInt, pick } from "./random.js";
import { BUS as B, REVISOR } from "../data/transporte.js";
import { DAY_LENGTH } from "../data/economy.js";
import { hourOf, checkGoal } from "./player.js";
import { theftChance, riskLabel } from "./police.js";
import { addLoot } from "./street.js";

const EMT = { name: "Parada de la EMT", color: "#d94a3a" };
const along = c => (c.axis === "h" ? c.x : c.y);
const fmt = v => v.toFixed(2).replace(".", ",") + " €";

/* ---------- Horarios, bonos y abonos (fase 13, data/transporte.js) ---------- */
const inRange = (h, [a, b]) => (a < b ? h >= a && h < b : h >= a || h < b);
export const isPunta = world => B.punta.some(r => inRange(hourOf(world), r));
export const isNocturno = world => inRange(hourOf(world), B.nocturno);
const freqOf = world => (isNocturno(world) ? B.freq.noche : isPunta(world) ? B.freq.punta : B.freq.normal);
// Minutos (del juego) hasta el próximo bus de esa línea en esa parada: sale del reloj, igual para todos
export function nextBusMin(world, s) {
  const f = freqOf(world);
  const min = Math.floor(hourOf(world) * 60) + s.line * 3 + (s.idx % 5);
  return Math.max(1, f - (min % f));
}
const minToSec = m => (m * DAY_LENGTH) / 1440;
const dayOf = world => Math.floor(world.time / DAY_LENGTH);
const transit = p => (p.transit ||= { bono: 0, abono: 0 });
const abonoOk = (world, p) => transit(p).abono > dayOf(world);
const lineName = (world, n) => (isNocturno(world) ? `N${n}` : String(n));

/* ---------- Hablar con la parada ---------- */
export function talkBusStop(world, p, s) {
  const speaker = { name: `${s.name} · ${s.streetShort}`, color: s.lineColor };
  if (p.wanted) return openDialog(p, speaker, "¿Esperar al bus con la Local detrás? Corre, que el 2 no pasa hasta dentro de un rato.");
  if (p.bus) {
    const to = BUS_STOPS[p.bus.to];
    return openDialog(p, speaker, `Ya estás esperando el bus para ${to.districtName}. Quédate cerca de la marquesina, que ahora viene.`,
      [opt("Vale, espero", "none"), opt("Mejor me voy andando", "busCancel")]);
  }
  const options = HUBS.filter(h => h.stop !== s.idx && h.district !== s.district).map(h => opt(h.name, "busGo", { from: s.idx, to: h.stop }));
  options.push(opt("Nada, solo miraba el horario", "none"));
  const t = transit(p), m = nextBusMin(world, s);
  const tengo = abonoOk(world, p) ? ` Tu abono vale ${t.abono - dayOf(world)} días más.` : t.bono > 0 ? ` Te quedan ${t.bono} viajes en el bono.` : "";
  const noche = isNocturno(world) ? ` De noche pasa el búho, el N${s.line}: menos frecuencia, más fauna.` : isPunta(world) ? " Hora punta: va lleno hasta la bandera. Ojo con la cartera." : "";
  const panel = `Marquesina de la línea ${lineName(world, s.line)}, ${s.streetShort}. En la pantallita: «Próximo bus: ${m} min».${noche} ` +
    `Billete: ${fmt(FARE)}; bono de ${B.bono.viajes} viajes: ${fmt(B.bono.price)}; abono de ${B.abono.dias} días: ${fmt(B.abono.price)}.${tengo} ¿A dónde vas?`;
  openDialog(p, speaker, panel, options);
}

/* ---------- Pedir el bus ---------- */
function busGo(world, p, { from, to }) {
  const s = BUS_STOPS[from], dest = BUS_STOPS[to];
  if (!s || !dest || p.bus) return;
  if (abonoOk(world, p)) return busWait(world, p, { from, to, pay: "abono" });
  const t = transit(p), o = [];
  if (p.money >= FARE) o.push(opt(`Billete sencillo (${fmt(FARE)})`, "busWait", { from, to, pay: "billete" }));
  if (t.bono > 0) o.push(opt(`Picar el bono (te quedan ${t.bono})`, "busWait", { from, to, pay: "bono" }));
  else if (p.money >= B.bono.price) o.push(opt(`Comprar un bono de ${B.bono.viajes} viajes (${fmt(B.bono.price)})`, "busWait", { from, to, pay: "comprarBono" }));
  if (p.money >= B.abono.price) o.push(opt(`Abono de ${B.abono.dias} días (${fmt(B.abono.price)})`, "busWait", { from, to, pay: "comprarAbono" }));
  o.push(opt("Colarte por la puerta de atrás", "busWait", { from, to, pay: "colarse" }));
  o.push(opt("Nada, voy andando", "none"));
  openDialog(p, { name: `Parada de la línea ${lineName(world, s.line)}`, color: s.lineColor }, `Para ${dest.districtName}. ¿Cómo pagas?`, o);
}

function busWait(world, p, { from, to, pay }) {
  const s = BUS_STOPS[from], dest = BUS_STOPS[to];
  if (!s || !dest || p.bus || (p.area || "street") !== "street" || dist(p, s) > LEAVE_R) return;
  const t = transit(p);
  if (pay === "comprarBono") {
    if (p.money < B.bono.price) return;
    p.money -= B.bono.price; t.bono += B.bono.viajes; pay = "bono";
    addFloat(world, p, -40, `Bono de ${B.bono.viajes} viajes: −${fmt(B.bono.price)}`, "#ffe08a");
  } else if (pay === "comprarAbono") {
    if (p.money < B.abono.price) return;
    p.money -= B.abono.price; t.abono = dayOf(world) + B.abono.dias; pay = "abono";
    addFloat(world, p, -40, `Abono: −${fmt(B.abono.price)}`, "#ffe08a");
  } else if (pay === "abono" && !abonoOk(world, p)) pay = "billete";
  else if (pay === "bono" && !(t.bono > 0)) pay = "billete";
  else if (pay !== "billete" && pay !== "colarse" && pay !== "abono" && pay !== "bono") return;
  if (pay === "billete" && p.money < FARE) return openDialog(p, EMT, `No llevas ni ${fmt(FARE)} para el billete. Toca patear, campeón.`);
  const m = nextBusMin(world, s);
  const delay = Math.max(0, minToSec(m) - 6);          // el bus tarda unos 6 s en llegar desde atrás
  p.bus = { from, to, phase: "espera", t: 0, car: null, pay, delay };
  addFloat(world, p, -26, `Esperando el ${lineName(world, s.line)}... (${m} min)`, s.lineColor);
}

function busCancel(world, p) {
  const car = p.bus && world.cars.find(c => c.id === p.bus.car);
  if (car) { car.ride = null; car.temp = true; }
  p.bus = null;
  addFloat(world, p, -24, "Pues andando", "#ddd");
}

/* ---------- Dentro del bus: asiento, carteristas y revisor ---------- */
function insideDialog(world, p) {
  const punta = isPunta(world);
  const o = [opt("Sentarte junto a la ventanilla", "busSeat", { seat: "sentado" }), opt("Ir de pie agarrado a la barra", "busSeat", { seat: "pie" })];
  if (!isNocturno(world)) o.push(opt("Cederle el sitio a la iaia que acaba de subir", "busSeat", { seat: "ceder" }));
  if (punta) o.push(opt(`Trabajarte los bolsillos (${riskLabel(theftChance(world, p, B.robo.base, null))})`, "busRobar"));
  const s = BUS_STOPS[p.bus.from];
  openDialog(p, { name: `Dentro del ${lineName(world, s.line)}`, color: s.lineColor },
    punta ? "Hora punta: el bus va hasta arriba. Huele a colonia, a sudor y a bocadillo de tortilla. ¿Qué haces?" :
    isNocturno(world) ? "El búho va medio vacío: tres de fiesta, una enfermera que sale de turno y un señor dormido. ¿Qué haces?" :
    "El bus arranca con un acelerón. Hay algún sitio libre. ¿Qué haces?", o);
}
function busSeat(world, p, { seat }) {
  if (!p.bus || p.bus.phase !== "dentro" || !["sentado", "pie", "ceder"].includes(seat)) return;
  p.bus.seat = seat;
  if (seat === "ceder") {
    const d = dayOf(world);
    if (p.cedeDay !== d) { p.cedeDay = d; p.rep += 1; addFloat(world, p, -30, "+1 respeto: «¡Qué joven más educado!»", "#7fe08a"); }
    else addFloat(world, p, -30, "«Gracias, guapo»", "#ddd");
    p.bus.seat = "pie";
  }
}
function busRobar(world, p) {
  const b = p.bus;
  if (!b || b.phase !== "dentro" || b.robado || !isPunta(world)) return;
  b.robado = true; b.seat = "pie";
  if (random(world) < theftChance(world, p, B.robo.base, null)) {
    let got;
    if (random(world) < 0.55) { const c = randInt(world, B.robo.cash[0], B.robo.cash[1]); p.money += c; checkGoal(p); got = `Cartera: +${c} €`; }
    else got = addLoot(p, "movil", 1);
    p.heat = Math.min(100, p.heat + 10);
    addFloat(world, p, -30, got, "#7fe08a");
    b.log = (b.log || "") + " En el apretón, una cartera ha cambiado de dueño. Nadie se ha dado cuenta.";
  } else {
    p.rep = Math.max(0, p.rep - 2); p.heat = Math.min(100, p.heat + 35);
    b.echado = true;
    b.log = (b.log || "") + " Una señora te agarra la muñeca: \"¡CARTERISTA!\". El conductor frena en seco y te bajan a empujones (−2 respeto).";
  }
}
// Revisor: si te has colado, multa (o hacerte el sueco, o bajarte en la siguiente)
function revisorDialog(world, p) {
  const o = [];
  if (p.money >= B.multa) o.push(opt(`Pagar la multa (${fmt(B.multa)})`, "busMulta", { how: "pagar" }));
  o.push(opt("Hacerte el sueco: «¿Billete? ¿Qué billete?»", "busMulta", { how: "sueco" }));
  o.push(opt("Bajarte corriendo en la siguiente parada", "busMulta", { how: "bajar" }));
  p.bus.revisor = true;
  openDialog(p, REVISOR, "\"Billetes, por favor.\" Un señor con chaleco y una maquinita se planta delante de ti. Tú no tienes billete.", o);
}
function busMulta(world, p, { how }) {
  const b = p.bus;
  if (!b || b.phase !== "dentro" || !b.revisor) return;
  b.revisor = false;
  if (how === "pagar" && p.money >= B.multa) { p.money -= B.multa; b.log = (b.log || "") + ` El revisor te clava ${fmt(B.multa)} de multa por colarte. Más caro que el abono, campeón.`; return; }
  if (how === "sueco" && random(world) < B.sueco) { b.log = (b.log || "") + " Te haces el sueco con un acento rarísimo y el revisor, cansado, pasa de ti. Cuela."; return; }
  if (how === "sueco") {
    const paid = Math.min(p.money, B.multa * 1.5); p.money -= paid;
    b.log = (b.log || "") + ` "¿Sueco? Yo soy de Alfafar, y tú también." Multa de ${fmt(paid)} y te bajan en la siguiente.`;
  } else b.log = (b.log || "") + " Te bajas de un salto en la siguiente parada antes de que el revisor llegue a ti.";
  b.echado = true;
}

export const BUS_OPTIONS = { busGo, busWait, busCancel, busSeat, busRobar, busMulta };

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
  const pay = p.bus.pay || "billete", t = transit(p);
  if (pay === "billete" && p.money < FARE) { addFloat(world, p, -26, "Sin billete no subes", "#ffb3a0"); return; }
  if (pay === "billete") { p.money -= FARE; addFloat(world, c, -44, `Billete: −${fmt(FARE)}`, "#ffe08a"); }
  else if (pay === "bono" && t.bono > 0) { t.bono--; addFloat(world, c, -44, `Bono picado (quedan ${t.bono})`, "#ffe08a"); }
  else if (pay === "abono") addFloat(world, c, -44, "Abono: pii", "#ffe08a");
  else { p.bus.pay = "colarse"; addFloat(world, c, -44, "Te cuelas por la puerta de atrás...", "#ffb3a0"); }
  p.bus.phase = "dentro"; p.bus.t = 0; p.bus.seat = "pie";
  p.off = true;
  p.x = c.x; p.y = c.y;
  c.dwell = Math.min(c.dwell, 1.2);                 // cierra puertas y arranca
  insideDialog(world, p);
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
      if (b.delay > 0) { b.delay -= dt; b.t = 0; continue; }      // aún no viene (ver el panel de la marquesina)
      // si el bus se ha quedado atascado, llega otro
      if (!car || b.t > WAIT_MAX) {
        if (car) car.ride = null;
        const nc = spawnBus(world, s, { ride: p.id });
        if (!nc) { p.bus = null; continue; }
        b.car = nc.id; b.t = 0;
      }
      continue;
    }
    // dentro: vas donde va el bus y, al rato, fundido y bajas en tu parada
    if (car) { p.x = car.x; p.y = car.y; }
    if (p.dialog) { b.t -= dt; continue; }               // eligiendo asiento o hablando con el revisor
    if (b.echado) { arrive(world, p, car, true); continue; }
    if (b.t >= RIDE_TIME * 0.45 && !b.ev) rideEvents(world, p, b);
    if (b.t >= RIDE_TIME || !car) arrive(world, p, car);
  }
  // los buses de paso se quitan al salir del mapa
  world.cars = world.cars.filter(c => !c.temp || c.ride || (c.x > -60 && c.y > -60 && c.x < W + 60 && c.y < H + 60));
}

// A mitad de viaje: el revisor (si te has colado) y los carteristas (en hora punta)
function rideEvents(world, p, b) {
  b.ev = true;
  if (isPunta(world) && !b.robado && random(world) < (b.seat === "sentado" ? B.carterista.sentado : B.carterista.pie)) {
    if (tieneApps(p) && random(world) < 0.25) {   // el tuyo, que asoma por el bolsillo de atrás (sim/movil.js)
      movilRobado(world, p, "En el apretón del bus alguien se ha arrimado más de la cuenta.");
    } else if (p.money > 2 && random(world) < 0.7) {
      const c = Math.min(p.money, randInt(world, 5, 25)); p.money -= c;
      b.log = (b.log || "") + ` Al bajar te tocas el bolsillo: te han birlado ${c} € en el apretón. En hora punta, la cartera en el bolsillo de delante.`;
    } else if (p.inv && p.inv.movil > 0) {
      p.inv.movil--;
      b.log = (b.log || "") + " Al bajar notas el bolsillo ligero: te han birlado un móvil. El que roba a un ladrón...";
    }
  }
  if (random(world) < (isNocturno(world) ? B.revisor.noche : B.revisor.dia)) {
    if (b.pay === "colarse") return revisorDialog(world, p);
    b.log = (b.log || "") + " Sube el revisor, mira tu billete con cara de pocos amigos y sigue. Todo en orden.";
  }
}

function arrive(world, p, car, echado = false) {
  let to = BUS_STOPS[p.bus.to];
  // Si te echan (carterista pillado o te bajas huyendo del revisor): a la parada más cercana
  if (echado && car) {
    let bd = Infinity;
    for (const s of BUS_STOPS) { const d = (s.x - car.x) ** 2 + (s.y - car.y) ** 2; if (d < bd) { bd = d; to = s; } }
  }
  const log = p.bus.log || "";

  if (car) { car.ride = null; car.temp = true; }
  const bus = spawnBus(world, to, { parked: true });     // el bus ya en tu parada, con las puertas abiertas
  if (bus) { bus.line = to.line; }
  p.x = to.waitX; p.y = to.waitY;
  p.fx = to.axis === "v" ? -to.side : 0; p.fy = to.axis === "h" ? -to.side : 0;   // mirando a la calzada
  p.off = false;
  p.bus = null;
  if (car) world.cars = world.cars.filter(c => c !== car);
  openDialog(p, { name: `Línea ${lineName(world, to.line)} · ${to.districtName}`, color: to.lineColor },
    echado ? `${log.trim()} Acabas en ${to.streetShort}, en ${to.districtName}.` : `${pick(world, RIDE_LINES)}${log} Te bajas en ${to.streetShort}, en ${to.districtName}.`);
  p.dialog.fx = "bus";            // render/fundido.js: fundido con el rótulo del viaje
  p.dialog.line = lineName(world, to.line); p.dialog.dest = to.districtName; p.dialog.lineColor = to.lineColor;
  addFloat(world, p, -28, `¡${to.districtName}!`, to.lineColor);
}

// Por si una partida se guardó a medio viaje: se baja en su destino
export function fixBusOnLoad(world) {
  for (const p of Object.values(world.players)) {
    if (p.bus && p.bus.phase === "dentro") { p.bus.t = RIDE_TIME; }
    if (!p.bus) p.off = false;
  }
}
