/* =====================================================================
   AMBIENTACIÓN DE LOS SITIOS DE TRAPICHEO — solo datos (siempre igual).
   Alrededor de cada contacto con "scene" (ver characters.js) se colocan:
     - objetos de decoración (no bloquean el paso): sofá viejo, bidón con
       fuego, colchón, carro del súper, cajas, manta con género, scooter...
     - gente "parada" que da vida: aguadores (vigilan), colgados, chavales.
   Lo pintan el render 2D (mapLayer.js) y el 3D (three3d.js); la gente la
   crea el mundo como el resto de locales (sim/world.js).
   ===================================================================== */
import { hash } from "../util.js";
import { GRID, WALK, PLAZA, DIRT, GRASS, BUILDINGS, PROPS, ZONES } from "./map.js";
import { doorFront } from "./interiorgen.js";
import { NPC_DEFS } from "./characters.js";
import { GIG_SPOTS } from "./gigs.js";

const OK = new Set([WALK, PLAZA, DIRT, GRASS]);
const used = new Set();
for (const d of [...NPC_DEFS, ...GIG_SPOTS]) used.add(`${d.tx},${d.ty}`);
for (const b of BUILDINGS) { const [i, j] = doorFront(b); used.add(`${i},${j}`); }   // las puertas, siempre libres
for (const p of PROPS) for (let j = p.y; j < p.y + p.h; j++) for (let i = p.x; i < p.x + p.w; i++) used.add(`${i},${j}`);

// Casillas libres alrededor de (ci, cj), de más cerca a más lejos, en un orden "desordenado" pero fijo
function spotsAround(ci, cj, seed) {
  const out = [];
  for (let r = 1; r <= 3; r++) {
    const ring = [];
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (GRID[j] && OK.has(GRID[j][i]) && !used.has(`${i},${j}`)) ring.push([i, j, hash(i * 7 + seed, j * 13)]);
    }
    ring.sort((a, b) => a[2] - b[2]);
    out.push(...ring);
  }
  return out;
}

export const SCENE_PROPS = [];
export const SCENE_LOCALS = [];
[...NPC_DEFS, ...GIG_SPOTS].forEach((d, k) => {   // contactos y curros (data/gigs.js)
  if (!d.scene) return;
  const free = spotsAround(d.tx, d.ty, k);
  const take = () => { const s = free.shift(); if (s) used.add(`${s[0]},${s[1]}`); return s; };
  for (const type of d.scene.props) {
    const s = take(); if (!s) break;
    SCENE_PROPS.push({ type, x: s[0], y: s[1], w: 1, h: 1, rot: Math.floor(hash(s[0], s[1] + 5) * 4), solid: false });
  }
  for (const role of d.scene.locals) {
    const s = take(); if (!s) break;
    const face = [Math.sign(d.tx - s[0]), Math.sign(d.ty - s[1])];
    SCENE_LOCALS.push({ role, x: s[0], y: s[1], face: face[0] || face[1] ? face : [0, 1] });
  }
});

// Puestos de manta en las plazas con más paso: una manta (decoración) y el punto para montarla
const MANTA_PLACES = [["Plaça del Mercat", 0.75, 0.25], ["Plaça Redona", 0.2, 0.8], ["Plaça de l'Església", 0.8, 0.85], ["Plaça de la Llum", 0.35, 0.8]];
export const MANTA_SPOTS = [];
MANTA_PLACES.forEach(([name, fx, fy], k) => {
  const z = ZONES.find(z => z.name === name);
  if (!z) return;
  const s = spotsAround(z.x + Math.floor(z.w * fx), z.y + Math.floor(z.h * fy), 77 + k)[0];
  if (!s) return;
  used.add(`${s[0]},${s[1]}`);
  SCENE_PROPS.push({ type: "blanket", x: s[0], y: s[1], w: 1, h: 1, rot: 0, solid: false });
  MANTA_SPOTS.push({ id: `manta-${k}`, name: `Sitio para la manta (${name})`, tx: s[0], ty: s[1] });
});
