/* =====================================================================
   MOVERSE POR VALÈNCIA — solo datos (fase 13 de la hoja de ruta).
   Lo que cuesta y lo que corre cada cosa, y dónde están los sitios:
   estaciones de Valenbisi, talleres, gasolineras, paradas de taxi, el
   depósito de la grúa y los controles de alcoholemia de la noche.
   La lógica está en sim/transporte.js (dos ruedas, taxi, multas, carreras)
   y en sim/bus.js (bonos, colarse, revisor, carteristas y asientos).
   Los sitios se colocan siempre igual (sin azar): online todos ven lo mismo.
   ===================================================================== */
import { T } from "../config.js";
import { PLACE } from "./characters.js";
import { ox, oy, INTERSECTIONS, GRID, ROAD } from "./map.js";
import { BUS_STOPS, HUBS } from "./bus.js";
import { GIG_SPOTS } from "./gigs.js";
import { SCENE_PROPS } from "./scenes.js";

/* ---------- Autobús ---------- */
export const BUS = {
  bono: { viajes: 10, price: 10 },           // bono de 10 viajes
  abono: { dias: 30, price: 30 },            // abono "mensual": 30 días del juego
  // minutos (del juego) entre bus y bus de la misma línea
  freq: { punta: 5, normal: 8, noche: 25 },
  // hora punta (h del juego): más gente, más carteristas
  punta: [[7.5, 9.5], [13.5, 15], [18, 20.5]],
  nocturno: [23, 6],                          // de 23 a 6 van los búhos (N1, N2...)
  multa: 50,                                  // colarse y que te pille el revisor
  revisor: { dia: 0.35, noche: 0.15 },        // probabilidad de que suba en un viaje
  sueco: 0.35,                                // hacerte el sueco y que cuele
  carterista: { pie: 0.3, sentado: 0.12 },    // que te birlen algo en hora punta
  robo: { base: 0.55, cash: [8, 30] },        // tú de carterista en el bus
};

/* ---------- Vehículos de dos ruedas ----------
   speed: multiplica la velocidad de andar. drain: lo que se gasta por cada px recorrido
   (batería del patinete o gasolina del ciclomotor, de 100 a 0). robo: probabilidad de que
   te lo levanten cada vez que se comprueba (cada ~20 s) si está aparcado sin candado / con él. */
export const VEH = {
  bici:      { name: "Bici",                 speed: 1.55, price: 90,  robo: [0.08, 0.01], color: "#2a6fb8", calzada: false },
  valenbisi: { name: "Valenbisi",            speed: 1.45, robo: [0.06, 0.06], color: "#d8262f", calzada: false },
  patin:     { name: "Patinete eléctrico",   speed: 1.75, price: 240, robo: [0.07, 0.01], color: "#1d1d1d", drain: 0.0016, calzada: false },
  ciclo:     { name: "Ciclomotor",           speed: 2.2,  price: 520, robo: [0.01, 0.01], color: "#c43b3b", drain: 0.001, calzada: true },
};
export const VEH_ORDER = ["bici", "patin", "ciclo"];    // lo que vende el taller
export const CANDADO = 12, CASCO = 25;
export const TUNING = { price: 120, speed: 1.1, colores: ["#e0a020", "#1f5fd6", "#3fa05a", "#d94aa0", "#f2f2f2", "#141414"] };
export const REPARAR = { bici: 0.3, valenbisi: 0, patin: 0.5, ciclo: 1.2 };     // € por punto de daño
export const SIN_GAS = 0.5;                  // sin batería, sin gasolina o destrozado: a empujones
export const VALENBISI = { viaje: 2, abono: { dias: 30, price: 18 }, recogida: 5, tiempo: 70 };
export const GASOLINA = { litros: 6, precioLitro: 1.7, carga: 2 };   // depósito del ciclomotor y cargar el patinete
export const RECARGA_TALLER = 3;

