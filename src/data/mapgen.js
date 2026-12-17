/* =====================================================================
   GENERADOR DEL MAPA
   A partir del trazado de district.js construye, SIEMPRE IGUAL (sin azar
   de partida: usa hash por coordenadas), todo lo que necesita el juego:
     grid        rejilla de casillas (tipo de suelo / sólido)
     districts   barrio de cada casilla (estilo de edificios, aceras y gente)
     buildings   edificios (fincas, bajos comerciales con rótulo, naves...)
     trees, benches, fountains, props, lamps, stops   arbolado y mobiliario
     zones + zoneGrid                   zonas con nombre y visibilidad
     streets, intersections, lanes      calles, cruces y carriles de tráfico
     cars, walkers, locals              coches, peatones y gente "parada"
     labels                             nombres pintados en el suelo
   Así servidor y clientes tienen exactamente el mismo barrio.
   ===================================================================== */
import { T } from "../config.js";
import { OLD_COLS as COLS, OLD_ROWS as ROWS, NEW_COLS, NEW_ROWS, NEW_WIDTH, SRC_X, SRC_Y, INSERTED_X, INSERTED_Y, ox, oy, oRect } from "./ensanche.js";
import { hash } from "../util.js";
import { CORE, CORE_LAYOUT, H_STREETS, V_STREETS, SPECIAL_BLOCKS, DISTRICTS } from "./district.js";
import { STYLES, NAMED_KIND, SIGN_COLORS, ALLEY_NAMES, WALKER_COLORS, CAR_COLORS } from "./names.js";

export const ROAD = 0, WALK = 1, BUILD = 2, PLAZA = 3, TREE = 4, WATER = 5, PROP = 6, DIRT = 7, GRASS = 8, MEDIAN = 9;
export const SOLID = new Set([BUILD, TREE, WATER, PROP, MEDIAN]);
const TILE = { ROAD, WALK, BUILD, PLAZA, TREE, WATER, PROP, DIRT, GRASS, MEDIAN };

const WIDTH = { calle: 2, avenida: 5 };
const RANK = { baja: 0, media: 1, alta: 2 };

// Variantes deterministas
const hh = (a, b) => hash(a * 7 + 13, b * 11 + 5);
const pickH = (arr, a, b) => arr[Math.floor(hh(a, b) * arr.length) % arr.length];

// Carriles de cada tipo de calle: [desplazamiento desde "at", sentido]
// Se circula por la derecha: en horizontales la fila de arriba va al oeste;
// en verticales la columna de la izquierda va al sur.
// Con las calles ensanchadas (ver ensanche.js) cada carril mide casilla y media:
// calle de 3 = 2 carriles; avenida de 7 = 2 carriles, mediana (casilla 3), 2 carriles.
const LANE_LAYOUT = {
  h: { calle: [[0.25, -1], [1.75, 1]], avenida: [[0.25, -1], [1.75, -1], [4.25, 1], [5.75, 1]] },
  v: { calle: [[0.25, 1], [1.75, -1]], avenida: [[0.25, 1], [1.75, 1], [4.25, -1], [5.75, -1]] },
};

// Gente por manzana según el estilo del barrio (el polígono industrial está casi vacío)
const WALKER_DENSITY = { antic: 2.8, eixample: 2.4, obrer: 2.2, residencial: 1.7, industrial: 0.7 };

