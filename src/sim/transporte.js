/* =====================================================================
   MOVERSE POR VALÈNCIA (fase 13): dos ruedas, taxi, grúa, gasolineras,
   multas de tráfico, controles de alcoholemia, golpes y carreras.
   Datos: data/transporte.js. El autobús (bonos, colarse, revisor...) está
   en sim/bus.js.

   Lo tuyo va en el jugador (así se guarda también online):
     p.garaje  = [{ id, kind: "veh", vtype, owner, where, x, y, fx, fy,
                    color, dmg, fuel?, tuned, locked, parkedAt, onRoad }]
                 where: "calle" (aparcado), "montado" o "deposito" (grúa)
     p.veh     = id del vehículo en el que vas montado (o null)
     p.montado = { t, color, casco, tuned }   lo que ven los demás (render)
     p.candado, p.casco = true si los tienes
     p.valenbisi = día hasta el que vale tu abono de Valenbisi
     p.carrera = { i, t, rival, prize }       carrera de motos en marcha
   world.vehs: los aparcados de todos (se rehace cada fotograma; render).
   ===================================================================== */
import { T, PLAYER_SPEED, PH } from "../config.js";
import { GRID, ROAD, LANES, INTERSECTIONS } from "../data/map.js";
import { DAY_LENGTH } from "../data/economy.js";
import { HUBS, BUS_STOPS } from "../data/bus.js";
import { NARRATOR } from "../data/characters.js";
import {
  VEH, CANDADO, CASCO, TUNING, REPARAR, SIN_GAS, VALENBISI, GASOLINA, RECARGA_TALLER, TAXI, MULTAS,
  ALCOHOLEMIA, GRUA, ACCIDENTE, CARRERA, TPOINTS, CONTROLES, CIRCUITO, CHECK_R, TALLER_LINES, TAXI_LINES, POLI_TRAFICO,
} from "../data/transporte.js";
import { dist, box, overlap } from "../util.js";
import { openDialog, opt } from "./dialog.js";
import { addFloat } from "./world.js";
import { hourOf, nightNow } from "./player.js";
import { policeSees, copSees, theftChance, riskLabel, crimeCheck } from "./police.js";
import { alertPolice } from "./persecucion.js";
import { makeLocal } from "./areas.js";
import { lightAt } from "./semaforos.js";
import { random, rand, randInt, pick } from "./random.js";
import { movilCae } from "./movil.js";

const STREET = "street";
const fmt = v => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",").replace(",00", "") + " €";
export const dayOf = world => Math.floor(world.time / DAY_LENGTH);
export const garaje = p => (p.garaje ||= []);
export const riding = p => (p.veh ? garaje(p).find(v => v.id === p.veh) || null : null);
const tileAt = (x, y) => (GRID[Math.floor(y / T)] || [])[Math.floor(x / T)];
const onRoad = e => tileAt(e.x, e.y) === ROAD;
const carRect = c => (c.axis === "h" ? { x: c.x - 23, y: c.y - 11, w: 46, h: 22 } : { x: c.x - 11, y: c.y - 23, w: 22, h: 46 });
const sees = (world, p) => policeSees(world, p) || copSees(world, p);
const note = (p, text, speaker = NARRATOR) => (p.notices ||= []).push({ speaker, text });

/* ---------- Velocidad (la usa sim/consumo.js → moveMods) ---------- */
export function vehSpeed(p) {
  if (!p.veh || !p.montado) return 1;
  const D = VEH[p.montado.t];
  if (!D) return 1;
  const v = riding(p);
  if (v && ((D.drain && v.fuel <= 0) || v.dmg >= 100)) return SIN_GAS + 0.35;   // empujando
  return D.speed * (p.montado.tuned ? TUNING.speed : 1);
}

/* ---------- Comprar, montar y aparcar ---------- */
let seq = 0;
function newVeh(world, p, vtype, extra = {}) {
  const D = VEH[vtype];
  const v = {
    id: `veh-${p.id}-${Math.floor(world.time * 10) % 1e7}-${seq++}`, kind: "veh", vtype, name: D.name, owner: p.id, area: STREET,
    color: D.color, where: "calle", x: p.x, y: p.y, fx: p.fx || 1, fy: p.fy || 0, dmg: 0, tuned: false, locked: false, parkedAt: world.time, ...extra,
  };
  if (D.drain) v.fuel = vtype === "ciclo" ? 40 : 100;   // el ciclomotor de segunda mano viene en reserva
  garaje(p).push(v);
  return v;
}

function mount(world, p, v) {
  if ((v.dmg || 0) >= 100) addFloat(world, p, -26, "Está destrozada: a empujones hasta el taller", "#ffb3a0");
  v.where = "montado"; v.locked = false;
  p.veh = v.id;
  p.montado = { t: v.vtype, color: v.color, casco: v.vtype === "ciclo" && !!p.casco, tuned: !!v.tuned };
  p.x = v.x; p.y = v.y;
  addFloat(world, p, -26, v.vtype === "ciclo" ? "Brrrum" : v.vtype === "patin" ? "Bzzz" : "¡A pedalear!", "#cfe3ff");
}