/* ---------- Taxi ---------- */
export const TAXI = { bajada: 3, porCasilla: 0.06, noche: 1.25, color: "#3fbf5f" };

/* ---------- Normas y multas ---------- */
export const MULTAS = {
  semaforo: { ciclo: 90, bici: 30, patin: 30, valenbisi: 30 },
  direccion: 60,          // ciclomotor por dirección prohibida
  casco: 80,              // ciclomotor sin casco
  alcohol: 200,           // positivo en el control (y el ciclomotor, al depósito)
  grua: 60,               // sacar el ciclomotor del depósito
  dobleFila: 40,          // la multa por dejarlo en la calzada
};
export const ALCOHOLEMIA = { limite: 25, horas: [22, 6] };    // a partir de "Contentillo" (data/ocio.js) das positivo
export const GRUA = { tras: 45 };                             // segundos aparcado en la calzada hasta que llega la grúa
export const ACCIDENTE = { dmg: [18, 32], vMin: 30 };         // golpe contra un coche que va a más de vMin

/* ---------- Carrera de motos por las calles ---------- */
export const CARRERA = { entry: 30, prize: [120, 200], rival: 0.92, margen: 6, rep: 2 };

/* ---------- Sitios ---------- */
// Pone una cosa en una casilla libre cerca de (i, j) y la pinta como decorado (data/scenes.js)
function put(type, i, j, rot = 0) {
  const [x, y] = PLACE.freeNear(i, j);
  SCENE_PROPS.push({ type, x, y, w: 1, h: 1, rot, solid: false });
  return [x, y];
}
const tilePx = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
// Un poco más allá de una marquesina, a lo largo de la acera
function besideStop(idx, k) {
  const s = BUS_STOPS[idx];
  const i = Math.floor(s.x / T), j = Math.floor(s.y / T);
  return s.axis === "h" ? [i + k, j] : [i, j + k];
}

export const TPOINTS = [];
const point = (id, type, name, tile, extra = {}) => { TPOINTS.push({ id, kind: "tpunto", type, name, area: "street", ...tilePx(tile), ...extra }); };

// Valenbisi: una estación al lado de la parada principal de cada barrio
for (const h of HUBS) point(`valenbisi-${h.district}`, "valenbisi", `Estación de Valenbisi (${h.name})`,
  put("valenbisi", ...besideStop(h.stop, 4)), { district: h.district });

// Talleres de motos y bicis (en los talleres de verdad del mapa)
const tallerVella = PLACE.shopIn("vella", ["taller"], 0, null, true);
const tallerPort = PLACE.shopIn("port", ["taller"], 0, null, true);
point("taller-vella", "taller", "Taller Motos Vicent (Ciutat Vella)", put("taller", ...tallerVella[0]));
point("taller-port", "taller", "Taller Hnos. Ribes (El Port)", put("taller", ...tallerPort[0]));

// Gasolineras: junto a dos avenidas
const gasEix = HUBS.find(h => h.district === "eixample"), gasSeq = HUBS.find(h => h.district === "sequia");
point("gasolinera-regne", "gasolinera", "Gasolinera de l'Avinguda del Regne", put("surtidor", ...besideStop(gasEix.stop, -6)));
point("gasolinera-tarongers", "gasolinera", "Gasolinera de l'Avinguda dels Tarongers", put("surtidor", ...besideStop(gasSeq.stop, -6)));

// Paradas de taxi en las plazas grandes
point("taxi-llum", "taxi", "Parada de taxis (Plaça de la Llum)", put("taxi", ...PLACE.zoneSpot("Plaça de la Llum", 0.9, 0.1)));
point("taxi-mercat", "taxi", "Parada de taxis (Plaça del Mercat)", put("taxi", ...PLACE.zoneSpot("Plaça del Mercat", 0.05, 0.1)));
point("taxi-redona", "taxi", "Parada de taxis (Plaça Redona)", put("taxi", ...PLACE.zoneSpot("Plaça Redona", 0.1, 0.9)));
point("taxi-esglesia", "taxi", "Parada de taxis (Plaça de l'Església)", put("taxi", ...PLACE.zoneSpot("Plaça de l'Església", 0.1, 0.1)));

