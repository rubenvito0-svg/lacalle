/* =====================================================================
   ENSANCHE DE CALLES Y ACERAS
   El barrio se diseñó con calles de 2 casillas, avenidas de 5 y aceras de
   1. Para que las calles respiren, el mapa se "estira" metiendo casillas
   nuevas solo junto a las calles, sin tocar nada de lo demás:
     - una casilla más de acera a cada lado de cada calle (pegada al bordillo),
     - una casilla más de calzada en las calles (2 → 3) y dos en las avenidas
       (5 → 7: cada sentido pasa de 2 a 3 casillas, la mediana sigue en medio),
     - y una más de acera en los bordes del mapa.
   Los edificios, plazas, solares, carrerons y todo lo de dentro de las
   manzanas quedan exactamente igual: solo cambian de sitio.

   Todo lo que esté escrito a mano en casillas "de antes" (district.js,
   personajes, bandas...) se pasa a las de ahora con ox()/oy(), y las
   posiciones en píxeles con oxPx()/oyPx() (partidas guardadas).
   Este módulo no importa nada del juego salvo el trazado, para que
   config.js pueda sacar de aquí el tamaño del mapa.
   ===================================================================== */
import { H_STREETS, V_STREETS } from "./district.js";

// Tamaño del barrio tal como se diseñó (en casillas "de antes")
export const OLD_COLS = 160, OLD_ROWS = 120;
export const OLD_WIDTH = { calle: 2, avenida: 5 };
export const NEW_WIDTH = { calle: 3, avenida: 7 };

// Casillas que se meten, como "antes de la casilla k de antes".
// Cada inserción dice además qué es: acera (copia la acera de al lado) o calzada.
function insertions(streets, size) {
  const ins = [{ at: 1, kind: "acera", from: 0 }, { at: size, kind: "acera", from: size - 1 }];
  for (const s of streets) {
    const a = s.at, w = OLD_WIDTH[s.kind];
    ins.push({ at: a, kind: "acera", from: a - 1 });                  // acera nueva, junto al bordillo
    if (s.kind === "avenida") {
      ins.push({ at: a + 1, kind: "calzada", from: a });              // un carril más ancho en cada sentido
      ins.push({ at: a + 4, kind: "calzada", from: a + 4 });
    } else ins.push({ at: a + 1, kind: "calzada", from: a });
    ins.push({ at: a + w, kind: "acera", from: a + w });              // acera nueva del otro lado
  }
  return ins.sort((p, q) => p.at - q.at);
}

function axis(streets, size) {
  const ins = insertions(streets, size);
  // map[k] = casilla nueva de la casilla k de antes
  const map = new Int32Array(size + 1);
  let shift = 0, n = 0;
  for (let k = 0; k <= size; k++) {
    while (n < ins.length && ins[n].at <= k) { shift++; n++; }
    map[k] = k + shift;
  }
  const newSize = map[size];   // la inserción "antes de size" queda como última casilla
  // src[k'] = casilla de antes de la que se copia el suelo de la casilla nueva k'
  const src = new Int32Array(newSize);
  const inserted = new Uint8Array(newSize);
  for (let k = 0; k < size; k++) src[map[k]] = k;
  for (const p of ins) {
    const k = map[Math.min(p.at, size)] - 1;   // va justo antes de la casilla p.at de antes
    src[k] = Math.min(p.from, size - 1); inserted[k] = 1;
  }
  // ¿Una casilla de antes pasa a k + frac? Con decimales: se mueve la casilla entera
  const remap = v => {
    if (v < 0) return v;
    if (v >= size) return v - size + newSize;
    const k = Math.floor(v);
    return map[k] + (v - k);
  };
  return { map, src, inserted, size: newSize, remap };
}

const X = axis(V_STREETS, OLD_COLS), Y = axis(H_STREETS, OLD_ROWS);

export const NEW_COLS = X.size, NEW_ROWS = Y.size;
export const SRC_X = X.src, SRC_Y = Y.src;          // de qué casilla de antes sale cada casilla nueva
export const INSERTED_X = X.inserted, INSERTED_Y = Y.inserted;

// Casilla de antes → casilla de ahora (admite decimales: 7.95 → misma fracción en su casilla nueva)
export const ox = v => X.remap(v);
export const oy = v => Y.remap(v);
export const oxy = (x, y) => [ox(x), oy(y)];

// Rectángulo de antes → de ahora. Se queda con las aceras nuevas de sus bordes
// (una manzana que empezaba en la acera ahora empieza en la acera nueva del bordillo).
function rectAxis(A, a, len, oldSize) {
  const start = a <= 0 ? 0 : A.remap(a - 1) + 1;
  const end = a + len >= oldSize ? A.size : A.remap(a + len);
  return [start, end - start];
}
export function oRect(r) {
  const [x, w] = rectAxis(X, r.x, r.w, OLD_COLS), [y, h] = rectAxis(Y, r.y, r.h, OLD_ROWS);
  return { ...r, x, y, w, h };
}

// Píxeles de antes → píxeles de ahora (para partidas guardadas con el mapa viejo)
export function oPx(x, y, T) { return [ox(x / T) * T, oy(y / T) * T]; }

// Versión del trazado: sube cuando las casillas cambian de sitio (partidas viejas se recolocan)
export const MAP_VERSION = 2;
