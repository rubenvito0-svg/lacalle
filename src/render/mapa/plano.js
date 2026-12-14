/* =====================================================================
   PLANO DEL BARRIO — las imágenes de fondo del mapa y del minimapa.
   Se dibujan una sola vez (S px por casilla) en dos versiones:
     - de día: plano antiguo de València, papel crema, manzanas de color
       teja, calles blancas y jardines verdes;
     - de noche: azul marino, ventanas encendidas y el halo de las farolas.
   El mapa mezcla las dos según la luz del día (sim/clock.js).
   Solo lee datos del mapa (data/map.js): nada del estado de la partida.
   ===================================================================== */
import { COLS, ROWS } from "../../config.js";
import { GRID, ROAD, WALK, BUILD, PLAZA, TREE, WATER, PROP, DIRT, GRASS, MEDIAN, BUILDINGS, TREES, LAMPS, INTERSECTIONS } from "../../data/map.js";
import { hash } from "../../util.js";

export const S = 10;   // píxeles por casilla en las imágenes base

export const PALETTE = {
  day: {
    paper: "#efe2c4", road: "#fbf6ea", walk: "#e6d7b6", plaza: "#eedcaa", grass: "#b9c98e", tree: "#6f8f4e", treeHi: "#9bb874",
    water: "#86bfd6", dirt: "#d8bf8e", median: "#a3bb7b", curb: "#c9b38a", edge: "#7d5a3e", zebra: "#e9dfc9",
    build: { antic: "#d69c6c", eixample: "#dbbd90", residencial: "#cdb2a2", obrer: "#c98b6b", industrial: "#bcae9b" },
    shop: "#e9c48c", special: { mercat: "#d7b47a", esglesia: "#e6d6b4" },
    ink: "#5b3a22", inkSoft: "rgba(91,58,34,.55)", halo: "rgba(251,246,234,.85)",
    fog: "#e7d6b0", hatch: "rgba(125,90,62,.22)",
  },
  night: {
    paper: "#0c1220", road: "#1d2742", walk: "#161e35", plaza: "#1f2a46", grass: "#142a22", tree: "#0e2219", treeHi: "#1c3a2a",
    water: "#12344d", dirt: "#221f2a", median: "#173222", curb: "#2a3658", edge: "#3d4f80", zebra: "#26314f",
    build: { antic: "#2b3456", eixample: "#2e385c", residencial: "#2a3355", obrer: "#2b3152", industrial: "#272d42" },
    shop: "#3b3656", special: { mercat: "#3a3a5c", esglesia: "#3c3f62" },
    ink: "#cdd8ff", inkSoft: "rgba(205,216,255,.55)", halo: "rgba(12,18,32,.85)",
    fog: "#0a0f1b", hatch: "rgba(120,140,200,.16)",
  },
};

const TILE_KEY = { [ROAD]: "road", [WALK]: "walk", [BUILD]: "walk", [PLAZA]: "plaza", [TREE]: "grass", [WATER]: "water", [PROP]: "walk", [DIRT]: "dirt", [GRASS]: "grass", [MEDIAN]: "median" };