// Depósito municipal de la grúa, en El Port
point("deposito", "deposito", "Depósito municipal de vehículos", put("deposito", ...PLACE.zoneSpot("Solar de les Fonts", 0.8, 0.3)));

// Controles de alcoholemia (solo de noche): en las paradas principales de dos avenidas
const ctrlA = HUBS.find(h => h.district === "vella"), ctrlB = HUBS.find(h => h.district === "teatre");
export const CONTROLES = [ctrlA, ctrlB].filter(Boolean).map((h, k) => {
  const [x, y] = PLACE.freeNear(...besideStop(h.stop, k ? 8 : -9));
  return { id: `control-${k}`, name: `Control de alcoholemia (${h.name})`, ...tilePx([x, y]), R: 3.5 * T };
});

export const tpointById = id => TPOINTS.find(t => t.id === id) || null;

/* ---------- Circuito de la carrera ----------
   Sale de las carreras ilegales del Port (data/gigs.js) y da una vuelta por los cruces
   de alrededor: un cruce por cada "sector" (como las horas de un reloj), ordenados por ángulo. */
function circuit() {
  const g = GIG_SPOTS.find(s => s.type === "carreras");
  if (!g) return [];
  const cx = g.tx, cy = g.ty;
  const S = 6, best = new Array(S).fill(null);
  for (const X of INTERSECTIONS) {
    const ix = X.tx + X.tw / 2, iy = X.ty + X.th / 2;
    const d = Math.hypot(ix - cx, iy - cy);
    if (d < 12 || d > 42) continue;
    const a = (Math.atan2(iy - cy, ix - cx) + Math.PI) / (2 * Math.PI);
    const k = Math.min(S - 1, Math.floor(a * S));
    const score = Math.abs(d - 26);
    if (!best[k] || score < best[k].score) best[k] = { x: (X.x + X.w / 2), y: (X.y + X.h / 2), score };
  }
  const pts = best.filter(Boolean).map(b => ({ x: b.x, y: b.y }));
  // vuelta a la salida: se sale y se llega a la calzada más cercana a las carreras
  let sx = (g.tx + 0.5) * T, sy = (g.ty + 0.5) * T;
  outer: for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const j = g.ty + dj, i = g.tx + di;
    if (GRID[j] && GRID[j][i] === ROAD) { sx = (i + 0.5) * T; sy = (j + 0.5) * T; break outer; }
  }
  return [...pts, { x: sx, y: sy, meta: true }];
}
export const CIRCUITO = circuit();
export const CIRCUITO_SALIDA = (() => { const g = GIG_SPOTS.find(s => s.type === "carreras"); return g ? { x: (g.tx + 0.5) * T, y: (g.ty + 0.5) * T } : null; })();
export const CHECK_R = 2.4 * T;

/* ---------- Frases ---------- */
export const TALLER_LINES = [
  "Huele a aceite y a café de máquina. La radio pone pasodobles.",
  "Un ciclomotor desmontado en el suelo y un mecánico que no levanta la vista del carburador.",
  "En la pared, un calendario de 2009 y una foto firmada de un piloto que nadie conoce.",
];
export const TAXI_LINES = [
  "El taxista lleva la radio de deportes a tope y opina de todo. De todo.",
  "Bolitas de madera en el asiento y un ambientador de pino que pega más que la coca.",
  "«¿Por la avenida o por dentro? Por dentro, que a estas horas la avenida es un infierno.»",
  "El taxista te cuenta que su cuñado conoce a uno que salió en Gran Hermano.",
];
export const REVISOR = { name: "Revisor de la EMT", color: "#f2c230" };
export const POLI_TRAFICO = { name: "Policía Local (tráfico)", color: "#4d8dff" };
