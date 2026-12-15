/* =====================================================================
   INTERACCIÓN GENERAL: qué pasa al usar (E/clic) una entidad
   ===================================================================== */
import { CACHEO_HEAT } from "../config.js";
import { LINES } from "../data/characters.js";
import { say } from "./dialog.js";
import { talkLola, talkRamon, advanceJob, jobTargetId } from "./jobs.js";
import { talkWalker, interactSpot } from "./street.js";
import { talkStash } from "./stashes.js";
import { talkTrader, isTrader } from "./trade.js";
import { talkLocal, talkHustleSpot } from "./hustle.js";
import { tryDeliver } from "./gigs.js";
import { enterBuilding, leaveBuilding } from "./areas.js";
import { policeSees, startCacheo } from "./police.js";
import { talkHome } from "./properties.js";
import { jailInteract } from "./jail.js";
import { missionInteract } from "./missions.js";
import { secretInteract } from "./secretas.js";
import { talkNocturna, talkChulo } from "./nocturnas.js";
import { talkGangLeader, talkGangMember, talkGangSpot, gangJobIntercept } from "./gangs.js";

export function interact(world, p, n) {
  if (p.jail && jailInteract(world, p, n)) return;   // en el calabozo (sim/jail.js)
  if (missionInteract(world, p, n)) return;   // misiones de introducción (sim/missions.js)
  if (secretInteract(world, p, n)) return;    // misiones secretas (sim/secretas.js)
  if (n.kind === "door" && tryDeliver(world, p, n)) return;   // reparto entregado (sim/gigs.js)
  if (n.kind === "door") return useDoor(world, p, n);
  if (n.kind === "exit") return leaveBuilding(world, p);
  if (n.kind === "stash") return talkStash(world, p, n);
  if (n.kind === "spot") return interactSpot(world, p, n);
  if (n.kind === "walker") return talkWalker(world, p, n);
  if (n.kind === "gspot") return talkGangSpot(world, p, n);                      // bandas (sim/gangs.js)
  if (n.kind === "local" && n.role === "nocturna") return talkNocturna(world, p, n);   // sim/nocturnas.js
  if (n.kind === "local" && n.role === "chulo") return talkChulo(world, p, n);
  if (n.kind === "local" && n.gang) return talkGangMember(world, p, n);
  if (n.kind === "local") return talkLocal(world, p, n);
  if (n.kind === "hspot") return talkHustleSpot(world, p, n);
  if (n.kind === "home") return talkHome(world, p, n);
  if (gangJobIntercept(world, p, n)) return;
  if (jobTargetId(p) === n.id) { advanceJob(world, p, n); return; }
  if (n.gang) return talkGangLeader(world, p, n);
  switch (n.id) {
    case "lola":  return talkLola(world, p);
    case "ramon": return talkRamon(world, p);
  }
  if (isTrader(n.id)) return talkTrader(world, p, n);
  // Frases de ambiente. lineIdx es compartido: en online cada vecino irá rotando para todos.
  const lines = LINES[n.id];
  say(p, n, lines[n.lineIdx % lines.length]);
  n.lineIdx++;
}

// Meterse en un portal con la patrulla mirando y yendo "caliente" no cuela
function useDoor(world, p, door) {
  const cop = policeSees(world, p);
  if (cop && !p.wanted && p.heat >= CACHEO_HEAT && p.cacheoCd <= 0) { startCacheo(world, p, cop); return; }
  enterBuilding(world, p, door.bid);
}
