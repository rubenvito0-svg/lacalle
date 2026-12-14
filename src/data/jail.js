/* =====================================================================
   CALABOZO DE LA POLICÍA LOCAL (solo datos)
   Interior "virtual" (como las casas): zona "b<JAIL_BID>". Cuando te
   detienen te meten aquí un tiempo que depende de lo grave del delito
   (ver sim/jail.js). Se sale a la calle por la puerta de la comisaría,
   que es una oficina del mapa elegida siempre igual (la más cercana al
   punto de inicio), rebautizada como "Comisaría Policía Local".
   ===================================================================== */
import { T } from "../config.js";
import { BUILDINGS, SPAWN } from "./map.js";

export const JAIL_BID = 200000;
export const isJailBid = bid => bid === JAIL_BID;

// La comisaría: la oficina más cercana al punto de inicio (sin azar: igual en todos los clientes)
export const COMISARIA_BID = (() => {
  let best = -1, bd = Infinity;
  BUILDINGS.forEach((b, i) => {
    if (b.kind !== "oficina") return;
    const d = Math.hypot((b.x + b.w / 2) * T - SPAWN.x, (b.y + b.h / 2) * T - SPAWN.y);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
})();
if (COMISARIA_BID >= 0) BUILDINGS[COMISARIA_BID].name = "Comisaría Policía Local";

// Condena (segundos reales; un día de juego son 600 s) según el delito.
// Se busca la primera palabra clave que aparezca en el nombre del delito.
export const SENTENCE = {
  base: [
    ["vivienda", 100], ["agresión", 80], ["alijo", 70], ["droga", 60], ["trapicheo", 60], ["robado", 50],
    ["comercio", 50], ["hurto", 45], ["pruebas", 45], ["fuga", 45], ["desobediencia", 40], ["ambulante", 35], ["calle", 45],
  ],
  other: 50,          // cualquier otro delito
  perSev: 6,          // + por cada punto de gravedad de lo que llevabas (un gramo de coca = 3,5)
  resist: 20,         // + si has salido corriendo
  repeat: 15,         // + por cada detención anterior
  repeatMax: 60,
  min: 30, max: 240,
  lawyerBase: 15, lawyerPerSec: 0.5,   // abogado: precio (y te quita la mitad de lo que queda)
  napCut: 0.25,       // cabezadita en el catre: −25 % de lo que queda (una vez)
  mopCut: 0.15,       // fregar la sala (buena conducta): −15 % (una vez)
  fight: 20,          // pegarse en el calabozo: + segundos
  respect: 90,        // condenas de al menos esto dan +1 de reputación al salir
};

// Muebles propios del calabozo (se añaden a ITEM_LOOK en interiorgen.js)
export const JAIL_LOOKS = {
  bars:     { h: 2.2,  color: "#3f444b", top: "#5a6068", bars: true },           // rejas
  cellwall: { h: 2.4,  color: "#bdb6a8", top: "#9a948a" },
  bunk:     { h: 0.5,  color: "#5a5f66", top: "#7d8fa0" },                         // catre con colchoneta
  toilet:   { h: 0.45, color: "#d8dcdf", top: "#eef1f2", shape: "cyl", size: 0.7 },
  cards:    { h: 0.8,  color: "#6a5a4a", top: "#3e6b4a" },                         // mesa de cartas (tapete verde)
};

export const JAIL_SIZE = [14, 12];
export const JAIL_FLOOR = "cemento", JAIL_WALL = "#c9c4b8", JAIL_LIGHT = "#e8f0ff";
// Dónde te dejan dentro (casillas) y dónde está el catre que puedes usar
export const JAIL_SPAWN = [7, 6.5];
export const JAIL_CATRE = [2, 6.4];

/* Plano (14 × 12 casillas):
     filas 1-2  tres celdas con presos, separadas por tabiques; rejas en la fila 3
     filas 4-7  sala común: mesa de cartas, catre, váter. Aquí esperas tú
     fila 8     rejas de lado a lado (no se sale)
     filas 9-10 zona de guardia: mesa del agente y banco; la puerta, abajo */
export function JAIL_TEMPLATE(R, w, h) {
  // celdas
  R.put("cellwall", 5, 1, 0.3, 2);
  R.put("cellwall", 9, 1, 0.3, 2);
  for (const x of [1.2, 5.5, 9.5]) R.put("bunk", x, 1.1, 1.6, 0.8);
  R.put("bars", 1, 3.7, w - 2, 0.3);
  R.person("preso", 3.2, 2.5, { exact: true, face: [0, 1] });
  R.person("preso", 7.3, 1.7, { exact: true, sit: true, face: [0, 1] });
  R.person("preso", 11.4, 2.5, { exact: true, face: [0, 1] });
  // sala común
  R.put("cards", 5.5, 5, 2, 1);
  R.person("preso", 5.2, 5.5, { exact: true, sit: true, face: [1, 0] });
  R.person("preso", 7.8, 5.5, { exact: true, sit: true, face: [-1, 0] });
  R.put("bunk", 1, 6, 2, 0.8);
  R.put("toilet", 12, 4.1, 0.9, 0.9);
  R.person("preso", 11.5, 6.8, { exact: true, face: [-1, 0] });
  // rejas y zona de guardia
  R.put("bars", 1, 8.7, w - 2, 0.3);
  R.put("desk", 2, 9.2, 3, 0.8);
  R.person("guardia", 3.5, 10.4, { exact: true, face: [0, -1] });
  R.person("guardia", 10.5, 9.6, { exact: true, face: [0, -1] });
  R.put("pew", 8.5, 10.2, 2.5, 0.7);
  R.back(1, 4);
}
