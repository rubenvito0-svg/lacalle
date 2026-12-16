/* =====================================================================
   NIEBLA DEL MAPA — lo que el jugador ya ha pisado.
   Es solo memoria del dibujo (no es estado del juego): cada casilla
   vista se marca en un bitmap y se guarda en localStorage, aparte de la
   partida. Si la partida es nueva (playTime vuelve a empezar), se borra.
   El barrio de siempre (el núcleo) se conoce desde el principio.
   ===================================================================== */
import { T, COLS, ROWS } from "../../config.js";
import { CORE, ox, oy } from "../../data/map.js";
import { OLD_COLS, OLD_ROWS } from "../../data/ensanche.js";

const SIGHT = 9;          // radio de vista en casillas
const SAVE_EVERY = 4;     // segundos entre guardados

export function createFog() {
  const seen = new Uint8Array(COLS * ROWS);
  // Máscara de 1 px por casilla: opaca donde aún no has estado
  const mask = document.createElement("canvas");
  mask.width = COLS; mask.height = ROWS;
  const mg = mask.getContext("2d");
  const img = mg.createImageData(COLS, ROWS);
  let key = null, lastPlay = 0, dirty = true, saveT = 0, lastTile = -1, count = 0;

  function clear() {
    seen.fill(0); count = 0;
    // el núcleo (y un poco alrededor) ya lo conoces: es tu barrio
    revealRect(CORE.x - 4, CORE.y - 3, CORE.w + 8, CORE.h + 6);
  }
  function set(i, j) {
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return;
    const k = j * COLS + i;
    if (!seen[k]) { seen[k] = 1; count++; dirty = true; }
  }
  function revealRect(x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j); }
  function reveal(ti, tj, r = SIGHT) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) set(ti + i, tj + j);
  }

  function load(k) {
    key = k; clear();
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "null");
      if (raw && raw.bits) {
        const bin = atob(raw.bits);
        if (raw.cols === COLS) {
          for (let n = 0; n < COLS * ROWS; n++) if (bin.charCodeAt(n >> 3) & (1 << (n & 7))) { if (!seen[n]) count++; seen[n] = 1; }
        } else {
          // mapa guardado antes de ensanchar las calles: cada casilla vista se pasa a su sitio nuevo
          for (let n = 0; n < OLD_COLS * OLD_ROWS; n++) if (bin.charCodeAt(n >> 3) & (1 << (n & 7))) {
            const i = ox(n % OLD_COLS), j = oy(Math.floor(n / OLD_COLS));
            for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) set(i + a, j + b);
          }
        }
        lastPlay = raw.t || 0;
      }
    } catch { /* partida sin mapa guardado */ }
    dirty = true;
  }
  function save() {
    if (!key) return;
    const bytes = new Uint8Array(Math.ceil(COLS * ROWS / 8));
    for (let n = 0; n < COLS * ROWS; n++) if (seen[n]) bytes[n >> 3] |= 1 << (n & 7);
    let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
    try { localStorage.setItem(key, JSON.stringify({ t: lastPlay, cols: COLS, bits: btoa(bin) })); } catch { /* sin sitio */ }
  }

  return {
    // Cada fotograma: marca lo que ve el jugador (pos = dónde está visto desde la calle)
    update(world, p, pos, dt) {
      const k = `lacalle.plano.${world.online ? "online." + p.id : "local"}`;
      if (k !== key) load(k);
      const play = p.playTime || 0;
      if (!world.online && play + 3 < lastPlay) { clear(); lastTile = -1; }   // partida nueva
      lastPlay = Math.max(lastPlay, play);
      const ti = Math.floor(pos.x / T), tj = Math.floor(pos.y / T);
      if (ti + tj * COLS !== lastTile) { lastTile = ti + tj * COLS; reveal(ti, tj); }
      saveT += dt;
      if (saveT > SAVE_EVERY) { saveT = 0; save(); }
    },
    seen: (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && !!seen[(j | 0) * COLS + (i | 0)],
    seenAt: (x, y) => { const i = Math.floor(x / T), j = Math.floor(y / T); return i >= 0 && j >= 0 && i < COLS && j < ROWS && !!seen[j * COLS + i]; },
    // ¿Has visto algo de este rectángulo de casillas?
    anySeen(x, y, w, h, step = 2) {
      for (let j = y; j < y + h; j += step) for (let i = x; i < x + w; i += step) if (seen[j * COLS + i]) return true;
      return false;
    },
    get percent() { return count / (COLS * ROWS); },
    mask() {
      if (dirty) {
        for (let n = 0; n < COLS * ROWS; n++) { const o = n * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = seen[n] ? 0 : 255; }
        mg.putImageData(img, 0, 0);
        dirty = false;
      }
      return mask;
    },
    save,
  };
}
