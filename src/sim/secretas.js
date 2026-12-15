/* =====================================================================
   MISIONES SECRETAS (datos en data/secretas.js)
   No salen en el HUD ni en el mapa hasta que hablas con quien la tiene.
   Estado por jugador en p.secret (se guarda con la partida y en online):
     p.secret.je = { st: "busca" | "hecha", got: { izq, der }, given, i, beepT }
   Ganchos:
     secretInteract → interact.js (hablar con José Enrique)
     tickSecretas   → update.js (encontrar los audífonos andando y oírlos pitar)
     secretObjective / secretTarget → HUD y flecha de guía
   ===================================================================== */
import { tc } from "../util.js";
import { STREET } from "../data/interiorgen.js";
import { NPC_DEFS, NARRATOR } from "../data/characters.js";
import {
  JOSE, AUDIFONOS, PICK_R, BEEP_R, REWARD, TITLE,
  JOSE_HELLO, JOSE_ASK, JOSE_YES, JOSE_NO, JOSE_WAIT, JOSE_ONE, JOSE_DONE, JOSE_AFTER,
} from "../data/secretas.js";
import { npcById, addFloat } from "./world.js";
import { openDialog, speakerOf, opt } from "./dialog.js";

const jeOf = p => (p.secret && p.secret.je) || null;
const gotCount = s => AUDIFONOS.filter(a => s.got[a.id]).length;

// Partidas guardadas antes de que existiera José Enrique: lo sentamos en su sitio
function ensureJose(world) {
  if (npcById(world, JOSE)) return;
  const d = NPC_DEFS.find(d => d.id === JOSE);
  if (!d) return;
  const n = { ...d, kind: "npc", x: tc(d.tx), y: tc(d.ty), area: STREET, lineIdx: 0, present: true };
  n.street = { x: n.x, y: n.y };
  world.npcs.push(n);
}

/* ---------- Al hablar con él ---------- */
export function secretInteract(world, p, n) {
  if (n.kind !== "npc" || n.id !== JOSE) return false;
  const s = jeOf(p), sp = speakerOf(n);
  if (!s) {
    openDialog(p, sp, JOSE_HELLO, [opt("¿Qué le pasa, abuelo?", "secretJoseAsk"), opt("Nada, nada, siga con sus palomas", "secretJoseNo")]);
    return true;
  }
  if (s.st === "hecha") {
    openDialog(p, sp, JOSE_AFTER[s.i++ % JOSE_AFTER.length]);
    return true;
  }
  const got = gotCount(s);
  if (got >= AUDIFONOS.length) return finish(world, p, n, s), true;
  if (got > (s.given || 0)) {
    s.given = got;
    openDialog(p, sp, JOSE_ONE);
    return true;
  }
  openDialog(p, sp, `${JOSE_WAIT[s.i++ % JOSE_WAIT.length]}  (Llevas ${got} de ${AUDIFONOS.length}: busca en la fuente y en el solar, y sigue el pitido.)`);
  return true;
}

function finish(world, p, n, s) {
  s.st = "hecha"; s.given = AUDIFONOS.length;
  p.money += REWARD.money; p.rep += REWARD.rep;
  const prize = `+${REWARD.money} € · +${REWARD.rep} reputación`;
  addFloat(world, p, -40, `★ MISIÓN SECRETA · ${TITLE} · ${prize}`, "#ff9ad5");
  openDialog(p, speakerOf(n), `${JOSE_DONE}  (${prize})`);
}

/* ---------- Opciones de diálogo ---------- */
export const SECRET_OPTIONS = {
  secretJoseAsk(world, p) {
    const n = npcById(world, JOSE);
    if (!n || jeOf(p)) return;
    openDialog(p, speakerOf(n), JOSE_ASK, [opt("Venga, abuelo, se los busco", "secretJoseYes"), opt("Uf, hoy no puedo", "secretJoseNo")]);
  },
  secretJoseYes(world, p) {
    const n = npcById(world, JOSE);
    if (!n || jeOf(p)) return;
    p.secret = p.secret || {};
    p.secret.je = { st: "busca", got: {}, given: 0, i: 0, beepT: 0 };
    p.known = p.known || {};
    p.known[JOSE] = true;   // a partir de ahora sale en el mapa
    addFloat(world, p, -40, "✦ ¡Misión secreta descubierta!", "#ff9ad5");
    openDialog(p, speakerOf(n), JOSE_YES);
  },
  secretJoseNo(world, p) {
    const n = npcById(world, JOSE);
    if (n) openDialog(p, speakerOf(n), JOSE_NO);
  },
};

/* ---------- Cada tick: oír el pitido y recoger los audífonos ---------- */
export function tickSecretas(world, dt) {
  ensureJose(world);
  for (const id in world.players) {
    const p = world.players[id], s = jeOf(p);
    if (!s || s.st !== "busca" || p.dialog || p.jail || p.arrest || (p.area || STREET) !== STREET) continue;
    let near = null, nd = Infinity;
    for (const a of AUDIFONOS) {
      if (s.got[a.id]) continue;
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d <= PICK_R) {
        s.got[a.id] = true;
        const left = AUDIFONOS.length - gotCount(s);
        addFloat(world, p, -30, `+1 audífono (${gotCount(s)}/${AUDIFONOS.length})`, "#ff9ad5");
        openDialog(p, NARRATOR, a.found + (left ? "" : "  Ya tienes los dos: llévaselos a José Enrique, que está en la plaza dando de comer a las palomas."));
        near = null;
        break;
      }
      if (d < nd) { nd = d; near = a; }
    }
    // El audífono más cercano pita, más a menudo cuanto más cerca estás
    if (!near || nd > BEEP_R) continue;
    s.beepT = (s.beepT || 0) - dt;
    if (s.beepT > 0) continue;
    s.beepT = 0.35 + 1.6 * (nd / BEEP_R);
    world.events.push({ type: "float", x: near.x, y: near.y - 10, area: STREET, text: nd < BEEP_R / 3 ? "¡PIIIII!" : "piii", color: "#ff9ad5" });
  }
}

/* ---------- Consultas para el HUD y la flecha ---------- */
export function secretObjective(world, p) {
  const s = jeOf(p);
  if (!s || s.st !== "busca") return null;
  const got = gotCount(s), all = got >= AUDIFONOS.length;
  return {
    title: TITLE,
    text: all ? "Devuélvele los audífonos a José Enrique (plaza)" : `Audífonos encontrados: ${got}/${AUDIFONOS.length}`,
    hint: all ? "Está en la plaza, dando de comer a las palomas" : "La fuente, el solar... y sigue el «piii»",
  };
}
// Solo guía cuando ya los tienes todos: buscarlos es cosa tuya
export function secretTarget(world, p) {
  const s = jeOf(p);
  return s && s.st === "busca" && gotCount(s) >= AUDIFONOS.length ? npcById(world, JOSE) || null : null;
}