// Bajarse: el vehículo se queda donde estás (con candado si lo tienes)
export function park(world, p, quiet = false) {
  const v = riding(p);
  p.veh = null; p.montado = null;
  if (!v) return;
  const at = p.area === STREET ? p : (lastStreet.get(p.id) || p);
  Object.assign(v, { where: "calle", x: at.x, y: at.y, fx: p.fx || 1, fy: p.fy || 0, parkedAt: world.time, area: STREET });
  v.onRoad = onRoad(v) && v.vtype === "ciclo";
  if (v.vtype === "valenbisi") {
    const st = TPOINTS.find(t => t.type === "valenbisi" && dist(t, v) < 2.6 * T);
    if (st) { dock(world, p, v); return; }
    if (!quiet) addFloat(world, p, -26, "Ojo: fuera de una estación te la recogen (y te cobran)", "#ffd34d");
    return;
  }
  if (p.candado && v.vtype !== "ciclo") v.locked = true;
  if (!quiet) addFloat(world, p, -26, v.locked ? "Aparcada con candado" : v.onRoad ? "En doble fila... a ver la grúa" : "Aparcada", "#ddd");
}

function dock(world, p, v) {
  p.garaje = garaje(p).filter(x => x !== v);
  addFloat(world, p, -26, "Bici anclada. ¡Clac!", "#7fe08a");
}

// Tecla B: montarte en lo tuyo que tengas al lado, coger una Valenbisi o bajarte
export function toggleVeh(world, p) {
  if (p.dialog || p.off || (p.area || STREET) !== STREET || p.arrest || p.jail) return;
  if (p.veh) { park(world, p); return; }
  const mine = garaje(p).filter(v => v.where === "calle" && dist(v, p) < 52).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (mine) return mount(world, p, mine);
  const st = TPOINTS.find(t => t.type === "valenbisi" && dist(t, p) < 52);
  if (st) return takeValenbisi(world, p, {});
  addFloat(world, p, -24, "Aquí no tienes nada que montar", "#ddd");
}

/* ---------- Hablar con un vehículo aparcado ---------- */
export function talkVeh(world, p, v) {
  const sp = { name: v.name, color: v.color };
  if (v.owner === p.id) {
    const o = [opt("Montarte", "vehMount", { vid: v.id })];
    if (p.candado && v.vtype !== "ciclo" && v.vtype !== "valenbisi") o.push(opt(v.locked ? "Quitarle el candado" : "Ponerle el candado", "vehLock", { vid: v.id }));
    o.push(opt("Dejarla"));
    const st = [v.dmg > 0 ? `daños ${Math.round(v.dmg)} %` : "sin un rasguño", v.fuel != null ? `${v.vtype === "patin" ? "batería" : "gasolina"} ${Math.round(v.fuel)} %` : null,
      v.tuned ? "tuneada" : null].filter(Boolean).join(", ");
    return openDialog(p, sp, `Tu ${v.name.toLowerCase()}: ${st}.${v.locked ? " Con candado." : ""}`, o);
  }
  if (p.veh) return openDialog(p, sp, "Ya vas montado en lo tuyo. No seas avaricioso.");
  const base = v.vtype === "ciclo" ? 0.45 : v.locked ? 0.3 : 0.7;
  const ch = theftChance(world, p, base, null);
  const how = v.vtype === "ciclo" ? "Hacerle un puente" : v.locked ? "Reventar el candado" : "Llevártela";
  openDialog(p, sp, `${v.vtype === "valenbisi" ? "Una Valenbisi abandonada" : `Un${v.vtype === "bici" ? "a" : ""} ${v.name.toLowerCase()} que no es tuy${v.vtype === "bici" ? "a" : "o"}`}${v.locked ? ", atad" + (v.vtype === "bici" ? "a" : "o") + " con un candado gordo" : ""}.`,
    [opt(`${how} (${riskLabel(ch)})`, "vehSteal", { vid: v.id }), opt("Dejarlo estar")]);
}

const findParked = (world, id) => {
  for (const q of Object.values(world.players)) for (const v of q.garaje || []) if (v.id === id && v.where === "calle") return [q, v];
  return [null, null];
};

function vehMount(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid && x.where === "calle");
  if (!v || p.veh || dist(v, p) > 60 || (p.area || STREET) !== STREET) return;
  mount(world, p, v);
}
function vehLock(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid && x.where === "calle");
  if (!v || !p.candado) return;
  v.locked = !v.locked;
  addFloat(world, p, -24, v.locked ? "Candado puesto" : "Candado quitado", "#ddd");
}
function vehSteal(world, p, { vid }) {
  const [owner, v] = findParked(world, vid);
  if (!v || owner === p || p.veh || dist(v, p) > 70) return;
  if (!crimeCheck(world, p, "robo de vehículo")) return;
  const base = v.vtype === "ciclo" ? 0.45 : v.locked ? 0.3 : 0.7;
  if (random(world) < theftChance(world, p, base, null)) {
    owner.garaje = garaje(owner).filter(x => x !== v);
    Object.assign(v, { owner: p.id, locked: false });
    garaje(p).push(v);
    p.heat = Math.min(100, p.heat + 25);
    if (owner.notices) note(owner, `Vuelves a por tu ${v.name.toLowerCase()} y... ni rastro. Te la han levantado.`);
    mount(world, p, v);
    addFloat(world, p, -40, "¡Tuya!", "#7fe08a");
  } else {
    p.rep = Math.max(0, p.rep - 1);
    openDialog(p, NARRATOR, "El candado no cede, la alarma de un coche se pone a pitar y un vecino se asoma: \"¡Eh! ¡Que llamo a la policía!\".");
    alertPolice(world, p, "robo de vehículo", 0.6);
  }
}

