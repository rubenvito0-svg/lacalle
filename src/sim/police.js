/* =====================================================================
   POLICÍA Y RIESGO
   ===================================================================== */
import { dist, clamp } from "../util.js";
import { VIS } from "../data/map.js";
import { POLICE, NO_WITNESS } from "../data/characters.js";
import { addFloat, emptyInv } from "./world.js";
import { playerZone, invList, invTotal, invSeverity, nightNow } from "./player.js";
import { openDialog, opt } from "./dialog.js";
import { BRIBE } from "../data/charla.js";
import { isInside, sameArea } from "./areas.js";
import { policeStop, startChase } from "./persecucion.js";
import { startArrest } from "./jail.js";
import { gangPerk } from "./gangs.js";
import { movilCacheo, quizaRobado } from "./movil.js";

// De noche se ve menos: la patrulla te distingue desde más cerca y hay menos testigos atentos
export const NIGHT_POLICE_R = 0.75, NIGHT_THEFT_BONUS = 0.08;

// Campo de visión de la patrulla: un cono hacia delante (medio ángulo "half", en radianes)
// más un círculo pequeño alrededor del coche ("near" × alcance), que lo de al lado también se ve.
export const CONE = { half: 1.1, near: 0.38 };
// Hacia dónde mira un coche (por su carril) o un agente a pie (por fx, fy)
export const headingOf = c => c.kind === "cop" ? Math.atan2(c.fy || 0, c.fx || 1)
  : c.axis === "h" ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
export function inCone(c, p, R) {
  const d = dist(c, p);
  if (d > R) return false;
  if (d <= R * CONE.near) return true;
  let a = Math.atan2(p.y - c.y, p.x - c.x) - headingOf(c);
  a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= CONE.half;
}
// Alcance de la patrulla según la visibilidad de la zona del jugador (y de la hora)
export const policeRange = (world, p) => VIS[playerZone(p).vis].policeR * (nightNow(world) ? NIGHT_POLICE_R : 1);

// Devuelve el coche patrulla si ve al jugador (dentro de su cono de visión).
export function policeSees(world, p) {
  if (isInside(p)) return null;                 // desde la patrulla no se ve el interior de los locales
  const R = policeRange(world, p);
  for (const c of world.cars) if (c.police && !(c.hidden > 0) && inCone(c, p, R)) return c;
  return null;
}

// Te quitan todo lo de la mochila y te multan: la multa sube con lo que llevabas
// (no es lo mismo un cartón de tabaco que unos gramos de coca)
export const FINE_PER_SEV = 8;
export function confiscate(world, p, baseFine) {
  let lost = invList(p);
  const had = invTotal(p) > 0 || p.bling > 0;
  if (p.bling > 0) { lost = (invTotal(p) > 0 ? lost + " y " : "") + `las ${p.bling} joya${p.bling > 1 ? "s" : ""} que llevabas puestas`; delete p.bling; }
  const mv = movilCacheo(world, p);   // el escáner y los mensajes de trato del móvil (sim/movil.js)
  if (mv.lost) lost = (lost && lost !== "nada" ? lost + " y " : "") + mv.lost;
  if (mv.leen) lost += ` (y te leen ${mv.leen} mensajes de trato del móvil)`;
  const fine = Math.round((baseFine + invSeverity(p.inv) * FINE_PER_SEV + mv.fine) * gangPerk(p, "fine"));
  p.inv = emptyInv();
  const paid = Math.min(p.money, fine);
  p.money -= paid;
  return { lost, had, paid };
}

