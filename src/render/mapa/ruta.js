/* =====================================================================
   RUTA HASTA UN DESTINO (para el mapa y el minimapa)
   Camino más corto por casillas transitables (Dijkstra con montículo).
   Se prefiere ir por la acera: cruzar la calzada cuesta más.
   Solo es ayuda visual: el jugador sigue andando con WASD.
   ===================================================================== */
import { T, COLS, ROWS } from "../../config.js";
import { GRID, ROAD, WALK, PLAZA, DIRT, GRASS, SOLID } from "../../data/map.js";

const COST = { [WALK]: 1, [PLAZA]: 1, [DIRT]: 1.15, [GRASS]: 1.15, [ROAD]: 2.4 };
const N = COLS * ROWS;
const free = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && !SOLID.has(GRID[j][i]);

// Casilla transitable más cercana a (i, j)
export function snapTile(i, j) {
  i = Math.max(0, Math.min(COLS - 1, Math.round(i))); j = Math.max(0, Math.min(ROWS - 1, Math.round(j)));
  if (free(i, j)) return [i, j];
  for (let r = 1; r < 12; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) {
    if (free(i + di, j + dj)) return [i + di, j + dj];
  }
  return [i, j];
}

const dist = new Float64Array(N), prev = new Int32Array(N);
export function findRoute(from, to) {
  const [si, sj] = snapTile(from.x / T - 0.5, from.y / T - 0.5), [ti, tj] = snapTile(to.x / T - 0.5, to.y / T - 0.5);
  const start = sj * COLS + si, goal = tj * COLS + ti;
  dist.fill(Infinity); prev.fill(-1);
  const heap = [[0, start]]; dist[start] = 0;
  const push = it => { heap.push(it); let k = heap.length - 1; while (k > 0) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
      if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
      if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (u === goal) break;
    const ui = u % COLS, uj = (u / COLS) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const vi = ui + di, vj = uj + dj;
      if (!free(vi, vj)) continue;
      const v = vj * COLS + vi, nd = d + (COST[GRID[vj][vi]] || 1.2);
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push([nd, v]); }
    }
  }
  if (dist[goal] === Infinity) return null;
  // De la meta hacia atrás, quedándonos solo con las esquinas
  const pts = [];
  for (let u = goal; u !== -1; u = prev[u]) pts.push([(u % COLS) + 0.5, ((u / COLS) | 0) + 0.5]);
  pts.reverse();
  const out = [pts[0]];
  for (let k = 1; k < pts.length - 1; k++) {
    const a = out[out.length - 1], b = pts[k], c = pts[k + 1];
    if ((b[0] - a[0]) * (c[1] - b[1]) !== (b[1] - a[1]) * (c[0] - b[0])) out.push(b);
  }
  if (pts.length > 1) out.push(pts[pts.length - 1]);
  return { pts: out, length: dist[goal], tiles: pts.length };
}

// Distancia (en casillas) de un punto a la polilínea, y el tramo más cercano
export function nearestOnRoute(route, x, y) {
  let best = Infinity, seg = 0, proj = null;
  for (let k = 0; k < route.pts.length - 1; k++) {
    const [ax, ay] = route.pts[k], [bx, by] = route.pts[k + 1];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py);
    if (d < best) { best = d; seg = k; proj = [px, py]; }
  }
  if (route.pts.length === 1) { best = Math.hypot(x - route.pts[0][0], y - route.pts[0][1]); proj = route.pts[0]; }
  return { d: best, seg, proj };
}

// Lo que queda de ruta desde la posición del jugador (en casillas)
export function remainingRoute(route, x, y) {
  const { seg, proj } = nearestOnRoute(route, x, y);
  const pts = [proj, ...route.pts.slice(seg + 1)];
  let len = 0;
  for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return { pts, len };
}