/* ---------- Sitios: Valenbisi, taller, gasolinera, taxi y depósito ---------- */
export function talkTpunto(world, p, t) {
  const sp = { name: t.name, color: t.type === "valenbisi" ? "#d8262f" : t.type === "taxi" ? TAXI.color : t.type === "deposito" ? "#4d8dff" : "#e0b070" };
  if (t.type === "valenbisi") return talkValenbisi(world, p, t, sp);
  if (t.type === "taller") return talkTaller(world, p, t, sp);
  if (t.type === "gasolinera") return talkGasolinera(world, p, t, sp);
  if (t.type === "taxi") return talkTaxi(world, p, t, sp);
  if (t.type === "deposito") return talkDeposito(world, p, t, sp);
}

const abonoVB = (world, p) => (p.valenbisi || 0) > dayOf(world);
function talkValenbisi(world, p, t, sp) {
  const v = riding(p);
  if (v && v.vtype === "valenbisi") return openDialog(p, sp, "Un anclaje libre. Encajas la bici y pita en verde.", [opt("Anclar la bici", "vbDock"), opt("Seguir dando vueltas")]);
  if (v) return openDialog(p, sp, `Ya vas en tu ${v.name.toLowerCase()}. Las Valenbisi, para otro día.`);
  const ab = abonoVB(world, p);
  const o = [opt(ab ? "Coger una bici (con tu abono)" : `Coger una bici (${fmt(VALENBISI.viaje)} el viaje)`, "vbTake")];
  if (!ab) o.push(opt(`Sacarte el abono anual... bueno, de ${VALENBISI.abono.dias} días (${fmt(VALENBISI.abono.price)})`, "vbAbono"));
  o.push(opt("Nada"));
  const left = ab ? ` Tu abono vale ${p.valenbisi - dayOf(world)} días más.` : "";
  openDialog(p, sp, `Una fila de bicis rojas en sus anclajes y un tótem con pantalla.${left} Déjala en cualquier estación; fuera, te la recogen y te cobran ${fmt(VALENBISI.recogida)}.`, o, { tid: t.id });
}
function takeValenbisi(world, p) {
  if (p.veh) return;
  const st = TPOINTS.find(t => t.type === "valenbisi" && dist(t, p) < 70);
  if (!st) return;
  if (!abonoVB(world, p)) {
    if (p.money < VALENBISI.viaje) return openDialog(p, { name: st.name, color: "#d8262f" }, `Ni ${fmt(VALENBISI.viaje)} para la bici. Ánimo, que andar también es deporte.`);
    p.money -= VALENBISI.viaje;
    addFloat(world, p, -40, `−${fmt(VALENBISI.viaje)}`, "#ffe08a");
  }
  const v = newVeh(world, p, "valenbisi", { x: st.x, y: st.y });
  mount(world, p, v);
}
function vbAbono(world, p) {
  if (p.money < VALENBISI.abono.price) return addFloat(world, p, -24, "No te llega", "#ffb3a0");
  p.money -= VALENBISI.abono.price;
  p.valenbisi = dayOf(world) + VALENBISI.abono.dias;
  addFloat(world, p, -26, "Abono Valenbisi activado", "#7fe08a");
  takeValenbisi(world, p);
}
function vbDock(world, p) {
  const v = riding(p);
  if (!v || v.vtype !== "valenbisi") return;
  p.veh = null; p.montado = null;
  dock(world, p, v);
}

// Lo tuyo que tengas cerca de un sitio (montado o aparcado a unos pasos)
const nearMine = (p, t, R = 5 * T) => garaje(p).filter(v => v.vtype !== "valenbisi" && (v.where === "montado" || (v.where === "calle" && dist(v, t) < R)));