const cache = {};
export function planoImage(mode) {
  if (cache[mode]) return cache[mode];
  const P = PALETTE[mode], night = mode === "night";
  const c = document.createElement("canvas");
  c.width = COLS * S; c.height = ROWS * S;
  const g = c.getContext("2d");
  const tile = (i, j) => (GRID[j] && GRID[j][i] !== undefined ? GRID[j][i] : -1);

  // 1) Suelo casilla a casilla
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    g.fillStyle = P[TILE_KEY[GRID[j][i]]] || P.paper;
    g.fillRect(i * S, j * S, S, S);
  }
  // Textura: adoquines en plazas, grava en solares
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const t = GRID[j][i];
    if (t === PLAZA) {
      g.fillStyle = night ? "rgba(255,255,255,.03)" : "rgba(125,90,62,.08)";
      if ((i + j) % 2 === 0) g.fillRect(i * S, j * S, S, S);
    } else if (t === DIRT) {
      g.fillStyle = night ? "rgba(255,255,255,.06)" : "rgba(90,60,30,.18)";
      for (let k = 0; k < 4; k++) g.fillRect(i * S + hash(i * 4 + k, j) * (S - 1), j * S + hash(j * 4 + k, i) * (S - 1), 1, 1);
    }
  }
  // 2) Bordillos: línea fina donde la calzada toca la acera
  g.fillStyle = P.curb;
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    if (GRID[j][i] !== ROAD) continue;
    if (tile(i, j - 1) !== ROAD && tile(i, j - 1) >= 0 && tile(i, j - 1) !== MEDIAN) g.fillRect(i * S, j * S, S, 1);
    if (tile(i, j + 1) !== ROAD && tile(i, j + 1) >= 0 && tile(i, j + 1) !== MEDIAN) g.fillRect(i * S, j * S + S - 1, S, 1);
    if (tile(i - 1, j) !== ROAD && tile(i - 1, j) >= 0 && tile(i - 1, j) !== MEDIAN) g.fillRect(i * S, j * S, 1, S);
    if (tile(i + 1, j) !== ROAD && tile(i + 1, j) >= 0 && tile(i + 1, j) !== MEDIAN) g.fillRect(i * S + S - 1, j * S, 1, S);
  }
  // Pasos de cebra a la entrada de cada cruce
  g.fillStyle = P.zebra;
  for (const it of INTERSECTIONS) {
    const x0 = it.tx * S, y0 = it.ty * S, w = it.tw * S, h = it.th * S;
    for (let k = 1; k < w; k += 3) { g.fillRect(x0 + k, y0 - 4, 1.5, 3); g.fillRect(x0 + k, y0 + h + 1, 1.5, 3); }
    for (let k = 1; k < h; k += 3) { g.fillRect(x0 - 4, y0 + k, 3, 1.5); g.fillRect(x0 + w + 1, y0 + k, 3, 1.5); }
  }

  // 3) Edificios: cada finca con el color de su barrio, perfil grabado y patio
  for (const b of BUILDINGS) {
    const x = b.x * S, y = b.y * S, w = b.w * S, h = b.h * S;
    let col = (P.special[b.kind]) || (b.name && b.kind !== "finca" ? P.shop : P.build[b.style] || P.build.antic);
    g.fillStyle = col; g.fillRect(x, y, w, h);
    // un poco de variación para que no parezca un bloque plano
    g.fillStyle = hash(b.x, b.y * 3) < 0.5 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)";
    g.fillRect(x, y, w, h);
    // sombra al sur-este (luz de la mañana valenciana)
    g.fillStyle = night ? "rgba(0,0,0,.35)" : "rgba(80,50,30,.25)";
    g.fillRect(x + 1, y + h, w, 2); g.fillRect(x + w, y + 1, 2, h);
    g.strokeStyle = P.edge; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.strokeStyle = night ? "rgba(140,160,220,.15)" : "rgba(125,90,62,.28)";
    g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    // patio de luces en las fincas grandes
    if (b.w >= 5 && b.h >= 5 && b.kind === "finca") {
      g.fillStyle = night ? "rgba(0,0,0,.35)" : "rgba(125,90,62,.22)";
      g.fillRect(x + w / 2 - 3, y + h / 2 - 3, 6, 6);
    }
    if (night) {   // ventanas encendidas
      const n = Math.floor(b.w * b.h * 0.6);
      for (let k = 0; k < n; k++) {
        const r = hash(b.x * 31 + k, b.y * 17 + k * 3);
        if (r > 0.55) continue;
        g.fillStyle = r < 0.08 ? "rgba(160,200,255,.75)" : "rgba(255,214,140,.8)";
        g.fillRect(x + 2 + Math.floor(hash(k, b.x + b.y) * (w - 5)), y + 2 + Math.floor(hash(b.y, k * 7 + b.x) * (h - 5)), 2, 2);
      }
    }
  }

  // 4) Árboles: copas redondas con brillo
  for (const [i, j] of TREES) {
    const cx = (i + 0.5) * S, cy = (j + 0.5) * S, r = S * (0.42 + hash(i, j) * 0.12);
    g.fillStyle = night ? "rgba(0,0,0,.3)" : "rgba(60,50,20,.25)";
    g.beginPath(); g.arc(cx + 1.5, cy + 1.5, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = P.tree; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = P.treeHi; g.beginPath(); g.arc(cx - r * 0.3, cy - r * 0.3, r * 0.45, 0, Math.PI * 2); g.fill();
  }

  // 5) De noche, el halo de cada farola
  if (night) {
    g.globalCompositeOperation = "lighter";
    for (const L of LAMPS) {
      const cx = L.x * S, cy = L.y * S, r = S * 1.6;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, "rgba(255,190,100,.26)"); gr.addColorStop(0.5, "rgba(255,190,100,.1)"); gr.addColorStop(1, "rgba(255,190,100,0)");
      g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#ffe2a8";
    for (const L of LAMPS) g.fillRect(L.x * S - 1, L.y * S - 1, 2, 2);
  }
  cache[mode] = c;
  return c;
}

// Mezcla de dos colores "#rrggbb" (t = 0 → a, 1 → b)
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