// Pillado en plena faena por un secreta (la patrulla ya no te pilla al momento: te persigue)
export function caught(world, p, byUndercover = false) {
  const sev = invSeverity(p.inv);
  const { lost, had, paid } = confiscate(world, p, 45);
  p.rep = Math.max(0, p.rep - 3);
  p.heat = 30; p.cacheoCd = 20;
  p.arrests = (p.arrests || 0) + 1;
  addFloat(world, p, -26, "¡Pillado!", "#ff6b6b");
  const cop = policeSees(world, p);
  if (cop) cop.hold = 2.5;
  // escena de la detención y luego al calabozo (sim/jail.js)
  startArrest(world, p, { crime: "trapicheo", sev, lost: had ? lost : "", paid,
    text: (byUndercover ? "Un agente de paisano lo ha visto todo. " : "Te han visto desde la patrulla. ") +
      (had ? `Te requisan ${lost}` : "No llevabas nada encima") + ` y te cae una multa de ${paid} € (−3 reputación).` });
}

export const COP_SIGHT = 130;
// Un agente a pie que te ve de cerca (los que se han bajado del coche)
export function copSees(world, p) {
  if (isInside(p)) return null;
  for (const k of world.cops || []) if (k.mode !== "back" && k.mode !== "boarding" && inCone(k, p, COP_SIGHT)) return k;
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
    // Llevas algo: vaciar los bolsillos o intentar un soborno (sim/charla.js: cacheoAccept / cacheoBribe)
    if (p.money >= BRIBE.amounts[0]) {
      cop.hold = 6;
      p.cacheoPend = world.time + 20;
      const bribes = BRIBE.amounts.filter(a => a <= p.money).map(a => opt(`Ofrecerle ${a} € «para un café»`, "cacheoBribe", { i: BRIBE.amounts.indexOf(a) }));
      openDialog(p, POLICE, "¡Eh, tú! Control. Vacía los bolsillos... (El agente ya ha visto que llevas algo.)",
        [opt("Vaciar los bolsillos", "cacheoAccept"), ...bribes, opt("Callarte y vaciarlos", "cacheoAccept")]);
      return;
    }
    cacheoGoods(world, p);
  } else {
    p.heat = Math.max(0, p.heat - 20);
    openDialog(p, POLICE, "¡Eh, tú! Documentación... Vale, vas limpio. Circula, y no te queremos ver mucho por aquí.");
  }
}

// Te requisan lo que llevas y te multan (mult y texto: soborno fallido, ver sim/charla.js)
export function cacheoGoods(world, p, mult = 1, why = null) {
  const { lost, paid } = confiscate(world, p, 30 * mult);
  p.rep = Math.max(0, p.rep - 2);
  p.heat = 25;
  addFloat(world, p, -26, "Cacheo", "#ff6b6b");
  openDialog(p, POLICE, (why ? why + " " : "¡Eh, tú! Control. Vacía los bolsillos... ") +
    `Te requisan ${lost || "lo que llevabas"} y te multan con ${paid} €. Circula.`);
}

// Gente parada que mira hacia otro lado
const LOOKAWAY_ROLES = new Set(["chavales", "aguador", "colgado"]);

// Gente que puede ver al jugador hacer algo (vecinos, peatones y gente parada cerca, en su misma zona)
export function witnesses(world, p, victim) {
  let n = 0;
  for (const q of world.npcs) if (q.present && q !== victim && sameArea(q, p) && !NO_WITNESS.has(q.id) && dist(q, p) < 110) n++;
  for (const l of world.locals) if (!l.off && l !== victim && sameArea(l, p) && !LOOKAWAY_ROLES.has(l.role) && dist(l, p) < 110) n++;
  if (!isInside(p)) for (const w of world.walkers) if (w !== victim && dist(w, p) < 110) n++;
  return n;
}

export function theftChance(world, p, base, victim, mod = 0) {
  const night = !isInside(p) && nightNow(world) ? NIGHT_THEFT_BONUS : 0;   // en la calle, de noche
  const c = base + VIS[playerZone(p).vis].theft + mod + night + gangPerk(p, "theft") - 0.08 * Math.min(4, witnesses(world, p, victim));
  return clamp(c, 0.05, 0.95);
}

export const riskLabel = ch => ch >= 0.65 ? "riesgo bajo" : ch >= 0.4 ? "riesgo medio" : "riesgo alto";