function talkTaller(world, p, t, sp) {
  const mine = nearMine(p, t);
  const o = [opt("Comprar algo…", "tallerTienda")];
  const rot = mine.find(v => v.dmg > 0);
  if (rot) o.push(opt(`Reparar ${rot.name.toLowerCase()} (${fmt(Math.ceil(rot.dmg * REPARAR[rot.vtype]))})`, "tallerReparar", { vid: rot.id }));
  const ciclo = mine.find(v => v.vtype === "ciclo" && !v.tuned);
  if (ciclo) o.push(opt(`Tunear el ciclomotor (${fmt(TUNING.price)}: escape, pintura y +10 % de velocidad)`, "tallerTunear", { vid: ciclo.id }));
  const pat = mine.find(v => v.vtype === "patin" && v.fuel < 100);
  if (pat) o.push(opt(`Cargar el patinete (${fmt(RECARGA_TALLER)})`, "tallerCargar", { vid: pat.id }));
  o.push(opt("Nada, solo miraba"));
  openDialog(p, sp, `${pick(world, TALLER_LINES)} "¿Qué te hace falta, xiquet?"`, o, { tid: t.id });
}
function tallerTienda(world, p, { tid }) {
  const t = TPOINTS.find(x => x.id === tid);
  if (!t) return;
  const o = ["bici", "patin", "ciclo"].map(k => opt(`${VEH[k].name}${k === "ciclo" ? " de segunda mano" : ""} (${fmt(VEH[k].price)})`, "tallerComprar", { what: k }));
  if (!p.candado) o.push(opt(`Candado en U (${fmt(CANDADO)})`, "tallerComprar", { what: "candado" }));
  if (!p.casco) o.push(opt(`Casco (${fmt(CASCO)})`, "tallerComprar", { what: "casco" }));
  o.push(opt("Nada"));
  openDialog(p, { name: t.name, color: "#e0b070" }, "\"La bici es para toda la vida. El patinete, hasta que se acaba la batería. Y el ciclomotor... tiene sus años, pero arranca a la tercera.\"", o, { tid });
}
function tallerComprar(world, p, { tid, what }) {
  const t = TPOINTS.find(x => x.id === tid);
  if (!t || dist(t, p) > 90) return;
  const price = what === "candado" ? CANDADO : what === "casco" ? CASCO : VEH[what] && VEH[what].price;
  if (!price) return;
  if (p.money < price) return openDialog(p, { name: t.name, color: "#e0b070" }, `"Son ${fmt(price)}, y aquí no se fía. Vuelve cuando tengas."`);
  p.money -= price;
  addFloat(world, p, -40, `−${fmt(price)}`, "#ffe08a");
  if (what === "candado") { p.candado = true; for (const v of garaje(p)) if (v.where === "calle" && v.vtype !== "ciclo" && v.vtype !== "valenbisi") v.locked = true; return addFloat(world, p, -26, "Candado en la mochila", "#7fe08a"); }
  if (what === "casco") { p.casco = true; if (p.montado && p.montado.t === "ciclo") p.montado.casco = true; return addFloat(world, p, -26, "Casco nuevo (y legal)", "#7fe08a"); }
  if (p.veh) park(world, p, true);
  const v = newVeh(world, p, what, { x: p.x, y: p.y });
  mount(world, p, v);
  openDialog(p, { name: t.name, color: "#e0b070" }, what === "ciclo"
    ? `"Toma las llaves. Tiene 40.000 km y un poco de gasolina: pásate por la gasolinera.${p.casco ? "" : " Y cómprate un casco, que la Local multa."}" Pulsa B para bajarte o montarte.`
    : `"Que la disfrutes. ${p.candado ? "" : "Y cómprate un candado, que en este barrio vuelan."}" Pulsa B para bajarte o montarte.`);
}
function tallerReparar(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid);
  if (!v || !v.dmg) return;
  const price = Math.ceil(v.dmg * REPARAR[v.vtype]);
  if (p.money < price) return addFloat(world, p, -24, "No te llega", "#ffb3a0");
  p.money -= price; v.dmg = 0;
  addFloat(world, p, -26, `Chapa y pintura: −${fmt(price)}`, "#7fe08a");
}
function tallerTunear(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid);
  if (!v || v.tuned || p.money < TUNING.price) return addFloat(world, p, -24, "No te llega", "#ffb3a0");
  p.money -= TUNING.price;
  v.tuned = true;
  v.color = TUNING.colores[randInt(world, 0, TUNING.colores.length - 1)];
  if (p.veh === v.id) { p.montado.tuned = true; p.montado.color = v.color; }
  openDialog(p, NARRATOR, "Escape de los que suenan, pegatinas de marcas que no has oído nunca y una mano de pintura nueva. Ahora corre un poco más... y se te oye desde Burjassot.");
}
function tallerCargar(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid);
  if (!v || p.money < RECARGA_TALLER) return;
  p.money -= RECARGA_TALLER; v.fuel = 100;
  addFloat(world, p, -26, "Batería al 100 %", "#7fe08a");
}

