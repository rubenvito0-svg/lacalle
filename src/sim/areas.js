/* =====================================================================
   ZONAS DEL MUNDO: la calle y el interior de cada edificio.
   Cada entidad (jugador, NPC, gente, escondite...) lleva "area": "street"
   o "b<edificio>". Solo se ven, se chocan e interactúan las que comparten
   zona. Así, en online, cada jugador puede estar en un sitio distinto.
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { DISTRICTS, BUILDINGS } from "../data/map.js";
import { ROLES } from "../data/names.js";
import { STREET, getInterior, bidOf, areaOf, DOORS, doorFront, hitsInterior } from "../data/interiorgen.js";
import { zoneAt, hitsMap } from "./map.js";
import { isHomeBid, listingByHomeBid } from "../data/properties.js";
import { JAIL_BID, COMISARIA_BID } from "../data/jail.js";

export { STREET };
export const areaOfEntity = e => (e && e.area) || STREET;
export const sameArea = (a, b) => areaOfEntity(a) === areaOfEntity(b);
export const isInside = e => areaOfEntity(e) !== STREET;
export const interiorOf = e => { const bid = bidOf(areaOfEntity(e)); return bid >= 0 ? getInterior(bid) : null; };

// ¿Choca un rectángulo con el mapa de su zona?
export function hitsArea(area, x, y, h) {
  const bid = bidOf(area || STREET);
  return bid < 0 ? hitsMap(x, y, h) : hitsInterior(getInterior(bid), x, y, h);
}

// Zona (nombre y visibilidad) de un punto de una zona
export function areaZone(area, x, y) {
  const bid = bidOf(area || STREET);
  if (bid < 0) return zoneAt(x, y);
  const I = getInterior(bid);
  const d = DISTRICTS.find(d => d.id === I.district);
  return { name: I.name, vis: I.vis, district: d ? d.name : "", inside: true };
}

// Dónde está algo visto desde la calle: si está dentro de un edificio, en su puerta
export function streetPos(e) {
  const bid = bidOf(areaOfEntity(e));
  if (bid >= 0 && isHomeBid(bid)) { const L = listingByHomeBid(bid); return L ? { x: L.sign.x, y: L.sign.y } : e; }   // casa comprada: su cartel
  if (bid === JAIL_BID) return DOORS[COMISARIA_BID] || e;                                                              // calabozo: la comisaría
  return bid < 0 ? e : DOORS[bid];
}

/* ---------- Gente de cada interior ---------- */
// Se crea la primera vez que alguien entra (siempre la misma, sale del generador).
// Si en el local trabaja un personaje con nombre, no se crea el dependiente genérico.
export function ensureInteriorPeople(world, I) {
  if (world.loadedAreas[I.id]) return;
  world.loadedAreas[I.id] = true;
  const hasContact = world.npcs.some(n => n.home && n.home.area === I.id);
  // En los portales, una puerta de piso que se puede reventar (si no es un escondite)
  if (I.kind === "finca" && !world.stashPoints.some(s => s.area === I.id)) {
    const fd = I.items.find(it => it.t === "flatdoor");
    if (fd) world.hustleSpots.push({ id: `flat-${I.bid}`, kind: "hspot", type: "flat", name: "Puerta de un piso",
      area: I.id, x: (fd.x + fd.w / 2) * T, y: (fd.y + fd.h / 2) * T });
  }
  I.people.forEach((d, k) => {
    if (d.keeper && hasContact) return;
    world.locals.push(makeLocal(`local-${I.id}-${k}`, d.role, d.x, d.y, I.id, d.face, d.sit, I.bid * 31 + k));
  });
}

// Gente "parada": no tiene ruta, solo un sitio, una postura y sus frases
export function makeLocal(id, role, x, y, area, face = [0, 1], sit = false, seed = 0) {
  const R = ROLES[role] || ROLES.vecino;
  const pickR = (arr, k) => arr[Math.floor(hash(seed * 7 + k, 4242) * arr.length) % arr.length];
  return {
    id, kind: "local", role, area, x, y, face, sit,
    name: pickR(R.names, 1), color: pickR(R.colors, 2), lineIdx: Math.floor(hash(seed, 99) * R.lines.length),
  };
}

/* ---------- Entrar y salir ---------- */
export function enterBuilding(world, p, bid) {
  const I = getInterior(bid);
  if (!I) return;
  ensureInteriorPeople(world, I);
  p.area = I.id;
  p.x = (I.spawn[0] + 0.5) * T; p.y = (I.spawn[1] + 0.5) * T;
  p.fx = 0; p.fy = -1;
}

export function leaveBuilding(world, p) {
  let bid = bidOf(areaOfEntity(p));
  if (bid < 0) return;
  if (bid === JAIL_BID) bid = COMISARIA_BID;   // calabozo (data/jail.js): se sale por la comisaría
  if (isHomeBid(bid)) {               // casa comprada (ver sim/properties.js): sales junto a su cartel
    const L = listingByHomeBid(bid);
    p.area = STREET; p.x = L.sign.x; p.y = L.sign.y + 4; p.fx = 0; p.fy = 1;
    return;
  }
  const b = BUILDINGS[bid];
  const [i, j] = doorFront(b);
  p.area = STREET;
  p.x = (i + 0.5) * T; p.y = (j + 0.5) * T;
  const s = b.door[2];
  p.fx = s === "E" ? 1 : s === "W" ? -1 : 0; p.fy = s === "S" ? 1 : s === "N" ? -1 : 0;
}

export { areaOf, bidOf };

/* ---------- Alcance para interactuar ---------- */
// Muebles por encima de los que se puede hablar (barras, mostradores, vitrinas)
const OVER_COUNTER = new Set(["counter", "glass", "desk", "stall", "bars"]);   // bars: rejas del calabozo
const counterTiles = new Map();
function countersOf(I) {
  let m = counterTiles.get(I.id);
  if (m) return m;
  m = new Uint8Array(I.w * I.h);
  for (const it of I.items) {
    if (!OVER_COUNTER.has(it.t)) continue;
    for (let j = Math.floor(it.y); j < Math.ceil(it.y + it.h); j++)
      for (let i = Math.floor(it.x); i < Math.ceil(it.x + it.w); i++)
        if (i >= 0 && j >= 0 && i < I.w && j < I.h) m[j * I.w + i] = 1;
  }
  counterTiles.set(I.id, m);
  return m;
}

// Distancia "para interactuar": si entre los dos hay una barra o un mostrador,
// se descuenta su ancho (una casilla) para poder atender/hablar por encima.
export function reachDist(p, n) {
  const d = Math.hypot(p.x - n.x, p.y - n.y);
  const I = interiorOf(p);
  if (!I || !sameArea(p, n)) return d;
  const m = countersOf(I);
  const steps = Math.ceil(d / (T / 4));
  for (let k = 1; k < steps; k++) {
    const x = p.x + (n.x - p.x) * k / steps, y = p.y + (n.y - p.y) * k / steps;
    const i = Math.floor(x / T), j = Math.floor(y / T);
    if (i >= 0 && j >= 0 && i < I.w && j < I.h && m[j * I.w + i]) return Math.max(0, d - T);
  }
  return d;
}
