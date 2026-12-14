/* =====================================================================
   CONSULTAS SOBRE EL MAPA (zonas y colisiones)
   ===================================================================== */
import { T, COLS, ROWS, W, H } from "../config.js";
import { GRID, ZONES, ZONE_GRID, DEFAULT_ZONE, SOLID, BUILD } from "../data/map.js";

// Zona de un punto del mundo (consulta directa en la rejilla de zonas)
export function zoneAt(x, y) {
  const i = Math.floor(x / T), j = Math.floor(y / T);
  if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return DEFAULT_ZONE;
  const k = ZONE_GRID[j][i];
  return k >= 0 ? ZONES[k] : DEFAULT_ZONE;
}

export const tileAt = (i, j) => (i < 0 || j < 0 || i >= COLS || j >= ROWS) ? BUILD : GRID[j][i];

// ¿Choca un rectángulo (centrado en cx,cy) con el mapa?
export function hitsMap(cx, cy, h) {
  const l = cx - h, r = cx + h, t = cy - h, b = cy + h;
  if (l < 0 || t < 0 || r > W || b > H) return true;
  const x0 = Math.floor(l / T), x1 = Math.floor((r - 0.01) / T);
  const y0 = Math.floor(t / T), y1 = Math.floor((b - 0.01) / T);
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++)
      if (SOLID.has(GRID[j][i])) return true;
  return false;
}