function talkGasolinera(world, p, t, sp) {
  const mine = nearMine(p, t);
  const o = [];
  const ciclo = mine.find(v => v.vtype === "ciclo" && v.fuel < 100);
  if (ciclo) {
    const litros = (100 - ciclo.fuel) / 100 * GASOLINA.litros, price = Math.max(0.5, Math.round(litros * GASOLINA.precioLitro * 10) / 10);
    o.push(opt(`Llenar el depósito (${litros.toFixed(1).replace(".", ",")} l, ${fmt(price)})`, "gasLlenar", { vid: ciclo.id, price }));
  }
  const pat = mine.find(v => v.vtype === "patin" && v.fuel < 100);
  if (pat) o.push(opt(`Cargar el patinete en el punto de carga (${fmt(GASOLINA.carga)})`, "gasCargar", { vid: pat.id }));
  o.push(opt("Nada"));
  const text = o.length > 1 ? "Surtidores, olor a gasolina y un chaval en la caja jugando al móvil." :
    "Surtidores, olor a gasolina y un chaval en la caja jugando al móvil. Para repostar tráete el ciclomotor (o el patinete) hasta aquí.";
  openDialog(p, sp, text, o, { tid: t.id });
}
function gasLlenar(world, p, { vid, price }) {
  const v = garaje(p).find(x => x.id === vid);
  if (!v || !(price > 0)) return;
  if (p.money < price) return addFloat(world, p, -24, "No te llega", "#ffb3a0");
  p.money -= price; v.fuel = 100;
  addFloat(world, p, -26, `Lleno: −${fmt(price)}`, "#7fe08a");
}
function gasCargar(world, p, { vid }) {
  const v = garaje(p).find(x => x.id === vid);
  if (!v || p.money < GASOLINA.carga) return;
  p.money -= GASOLINA.carga; v.fuel = 100;
  addFloat(world, p, -26, "Batería al 100 %", "#7fe08a");
}

function talkDeposito(world, p, t, sp) {
  const dep = garaje(p).filter(v => v.where === "deposito");
  if (!dep.length) return openDialog(p, sp, "Una nave con coches empolvados, una grúa aparcada y un funcionario que no levanta la vista. Aquí no tienes nada. De momento.");
  const o = dep.slice(0, 4).map(v => opt(`Sacar ${v.name.toLowerCase()} (${fmt(MULTAS.grua)})`, "depSacar", { vid: v.id }));
  o.push(opt("Otro día"));
  openDialog(p, sp, "\"Rellene este impreso, este otro y pase por caja. Sí, hoy. No, la máquina no acepta billetes de 50.\"", o, { tid: t.id });
}
function depSacar(world, p, { vid, tid }) {
  const v = garaje(p).find(x => x.id === vid && x.where === "deposito");
  const t = TPOINTS.find(x => x.id === tid);
  if (!v || !t) return;
  if (p.money < MULTAS.grua) return addFloat(world, p, -24, "No te llega", "#ffb3a0");
  p.money -= MULTAS.grua;
  Object.assign(v, { where: "calle", x: t.x + T, y: t.y, onRoad: false, parkedAt: world.time });
  addFloat(world, p, -26, `Recuperado: −${fmt(MULTAS.grua)}`, "#7fe08a");
}

/* ---------- Taxi ---------- */
const taxiPrice = (world, from, to) => Math.round((TAXI.bajada + (Math.abs(from.x - to.x) + Math.abs(from.y - to.y)) / T * TAXI.porCasilla) * (nightNow(world) ? TAXI.noche : 1) * 10) / 10;
export function talkTaxi(world, p, from, sp = { name: "Taxi", color: TAXI.color }) {
  if (p.veh) return openDialog(p, sp, "\"¿Con eso? Al maletero no me cabe. Apárcalo primero.\"");
  if (p.wanted) return openDialog(p, sp, "\"Con la Local detrás no te llevo ni a la esquina. Baja.\"");
  if (from.model === "taxi") from.hold = Math.max(from.hold || 0, 6);
  const o = HUBS.map(h => ({ h, s: BUS_STOPS[h.stop] })).filter(({ s }) => dist(s, p) > 12 * T)
    .slice(0, 5).map(({ h, s }) => opt(`${h.name} (${fmt(taxiPrice(world, p, s))})`, "taxiGo", { stop: h.stop }));
  o.push(opt("Nada, gracias"));
  openDialog(p, sp, `${pick(world, TAXI_LINES)} "¿A dónde vamos, jefe?"${nightNow(world) ? " (De noche, tarifa 2.)" : ""}`, o);
}
function taxiGo(world, p, { stop }) {
  const to = BUS_STOPS[stop];
  if (!to || p.veh || p.wanted || (p.area || STREET) !== STREET) return;
  const price = taxiPrice(world, p, to);
  if (p.money < price) return openDialog(p, { name: "Taxi", color: TAXI.color }, `"Son ${fmt(price)}. ¿Me pagas en abrazos? Baja, anda."`);
  p.money -= price;
  p.x = to.waitX; p.y = to.waitY;
  p.fx = to.axis === "v" ? -to.side : 0; p.fy = to.axis === "h" ? -to.side : 0;
  openDialog(p, { name: `Taxi · ${to.districtName}`, color: TAXI.color },
    `${pick(world, TAXI_LINES)} Pagas ${fmt(price)} y te bajas en ${to.districtName}.`);
  p.dialog.fx = "bus"; p.dialog.line = "T"; p.dialog.dest = to.districtName; p.dialog.lineColor = TAXI.color;
  addFloat(world, p, -28, `¡${to.districtName}!`, TAXI.color);
}

