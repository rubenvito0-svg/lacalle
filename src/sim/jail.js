/* =====================================================================
   EL CALABOZO
   Cuando la Local te detiene (persecución o secreta), te meten en el
   calabozo de la comisaría un tiempo que depende de lo grave que sea:
   el delito, lo que llevabas encima, si has corrido y si eres reincidente
   (data/jail.js: SENTENCE). Mientras esperas:
     - los presos te cuentan su vida, te enseñan contactos del barrio
       (te salen en el mapa) y echan un truc a 5 € la mano
     - el guardia te dice cuánto te queda y te deja llamar a un abogado
       de oficio (pagando): se te quita la mitad de lo que te queda
     - en el catre puedes echar una cabezadita (−25 %, una vez)
     - si te pegas con alguien, te cae más tiempo
   Al cumplir, sales por la puerta de la Comisaría. Las condenas largas
   dan +1 de reputación (en el barrio se respeta a quien no se chiva).

   Estado (serializable; en online va con el jugador y se guarda en su cuenta):
     p.jail = { left, total, crime, lawyer, nap, asked: [ids de presos], fightCd }
   El tiempo se descuenta en el tick (no depende de world.time), así que
   aguanta reinicios del servidor y partidas guardadas.
   ===================================================================== */
import { T } from "../config.js";
import { BUILDINGS } from "../data/map.js";
import { JAIL_BID, COMISARIA_BID, SENTENCE, JAIL_SPAWN, JAIL_CATRE } from "../data/jail.js";
import { getInterior, doorFront, STREET } from "../data/interiorgen.js";
import { SELLERS, BUYERS } from "../data/economy.js";
import { NARRATOR, POLICE } from "../data/characters.js";
import { ROLES } from "../data/names.js";
import { ensureInteriorPeople } from "./areas.js";
import { openDialog, opt, speakerOf, say } from "./dialog.js";
import { addFloat, npcById } from "./world.js";
import { random, pick } from "./random.js";
import { movilSev, pushNews } from "./movil.js";
import { playerZone } from "./player.js";

export const JAIL_AREA = `b${JAIL_BID}`;
export const inJail = p => !!(p && p.jail);

