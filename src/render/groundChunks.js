/* =====================================================================
   TROZOS DEL MAPA (chunks)
   El barrio entero a resolución completa no cabe en un canvas razonable,
   así que se pinta en trozos de CHUNK × CHUNK casillas que se generan al
   acercarse la cámara y se descartan (los menos usados) al pasar de "max".
   Lo usan el render 2D (como imágenes) y el 3D (como texturas del suelo).
   ===================================================================== */
import { T, COLS, ROWS } from "../config.js";
import { drawMapRegion } from "./mapLayer.js";

export const CHUNK = 16;   // casillas por lado
export const CHUNKS_X = Math.ceil(COLS / CHUNK), CHUNKS_Y = Math.ceil(ROWS / CHUNK);

// scale: píxeles por píxel del mundo; flat: ver drawMapRegion.
// onCreate/onDispose permiten al render 3D crear y liberar sus mallas.
export function createChunkCache({ scale = 1, flat = true, max = 24, onCreate, onDispose } = {}) {
  const cache = new Map();   // "ci,cj" → { canvas, ci, cj, used, extra }
  let clock = 0;

  function build(ci, cj) {
    const w = Math.min(CHUNK, COLS - ci * CHUNK), h = Math.min(CHUNK, ROWS - cj * CHUNK);
    const canvas = document.createElement("canvas");
    canvas.width = w * T * scale; canvas.height = h * T * scale;
    const g = canvas.getContext("2d");
    g.scale(scale, scale);
    drawMapRegion(g, ci * CHUNK, cj * CHUNK, w, h, { flat });
    const c = { canvas, ci, cj, w, h, used: clock };
    if (onCreate) c.extra = onCreate(c);
    return c;
  }

  function get(ci, cj) {
    if (ci < 0 || cj < 0 || ci >= CHUNKS_X || cj >= CHUNKS_Y) return null;
    const key = ci + "," + cj;
    let c = cache.get(key);
    if (!c) { c = build(ci, cj); cache.set(key, c); }
    c.used = clock;
    return c;
  }

  const range = (x0, y0, x1, y1) => [
    Math.floor(Math.max(0, x0) / CHUNK), Math.floor(Math.min(COLS - 1, x1) / CHUNK),
    Math.floor(Math.max(0, y0) / CHUNK), Math.floor(Math.min(ROWS - 1, y1) / CHUNK)];

  // Devuelve los trozos que tocan el rectángulo (en casillas) y limpia los viejos.
  // prefetch: casillas de margen alrededor; de esos trozos se prepara como mucho
  // uno por llamada, para que estén listos antes de entrar en pantalla sin tirones.
  function visible(x0, y0, x1, y1, prefetch = 0) {
    clock++;
    const out = [];
    const [a, b, c0, d] = range(x0, y0, x1, y1);
    for (let cj = c0; cj <= d; cj++) for (let ci = a; ci <= b; ci++) { const c = get(ci, cj); if (c) out.push(c); }
    if (prefetch > 0) {
      const [pa, pb, pc, pd] = range(x0 - prefetch, y0 - prefetch, x1 + prefetch, y1 + prefetch);
      let built = false;
      for (let cj = pc; cj <= pd; cj++) for (let ci = pa; ci <= pb; ci++) {
        const c = cache.get(ci + "," + cj);
        if (c) c.used = clock;
        else if (!built) { get(ci, cj); built = true; }
      }
    }
    if (cache.size > max) {
      const old = [...cache.entries()].filter(([, c]) => c.used < clock).sort((p, q) => p[1].used - q[1].used);
      for (const [key, c] of old.slice(0, cache.size - max)) {
        if (onDispose) onDispose(c);
        cache.delete(key);
      }
    }
    return out;
  }

  function clear() {
    for (const c of cache.values()) if (onDispose) onDispose(c);
    cache.clear();
  }

  return { get, visible, clear, get size() { return cache.size; } };
}