function generateMap() {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(WALK));
  const inMap = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS;
  const fill = (t, x, y, w, h) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (inMap(i, j)) grid[j][i] = t;
  };
  const out = {
    grid, buildings: [], trees: [], benches: [], fountains: [], props: [], labels: [],
    lamps: [], stops: [], locals: [],
    streets: [], blocks: [], intersections: [], lanes: [], cars: [], walkers: [],
    districts: DISTRICTS,
  };
  const streetZones = [], areaZones = [], coreZones = [];
  const addTree = (i, j) => { if (inMap(i, j)) { grid[j][i] = TREE; out.trees.push([i, j]); } };
  const local = (role, x, y, extra = {}) => out.locals.push({ role, x, y, ...extra });

  /* ---------- 0) Barrios: índice del barrio de cada casilla ---------- */
  out.districtGrid = Array.from({ length: ROWS }, () => new Int8Array(COLS).fill(0));
  for (let k = DISTRICTS.length - 1; k >= 0; k--) {      // el primero de la lista gana
    const d = DISTRICTS[k];
    for (let j = d.y; j < Math.min(ROWS, d.y + d.h); j++)
      for (let i = d.x; i < Math.min(COLS, d.x + d.w); i++) out.districtGrid[j][i] = k;
  }
  const districtOf = (i, j) => DISTRICTS[out.districtGrid[Math.max(0, Math.min(ROWS - 1, j))][Math.max(0, Math.min(COLS - 1, i))]];

  /* ---------- 1) Calles y avenidas ---------- */
  for (const s of H_STREETS) out.streets.push({ ...s, axis: "h", x: 0, y: s.at, w: COLS, h: WIDTH[s.kind] });
  for (const s of V_STREETS) out.streets.push({ ...s, axis: "v", x: s.at, y: 0, w: WIDTH[s.kind], h: ROWS });
  for (const s of out.streets) fill(ROAD, s.x, s.y, s.w, s.h);

  const vCols = new Set(), hRows = new Set();
  for (const s of out.streets) {
    if (s.axis === "v") for (let i = s.x; i < s.x + s.w; i++) vCols.add(i);
    else for (let j = s.y; j < s.y + s.h; j++) hRows.add(j);
  }

  // Mediana arbolada de las avenidas. Se interrumpe en los cruces y también en la
  // casilla de cada lado, que es donde van los pasos de cebra (si no, los cortaría).
  const nearV = i => vCols.has(i) || vCols.has(i - 1) || vCols.has(i + 1);
  const nearH = j => hRows.has(j) || hRows.has(j - 1) || hRows.has(j + 1);
  for (const s of out.streets) {
    if (s.kind !== "avenida") continue;
    if (s.axis === "h") {
      const j = s.y + 2;
      for (let i = 0; i < COLS; i++) {
        if (nearV(i)) continue;
        if (i % 4 === 2 && !nearV(i - 1) && !nearV(i + 1)) addTree(i, j);
        else { grid[j][i] = MEDIAN; if (i % 8 === 0) out.lamps.push({ x: i + 0.5, y: j + 0.5, double: true, ax: 0, az: 1 }); }
      }
    } else {
      const i = s.x + 2;
      for (let j = 0; j < ROWS; j++) {
        if (nearH(j)) continue;
        if (j % 4 === 2 && !nearH(j - 1) && !nearH(j + 1)) addTree(i, j);
        else { grid[j][i] = MEDIAN; if (j % 8 === 0) out.lamps.push({ x: i + 0.5, y: j + 0.5, double: true, ax: 1, az: 0 }); }
      }
    }
  }

  // Zona de cada calle (con la acera de cada lado), partida por barrios: la misma calle
  // es más tranquila al pasar por el puerto que por el centro.
  for (const s of out.streets) {
    const r = s.axis === "h" ? { x: 0, y: s.y - 1, w: COLS, h: s.h + 2 } : { x: s.x - 1, y: 0, w: s.w + 2, h: ROWS };
    for (const d of DISTRICTS) {
      const x0 = Math.max(r.x, d.x), y0 = Math.max(r.y, d.y);
      const x1 = Math.min(r.x + r.w, d.x + d.w), y1 = Math.min(r.y + r.h, d.y + d.h);
      if (x1 <= x0 || y1 <= y0) continue;
      const vis = s.vis || (s.kind === "avenida" ? "alta" : d.streetVis || "media");
      streetZones.push({ name: s.name, district: d.name, vis, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }

  // (los nombres de calle pintados en la calzada se ponen después de ensanchar)

  /* ---------- 2) Manzanas ---------- */
  const bands = (list, size) => {
    const sorted = list.map(s => [s.at, WIDTH[s.kind]]).sort((a, b) => a[0] - b[0]);
    const res = [];
    let start = 0;
    for (const [at, w] of sorted) { if (at > start) res.push([start, at - start]); start = at + w; }
    if (start < size) res.push([start, size - start]);
    return res;
  };

  // Edificio genérico: su aspecto y su tipo de local dependen del barrio
  function addBuilding(x, y, w, h, side, extra = {}) {
    const d = districtOf(x + (w >> 1), y + (h >> 1));
    const st = STYLES[d.style];
    const shop = hh(x * 3 + 1, y * 5 + 2) < st.shop;
    const [f0, f1] = st.floors;
    const floors = f0 + Math.floor(hh(y, x * 2) * (f1 - f0 + 1));
    const [name, kind] = shop ? pickH(st.shops, x, y * 3) : [null, d.style === "industrial" ? "almacen" : "finca"];
    const b = {
      name, kind, style: d.style, district: d.id,
      x, y, w, h, floors,
      color: pickH(st.colors, x * 5, y),
      door: [x + Math.floor(w / 2), side === "N" ? y : y + h - 1, side],
      finca: d.style !== "industrial" && (!shop || floors >= 4),
      graffiti: hh(x + 3, y + 9) < st.graffiti,
      sign: shop ? pickH(SIGN_COLORS, y, x) : undefined,
      ...extra,
    };
    out.buildings.push(b);
    fill(BUILD, b.x, b.y, b.w, b.h);
    return b;
  }

  // Delante de la puerta de un edificio (casilla de acera)
  const doorFront = b => {
    const [dx, dy, s] = b.door;
    return s === "N" ? [dx, dy - 1] : s === "S" ? [dx, dy + 1] : s === "W" ? [dx - 1, dy] : [dx + 1, dy];
  };

  function normalBlock(b) {
    const x0 = b.x + 1, y0 = b.y + 1, iw = b.w - 2, ih = b.h - 2;
    if (iw < 3 || ih < 3) return;
    const st = STYLES[districtOf(b.x + (b.w >> 1), b.y + (b.h >> 1)).style];
    // A veces un carreró parte la manzana de norte a sur: estrecho y poco vigilado
    let parts = [[x0, iw]];
    if (iw >= 10 && hh(b.x, b.y) < 0.45) {
      const ax = x0 + 3 + Math.floor(hh(b.y, b.x) * (iw - 6));
      areaZones.push({ name: pickH(ALLEY_NAMES, b.x, b.y), vis: "baja", x: ax, y: y0, w: 1, h: ih });
      parts = [[x0, ax - x0], [ax + 1, x0 + iw - ax - 1]];
    }
    // Una o dos hileras de edificios, con la puerta hacia la calle
    const half = Math.floor(ih / 2);
    const rows = ih >= 6 ? [[y0, half, "N"], [y0 + half, ih - half, "S"]] : [[y0, ih, "N"]];
    const [l0, l1] = st.lot;
    for (const [px, pw] of parts) {
      for (const [ry, rh, side] of rows) {
        let x = px, k = 0;
        while (x < px + pw) {
          let w = l0 + Math.floor(hh(x + k * 3, ry + 7) * (l1 - l0 + 1));
          if (px + pw - (x + w) < l0) w = px + pw - x;
          const nb = addBuilding(x, ry, w, rh, side);
          // Gente en la puerta: el de la barra fumando, el mecánico tomando el aire...
          const [fx, fy] = doorFront(nb);
          const r = hh(nb.x * 5, nb.y * 7);
          if (nb.kind === "bar" && r < 0.55) local("fumador", fx + (r < 0.3 ? 1 : -1), fy, { face: side === "N" ? [0, -1] : [0, 1] });
          else if ((nb.kind === "taller" || nb.kind === "almacen") && r < 0.35) local(nb.kind === "taller" ? "mecanico" : "operario", fx + 1, fy);
          else if (nb.name && r < 0.08) local("fumador", fx - 1, fy);
          x += w; k++;
        }
      }
    }
    // Papeleras en la acera norte (no bloquean el paso)
    const doorAt = (i, j) => out.buildings.some(o => { const [fx, fy] = doorFront(o); return fx === i && fy === j; });
    for (let i0 = b.x + 2; i0 < b.x + b.w - 2; i0 += 7) {
      const i = doorAt(i0, b.y) ? i0 + 1 : i0;   // nunca delante de una puerta
      const someoneThere = out.locals.some(l => l.x === i && l.y === b.y);   // ni donde fuma el de la barra
      if (hh(i0, b.y) < 0.6 && !doorAt(i, b.y) && !someoneThere) out.props.push({ type: "bin", x: i, y: b.y, w: 1, h: 1, solid: false });
    }
  }

  // Casillas libres dentro de una zona (para mesas, gente...), separadas entre sí
  function freeSpots(x0, y0, w, h, n, seed, okTile = t => t === PLAZA, gap = 3) {
    const cand = [];
    for (let j = y0 + 1; j < y0 + h - 1; j++) for (let i = x0 + 1; i < x0 + w - 1; i++) {
      if (!okTile(grid[j][i])) continue;
      let clear = true;
      for (let b = -1; b <= 1 && clear; b++) for (let a = -1; a <= 1; a++) if (SOLID.has(grid[j + b][i + a])) { clear = false; break; }
      if (clear) cand.push([i, j, hh(i * 13 + seed, j * 7)]);
    }
    cand.sort((a, b) => a[2] - b[2]);
    const res = [];
    for (const [i, j] of cand) {
      if (res.some(([a, b]) => Math.abs(a - i) < gap && Math.abs(b - j) < gap)) continue;
      res.push([i, j]);
      if (res.length >= n) break;
    }
    return res;
  }

  // Terraza: mesa con sombrilla y gente sentada alrededor
  function terrace(i, j, seed) {
    out.props.push({ type: "table", x: i, y: j, w: 1, h: 1, umbrella: true });
    fill(PROP, i, j, 1, 1);
    const n = 1 + Math.floor(hh(i, j + seed) * 2);
    const seats = [[i - 0.05, j + 0.5, [1, 0]], [i + 1.05, j + 0.5, [-1, 0]], [i + 0.5, j + 1.05, [0, -1]]];
    for (let k = 0; k < n; k++) local("terraza", seats[k][0], seats[k][1], { face: seats[k][2], sit: true, exact: true });
  }

  function specialBlock(b, sp) {
    const x0 = b.x + 1, y0 = b.y + 1, iw = b.w - 2, ih = b.h - 2;
    const zone = vis => areaZones.push({ name: sp.name, vis, x: x0, y: y0, w: iw, h: ih });
    const cornerTrees = () => { for (const [i, j] of [[x0, y0], [x0 + iw - 1, y0], [x0, y0 + ih - 1], [x0 + iw - 1, y0 + ih - 1]]) addTree(i, j); };
    const fountain = (x, y) => { out.fountains.push({ x, y, w: 2, h: 2 }); fill(WATER, x, y, 2, 2); };
    // nombre en la fila de abajo: en 3D los edificios tapan lo que queda al norte
    out.labels.push({ text: sp.name, x: b.x + b.w / 2, y: y0 + ih - 0.45, color: sp.type === "solar" ? "rgba(255,240,220,.5)" : "rgba(60,45,30,.6)" });

    if (sp.type === "market") {
      fill(PLAZA, x0, y0, iw, ih);
      const bw = iw - 4, bh = ih - 4;
      addBuilding(x0 + 2, y0 + 2, bw, bh, "S", { name: "Mercat Municipal", kind: "mercat", floors: 3, color: "#d9c7a0", sign: "#7a2e2e", finca: false, graffiti: false });
      cornerTrees();
      out.benches.push([x0 + 1, y0 + ih - 2], [x0 + iw - 2, y0 + ih - 2]);
      // puestos de fuera y algo de jaleo
      for (const [i, j] of freeSpots(x0, y0, iw, ih, 2, 3)) terrace(i, j, 1);
      local("musico", x0 + 1, y0 + 1, { face: [0, 1] });
      zone("alta");
    } else if (sp.type === "church") {
      fill(PLAZA, x0, y0, iw, ih);
      addBuilding(x0 + 3, y0 + 1, 4, 5, "S", { name: "Parròquia de Sant Roc", kind: "esglesia", floors: 5, color: "#e8dcc0", sign: "#5a4a3a", finca: false, graffiti: false });
      cornerTrees();
      out.benches.push([x0 + 2, y0 + ih - 2], [x0 + iw - 3, y0 + ih - 2]);
      zone("alta");
    } else if (sp.type === "park") {
      fill(GRASS, x0, y0, iw, ih);
      fill(PLAZA, x0, y0 + 3, iw, 1);               // paseo este-oeste
      fill(PLAZA, x0 + 4, y0, 2, ih);               // paseo norte-sur
      fountain(x0 + 4, y0 + 2);
      for (let j = y0; j < y0 + ih; j++) {
        for (let i = x0; i < x0 + iw; i++) {
          if (grid[j][i] !== GRASS) continue;
          if (j === y0 + 2 || j === y0 + 4 || i === x0 + 3 || i === x0 + 6) continue;   // deja sitio para pasear
          if (hh(i, j) < 0.3) addTree(i, j);
        }
      }
      out.benches.push([x0 + 1, y0 + 2], [x0 + iw - 2, y0 + 2]);
      // paseantes con perro por los caminos y críos jugando
      out.walkers.push({ name: "Paseante con perro", color: WALKER_COLORS["Paseante con perro"], loop: false, dog: true, path: [[x0, y0 + 3], [x0 + iw - 1, y0 + 3]] });
      out.walkers.push({ name: "Paseante con perro", color: "#9a7a5a", loop: false, dog: true, path: [[x0 + 5, y0], [x0 + 5, y0 + ih - 1]] });
      for (const [i, j] of freeSpots(x0, y0, iw, ih, 2, 7, t => t === GRASS || t === PLAZA, 2)) local("crio", i, j);
      zone("media");
    } else if (sp.type === "plaza") {
      fill(PLAZA, x0, y0, iw, ih);
      fountain(x0 + 2, y0 + 2);
      cornerTrees();
      out.benches.push([x0 + 1, y0 + 4], [x0 + 4, y0 + 4]);
      for (const [i, j] of freeSpots(x0, y0, iw, ih, 1, 5)) terrace(i, j, 2);
      for (const [i, j] of freeSpots(x0, y0, iw, ih, 2, 11, t => t === PLAZA, 2)) local("crio", i, j);
      local("musico", x0 + iw - 2, y0 + 1, { face: [0, 1] });
      zone("alta");
    } else if (sp.type === "solar") {
      fill(DIRT, x0, y0, iw, ih);
      out.props.push({ type: "dumpster", x: x0 + 1, y: y0 + ih - 2, w: 2, h: 1 });
      fill(PROP, x0 + 1, y0 + ih - 2, 2, 1);
      // un coche quemado y unos chavales que no tienen nada mejor que hacer
      out.props.push({ type: "wreck", x: x0 + iw - 3, y: y0 + 1, w: 2, h: 1 });
      fill(PROP, x0 + iw - 3, y0 + 1, 2, 1);
      const [ci, cj] = [x0 + Math.floor(iw / 2), y0 + Math.floor(ih / 2)];
      local("chavales", ci, cj, { face: [1, 0] }); local("chavales", ci + 1, cj, { face: [-1, 0] });
      if (hh(b.x, b.y) < 0.6) local("chavales", ci + 0.5, cj + 0.8, { face: [0, -1], exact: true });
      zone("baja");
    }
  }

  const xb = bands(V_STREETS, COLS), yb = bands(H_STREETS, ROWS);
  for (const [by, bh] of yb) {
    for (const [bx, bw] of xb) {
      const b = { x: bx, y: by, w: bw, h: bh };
      if (bx >= CORE.x && by >= CORE.y && bx + bw <= CORE.x + CORE.w && by + bh <= CORE.y + CORE.h) {
        b.core = true; out.blocks.push(b); continue;
      }
      const sp = SPECIAL_BLOCKS[`${bx},${by}`];
      b.type = sp ? sp.type : "normal";
      b.style = districtOf(bx + (bw >> 1), by + (bh >> 1)).style;
      out.blocks.push(b);
      if (sp) specialBlock(b, sp); else normalBlock(b);
    }
  }

  /* ---------- 3) El núcleo original ---------- */
  const cx0 = CORE.x, cy0 = CORE.y, C = CORE_LAYOUT;
  for (const [t, x, y, w, h] of C.fills) fill(TILE[t], cx0 + x, cy0 + y, w, h);
  for (const [i, j] of C.trees) addTree(cx0 + i, cy0 + j);
  out.fountains.push({ x: cx0 + C.fountain.x, y: cy0 + C.fountain.y, w: C.fountain.w, h: C.fountain.h });
  fill(WATER, cx0 + C.fountain.x, cy0 + C.fountain.y, C.fountain.w, C.fountain.h);
  for (const [i, j] of C.benches) out.benches.push([cx0 + i, cy0 + j]);
  for (const b of C.buildings) {
    const nb = {
      ...b, x: cx0 + b.x, y: cy0 + b.y, door: [cx0 + b.door[0], cy0 + b.door[1], b.door[2]], core: true,
      kind: NAMED_KIND[b.name] || "finca", style: "antic", district: "vella",
    };
    out.buildings.push(nb);
    fill(BUILD, nb.x, nb.y, nb.w, nb.h);
  }
  for (const p of C.props) {
    out.props.push({ ...p, x: cx0 + p.x, y: cy0 + p.y });
    fill(PROP, cx0 + p.x, cy0 + p.y, p.w, p.h);
  }
  for (const z of C.zones) coreZones.push({ ...z, x: cx0 + z.x, y: cy0 + z.y });
  for (const l of C.labels) out.labels.push({ ...l, x: cx0 + l.x, y: cy0 + l.y });
  // Gente de la plaza del núcleo
  local("terraza", cx0 + 7.95, cy0 + 5.5, { face: [1, 0], sit: true, exact: true });
  // los dos críos juegan a la pelota en el campito (sim/plaza.js); el primero es el portero
  local("crio", cx0 + 28.4, cy0 + 4.05, { face: [-1, 0], exact: true, futbol: true });
  local("crio", cx0 + 25.6, cy0 + 3.6, { face: [1, 0], exact: true, futbol: true });
  // más vida en la plaza de inicio (data/plaza.js): la orxatera, el dominó de la terraza y un músico
  local("orxater", cx0 + 19, cy0 + 3.45, { face: [0, 1], exact: true });
  local("domino", cx0 + 10.95, cy0 + 6.5, { face: [1, 0], sit: true, exact: true });
  local("domino", cx0 + 12.05, cy0 + 6.5, { face: [-1, 0], sit: true, exact: true });
  local("domino", cx0 + 11.5, cy0 + 7.1, { face: [0, -1], sit: true, exact: true });
  local("musico", cx0 + 21, cy0 + 7, { face: [0, -1] });

  /* ---------- 4) Gente en los bancos ---------- */
  for (const [i, j] of out.benches) {
    if (hh(i * 3, j * 5) < 0.6) local("banco", i + 0.5 + (hh(j, i) - 0.5) * 0.6, j + 0.8, { face: [0, -1], sit: true, exact: true });
  }

  /* ---------- 6) Zonas: rejilla con el índice de la zona de cada casilla ---------- */
  out.zones = [];
  out.zoneGrid = Array.from({ length: ROWS }, () => new Int16Array(COLS).fill(-1));
  const paint = z => {
    if (!z.district) z.district = districtOf(z.x + (z.w >> 1), z.y + (z.h >> 1)).name;
    const idx = out.zones.push(z) - 1;
    for (let j = Math.max(0, z.y); j < Math.min(ROWS, z.y + z.h); j++)
      for (let i = Math.max(0, z.x); i < Math.min(COLS, z.x + z.w); i++) out.zoneGrid[j][i] = idx;
  };
  // de menos a más prioridad: calles (media antes que alta), áreas, núcleo
  [...streetZones].sort((a, b) => RANK[a.vis] - RANK[b.vis]).forEach(paint);
  areaZones.forEach(paint);
  [...coreZones].reverse().forEach(paint);   // en el núcleo gana la primera de su lista

  /* ---------- 9) Peatones: dan vueltas a una manzana por la acera ---------- */
  // Cuántos y quiénes depende del barrio: oficinistas en el Eixample, obreros en el puerto...
  let k = 0;
  for (const b of out.blocks) {
    if (b.core) continue;
    const st = STYLES[b.style];
    const n = Math.round(WALKER_DENSITY[b.style] * (b.w + b.h) / 22 + hh(b.x, b.y * 3) * 0.8);
    for (let q = 0; q < n; q++, k++) {
      const type = pickH(st.walkers, k, 503);
      let path = [[b.x, b.y], [b.x + b.w - 1, b.y], [b.x + b.w - 1, b.y + b.h - 1], [b.x, b.y + b.h - 1]];
      if (hh(k, 502) < 0.5) path.reverse();
      const s = Math.floor(hh(k, 504) * 4);
      path = [...path.slice(s), ...path.slice(0, s)];
      out.walkers.push({ name: type, color: WALKER_COLORS[type] || "#9a9a9a", loop: true, path, dog: type === "Paseante con perro", cart: type === "Señora con carro" || type === "Madre con carrito" });
    }
    // un barrendero por cada pocas manzanas
    if (hh(b.y, b.x * 7) < 0.18) out.walkers.push({ name: "Barrendero", color: "#e07a2a", loop: true, slow: true, path: [[b.x, b.y], [b.x + b.w - 1, b.y], [b.x + b.w - 1, b.y + b.h - 1], [b.x, b.y + b.h - 1]] });
  }

  /* ---------- 10) Ensanche: se estira todo a las casillas de ahora ---------- */
  widen(out);
  return streetLife(out);
}

// Pasa todo lo generado con el trazado de antes a las casillas de ahora (ver ensanche.js)
function widen(out) {
  const old = out.grid, oldZ = out.zoneGrid, oldD = out.districtGrid;
  const grid = Array.from({ length: NEW_ROWS }, () => Array(NEW_COLS).fill(WALK));
  const zoneGrid = Array.from({ length: NEW_ROWS }, () => new Int16Array(NEW_COLS).fill(-1));
  const districtGrid = Array.from({ length: NEW_ROWS }, () => new Int8Array(NEW_COLS).fill(0));
  for (let j = 0; j < NEW_ROWS; j++) {
    const sj = SRC_Y[j];
    for (let i = 0; i < NEW_COLS; i++) {
      const si = SRC_X[i];
      let t = old[sj][si];
      // una casilla nueva copia el suelo de al lado, pero nunca lo que estorba (árbol, papelera...)
      if ((INSERTED_X[i] || INSERTED_Y[j]) && SOLID.has(t) && t !== MEDIAN) t = WALK;
      grid[j][i] = t;
      zoneGrid[j][i] = oldZ[sj][si];
      districtGrid[j][i] = oldD[sj][si];
    }
  }
  out.grid = grid; out.zoneGrid = zoneGrid; out.districtGrid = districtGrid;

  const pt = ([i, j]) => [ox(i), oy(j)];
  const box = o => Object.assign(o, { x: ox(o.x), y: oy(o.y) });
  for (const b of out.buildings) { box(b); b.door = [ox(b.door[0]), oy(b.door[1]), b.door[2]]; }
  out.trees = out.trees.map(pt);
  out.benches = out.benches.map(pt);
  out.fountains.forEach(box);
  out.props.forEach(box);
  out.labels.forEach(box);
  out.lamps.forEach(box);       // las de la mediana (las de las aceras se ponen después)
  out.locals.forEach(box);
  out.zones = out.zones.map(oRect);
  out.blocks = out.blocks.map(oRect);
  out.districts = out.districts.map(oRect);
  for (const w of out.walkers) w.path = w.path.map(pt);
  // Calles con su anchura nueva: empiezan donde acaba la acera nueva
  out.streets = out.streets.map(s => s.axis === "h"
    ? { ...s, y: oy(s.at), h: NEW_WIDTH[s.kind], w: NEW_COLS }
    : { ...s, x: ox(s.at), w: NEW_WIDTH[s.kind], h: NEW_ROWS });
}

// Lo que va pegado a la calle se coloca ya con las calles anchas
function streetLife(out) {
  const COLS = NEW_COLS, ROWS = NEW_ROWS, grid = out.grid;
  const inMap = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS;
  const local = (role, x, y, extra = {}) => out.locals.push({ role, x, y, ...extra });
  const doorFront = b => {
    const [dx, dy, s] = b.door;
    return s === "N" ? [dx, dy - 1] : s === "S" ? [dx, dy + 1] : s === "W" ? [dx - 1, dy] : [dx + 1, dy];
  };
  const vCols = new Set(), hRows = new Set();
  for (const s of out.streets) {
    if (s.axis === "v") for (let i = s.x; i < s.x + s.w; i++) vCols.add(i);
    else for (let j = s.y; j < s.y + s.h; j++) hRows.add(j);
  }
  // Nombres de calle pintados en la calzada, cada cierto tramo (en la avenida, en el carril de arriba/izquierda)
  for (const s of out.streets) {
    const len = s.axis === "h" ? COLS : ROWS;
    const mid = s.kind === "avenida" ? 1.5 : 1.5;
    for (let k = 9; k < len - 5; k += 32) {
      const free = s.axis === "h" ? !vCols.has(k) && !vCols.has(k - 3) && !vCols.has(k + 3)
                                  : !hRows.has(k) && !hRows.has(k - 3) && !hRows.has(k + 3);
      if (!free) continue;
      out.labels.push(s.axis === "h"
        ? { text: s.name, x: k, y: s.y + mid, color: "rgba(255,255,255,.28)", road: true }
        : { text: s.name, x: s.x + mid, y: k, color: "rgba(255,255,255,.28)", rot: -Math.PI / 2, road: true });
    }
  }

  /* ---------- 5) Farolas y paradas de autobús en las aceras ---------- */
  const isWalk = (i, j) => inMap(i, j) && grid[j][i] === WALK;
  const doorFronts = new Set(out.buildings.map(b => doorFront(b).join(",")));
  for (const s of out.streets) {
    const len = s.axis === "h" ? COLS : ROWS;
    const sides = s.axis === "h" ? [[s.y - 1, -1], [s.y + s.h, 1]] : [[s.x - 1, -1], [s.x + s.w, 1]];
    for (const [line, dir] of sides) {
      const stopTiles = new Set();
      if (s.kind === "avenida") for (let k0 = 12; k0 < len - 6; k0 += 21) {
        // la marquesina ocupa 2 casillas: se corre unos pasos si taparía una puerta
        const at = k => s.axis === "h" ? [k, line] : [line, k];
        const fits = k => [k, k + 1].every(q => isWalk(...at(q))) && [k - 1, k, k + 1, k + 2].every(q => !doorFronts.has(at(q).join(",")));
        const k = [0, 2, -2, 3, -3, 4, -4].map(d => k0 + d).find(fits);
        if (k == null) continue;
        const [i, j] = at(k);
        out.stops.push({ x: i, y: j, axis: s.axis, dir, line: s.name });
        for (let q = -1; q <= 2; q++) stopTiles.add(at(k + q).join(","));
        const n = 1 + Math.floor(hh(i, j) * 2);
        for (let q = 0; q < n; q++) {
          const face = s.axis === "h" ? [0, -dir] : [-dir, 0];
          local("parada", s.axis === "h" ? i + 0.5 + q * 0.9 : i + 0.5, s.axis === "h" ? j + 0.5 : j + 0.5 + q * 0.9, { face, exact: true });
        }
      }
      for (let k0 = 3; k0 < len - 1; k0 += 6) {
        const front = k => doorFronts.has((s.axis === "h" ? [k, line] : [line, k]).join(","));
        const k = front(k0) ? (front(k0 + 1) ? k0 - 1 : k0 + 1) : k0;   // la farola no va delante de una puerta
        const [i, j] = s.axis === "h" ? [k, line] : [line, k];
        if (!isWalk(i, j) || front(k)) continue;
        // ni en la esquina del cruce (ahí van el semáforo y el paso de cebra, y la farola de la otra calle)
        const isRoad = (a, b) => inMap(a, b) && grid[b][a] === ROAD;
        if (s.axis === "h" ? isRoad(i - 1, j) || isRoad(i + 1, j) : isRoad(i, j - 1) || isRoad(i, j + 1)) continue;
        // ni dentro de una marquesina
        if (stopTiles.has(i + "," + j)) continue;
        // la farola va en el bordillo, del lado de la calzada
        // (ax, az) = hacia dónde apunta el brazo: hacia la calzada
        const off = 0.5 + dir * -0.38;
        out.lamps.push(s.axis === "h" ? { x: i + 0.5, y: j + off, ax: 0, az: -dir } : { x: i + off, y: j + 0.5, ax: -dir, az: 0 });
      }
    }
  }

  /* ---------- 7) Cruces y carriles ---------- */
  const hs = out.streets.filter(s => s.axis === "h"), vs = out.streets.filter(s => s.axis === "v");
  hs.forEach((h, a) => vs.forEach((v, b) => {
    // semáforo en los cruces con alguna avenida; los de al lado van a contratiempo (sim/semaforos.js)
    const signal = h.kind === "avenida" || v.kind === "avenida";
    out.intersections.push({ x: v.x * T, y: h.y * T, w: v.w * T, h: h.h * T, tx: v.x, ty: h.y, tw: v.w, th: h.h, signal, phase: (a + b) % 2 });
  }));
  for (const s of out.streets) {
    for (const [off, dir] of LANE_LAYOUT[s.axis][s.kind]) {
      const c = ((s.axis === "h" ? s.y : s.x) + off) * T + T / 2;
      const inters = out.intersections.filter(r => s.axis === "h" ? (c >= r.y && c < r.y + r.h) : (c >= r.x && c < r.x + r.w));
      // curb: carril pegado a la acera (por ahí van y paran los autobuses de las avenidas)
      out.lanes.push({ axis: s.axis, dir, c, street: s.name, inters, curb: off === 0.25 || off === NEW_WIDTH[s.kind] - 1.25 });
    }
  }

  /* ---------- 8) Coches y patrullas iniciales ---------- */
  // Además de turismos: furgonetas de reparto, algún taxi y algún autobús en las avenidas
  out.lanes.forEach((L, li) => {
    const len = (L.axis === "h" ? COLS : ROWS) * T;
    const avenida = out.streets.find(s => s.name === L.street).kind === "avenida";
    const n = 1 + (hh(li, 77) < 0.55 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const pos = ((k + hh(li, k + 3) * 0.6) / n) * len;
      const r = hh(li * 5, k * 3 + 1);
      // en el carril de la acera de cada avenida siempre hay un autobús de línea (para en las marquesinas)
      const model = avenida && k === 0 && L.curb ? "bus" : r < 0.2 ? "van" : r < 0.3 ? "taxi" : "car";
      out.cars.push({
        lane: li, axis: L.axis, dir: L.dir, model,
        x: L.axis === "h" ? pos : L.c, y: L.axis === "h" ? L.c : pos,
        speed: (model === "bus" ? 55 : 70) + hh(li, k) * 35,
        color: model === "bus" ? "#c43b3b" : model === "taxi" ? "#f2f2f2" : model === "van" ? pickH(["#e9e9e9", "#d9d6cf", "#3d5f8f", "#c9b060"], li, k) : pickH(CAR_COLORS, li, k),
      });
    }
  });
  for (let k = 0; k < 6; k++) {          // 6 zetas de la Local (ver sim/persecucion.js)
    const li = Math.floor(hh(k, 909) * out.lanes.length);
    const L = out.lanes[li];
    const pos = hh(k, 910) * (L.axis === "h" ? COLS : ROWS) * T;
    out.cars.push({
      lane: li, axis: L.axis, dir: L.dir, model: "car",
      x: L.axis === "h" ? pos : L.c, y: L.axis === "h" ? L.c : pos,
      speed: 65, color: "#f4f4f4", police: true,
    });
  }

  return out;
}

export const MAP = generateMap();
