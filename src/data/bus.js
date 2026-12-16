/* =====================================================================
   AUTOBUSES DEL BARRI — solo datos.
   Las marquesinas salen del mapa (STOPS, en las aceras de las avenidas).
   Cada avenida es una línea de la EMT y cada barrio tiene una parada
   "principal" (la más cercana a su centro): son los destinos del bus.
   Lógica: sim/bus.js. Marquesina y bus en 3D: render/three3d.js.
   ===================================================================== */
import { T } from "../config.js";
import { STOPS, LANES, DISTRICTS, districtAt } from "./map.js";
import { STREET } from "./interiorgen.js";

export const FARE = 1.5;                 // billete sencillo (€)
export const RIDE_TIME = 5.5;            // segundos de viaje que se ven antes del fundido
export const WAIT_MAX = 40;              // si el bus no llega en este tiempo, se deja de esperar
export const BOARD_R = 3.2 * T;          // a esta distancia de la marquesina te subes
export const LEAVE_R = 9 * T;            // si te alejas más, dejas de esperar
export const DWELL = { normal: 3.2, ride: 9, bajada: 2.6 };   // segundos con las puertas abiertas

// Una línea por avenida, con su número y su color (el del letrero de la parada)
export const LINES = {
  "Avinguda del Regne":      { n: 1, color: "#d94a3a" },
  "Avinguda del Port":       { n: 2, color: "#2f7fc1" },
  "Avinguda del Túria":      { n: 3, color: "#3fa05a" },
  "Avinguda dels Tarongers": { n: 4, color: "#e0a020" },
};
const lineOf = street => LINES[street] || { n: 9, color: "#c43b3b" };
const short = street => street.replace("Avinguda dels ", "Av. dels ").replace("Avinguda del ", "Av. del ");

// Paradas: un punto con el que hablar (E) delante de cada marquesina
export const BUS_STOPS = STOPS.map((s, i) => {
  // la marquesina ocupa 2 casillas a lo largo de la acera: su centro
  const cx = s.axis === "h" ? s.x + 1 : s.x + 0.5, cy = s.axis === "h" ? s.y + 0.5 : s.y + 1;
  const D = districtAt(cx, cy);
  // carril pegado al bordillo de esta acera: ahí para el bus
  const curb = (s.axis === "h" ? cy : cx) * T;
  let lane = -1, best = Infinity;
  LANES.forEach((L, k) => {
    if (L.street !== s.line || L.axis !== s.axis) return;
    const d = Math.abs(L.c - curb);
    if (d < best) { best = d; lane = k; }
  });
  const L = lineOf(s.line);
  // donde se espera: en la acera, un paso hacia dentro desde la marquesina
  const inX = s.axis === "v" ? s.dir : 0, inY = s.axis === "h" ? s.dir : 0;
  return {
    id: `parada-${i}`, kind: "busstop", area: STREET, idx: i,
    name: `Parada de la línea ${L.n}`, line: L.n, lineColor: L.color, street: s.line, streetShort: short(s.line),
    x: cx * T, y: cy * T,
    waitX: (cx + inX * 0.9) * T, waitY: (cy + inY * 0.9) * T,
    axis: s.axis, side: s.dir, lane,
    along: (s.axis === "h" ? cx : cy) * T,     // dónde se para el bus, a lo largo de la calle
    district: D.id, districtName: D.name,
  };
});

// Parada principal de cada barrio: la más cercana a su centro
export const HUBS = DISTRICTS.map(D => {
  const cx = (D.x + D.w / 2) * T, cy = (D.y + D.h / 2) * T;
  let best = null, bd = Infinity;
  for (const s of BUS_STOPS) {
    const d = (s.x - cx) ** 2 + (s.y - cy) ** 2 + (s.district === D.id ? 0 : 1e9);
    if (d < bd) { bd = d; best = s; }
  }
  return best && { district: D.id, name: D.name, stop: best.idx };
}).filter(Boolean);

// Paradas de cada carril, para que los buses de línea paren en todas (ordenadas a lo largo)
export const STOPS_BY_LANE = {};
for (const s of BUS_STOPS) if (s.lane >= 0) (STOPS_BY_LANE[s.lane] = STOPS_BY_LANE[s.lane] || []).push(s);
for (const k in STOPS_BY_LANE) STOPS_BY_LANE[k].sort((a, b) => a.along - b.along);

// Lo que se ve por la ventanilla (se elige uno al llegar)
export const RIDE_LINES = [
  "Una señora con carro de la compra te cuenta la vida de toda su escalera. Entera.",
  "Un chaval lleva reguetón a todo volumen en el altavoz del móvil. El conductor ni se inmuta.",
  "Dos jubilados discuten si el Valencia baja este año. No se ponen de acuerdo ni en el año.",
  "El conductor pega un frenazo y medio autobús acaba abrazado. Nadie dice nada. Así es el amor en la EMT.",
  "Un perro en un transportín te mira fijamente todo el viaje. Sabe algo.",
  "Huele a churros. No sabes de dónde sale, pero el viaje se hace más corto.",
  "Te sientas al lado de una estudiante que repasa apuntes de anatomía. Ahora sabes cómo se llama el hueso de la oreja.",
  "El revisor sube, mira los billetes, te mira a ti, y se baja en la siguiente. Menos mal que has pagado.",
];
