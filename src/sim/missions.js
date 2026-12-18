/* =====================================================================
   MISIONES DE INTRODUCCIÓN (datos en data/missions.js)
   Estado por jugador en p.mission (JSON, se guarda con la partida y viaja
   en online dentro de "me"):
     { m: misión actual, s: paso, sx, sy: dónde empezó el paso,
       done: true al acabar, skipped: true si las saltó, seenMap: bool }
   Ganchos (sin tocar la lógica de cada mecánica):
     missionInteract  → interact.js, antes de nada (hablar con alguien)
     missionAfterChoose → actions.js, tras elegir una opción de diálogo
     missionEvent     → actions.js (puñetazo, abrir el mapa)
     tickMissions     → update.js (andar, entrar en un local, la noche)
   Los mensajes de los mentores van por p.notices: salen como diálogo cuando
   el jugador está libre, sin pisar la conversación que tenga abierta.
   ===================================================================== */
import { T } from "../config.js";
import { MISSIONS, MENTOR, MENTOR_LINES, MENTOR_DONE, MENTOR_SKIPPED } from "../data/missions.js";
import { NARRATOR } from "../data/characters.js";
import { ITEMS } from "../data/economy.js";
import { npcById, addFloat } from "./world.js";
import { openDialog, speakerOf, opt } from "./dialog.js";
import { isInside, streetPos } from "./areas.js";
import { hourOf, invTotal, invCap } from "./player.js";
import { interact } from "./interact.js";

const speakerFor = (world, id) => {
  const n = id && npcById(world, id);
  return n ? speakerOf(n) : NARRATOR;
};
const itemCount = p => Object.keys(ITEMS).reduce((s, k) => s + (p.inv[k] || 0), 0);

/* ---------- Consultas (las usan el HUD y el mapa) ---------- */
export const activeMission = p => {
  const st = p && p.mission;
  return st && !st.done && !st.skipped ? MISSIONS[st.m] || null : null;
};
export const activeStep = p => { const M = activeMission(p); return M ? M.steps[p.mission.s] || null : null; };

// Lo que muestra el indicador de objetivo: { title, text, n, total, hint } o null
export function missionObjective(world, p) {
  const M = activeMission(p), S = activeStep(p);
  if (!M || !S) return null;
  let text = S.text;
  if (S.goal.type === "night" && !isNightFrom(world, S.goal.from)) {
    const h = hourOf(world), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    text += ` · ahora son las ${hh}:${String(mm).padStart(2, "0")}`;
  }
  return { title: M.title, text, hint: S.hint, n: p.mission.m + 1, total: MISSIONS.length,
           step: p.mission.s + 1, steps: M.steps.length };
}

// Entidad a la que guiar (mapa, flecha, icono "!"), o null
export function missionTarget(world, p) {
  const S = activeStep(p);
  if (!S || !S.target) return null;
  const [kind, id] = S.target.split(":");
  if (kind === "npc") return npcById(world, id) || null;
  if (kind === "stash") return world.stashPoints.find(s => s.id === id) || null;
  if (kind === "sign") {
    // El cartel de SE VENDE más cercano (contando desde la calle si estás dentro)
    const me = streetPos(p);
    let best = null, bd = Infinity;
    for (const pt of world.homePoints || []) {
      if (pt.use !== "sign" || !pt.forSale) continue;
      const d = Math.hypot(pt.x - me.x, pt.y - me.y);
      if (d < bd) { bd = d; best = pt; }
    }
    return best;
  }
  return null;
}

// La primera venta del tutorial es segura (nada de secretas): que el susto llegue después
export const missionSafeSale = p => { const M = activeMission(p); return !!M && MISSIONS.indexOf(M) <= SAFE_UNTIL; };
const SAFE_UNTIL = MISSIONS.findIndex(M => M.id === "colocar");

/* ---------- Arranque ---------- */
// Partida nueva: la Reme te llama (sale después del texto del narrador)
export function startMissions(world, p) {
  if (!npcById(world, MENTOR)) return;   // mundo de una versión sin la Reme
  p.mission = { m: 0, s: 0, sx: p.x, sy: p.y, done: false, skipped: false };
  p.notices.push({ speaker: speakerFor(world, MISSIONS[0].giver), text: MISSIONS[0].intro });
}

/* ---------- Avance ---------- */
function advance(world, p) {
  const st = p.mission, M = MISSIONS[st.m];
  st.s++;
  st.sx = p.x; st.sy = p.y;
  if (st.s < M.steps.length) { addFloat(world, p, -34, "✔ Objetivo cumplido", "#7fe08a"); return; }
  // Misión completada: recompensa y la siguiente
  const r = M.reward || {};
  if (r.money) p.money += r.money;
  if (r.rep) p.rep += r.rep;
  const prize = [r.money ? `+${r.money} €` : "", r.rep ? `+${r.rep} reputación` : ""].filter(Boolean).join(" · ");
  addFloat(world, p, -40, `★ ${M.title}${prize ? " · " + prize : ""}`, "#ffd34d");
  p.notices.push({ speaker: speakerFor(world, M.giver), text: `${M.outro}${prize ? `  (${prize})` : ""}` });
  st.m++; st.s = 0;
  if (st.m >= MISSIONS.length) { st.done = true; return; }
  startMission(world, p);
}

