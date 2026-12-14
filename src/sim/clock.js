/* =====================================================================
   RELOJ DEL MUNDO (día y noche)
   La hora sale solo de world.time (serializable y determinista): ver
   hourOf/nightNow en sim/player.js y DAY_LENGTH/START_HOUR en data/economy.js.
   Aquí van ayudas de solo lectura que usan los renders y la simulación.
   ===================================================================== */
import { DAY_LENGTH, START_HOUR } from "../data/economy.js";
import { hourOf, nightNow } from "./player.js";
import { clamp } from "../util.js";

export { hourOf, nightNow };

// Amanece de 6:30 a 8:30 y anochece de 19:30 a 21:30
const DAWN = [6.5, 8.5], DUSK = [19.5, 21.5];
const smooth = t => t * t * (3 - 2 * t);

// Luz del día: 0 de noche cerrada, 1 a pleno día (con transiciones suaves)
export function daylightAt(h) {
  if (h >= DAWN[1] && h <= DUSK[0]) return 1;
  if (h > DAWN[0] && h < DAWN[1]) return smooth((h - DAWN[0]) / (DAWN[1] - DAWN[0]));
  if (h > DUSK[0] && h < DUSK[1]) return smooth(1 - (h - DUSK[0]) / (DUSK[1] - DUSK[0]));
  return 0;
}
export const daylight = world => daylightAt(hourOf(world));

// Luz dorada: alta cerca del amanecer y del atardecer, 0 a mediodía y de noche
export function goldenAt(h) {
  const d = Math.min(Math.abs(h - 7.5), Math.abs(h - 19.5));
  return clamp(1 - d / 2.5, 0, 1);
}

// Altura del sol (0 en el horizonte, 1 al mediodía) y su rumbo (-1 este … 1 oeste)
export function sunAt(h) {
  const t = clamp((h - DAWN[0]) / (DUSK[1] - DAWN[0]), 0, 1);
  return { elev: Math.sin(t * Math.PI), across: t * 2 - 1 };
}

// Día de la partida (empieza en 1)
export const dayOf = world => Math.floor((START_HOUR / 24 * DAY_LENGTH + world.time) / DAY_LENGTH) + 1;

// Reloj "hh:mm" (en saltos de 10 minutos)
export function clockText(world) {
  const h = hourOf(world);
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, "0")}`;
}