/* ---------- Carrera de motos por las calles ---------- */
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export function canRace(p) { const v = riding(p); return !!v && v.vtype === "ciclo" && !p.carrera && CIRCUITO.length > 2; }
function carreraStart(world, p) {
  if (!canRace(p)) return;
  if (p.money < CARRERA.entry) return addFloat(world, p, -24, "No te llega para la entrada", "#ffb3a0");
  p.money -= CARRERA.entry;
  let len = manhattan(p, CIRCUITO[0]);
  for (let i = 1; i < CIRCUITO.length; i++) len += manhattan(CIRCUITO[i - 1], CIRCUITO[i]);
  const rival = Math.round(len / (VEH.ciclo.speed * PLAYER_SPEED * CARRERA.rival) + CARRERA.margen);
  p.carrera = { i: 0, t: 0, rival, prize: randInt(world, CARRERA.prize[0], CARRERA.prize[1]) };
  openDialog(p, { name: "Carreras ilegales", color: "#ff8a2a" },
    `Te pones en la línea al lado de El Rata y su Vespino trucado. Alguien levanta la linterna... ¡YA! Pasa por los ${CIRCUITO.length - 1} cruces marcados y vuelve aquí. El Rata suele tardar ${rival} s. Premio: ${p.carrera.prize} €.`);
}
export const carreraTarget = p => (p.carrera ? { ...CIRCUITO[Math.min(p.carrera.i, CIRCUITO.length - 1)], area: STREET, name: "Control" } : null);
function tickCarrera(world, p, dt) {
  const c = p.carrera;
  if (!c) return;
  if (p.dialog && !world.online) return;
  c.t += dt;
  const v = riding(p);
  if (!v || v.vtype !== "ciclo") { p.carrera = null; return openDialog(p, NARRATOR, "Te bajas de la moto a mitad de carrera. Los chavales se descojonan. Entrada perdida."); }
  const cp = CIRCUITO[c.i];
  if (dist(p, cp) < CHECK_R) {
    c.i++;
    if (c.i >= CIRCUITO.length) {
      const t = Math.round(c.t);
      p.carrera = null;
      if (t <= c.rival) {
        p.money += c.prize; p.rep += CARRERA.rep;
        (p.gigStats ||= { fightWins: 0, raceWins: 0 }).raceWins++;
        p.heat = Math.min(100, p.heat + 20);
        return openDialog(p, { name: "Carreras ilegales", color: "#ff8a2a" }, `¡${t} s! El Rata llega ${c.rival - t + 1} s después, echando humo. Te llevas ${c.prize} € y medio Port grita tu nombre (+${CARRERA.rep} respeto).`);
      }
      return openDialog(p, { name: "Carreras ilegales", color: "#ff8a2a" }, `${t} s... El Rata ya estaba aquí fumándose un cigarro (${c.rival} s). Otra vez será.`);
    }
    addFloat(world, p, -36, cp.meta ? "¡Última recta!" : `Control ${c.i}/${CIRCUITO.length - 1}`, "#ff8a2a");
  }
  if (c.t > c.rival + 25) { p.carrera = null; openDialog(p, NARRATOR, "Ni rastro de la meta y El Rata ya está contando billetes. Carrera perdida."); }
}

/* ---------- Normas de tráfico ---------- */
function multa(world, p, key, amount, text) {
  if ((p.multaCd || 0) > world.time) return false;
  p.multaCd = world.time + 25;
  const paid = Math.min(p.money, amount);
  p.money -= paid;
  p.multas = (p.multas || 0) + 1;
  addFloat(world, p, -40, `Multa: −${fmt(paid)}`, "#ff6b6b");
  openDialog(p, POLI_TRAFICO, `${text} Multa de ${fmt(amount)}${paid < amount ? ` (solo llevabas ${fmt(paid)}; el resto, a Hacienda)` : ""}. "Circule."`);
  return true;
}

const lastPos = new Map(), lastStreet = new Map(), wrongT = new Map(), redX = new Map();
function tickNormas(world, p, v, mx, my, dt) {
  if (p.dialog || p.wanted) return;
  const moving = Math.hypot(mx, my) > 0.5;
  if (!moving) return;
  const axis = Math.abs(mx) > Math.abs(my) ? "h" : "v";
  // Sin casco en el ciclomotor
  if (v.vtype === "ciclo" && !p.casco && sees(world, p))
    if (multa(world, p, "casco", MULTAS.casco, "¡Alto! ¿Y el casco? ¿Te lo has dejado en casa con la vergüenza?")) return;
  // Saltarse un semáforo: estar dentro de un cruce con semáforo, en rojo para tu dirección
  const X = INTERSECTIONS.find(X => X.signal && p.x >= X.x && p.x < X.x + X.w && p.y >= X.y && p.y < X.y + X.h);
  if (X) {
    const idx = INTERSECTIONS.indexOf(X);
    if (redX.get(p.id) !== idx && lightAt(world.time, X, axis) === "red") {
      redX.set(p.id, idx);
      if (sees(world, p)) { multa(world, p, "semaforo", MULTAS.semaforo[v.vtype] || 30, "¡Alto! Te has saltado el semáforo en rojo delante de nuestras narices."); return; }
      addFloat(world, p, -30, "¡En rojo!", "#ff6b6b");
    }
  } else redX.delete(p.id);
  // Dirección prohibida: el ciclomotor por la calzada a contramano
  if (v.vtype === "ciclo" && onRoad(p)) {
    const c = axis === "h" ? p.y : p.x, d = Math.sign(axis === "h" ? mx : my);
    const L = LANES.find(L => L.axis === axis && Math.abs(L.c - c) < 18);
    if (L && d === -L.dir) {
      const w = (wrongT.get(p.id) || 0) + dt;
      wrongT.set(p.id, w);
      if (w > 1.2 && sees(world, p)) { wrongT.set(p.id, 0); multa(world, p, "direccion", MULTAS.direccion, "¡Alto! Va usted en dirección prohibida. Esto no es el circuito de Cheste."); }
    } else wrongT.set(p.id, 0);
  }
}

