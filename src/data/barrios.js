/* =====================================================================
   AMBIENTE DE CADA BARRIO — solo datos y decorado (no toca la simulación).
   Cada barrio del mapa (DISTRICTS en district.js) tiene su personalidad:
     arbol     especie de los árboles (naranjos, plátanos, palmeras...)
     farola    modelo de farola y color de su luz por la noche
     tinte     un toque de color en la luz del cielo (de día y de noche)
     lema      lo que pone el cartel al entrar en el barrio
   Y aquí se genera, SIEMPRE IGUAL (hash por casilla), el decorado que
   distingue las calles: árboles de alcorque, macetas, contenedores,
   bicis, motos aparcadas, sillas "a la fresca", palés, bidones,
   columnas de carteles y guirnaldas de bombillas.
   El decorado no es sólido y no cambia la rejilla del mapa: el servidor
   y las partidas guardadas no se enteran. Solo lo pintan los renders.
   ===================================================================== */
import { COLS, ROWS } from "../config.js";
import { hash } from "../util.js";
import { GRID, ROAD, WALK, BUILD, BUILDINGS, LAMPS, STOPS, PROPS, LOCAL_DEFS, STREETS, BLOCKS, districtAt } from "./map.js";

// Modelos de farola: altura, color del metal y color de la luz
export const FAROLAS = {
  fernandino: { alto: 2.7, metal: "#2e2e30", cristal: "#fff0c0", luz: "#ffb866", charco: "#ffa850" },   // farol clásico de forja
  isabelina:  { alto: 2.9, metal: "#1f2a24", cristal: "#fff6dc", luz: "#ffd9a0", charco: "#ffcf8a" },   // farol sobre columna, señorial
  led:        { alto: 3.1, metal: "#8a9096", cristal: "#eef4ff", luz: "#dfe8ff", charco: "#cfdcff" },   // farola moderna, luz fría
  baculo:     { alto: 3.0, metal: "#7a7e82", cristal: "#ffe2b0", luz: "#ffb060", charco: "#ff9e48" },   // báculo de los 70
  sodio:      { alto: 3.8, metal: "#6c7074", cristal: "#ffd08a", luz: "#ff8c2a", charco: "#ff7a1a" },   // vapor de sodio, naranja
};

export const BARRIOS = {
  vella: {
    arbol: "naranjo", farola: "fernandino",
    tinte: { dia: "#ffd9b0", noche: "#4a3a6a", fuerza: 0.18 },
    lema: "adoquines, naranjos y campanas",
  },
  eixample: {
    arbol: "platano", farola: "isabelina",
    tinte: { dia: "#fff4e0", noche: "#2e3a66", fuerza: 0.1 },
    lema: "fincas señoriales y plátanos de sombra",
  },
  sequia: {
    arbol: "palmera", farola: "led",
    tinte: { dia: "#e0f4d8", noche: "#26405a", fuerza: 0.16 },
    lema: "bloques, palmeras y el rumor de la acequia",
  },
  vicent: {
    arbol: "ficus", farola: "baculo",
    tinte: { dia: "#f4e2c8", noche: "#3a3450", fuerza: 0.14 },
    lema: "ladrillo, contenedores y vecinas a la fresca",
  },
  port: {
    arbol: "palmera", farola: "sodio",
    tinte: { dia: "#cfe0f0", noche: "#4a3a30", fuerza: 0.22 },
    lema: "naves, salitre y gaviotas",
  },
  teatre: {
    arbol: "jacaranda", farola: "fernandino",
    tinte: { dia: "#ffe0ea", noche: "#4a2e66", fuerza: 0.18 },
    lema: "carteles, jacarandas y luces de verbena",
  },
};
export const barrioDe = d => BARRIOS[d && d.id] || BARRIOS.vella;
export const barrioAt = (i, j) => barrioDe(districtAt(i, j));

// Especie de un árbol del mapa: la del barrio, salvo en el jardín (pinos y plátanos)
const PARKS = BLOCKS.filter(b => b.type === "park");
export function especieAt(i, j) {
  if (PARKS.some(b => i >= b.x && i < b.x + b.w && j >= b.y && j < b.y + b.h)) return hash(i * 5, j * 3) < 0.5 ? "pino" : "platano";
  return barrioAt(i, j).arbol;
}

