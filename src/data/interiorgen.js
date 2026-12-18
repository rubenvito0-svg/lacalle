/* =====================================================================
   GENERADOR DE INTERIORES
   Cada edificio del mapa tiene puerta e interior. El interior se genera
   SIEMPRE IGUAL a partir del edificio (tipo de local, posición), así que
   servidor y clientes lo tienen idéntico sin guardarlo en ningún sitio.
   Se crea la primera vez que alguien lo necesita y se queda en caché.

   Cada interior es una "zona" aparte (area = "b<índice del edificio>")
   con sus propias coordenadas: la casilla (0,0) es su esquina superior
   izquierda, en las mismas unidades que la calle (T px por casilla).
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { BUILDINGS, ZONES, ZONE_GRID } from "./map.js";
import { ITEM_LOOK, interiorSize, templateFor, decorFor } from "./interiors.js";
import { HOME_LOOKS, HOME_TEMPLATES, TIERS, isHomeBid, listingByHomeBid } from "./properties.js";
import { OCIO_LIGHT } from "./ocio.js";
import { JAIL_BID, JAIL_LOOKS, JAIL_TEMPLATE, JAIL_SIZE, JAIL_FLOOR, JAIL_WALL, JAIL_LIGHT, JAIL_SPAWN } from "./jail.js";

Object.assign(ITEM_LOOK, HOME_LOOKS);   // muebles de las casas que se compran (ver data/properties.js)
Object.assign(ITEM_LOOK, JAIL_LOOKS);   // rejas, catres... del calabozo (ver data/jail.js)

export const STREET = "street";
export const areaOf = bid => `b${bid}`;
export const bidOf = area => (area && area !== STREET ? Number(area.slice(1)) : -1);

// Rol de quien atiende según el local (si no vive allí un personaje con nombre)
const KEEPER_ROLE = {
  bar: "camarero", pub: "camarero", cocteleria: "coctelero", disco: "camarero", taller: "mecanicoIn", almacen: "operario", finca: null, mercat: null, esglesia: null,
};
// Luz del local en 3D: cálida en bares y portales, fría en súper y farmacias, de neón en las apuestas
const LIGHT = { ...OCIO_LIGHT, bar: "#ffd6a0", apuestas: "#b0a8ff", super: "#f4f8ff", farmacia: "#f0fff4", finca: "#ffe6b8", esglesia: "#ffe0b0" };

// Casilla de acera delante de la puerta de un edificio, y punto de la puerta en la fachada
export function doorFront(b) {
  const [dx, dy, s] = b.door;
  return s === "N" ? [dx, dy - 1] : s === "S" ? [dx, dy + 1] : s === "W" ? [dx - 1, dy] : [dx + 1, dy];
}
function doorPoint(b) {
  const [dx, dy, s] = b.door;
  if (s === "S") return { x: dx * T + T / 2, y: (dy + 1) * T + 3 };
  if (s === "N") return { x: dx * T + T / 2, y: dy * T - 3 };
  if (s === "W") return { x: dx * T - 3, y: dy * T + T / 2 };
  return { x: (dx + 1) * T + 3, y: dy * T + T / 2 };
}

// Puertas de todos los edificios: se usan con E para entrar
export const DOORS = BUILDINGS.map((b, i) => ({
  id: `door-${i}`, kind: "door", bid: i, area: STREET, ...doorPoint(b),
  name: b.name || "Portal",
}));

// Edificio que ocupa una casilla de la calle (o -1)
export function buildingIndexAt(i, j) {
  return BUILDINGS.findIndex(b => i >= b.x && i < b.x + b.w && j >= b.y && j < b.y + b.h);
}

function streetName(b) {
  const [i, j] = doorFront(b);
  const k = ZONE_GRID[j] ? ZONE_GRID[j][i] : -1;
  return k >= 0 ? ZONES[k].name : "el barri";
}

const cache = new Map();

export function getInterior(bid) {
  if (cache.has(bid)) return cache.get(bid);
  if (bid === JAIL_BID) return jailInterior();
  if (isHomeBid(bid)) return homeInterior(bid);
  const b = BUILDINGS[bid];
  if (!b) return null;
  const [w, h, baseFloor, baseWall, vis] = interiorSize(b.kind);
  // Cada local elige (siempre igual) un tono de pared y un suelo de los posibles para su tipo,
  // para que no todos los bares o portales sean clavados (ver DECOR en interiors.js)
  const D = decorFor(b.kind);
  const wall = D.walls ? D.walls[Math.floor(hash(bid, 4242) * D.walls.length)] : baseWall;
  const floor = D.floors ? D.floors[Math.floor(hash(bid, 515) * D.floors.length)] : baseFloor;
  const { solid, items, people, anchors, door, spawn } = buildRoom(bid, w, h, templateFor(b.kind));

  const keeperRole = b.kind in KEEPER_ROLE ? KEEPER_ROLE[b.kind] : "dependiente";
  if (anchors.keeper && keeperRole) people.push({ role: keeperRole, x: anchors.keeper[0], y: anchors.keeper[1], face: [0, 1], keeper: true });

  const area = areaOf(bid);
  const interior = {
    id: area, bid, kind: b.kind, w, h, solid, floor, wall, vis, items, people, anchors, door, spawn,
    light: LIGHT[b.kind] || "#fff2dc",
    name: b.name || `Portal, ${streetName(b)}`,
    district: b.district,
    venue: b.venue || null,   // pub, coctelería o discoteca (data/ocio.js)
    exit: { id: `exit-${bid}`, kind: "exit", area, bid, x: (door[0] + 0.5) * T, y: (h - 1) * T - 2, name: "Salir a la calle" },
  };
  cache.set(bid, interior);
  return interior;
}

// Casa comprable (ver data/properties.js): índice virtual a partir de HOME_BID_BASE
function homeInterior(bid) {
  const L = listingByHomeBid(bid);
  if (!L) return null;
  const t = TIERS[L.tier];
  const [w, h] = t.size;
  const room = buildRoom(bid, w, h, HOME_TEMPLATES[L.tier]);
  const bed = room.items.find(it => it.t === "bed" || it.t === "mattress");
  if (bed) room.anchors.bed = [(bed.x + bed.w / 2) * T, (bed.y + bed.h) * T + 6];
  const area = areaOf(bid);
  const interior = {
    id: area, bid, kind: "hogar", tier: L.tier, home: L.id, w, h, ...room,
    floor: t.floor, wall: t.wall, vis: "baja", light: t.light,
    name: L.name || `${t.name}, ${streetName(BUILDINGS[L.bid])}`,
    district: L.district,
    exit: { id: `exit-${bid}`, kind: "exit", area, bid, x: (room.door[0] + 0.5) * T, y: (h - 1) * T - 2, name: "Salir a la calle" },
  };
  cache.set(bid, interior);
  return interior;
}

// Calabozo de la Policía Local (ver data/jail.js y sim/jail.js)
function jailInterior() {
  const [w, h] = JAIL_SIZE;
  const room = buildRoom(JAIL_BID, w, h, JAIL_TEMPLATE);
  room.spawn = JAIL_SPAWN;
  const area = areaOf(JAIL_BID);
  const interior = {
    id: area, bid: JAIL_BID, kind: "calabozo", w, h, ...room,
    floor: JAIL_FLOOR, wall: JAIL_WALL, vis: "baja", light: JAIL_LIGHT,
    name: "Calabozo de la Policía Local", district: "",
    exit: { id: `exit-${JAIL_BID}`, kind: "exit", area, bid: JAIL_BID, x: (room.door[0] + 0.5) * T, y: (h - 1) * T - 2, name: "Puerta del calabozo" },
  };
  cache.set(JAIL_BID, interior);
  return interior;
}

// Paredes, muebles y gente de una habitación a partir de su plantilla
function buildRoom(bid, w, h, template) {
  const solid = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i === 0 || j === 0 || i === w - 1 || j === h - 1) solid[j * w + i] = 1;
  const door = [Math.floor(w / 2), h - 1], spawn = [door[0], h - 2];
  const items = [], people = [], anchors = {};

  // Constructor de la habitación que usan las plantillas (ver interiors.js)
  const blocksEntry = (x, y, iw, ih) => x < spawn[0] + 1 && x + iw > spawn[0] && y < spawn[1] + 1 && y + ih > spawn[1] - 1;
  const R = {
    put(t, x, y, iw = 1, ih = 1, extra = {}) {
      const look = ITEM_LOOK[t];
      const isSolid = look.solid !== false;
      if (isSolid && blocksEntry(x, y, iw, ih)) return;      // la entrada siempre queda libre
      items.push({ t, x, y, w: iw, h: ih, seed: hash(bid * 13 + items.length, 77), ...extra });
      if (!isSolid) return;
      for (let j = Math.floor(y); j < Math.ceil(y + ih); j++)
        for (let i = Math.floor(x); i < Math.ceil(x + iw); i++)
          if (i >= 0 && j >= 0 && i < w && j < h) solid[j * w + i] = 1;
    },
    person(role, x, y, extra = {}) { people.push({ role, x: x * T, y: y * T, face: extra.face || [0, 1], sit: !!extra.sit }); },
    keeper(x, y) { anchors.keeper = [x * T, y * T]; },
    back(x, y) { anchors.back = [(x + 0.5) * T, (y + 0.5) * T]; },
    r: k => hash(bid * 17 + k, 911),
  };
  template(R, w, h);
  if (!anchors.back) anchors.back = [(1 + 0.5) * T, (1 + 0.5) * T];
  return { solid, items, people, anchors, door, spawn };
}

// ¿Choca un rectángulo (centrado en cx,cy, medio lado hs) con las paredes o muebles?
export function hitsInterior(interior, cx, cy, hs) {
  const l = cx - hs, r = cx + hs, t = cy - hs, btm = cy + hs;
  const x0 = Math.floor(l / T), x1 = Math.floor((r - 0.01) / T);
  const y0 = Math.floor(t / T), y1 = Math.floor((btm - 0.01) / T);
  if (x0 < 0 || y0 < 0 || x1 >= interior.w || y1 >= interior.h) return true;
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (interior.solid[j * interior.w + i]) return true;
  return false;
}
