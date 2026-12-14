/* =====================================================================
   POLICÍA Y RIESGO
   ===================================================================== */
import { dist, clamp } from "../util.js";
import { VIS } from "../data/map.js";
import { POLICE, NO_WITNESS } from "../data/characters.js";
import { addFloat, emptyInv } from "./world.js";
import { playerZone, invList, invTotal, invSeverity, nightNow } from "./player.js";
import { openDialog } from "./dialog.js";
import { isInside, sameArea } from "./areas.js";
import { policeStop, startChase } from "./persecucion.js";

// De noche se ve menos: la patrulla te distingue desde más cerca y hay menos testigos atentos
export const NIGHT_POLICE_R = 0.75, NIGHT_THEFT_BONUS = 0.08;

// Devuelve el coche patrulla si ve al jugador. Su alcance depende de la visibilidad de su zona (y de la hora).
export function policeSees(world, p) {
  if (isInside(p)) return null;                 // desde la patrulla no se ve el interior de los locales
  const R = VIS[playerZone(p).vis].policeR * (nightNow(world) ? NIGHT_POLICE_R : 1);
  for (const c of world.cars) if (c.police && !(c.hidden > 0) && dist(c, p) <= R) return c;
  return null;
}

// Te quitan todo lo de la mochila y te multan: la multa sube con lo que llevabas
// (no es lo mismo un cartón de tabaco que unos gramos de coca)
export const FINE_PER_SEV = 8;
export function confiscate(p, baseFine) {
  const lost = invList(p);
  const had = invTotal(p) > 0;
  const fine = Math.round(baseFine + invSeverity(p.inv) * FINE_PER_SEV);
  p.inv = emptyInv();
  const paid = Math.min(p.money, fine);
  p.money -= paid;
  return { lost, had, paid };
}

// Pillado en plena faena por un secreta (la patrulla ya no te pilla al momento: te persigue)
export function caught(world, p, byUndercover = false) {
  const { lost, had, paid } = confiscate(p, 45);
  p.rep = Math.max(0, p.rep - 3);
  p.heat = 30; p.cacheoCd = 20;
  addFloat(world, p, -26, "¡Pillado!", "#ff6b6b");
  const cop = policeSees(world, p);
  if (cop) cop.hold = 2.5;
  openDialog(p, POLICE,
    (byUndercover ? "Un agente de paisano lo ha visto todo. " : "Te han visto desde la patrulla. ") +
    (had ? `Te requisan ${lost}` : "No llevabas nada encima") +
    ` y te cae una multa de ${paid} €. En el barrio se comenta (−3 reputación).`);
}

// Un agente a pie que te ve de cerca (los que se han bajado del coche)
export function copSees(world, p) {
  if (isInside(p)) return null;
  for (const k of world.cops || []) if (k.mode !== "back" && dist(k, p) <= 130) return k;
  return null;
}

// Antes de cualquier delito: si la patrulla (o un agente a pie) te ve, ¡persecución!
// crime: lo que estabas haciendo, para el atestado ("trapicheo", "hurto"...)
export function crimeCheck(world, p, crime = "un delito") {
  const by = policeSees(world, p) || copSees(world, p);
  if (by) { startChase(world, p, by, crime); return false; }
  return true;
}

// Si vas "caliente" y la patrulla te ve: el coche se para y baja un agente a registrarte
// (ver sim/persecucion.js). El cacheo de verdad es doCacheo, cuando el agente te alcanza.
export function startCacheo(world, p, car) { policeStop(world, p, car); }

export function doCacheo(world, p, cop) {
  cop.hold = 3; p.cacheoCd = 25;
  if (invTotal(p) > 0) {
    const { lost, paid } = confiscate(p, 30);
    p.rep = Math.max(0, p.rep - 2);
    p.heat = 25;
    addFloat(world, p, -26, "Cacheo", "#ff6b6b");
    openDialog(p, POLICE, `¡Eh, tú! Control. Vacía los bolsillos... Te requisan ${lost} y te multan con ${paid} €. Circula.`);
  } else {
    p.heat = Math.max(0, p.heat - 20);
    openDialog(p, POLICE, "¡Eh, tú! Documentación... Vale, vas limpio. Circula, y no te queremos ver mucho por aquí.");
  }
}

// Gente parada que mira hacia otro lado
const LOOKAWAY_ROLES = new Set(["chavales", "aguador", "colgado"]);

// Gente que puede ver al jugador hacer algo (vecinos, peatones y gente parada cerca, en su misma zona)
export function witnesses(world, p, victim) {
  let n = 0;
  for (const q of world.npcs) if (q.present && q !== victim && sameArea(q, p) && !NO_WITNESS.has(q.id) && dist(q, p) < 110) n++;
  for (const l of world.locals) if (l !== victim && sameArea(l, p) && !LOOKAWAY_ROLES.has(l.role) && dist(l, p) < 110) n++;
  if (!isInside(p)) for (const w of world.walkers) if (w !== victim && dist(w, p) < 110) n++;
  return n;
}

export function theftChance(world, p, base, victim, mod = 0) {
  const night = !isInside(p) && nightNow(world) ? NIGHT_THEFT_BONUS : 0;   // en la calle, de noche
  const c = base + VIS[playerZone(p).vis].theft + mod + night - 0.08 * Math.min(4, witnesses(world, p, victim));
  return clamp(c, 0.05, 0.95);
}

export const riskLabel = ch => ch >= 0.65 ? "riesgo bajo" : ch >= 0.4 ? "riesgo medio" : "riesgo alto";