/* ---------- Decorado de las calles ---------- */
// Cada pieza: { type, x, y (casilla, con decimales), rot (radianes), ... }
function generateDecor() {
  const out = [];
  const at = (i, j) => (i < 0 || j < 0 || i >= COLS || j >= ROWS) ? BUILD : GRID[j][i];
  const busy = new Set();                     // casillas que ya tienen algo
  const key = (i, j) => i + "," + j;
  for (const l of LAMPS) busy.add(key(Math.floor(l.x), Math.floor(l.y)));
  for (const s of STOPS) { busy.add(key(s.x, s.y)); busy.add(key(s.axis === "h" ? s.x + 1 : s.x, s.axis === "h" ? s.y : s.y + 1)); }
  for (const p of PROPS) busy.add(key(p.x, p.y));
  for (const l of LOCAL_DEFS) busy.add(key(Math.floor(l.x), Math.floor(l.y)));
  for (const b of BUILDINGS) {                 // delante de cada puerta: libre
    const [dx, dy, s] = b.door;
    const [fx, fy] = s === "N" ? [dx, dy - 1] : s === "S" ? [dx, dy + 1] : s === "W" ? [dx - 1, dy] : [dx + 1, dy];
    for (let a = -1; a <= 1; a++) busy.add(s === "N" || s === "S" ? key(fx + a, fy) : key(fx, fy + a));
  }
  const fincaDoors = BUILDINGS.filter(b => b.finca && !b.core);

  // Por cada casilla de acera: ¿da a una fachada? ¿da a la calzada? (y hacia dónde)
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (let j = 1; j < ROWS - 1; j++) for (let i = 1; i < COLS - 1; i++) {
    if (GRID[j][i] !== WALK || busy.has(key(i, j))) continue;
    const d = districtAt(i, j);
    if (!d) continue;
    const roads = DIRS.filter(([a, b]) => at(i + a, j + b) === ROAD);
    const walls = DIRS.filter(([a, b]) => at(i + a, j + b) === BUILD);
    if (roads.length > 1) continue;                       // esquina de cruce
    const r = hash(i * 17 + 3, j * 29 + 7), r2 = hash(j * 13 + 1, i * 31 + 5);
    // pegado a la pared (mirando a la calle) o en el bordillo
    const wall = walls[0], road = roads[0];
    const nearWall = wall && { x: i + 0.5 + wall[0] * 0.34, y: j + 0.5 + wall[1] * 0.34, rot: Math.atan2(-wall[0], -wall[1]) };
    // posición a lo largo de la calle (para repartir árboles y cosas con ritmo)
    const along = road ? (road[0] ? j : i) : 0;
    const id = d.id;
    // Nada en el bordillo junto a un cruce: ahí se espera para cruzar por el paso de cebra
    // (con las aceras dobles, la casilla de la esquina y la de antes)
    const nearCrossing = road && [1, 2].some(k => road[0]
      ? at(i, j - k) === ROAD || at(i, j + k) === ROAD
      : at(i - k, j) === ROAD || at(i + k, j) === ROAD);
    const curb = road && !nearCrossing && { x: i + 0.5 + road[0] * 0.3, y: j + 0.5 + road[1] * 0.3, rot: Math.atan2(road[0], road[1]) };

    // Árboles de alcorque en el bordillo, alternando con las farolas
    if (curb) {
      const every = id === "eixample" || id === "teatre" ? 6 : id === "sequia" || id === "vicent" ? 12 : 0;
      if (every && along % every === 0 && r < 0.9) { out.push({ type: "arbol", sp: barrioDe(d).arbol, x: curb.x, y: curb.y, rot: r * 6 }); continue; }
    }

    if (id === "vella" || id === "teatre") {
      // macetas y geranios pegados a la fachada
      if (nearWall && r < (id === "vella" ? 0.16 : 0.08)) { out.push({ type: "maceta", ...nearWall, n: 1 + Math.floor(r2 * 3) }); continue; }
    }
    if (id === "teatre") {
      if (curb && r > 0.965) { out.push({ type: "columna", ...curb }); continue; }      // columna de carteles
      if (nearWall && r > 0.93) { out.push({ type: "moto", ...nearWall, color: ["#c43b3b", "#2a4f8a", "#e0c050", "#1d1d1d"][Math.floor(r2 * 4)] }); continue; }
    }
    if (id === "eixample") {
      if (curb && r > 0.955) { out.push({ type: "bicis", ...curb, n: 2 + Math.floor(r2 * 3) }); continue; }
      if (nearWall && r < 0.05) { out.push({ type: "jardinera", ...nearWall, verde: true }); continue; }
    }
    if (id === "sequia") {
      if (curb && r < 0.09) { out.push({ type: "jardinera", ...curb }); continue; }
      if (curb && r > 0.965) { out.push({ type: "contenedores", ...curb, n: 3 }); continue; }
    }
    if (id === "vicent") {
      if (curb && r > 0.93) { out.push({ type: "contenedores", ...curb, n: 3 + Math.floor(r2 * 2) }); continue; }
      if (nearWall && r < 0.06) { out.push({ type: "moto", ...nearWall, color: ["#c43b3b", "#e9e9e9", "#3a6a3a", "#1d1d1d"][Math.floor(r2 * 4)] }); continue; }
    }
    if (id === "port") {
      if (nearWall && r < 0.14) { out.push({ type: r < 0.07 ? "pales" : "bidones", ...nearWall, n: 1 + Math.floor(r2 * 3) }); continue; }
      if (curb && r > 0.9) { out.push({ type: "valla", ...curb }); continue; }
    }
  }

  // Sillas "a la fresca" junto a algunos portales de Sant Vicent y el Teatre
  for (const b of fincaDoors) {
    if (b.district !== "vicent" && b.district !== "teatre") continue;
    const [dx, dy, s] = b.door;
    if (s !== "N" && s !== "S") continue;
    if (hash(b.x * 7, b.y * 11) > 0.3) continue;
    const fy = s === "N" ? dy - 1 : dy + 1, side = hash(b.y, b.x) < 0.5 ? -1 : 1;
    const ci = dx + side * 2;
    if (at(ci, fy) !== WALK) continue;
    const y = fy + 0.5 + (s === "N" ? 0.3 : -0.3);
    // ni encima de una moto, una maceta o una papelera
    if (out.some(o => o.type !== "guirnalda" && Math.abs(o.x - (ci + 0.55)) < 0.8 && Math.abs(o.y - y) < 0.7)) continue;
    if (PROPS.some(p => ci >= p.x - 1 && ci <= p.x + (p.w || 1) && fy >= p.y && fy < p.y + (p.h || 1))) continue;
    out.push({ type: "silla", x: ci + 0.3, y, rot: s === "N" ? Math.PI : 0, color: hash(b.x, 5) < 0.5 ? "#e9e4d6" : "#b08a5a" });
    out.push({ type: "silla", x: ci + 0.8, y, rot: s === "N" ? Math.PI + 0.4 : -0.4, color: "#b08a5a" });
  }

  // Guirnaldas de bombillas cruzando las calles del Teatre (de acera a acera)
  for (const s of STREETS) {
    if (s.kind !== "calle") continue;
    const len = s.axis === "h" ? COLS : ROWS;
    for (let k = 2; k < len - 2; k += 4) {
      const [i, j] = s.axis === "h" ? [k, s.y] : [s.x, k];
      if (districtAt(i, j).id !== "teatre") continue;
      const a = s.axis === "h" ? [i, s.y - 1] : [s.x - 1, j], b = s.axis === "h" ? [i, s.y + s.h] : [s.x + s.w, j];
      if (at(a[0], a[1]) !== WALK || at(b[0], b[1]) !== WALK) continue;   // no sobre los cruces
      // de fachada a fachada si la hay (las bombillas cuelgan a 3 m)
      const x1 = s.axis === "h" ? i + 0.5 : a[0] + 0.15, y1 = s.axis === "h" ? a[1] + 0.15 : j + 0.5;
      const x2 = s.axis === "h" ? i + 0.5 + (hash(i, j) - 0.5) * 1.5 : b[0] + 0.85, y2 = s.axis === "h" ? b[1] + 0.85 : j + 0.5 + (hash(j, i) - 0.5) * 1.5;
      out.push({ type: "guirnalda", x: x1, y: y1, x2, y2 });
    }
  }
  return out;
}

export const DECOR = generateDecor();