// Controles de alcoholemia: de noche, en dos avenidas
function nightCtrl(world) { const h = hourOf(world); return h >= ALCOHOLEMIA.horas[0] || h < ALCOHOLEMIA.horas[1]; }
function tickControl(world, p, v) {
  if (v.vtype !== "ciclo" || p.dialog || p.wanted || !nightCtrl(world)) return;
  for (const C of CONTROLES) {
    if (dist(p, C) > C.R) continue;
    const key = `${C.id}:${dayOf(world)}`;
    if ((p.controles || []).includes(key)) continue;
    p.controles = [...(p.controles || []).slice(-6), key];
    openDialog(p, POLI_TRAFICO, "Conos, chalecos amarillos y una linterna en la cara. \"Buenas noches. Control de alcoholemia. Sople aquí, por favor. Fuerte y seguido.\"",
      [opt("Soplar", "ctrlSoplar"), opt("Dar media vuelta acelerando", "ctrlHuir")]);
    return;
  }
}
function ctrlSoplar(world, p) {
  const v = riding(p);
  const alc = p.efx ? p.efx.alc || 0 : 0;
  if (alc < ALCOHOLEMIA.limite) return openDialog(p, POLI_TRAFICO, `"0,0${randInt(world, 0, 9)}. Negativo. Puede continuar.${p.casco ? "" : " Y póngase un casco."}"`);
  const paid = Math.min(p.money, MULTAS.alcohol);
  p.money -= paid; p.rep = Math.max(0, p.rep - 1);
  if (v) { p.veh = null; p.montado = null; Object.assign(v, { where: "deposito", locked: false }); }
  openDialog(p, POLI_TRAFICO, `"0,${randInt(world, 35, 90)}. Positivo." Multa de ${fmt(MULTAS.alcohol)} y el ciclomotor se va en la grúa al depósito del Port. Tú, a casa andando (o en taxi, que es lo suyo).`);
}
function ctrlHuir(world, p) {
  addFloat(world, p, -40, "¡Que se escapa!", "#4d8dff");
  alertPolice(world, p, "saltarse un control", 1);
}

/* ---------- Golpes contra los coches ---------- */
export function vehBump(world, p, c) {
  const v = riding(p);
  if (!v || (p.bumpCd || 0) > world.time) return;
  p.bumpCd = world.time + 2;
  const fast = (c.v || 0) > ACCIDENTE.vMin || v.vtype === "ciclo";
  if (!fast) { addFloat(world, p, -26, "¡Eh, cuidado!", "#ffd34d"); return; }
  const d = rand(world, ACCIDENTE.dmg[0], ACCIDENTE.dmg[1]);
  v.dmg = Math.min(100, (v.dmg || 0) + d);
  c.hold = Math.max(c.hold || 0, 2.5); c.v = 0;
  p.act = { type: "hit", until: world.time + 0.6, hurtAt: world.time };
  addFloat(world, p, -34, "¡PUM!", "#ff6b6b");
  addFloat(world, c, -26, pick(world, ["¡Mira por dónde vas!", "¡Me cago en...!", "¡Que es un coche, no un bolo!", "¡El parte, el parte!"]), "#ffef9a");
  world.events.push({ type: "sound", name: "golpe", x: p.x, y: p.y, area: STREET });
  movilCae(world, p);   // con el golpe, el móvil al suelo (sim/movil.js)
  if (v.dmg >= 100) addFloat(world, p, -48, `${v.name}: destrozada`, "#ff6b6b");
  else if (v.dmg >= 60) addFloat(world, p, -48, "Chapa y pintura... y algo más", "#ffb3a0");
}

