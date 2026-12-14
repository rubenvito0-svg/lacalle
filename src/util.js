/* =====================================================================
   UTILIDADES PURAS (sin estado, sin dibujo). Las usan simulación y render.
   ===================================================================== */
import { T } from "./config.js";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const tc = n => n * T + T / 2;                       // centro de una casilla
export const box = (cx, cy, h) => ({ x: cx - h, y: cy - h, w: h * 2, h: h * 2 });
export const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Pseudo-aleatorio determinista por casilla (detalles del mapa que no cambian)
export function hash(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