// "2 h 24 min" de juego (un día de juego son 600 s reales)
export function jailGameTime(secs) {
  const min = Math.round(secs / 600 * 24 * 60);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;

// Condena según el delito, la gravedad de lo que llevabas, si corriste y si eres reincidente
export function sentenceFor(p, crime, sev = 0, ran = false) {
  const c = String(crime || "").toLowerCase();
  const hit = SENTENCE.base.find(([k]) => c.includes(k));
  let s = hit ? hit[1] : SENTENCE.other;
  s += sev * SENTENCE.perSev;
  if (ran) s += SENTENCE.resist;
  s += Math.min(SENTENCE.repeatMax, ((p.arrests || 1) - 1) * SENTENCE.repeat);
  return Math.round(Math.max(SENTENCE.min, Math.min(SENTENCE.max, s)));
}

// Gente del calabozo: presos y guardias (los guardias, de uniforme como los de la calle)
const GUARD_LOOK = { top: "jacket", jacket: "#1b2b55", pants: "#1a2238", shoes: "#111111", hairStyle: "cap", capColor: "#1b2b55", build: "fuerte", beard: "mustache" };
function ensureJail(world) {
  const I = getInterior(JAIL_BID);
  ensureInteriorPeople(world, I);
  for (const l of world.locals) if (l.area === I.id && l.role === "guardia" && !l.look) l.look = { ...GUARD_LOOK };
  if (!world.hustleSpots.some(s => s.id === "catre-calabozo")) {
    world.hustleSpots.push({ id: "catre-calabozo", kind: "hspot", type: "catre", name: "Catre", area: I.id,
      x: (JAIL_CATRE[0]) * T, y: (JAIL_CATRE[1]) * T });
  }
  return I;
}

// ¡Adentro! Devuelve los segundos de condena
export function jailPlayer(world, p, { crime, sev = 0, ran = false, secs: given = 0 } = {}) {
  const secs = given || sentenceFor(p, crime, sev, ran);
  const I = ensureJail(world);
  p.jail = { left: secs, total: secs, crime: crime || "un delito", lawyer: false, nap: false, asked: [], fightCd: 0 };
  p.area = I.id;
  p.x = (JAIL_SPAWN[0] + 0.5) * T; p.y = JAIL_SPAWN[1] * T; p.fx = 0; p.fy = -1;
  p.manta = null; p.wanted = null;
  if (p.move) { p.move.dx = 0; p.move.dy = 0; }
  return secs;
}

/* ---------- La detención: escena de unos segundos antes de entrar ----------
   p.arrest = { left, total, crime, secs, lost, paid, n, text }: mientras dura no te puedes mover
   ni hacer nada; el render pone la escena (render/detencion.js) y suena el drill policiaco
   (audio/persecucion.js). Al acabar, al calabozo con el atestado en un diálogo. */
export const ARREST_T = 6.5;
export function startArrest(world, p, { crime, sev = 0, ran = false, lost = "", paid = 0, text = "" }) {
  sev += movilSev(p);   // los mensajes de trato del móvil también cuentan (sim/movil.js)
  const secs = sentenceFor(p, crime, sev, ran);
  pushNews(world, `Detenido${p.name ? ` «${p.name}»` : " un joven"} en ${playerZone(p).name} por ${crime || "un delito"}`);
  p.arrest = { left: ARREST_T, total: ARREST_T, crime: crime || "un delito", sev, ran, secs, lost, paid, n: p.arrests || 1, text };
  p.wanted = null; p.manta = null; p.dialog = null;
  if (p.move) { p.move.dx = 0; p.move.dy = 0; }
  p.act = { type: "down", until: world.time + ARREST_T, fx: p.fx || 0, fy: p.fy || 1 };   // reducido en el suelo
  world.events.push({ type: "arrest", id: p.id, x: p.x, y: p.y, area: p.area || STREET });
}
export function tickArrest(world, p, dt) {
  const a = p.arrest;
  a.left -= dt;
  if (a.left > 0) return;
  p.arrest = null;
  if (p.act && p.act.type === "down") p.act = null;
  const secs = jailPlayer(world, p, { crime: a.crime, sev: a.sev, ran: a.ran, secs: a.secs });
  const g = world.locals.find(l => l.area === JAIL_AREA && l.role === "guardia");
  if (g) addFloat(world, g, -30, "¡Hala, para dentro!", "#4d8dff");
  world.events.push({ type: "jailIn", id: p.id });
  openDialog(p, POLICE, `${a.text} ${jailGameTime(secs)} de calabozo. Muévete con WASD; habla con los presos y el guardia (E).`);
}

// Fuera: por la puerta de la comisaría
function release(world, p) {
  const j = p.jail;
  p.jail = null;
  const b = BUILDINGS[COMISARIA_BID];
  if (b) { const [i, k] = doorFront(b); p.area = STREET; p.x = (i + 0.5) * T; p.y = (k + 0.5) * T; }
  else { p.area = STREET; }
  p.fx = 0; p.fy = 1;
  p.heat = Math.min(p.heat, 10); p.fichado = 0; p.cacheoCd = 60;
  const respect = j && j.total >= SENTENCE.respect;
  if (respect) p.rep += 1;
  addFloat(world, p, -26, "¡Libre!", "#7fe08a");
  world.events.push({ type: "jailEnd", id: p.id });
  openDialog(p, POLICE, "Se abre la reja: \"Venga, a la calle. Y que no te vuelva a ver por aquí\". Recoges tus cordones y sales por la puerta de la Comisaría." +
    (respect ? " En el barrio ya se sabe que has pasado por el trullo sin abrir la boca (+1 reputación)." : ""));
}

export function tickJail(world, p, dt) {
  const j = p.jail;
  if (!j) {                          // en el calabozo sin condena (partida vieja): a la calle
    if (p.area === JAIL_AREA) { p.jail = { left: 0, total: 0, crime: "", asked: [] }; release(world, p); }
    return;
  }
  if (p.area !== JAIL_AREA) {        // por si acaso (partida antigua, reinicio): de vuelta dentro
    const I = ensureJail(world);
    p.area = I.id; p.x = (JAIL_SPAWN[0] + 0.5) * T; p.y = JAIL_SPAWN[1] * T;
  } else if (!world.loadedAreas[JAIL_AREA]) ensureJail(world);
  if (j.fightCd > 0) j.fightCd -= dt;
  if (p.dialog && !world.online) return;   // en local el mundo ya está parado con los diálogos
  j.left -= dt;
  if (j.left <= 0) release(world, p);
}

/* ---------- Lo que se puede hacer dentro ---------- */
// Pegarte en el calabozo sale caro (lo llama actions.js después de un puñetazo)
export function jailPunch(world, p) {
  const j = p.jail;
  if (!j || j.fightCd > 0) return;
  const near = world.locals.some(l => l.area === JAIL_AREA && Math.hypot(l.x - p.x, l.y - p.y) < 40);
  if (!near) return;
  j.fightCd = 3;
  j.left += SENTENCE.fight; j.total += SENTENCE.fight;
  const g = world.locals.find(l => l.area === JAIL_AREA && l.role === "guardia");
  if (g) addFloat(world, g, -30, "¡Eh! ¡Quietos ahí dentro!", "#4d8dff");
  addFloat(world, p, -46, `+${jailGameTime(SENTENCE.fight)} de calabozo`, "#ff6b6b");
}

const lawyerPrice = j => SENTENCE.lawyerBase + Math.round(j.left * SENTENCE.lawyerPerSec);

// Devuelve true si se ha ocupado de la interacción (interact.js)
export function jailInteract(world, p, n) {
  const j = p.jail;
  if (!j) return false;
  if (n.kind === "exit") { openDialog(p, { name: "Puerta del calabozo", color: "#9aa3ad" }, `Cerrada a cal y canto. Te quedan ${jailGameTime(j.left)} (${mmss(j.left)}).`); return true; }
  if (n.kind === "hspot" && n.type === "catre") {
    const o = [];
    if (!j.nap) o.push(opt("Echar una cabezadita (pasa más rápido)", "jailNap"));
    o.push(opt("Hacer flexiones", "jailPushups"), opt("Nada"));
    openDialog(p, { name: "Catre", color: "#7d8fa0" }, "Una colchoneta fina como una loncha de jamón y una manta que pica.", o);
    return true;
  }
  if (n.kind !== "local" || n.area !== JAIL_AREA) return false;
  const lines = (ROLES[n.role] || ROLES.vecino).lines;
  const line = lines[(n.lineIdx || 0) % lines.length];
  n.lineIdx = (n.lineIdx || 0) + 1;
  if (n.role === "guardia") {
    const o = [];
    if (!j.lawyer) o.push(opt(`Llamar a un abogado (${lawyerPrice(j)} €)`, "jailLawyer"));
    if (!j.mop) o.push(opt("Ofrecerte a fregar la sala (buena conducta)", "jailMop"));
    o.push(opt("Vale, vale"));
    openDialog(p, speakerOf(n), `${line} Estás aquí por ${j.crime}. Te quedan ${jailGameTime(j.left)} (${mmss(j.left)}).`, o);
    return true;
  }
  const o = [];
  if (p.money >= 5) o.push(opt("Echar un truc (5 €)", "jailCards", { localId: n.id }));
  if (!j.asked.includes(n.id)) o.push(opt("Preguntar por gente del barrio", "jailTip", { localId: n.id }));
  o.push(opt("Dejarlo"));
  openDialog(p, speakerOf(n), line, o);
  return true;
}

// Contactos que aún no conoces (proveedores, clientes y peristas)
function unknownContact(world, p) {
  const ids = [...Object.keys(SELLERS), ...Object.keys(BUYERS)].filter(id => !(p.known && p.known[id]) && npcById(world, id));
  return ids.length ? pick(world, ids) : null;
}

export const JAIL_OPTIONS = {
  jailLawyer(world, p) {
    const j = p.jail;
    if (!j || j.lawyer) return;
    const price = lawyerPrice(j);
    if (p.money < price) { openDialog(p, POLICE, `El abogado de oficio cobra ${price} € por venir corriendo. No te llega.`); return; }
    p.money -= price;
    j.lawyer = true;
    j.left = Math.max(5, j.left / 2);
    openDialog(p, { name: "Abogado de oficio", color: "#c9b48a" },
      `Llega con el traje arrugado y el café en la mano: "Defecto de forma, esto lo arreglo yo". Te quedan ${jailGameTime(j.left)}. (−${price} €)`);
  },
  jailNap(world, p) {
    const j = p.jail;
    if (!j || j.nap) return;
    j.nap = true;
    const cut = j.left * SENTENCE.napCut;
    j.left -= cut;
    addFloat(world, p, -26, "Zzz...", "#c3a9ff");
    openDialog(p, NARRATOR, `Te duermes con el ruido de la cisterna. Cuando abres los ojos han pasado ${jailGameTime(cut)}.`);
  },
  jailMop(world, p) {
    const j = p.jail;
    if (!j || j.mop) return;
    j.mop = true;
    const cut = j.left * SENTENCE.mopCut;
    j.left -= cut;
    addFloat(world, p, -26, "Buena conducta", "#7fe08a");
    openDialog(p, POLICE, `"Mira, uno con ganas de trabajar. Ahí tienes la fregona". Dejas la sala que brilla. El agente apunta algo en su libreta: −${jailGameTime(cut)} de condena.`);
  },
  jailPushups(world, p) {
    addFloat(world, p, -26, pick(world, ["...dieciocho, diecinueve, ¡veinte!", "Uf. Treinta.", "Los presos te miran con respeto"]), "#ffe08a");
  },
  jailCards(world, p, { localId }) {
    const l = world.locals.find(x => x.id === localId);
    if (!p.jail || !l || p.money < 5) return;
    const win = random(world) < 0.45;
    p.money += win ? 5 : -5;
    say(p, l, win ? pick(world, ["¡Truc! ...¿Cómo que retruc? Vale, vale, toma tus 5 €.", "Me has pillado el farol. Toma, 5 €.", "Mecagüen... ¿Otra?"])
      : pick(world, ["¡Truc y retruc! Esos 5 € son míos.", "Aquí el que no sabe jugar, paga. Gracias por los 5 €.", "Tú de cartas, poquito. 5 € para mí."]));
    addFloat(world, p, -26, win ? "+5 €" : "−5 €", win ? "#7fe08a" : "#ff6b6b");
  },
  jailTip(world, p, { localId }) {
    const l = world.locals.find(x => x.id === localId);
    const j = p.jail;
    if (!j || !l || j.asked.includes(l.id)) return;
    j.asked.push(l.id);
    const id = unknownContact(world, p);
    if (!id) { say(p, l, "¿Tú? Si conoces a más gente que yo. Pregúntame algo que no sepas."); return; }
    p.known = p.known || {};
    p.known[id] = true;
    const n = npcById(world, id);
    const what = SELLERS[id] ? "tiene género bueno" : BUYERS[id] && BUYERS[id].fence ? "compra lo que sea, sin preguntar" : "siempre anda buscando algo";
    say(p, l, `Cuando salgas, busca a ${n.name}: ${what}. Di que vas de mi parte... bueno, mejor no digas nada. (Te sale en el mapa)`);
  },
};
