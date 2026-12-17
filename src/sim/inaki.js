/* =====================================================================
   IÑAKI EN SU MOTO AZUL (data/inaki.js)
   Va por los carriles como un coche más (sim/update.js), pero cuando sale
   por un borde del mapa vuelve a entrar por otra calle cualquiera: así
   "pasea" por todo el barrio en vez de ir siempre por la misma.
   La moto es una entidad de world.cars con rider: hablas con él con E/clic.
   ===================================================================== */
import { W, H } from "../config.js";
import { LANES } from "../data/map.js";
import { INAKI, INAKI_LINES } from "../data/inaki.js";
import { randInt, rand, random } from "./random.js";
import { openDialog } from "./dialog.js";

export const isInaki = c => !!c && c.id === INAKI.id;

function placeOnLane(world, c, li, pos = null) {
  const L = LANES[li];
  c.lane = li; c.axis = L.axis; c.dir = L.dir;
  const len = L.axis === "h" ? W : H;
  const at = pos == null ? (c.dir > 0 ? -40 : len + 40) : pos;
  if (L.axis === "h") { c.y = L.c; c.x = at; } else { c.x = L.c; c.y = at; }
}

// La crea si no está (partidas nuevas y guardadas de antes de que existiera)
export function ensureInaki(world) {
  if (!world.cars || world.cars.some(isInaki)) return;
  const c = {
    id: INAKI.id, kind: "rider", name: INAKI.name, color: INAKI.moto, model: "moto",
    speed: INAKI.speed, v: INAKI.speed, stopT: 0, honkCd: 0, hidden: 0, hold: 0, lineIdx: 0, area: "street",
  };
  const li = randInt(world, 0, LANES.length - 1);
  placeOnLane(world, c, li, rand(world, 0.15, 0.85) * (LANES[li].axis === "h" ? W : H));
  world.cars.push(c);
}

// Al salir del mapa: entra por el principio de otra calle
export function inakiWrap(world, c) {
  placeOnLane(world, c, randInt(world, 0, LANES.length - 1));
  c.v = c.speed * (0.85 + random(world) * 0.3);
}

export function talkInaki(world, p, c) {
  c.hold = Math.max(c.hold || 0, INAKI.talkHold);   // frena y se queda charlando un momento
  c.v = 0;
  openDialog(p, { name: INAKI.name, color: INAKI.color }, INAKI_LINES[(c.lineIdx || 0) % INAKI_LINES.length]);
  c.lineIdx = (c.lineIdx || 0) + 1;
}