/* ---------- Cada fotograma ---------- */
let checkT = 0;
export function tickTransporte(world, dt) {
  world.vehs = [];
  const players = Object.values(world.players);
  for (const p of players) for (const v of p.garaje || []) if (v.where === "calle") world.vehs.push(v);
  // Controles de alcoholemia: los agentes solo están de noche
  const night = nightCtrl(world);
  for (const l of world.locals) if (l.ctrl) l.off = !night;

  for (const p of players) {
    if (p.status !== "playing") continue;
    if ((p.area || STREET) === STREET && !p.off) lastStreet.set(p.id, { x: p.x, y: p.y });
    const v = riding(p);
    if (p.veh && !v) { p.veh = null; p.montado = null; }
    const lp = lastPos.get(p.id);
    lastPos.set(p.id, { x: p.x, y: p.y });
    if (!v) { if (p.carrera) p.carrera = null; continue; }
    if ((p.area || STREET) !== STREET || p.arrest || p.jail || p.bus || p.off) { park(world, p, true); continue; }
    v.x = p.x; v.y = p.y; v.fx = p.fx; v.fy = p.fy;
    const mx = lp ? p.x - lp.x : 0, my = lp ? p.y - lp.y : 0, moved = Math.hypot(mx, my);
    if (moved > 0 && moved < 200) {
      const D = VEH[v.vtype];
      if (D.drain && v.fuel > 0) {
        v.fuel = Math.max(0, v.fuel - moved * D.drain);
        if (v.fuel <= 0) addFloat(world, p, -30, v.vtype === "patin" ? "Sin batería: a patada" : "Sin gasolina: a empujar", "#ffb3a0");
        else if (v.fuel < 15 && (v.fuel + moved * D.drain) >= 15) addFloat(world, p, -30, v.vtype === "patin" ? "Batería baja" : "En reserva", "#ffd34d");
      }
      tickNormas(world, p, v, mx, my, dt);
      // Golpes (online el movimiento no choca con los coches: se comprueba aquí)
      if (moved > 1.5) for (const c of world.cars) {
        if (c.hidden > 0 || Math.abs(c.x - p.x) > 40 || Math.abs(c.y - p.y) > 40) continue;
        if (overlap(box(p.x, p.y, PH + 2), carRect(c))) { vehBump(world, p, c); break; }
      }
    }
    tickControl(world, p, v);
    tickCarrera(world, p, dt);
  }

  // Lo aparcado: ladrones de bicis, Valenbisi fuera de estación y la grúa
  checkT += dt;
  if (checkT < 5) return;
  checkT = 0;
  for (const p of players) {
    for (const v of [...(p.garaje || [])]) {
      if (v.where !== "calle") continue;
      const away = p.status !== "playing" || (p.area || STREET) !== STREET || dist(p, v) > 10 * T;
      const since = world.time - (v.parkedAt || 0);
      if (v.vtype === "valenbisi") {
        if (since > VALENBISI.tiempo) {
          p.garaje = p.garaje.filter(x => x !== v);
          p.money = Math.max(0, p.money - VALENBISI.recogida);
          note(p, `Valenbisi te avisa: han recogido la bici que dejaste fuera de una estación. Te cobran ${fmt(VALENBISI.recogida)}.`, { name: "Valenbisi", color: "#d8262f" });
        }
        continue;
      }
      if (v.onRoad && away && since > GRUA.tras) {
        v.where = "deposito"; v.onRoad = false;
        const paid = Math.min(p.money, MULTAS.dobleFila); p.money -= paid;
        note(p, `La grúa se ha llevado tu ${v.name.toLowerCase()} por dejarlo en la calzada (multa de ${fmt(MULTAS.dobleFila)}). Está en el depósito municipal del Port.`, POLI_TRAFICO);
        continue;
      }
      if (away && since > 20 && random(world) < (v.locked ? VEH[v.vtype].robo[1] : VEH[v.vtype].robo[0]) / 4) {
        p.garaje = p.garaje.filter(x => x !== v);
        note(p, `Malas noticias: te han robado ${v.vtype === "bici" ? "la bici" : v.vtype === "patin" ? "el patinete" : "el ciclomotor"} que dejaste aparcado${v.locked ? ", con candado y todo" : " sin candado. Lección aprendida"}.`);
      }
    }
  }
}

/* ---------- Agentes de los controles (solo de noche) ---------- */
export function ensureTransporte(world) {
  world.vehs = world.vehs || [];
  if (world.locals.some(l => l.ctrl)) return;
  CONTROLES.forEach((C, k) => {
    for (let n = 0; n < 2; n++) {
      const l = makeLocal(`ctrl-${k}-${n}`, "guardia", C.x + (n ? 22 : -22), C.y, STREET, [0, 1], false, 9100 + k * 2 + n);
      l.ctrl = C.id; l.name = "Agente de tráfico"; l.off = true;
      world.locals.push(l);
    }
  });
}
export function talkControlAgent(world, p, l) {
  const v = riding(p);
  if (v && v.vtype === "ciclo") return tickControl(world, p, v);
  openDialog(p, { name: l.name, color: "#4d8dff" }, pick(world, [
    "\"Circule, circule. Esto es para los que van con motor.\"",
    "\"A pie puede ir usted como quiera. Bueno, recto, a poder ser.\"",
    "\"¿Ha visto a alguien con una moto azul y el escape trucado? Ese día llegará.\"",
  ]));
}

export const TRANS_OPTIONS = {
  vehMount, vehLock, vehSteal, vbTake: takeValenbisi, vbAbono, vbDock,
  tallerTienda, tallerComprar, tallerReparar, tallerTunear, tallerCargar,
  gasLlenar, gasCargar, depSacar, taxiGo, carreraStart, ctrlSoplar, ctrlHuir,
};