function startMission(world, p) {
  const M = MISSIONS[p.mission.m];
  // La Reme presenta cada misión (también las de Rafa, Nacho o Kiko); al acabar habla quien la dio
  let text = M.intro;
  if (M.give) { p.money += M.give; text += `  (Te da ${M.give} €)`; }
  const sp = speakerFor(world, MENTOR);
  p.notices.push({ speaker: { ...sp, name: `${sp.name} · ${M.title}` }, text });
}

/* ---------- Ganchos ---------- */
// Al hablar con alguien. Devuelve true si la conversación es de la misión.
export function missionInteract(world, p, n) {
  const S = activeStep(p);
  if (n.kind === "home" && S && S.goal.type === "use" && S.goal.kind === "home" && (!S.goal.use || n.use === S.goal.use)) {
    advance(world, p);
    return false;   // y además se ve el cartel como siempre
  }
  if (n.kind !== "npc") return false;
  // Si vas directo a hablar con la Reme sin haber andado lo suficiente, también vale
  if (S && S.goal.type === "moved" && n.id === MENTOR) { advance(world, p); return missionInteract(world, p, n); }
  if (S && S.goal.type === "talk" && S.goal.npc === n.id) {
    if (S.choice) {
      openDialog(p, speakerOf(n), S.say, [opt("¡Venga, enséñame!", "missionGo"), opt("Paso, ya me conozco el barri", "missionSkip")]);
      return true;
    }
    if (S.gift && invTotal(p) + ITEMS[S.gift].size <= invCap(p)) {
      p.inv[S.gift] = (p.inv[S.gift] || 0) + 1;
      addFloat(world, p, -26, `+1 ${ITEMS[S.gift].name.toLowerCase()}`, ITEMS[S.gift].color);
    }
    advance(world, p);
    openDialog(p, speakerOf(n), S.say, S.then ? [opt("Vale, a ver", "missionTalkOn", { npcId: n.id })] : null);
    return true;
  }
  if (n.id !== MENTOR) return false;
  // La Reme fuera de su paso: te recuerda el objetivo, o te ofrece volver a empezar si las saltaste
  const st = p.mission;
  if (S) {
    openDialog(p, speakerOf(n), `${S.hint}`, [opt("Entendido", "none"), opt("Déjalo, ya me apaño solo", "missionSkip")]);
    return true;
  }
  if (st && st.skipped) {
    openDialog(p, speakerOf(n), MENTOR_SKIPPED, [opt("Venga, enséñame", "missionResume"), opt("Otro día", "none")]);
    return true;
  }
  openDialog(p, speakerOf(n), st && st.done ? MENTOR_DONE : MENTOR_LINES[n.lineIdx++ % MENTOR_LINES.length]);
  return true;
}

// Antes de ejecutar una opción de diálogo: foto de lo que llevas, para saber si salió bien
export const missionBefore = p => activeStep(p) ? { money: p.money, items: itemCount(p) } : null;

export function missionAfterChoose(world, p, act, before) {
  const S = activeStep(p);
  if (!S || !before || S.goal.type !== "act" || !S.goal.acts.includes(act)) return;
  const need = S.goal.need, items = itemCount(p);
  const ok = !need
    || (need === "items+" && items > before.items)
    || (need === "money+" && p.money > before.money)
    || (need === "less" && (items < before.items || p.money < before.money));
  if (ok) advance(world, p);
}

// Cosas que no son diálogos: { type: "punch" } o { type: "ui", what: "map" }
export function missionEvent(world, p, ev) {
  const S = activeStep(p);
  if (!S) return;
  if (ev.type === "punch" && S.goal.type === "punch") advance(world, p);
  if (ev.type === "ui" && S.goal.type === "ui" && S.goal.what === ev.what) advance(world, p);
}

const isNightFrom = (world, from = 21) => { const h = hourOf(world); return h >= from || h < 6; };

export function tickMissions(world, p) {
  const S = activeStep(p);
  if (!S || p.dialog) return;
  const g = S.goal;
  if (g.type === "moved" && Math.hypot(p.x - p.mission.sx, p.y - p.mission.sy) >= (g.tiles || 2) * T) advance(world, p);
  else if (g.type === "inside" && isInside(p)) advance(world, p);
  else if (g.type === "night" && isNightFrom(world, g.from)) advance(world, p);
}

/* ---------- Opciones de diálogo propias ---------- */
export const MISSION_OPTIONS = {
  missionGo(world, p) { if (activeStep(p)) advance(world, p); },
  missionSkip(world, p) {
    if (!p.mission) return;
    p.mission.skipped = true;
    openDialog(p, speakerFor(world, MENTOR), "Tú mismo, nano. Si cambias de idea, ya sabes dónde estoy: en mi silla de la plaza, como siempre.");
  },
  missionResume(world, p) {
    if (!p.mission || !p.mission.skipped) return;
    p.mission.skipped = false;
    p.mission.sx = p.x; p.mission.sy = p.y;
    const S = activeStep(p);
    // Si lo dejó en "habla con la Reme", ese paso ya está hecho ahora mismo
    if (S && S.goal.type === "talk" && S.goal.npc === MENTOR) advance(world, p);
    else openDialog(p, speakerFor(world, MENTOR), `¡Así me gusta! Seguimos por donde lo dejamos: ${S ? S.text.toLowerCase() : ""}.`);
  },
  // Tras la frase de la misión, sigue la conversación normal con esa persona (p. ej. comprarle algo)
  missionTalkOn(world, p, { npcId }) {
    const n = npcById(world, npcId);
    if (n) interact(world, p, n);
  },
};
