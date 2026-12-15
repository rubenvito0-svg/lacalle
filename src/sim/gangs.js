/* =====================================================================
   BANDAS DE BARRIO
   Una banda por barrio (data/gangs.js), indexada por el id del barrio.
   Estado (todo serializable):
     player.gang         id de tu banda o null
     player.gangRep      { banda: reputación } (de GANG_REP.min a GANG_REP.max)
     player.gangHide     true si te has quitado los colores
     player.gangDay      último día en que cobraste la parte
     player.gangWatch    { spot, t } mientras vigilas una esquina
     player.gangWarn     { banda: hora del último aviso } (territorio rival)
     player.gangToll     { banda: hora del último peaje }
     world.gangSpots     paredes y esquinas (kind "gspot")
     world.graffiti      { pared: { gang, t } } firmas pintadas
   API para otros módulos:
     gainGangRep(world, p, district, n)  reputación con la banda de ese barrio
     gangPerk(p, key, none)              ventaja de tu banda (o "none" si no la tienes)
   ===================================================================== */
import { T } from "../config.js";
import { dist, tc } from "../util.js";
import { districtAt } from "../data/map.js";
import { NARRATOR } from "../data/characters.js";
import { GANGS, GANG_IDS, GANG_REP, GANG_RANKS, GANG_DAILY, GANG_LEAVE_REP, GANG_TERRITORY,
  GANG_LEADERS, GANG_MEMBERS, GANG_JOBS, GANG_SPOT_DEFS } from "../data/gangs.js";
import { addFloat, npcById, entityById } from "./world.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { makeLocal, isInside, sameArea, STREET } from "./areas.js";
import { addHeat } from "./player.js";
import { dayOf } from "./clock.js";
import { random, randInt, pick } from "./random.js";
import { fightOf, gangAttack, scareOff, isDown } from "./brawl.js";
import { advanceJob } from "./jobs.js";

const GANGS_VERSION = 1;
const NOT_TARGETS = new Set(["reme", "lola", "ramon", "joseenrique"]);

/* ---------- Consultas ---------- */
export const gangDef = id => GANGS[id] || null;
export const repWith = (p, id) => (p.gangRep && p.gangRep[id]) || 0;
export const isRival = (a, b) => !!(a && b && a !== b && GANGS[a] && GANGS[b] &&
  (GANGS[a].rivals.includes(b) || GANGS[b].rivals.includes(a)));
export const wearsColors = p => !!(p && p.gang && !p.gangHide);
export function rankOf(p) {
  if (!p.gang) return null;
  const r = repWith(p, p.gang);
  return GANG_RANKS.reduce((best, k) => (r >= k.min ? k : best), GANG_RANKS[0]);
}
// Barrio (id) de un punto de la calle, o null
export function districtIdOf(e) {
  if (!e) return null;
  const s = e.street || e;
  if ((e.area || STREET) !== STREET && !e.street) return null;
  const D = districtAt(Math.floor(s.x / T), Math.floor(s.y / T));
  return D ? D.id : null;
}
export function repLabel(r) {
  if (r <= GANG_REP.hostile) return "os la tienen jurada";
  if (r < 0) return "te miran mal";
  if (r < GANG_REP.known) return "ni te conocen";
  if (r < GANG_REP.trusted) return "te conocen";
  if (r < GANG_REP.invite) return "se fían de ti";
  return "te quieren dentro";
}
// ¿Van a por ti los de esta banda?
export function hostileTo(p, g) {
  if (p.gang === g) return false;
  if (repWith(p, g) <= GANG_REP.hostile) return true;
  return wearsColors(p) && isRival(p.gang, g);
}

// Ventaja de tu banda: su valor si es la tuya; si no, "none" (0 en sumas, 1 en multiplicadores)
export function gangPerk(p, key, none = key === "theft" ? 0 : 1) {
  const G = p && p.gang && GANGS[p.gang];
  return G && G.perk.key === key ? G.perk.value : none;
}
// En tu territorio la calor se te pasa antes (los vecinos no han visto nada)
export function gangHeatMult(p) {
  return p.gang && !isInside(p) && districtIdOf(p) === p.gang ? 1.6 : 1;
}

/* ---------- Reputación ---------- */
const clampRep = r => Math.max(GANG_REP.min, Math.min(GANG_REP.max, Math.round(r * 10) / 10));
const notice = (p, speaker, text) => p.notices.push({ speaker, text });

// Suma reputación con la banda del barrio "district". Si eres de una banda rival y
// trapicheas en su territorio, en vez de subir, baja. raw = sin esa regla (encargos).
export function gainGangRep(world, p, district, n = 1, raw = false) {
  const G = GANGS[district];
  if (!p || !G || !n) return;
  if (!p.gangRep) p.gangRep = {};
  if (!raw && n > 0 && p.gang && p.gang !== district && isRival(p.gang, district)) {
    n = GANG_TERRITORY.tradeRep;
    if (!p.gangToll) p.gangToll = {};
    if (!(world.time - (p.gangToll["t:" + district] || -999) < 60)) {
      p.gangToll["t:" + district] = world.time;
      addFloat(world, p, -60, `Trapicheas en territorio de ${G.short}`, "#ff8a6b");
    }
  }
  const before = repWith(p, district);
  const after = clampRep(before + n);
  p.gangRep[district] = after;
  if (Math.floor(after) !== Math.floor(before) && Math.abs(n) >= 1)
    addFloat(world, p, -62, `${n > 0 ? "+" : ""}${Math.round(n)} ${G.short}`, n > 0 ? G.colors.accent : "#ff6b6b");
  const lead = { name: G.leader.name, color: G.colors.accent };
  if (before < GANG_REP.known && after >= GANG_REP.known && !p.gang)
    notice(p, lead, `En ${G.name} ya se habla de ti. ${G.leader.name} tiene curro para gente como tú: pásate a verle.`);
  if (before < GANG_REP.invite && after >= GANG_REP.invite && !p.gang)
    notice(p, lead, `Te llega un mensaje: «Tenemos que hablar. Pásate cuando puedas.» Es ${G.leader.name}: ${G.name} te quiere dentro.`);
  if (before > GANG_REP.hostile && after <= GANG_REP.hostile)
    notice(p, NARRATOR, `${G.name} te la tiene jurada. Si ves sus colores (${G.short}), cambia de acera.`);
}

/* ---------- Puesta en marcha (también para partidas de antes) ---------- */
export function ensureGangs(world) {
  if (world.gangsV === GANGS_VERSION) return;
  world.gangsV = GANGS_VERSION;
  world.graffiti = world.graffiti || {};
  for (const d of GANG_LEADERS) {
    if (npcById(world, d.id)) continue;
    const n = { ...d, kind: "npc", x: tc(d.tx), y: tc(d.ty), area: STREET, lineIdx: 0, present: true };
    n.street = { x: n.x, y: n.y };
    world.npcs.push(n);
  }
  for (const d of GANG_MEMBERS) {
    if (world.locals.some(l => l.id === d.id)) continue;
    const l = makeLocal(d.id, "banda", tc(d.x), tc(d.y), STREET, d.face, false, d.x * 131 + d.y);
    Object.assign(l, { name: d.name, color: d.color, gang: d.gang });
    world.locals.push(l);
  }
  world.gangSpots = GANG_SPOT_DEFS.map(d => ({ id: d.id, kind: "gspot", type: d.type, district: d.district,
    name: d.name[0].toUpperCase() + d.name.slice(1), place: d.name, color: "#c9c9c9", area: STREET, x: tc(d.tx), y: tc(d.ty) }));
}

/* ---------- Hablar con el líder ---------- */
const leaderOf = (world, g) => npcById(world, GANGS[g].leader.id);
const lsay = (p, n, text, options = null, ctx = null) => openDialog(p, speakerOf(n), text, options, ctx);

export function talkGangLeader(world, p, n) {
  const g = n.gang, G = GANGS[g], r = repWith(p, g);
  if (!p.gangMet) p.gangMet = {};
  const first = !p.gangMet[g];
  p.gangMet[g] = true;
  const intro = first ? G.intro + " " : "";
  const line = G.lines[n.lineIdx++ % G.lines.length];

  if (r <= GANG_REP.hostile) {
    lsay(p, n, `${intro}¿Tú otra vez? Aquí no eres bienvenido. Lárgate antes de que los míos te acompañen a la salida. (${G.name}: ${Math.floor(r)}, ${repLabel(r)}.)`);
    return;
  }
  if (p.gang && p.gang !== g) {
    const mine = GANGS[p.gang];
    const t = isRival(p.gang, g)
      ? `¿Con los colores de ${mine.short} en mi barrio? Tienes más valor que cabeza. Desaparece.`
      : `Saludos a ${mine.leader.name}. Tú ya tienes casa; aquí solo de visita.`;
    lsay(p, n, intro + t);
    return;
  }
  if (p.gang === g) return memberMenu(world, p, n, intro);

  // Aún no eres de ninguna banda
  const opts = [];
  if (!p.job) opts.push(opt("¿Tienes algún encargo?", "gangAskJob", { gang: g }));
  const canJoin = r >= GANG_REP.invite && p.rep >= GANG_REP.inviteRep;
  if (canJoin) opts.push(opt(`Unirme a ${G.name}`, "gangJoin", { gang: g }));
  opts.push(opt("¿Qué gano si soy de los vuestros?", "gangPerks", { gang: g }), opt("Nada"));
  const status = `(${G.name}: reputación ${Math.floor(r)}, ${repLabel(r)}.` +
    (canJoin ? " ¡Te ofrecen entrar!)" : r >= GANG_REP.invite ? ` Para entrar también necesitas reputación ${GANG_REP.inviteRep} en el barrio.)`
      : ` Para entrar: ${GANG_REP.invite}.)`);
  const job = p.job ? " Primero acaba lo que llevas entre manos." : "";
  lsay(p, n, `${intro}${line}${job} ${status}`, opts, { gang: g });
}

function memberMenu(world, p, n, intro = "") {
  const g = n.gang, G = GANGS[g], rank = rankOf(p);
  const opts = [];
  if (!p.job) opts.push(opt("Dame curro", "gangAskJob", { gang: g }));
  opts.push(opt(p.gangHide ? "Ponerme los colores" : "Quitarme los colores", "gangColors", { gang: g }));
  opts.push(opt("Dejar la banda", "gangLeaveAsk", { gang: g }), opt("Nada"));
  const r = Math.floor(repWith(p, g));
  const next = GANG_RANKS.find(k => k.min > repWith(p, g));
  lsay(p, n, `${intro}¿Qué pasa, ${rank.name.toLowerCase()}? ${G.lines[n.lineIdx++ % G.lines.length]} ` +
    `(Rango: ${rank.name}, reputación ${r}${next ? `; ${next.name} a partir de ${next.min}` : ""}. ` +
    `Ventaja: ${G.perk.text}.)`, opts, { gang: g });
}

/* ---------- Hablar con los miembros ---------- */
export function talkGangMember(world, p, l) {
  const g = l.gang, G = GANGS[g];
  const line = G.lines[(l.lineIdx = (l.lineIdx || 0) + 1) % G.lines.length];
  if (hostileTo(p, g)) {
    say(p, l, wearsColors(p) && isRival(p.gang, g)
      ? `¿${GANGS[p.gang].short} por aquí? Te has equivocado de barrio, colega.`
      : "Tú y yo no tenemos nada de qué hablar. Circula.");
    return;
  }
  if (p.gang === g) { say(p, l, pick(world, ["¡Ei, familia!", "Todo tranquilo por aquí, jefe.", `Larga vida a ${G.name}.`, "Si ves algo raro, avisa."])); return; }
  const r = repWith(p, g);
  const hint = r < GANG_REP.known ? ` Si quieres currar con nosotros, habla con ${G.leader.name}.` : "";
  say(p, l, `${line}${hint}`);
}

/* ---------- Paredes y esquinas ---------- */
export function talkGangSpot(world, p, s) {
  const job = p.job, step = job && job.steps[job.step];
  const tag = world.graffiti && world.graffiti[s.id];
  const tagTxt = tag ? ` Hay una firma de ${GANGS[tag.gang].tag}.` : "";
  if (step && step.npc === s.id) {
    if (s.type === "wall") return paintWall(world, p, s, true);
    if (s.type === "watch") {
      p.gangWatch = { spot: s.id, t: 15 };
      openDialog(p, NARRATOR, "Te apoyas en la esquina con cara de no estar haciendo nada. Quédate cerca unos segundos mirando quién pasa.");
      return;
    }
  }
  if (s.type === "wall" && p.gang && isRival(p.gang, s.district) && !p.gangHide) {
    openDialog(p, NARRATOR, `Una pared de territorio de ${GANGS[s.district].short}.${tagTxt}`,
      [opt(`Pintar la firma de ${GANGS[p.gang].tag}`, "gangPaint", { spotId: s.id }), opt("Nada")], { spotId: s.id });
    return;
  }
  openDialog(p, NARRATOR, s.type === "wall" ? `Una pared llena de carteles y pintadas.${tagTxt}` : "Una esquina con buena vista de toda la calle.");
}

function paintWall(world, p, s, forJob) {
  const mine = p.gang || (p.job && p.job.gang);
  if (!mine) return;
  const prev = world.graffiti[s.id];
  world.graffiti[s.id] = { gang: mine, t: world.time };
  addHeat(p, 0.6);
  addFloat(world, s, -28, `Firma de ${GANGS[mine].tag}`, GANGS[mine].colors.accent);
  world.events.push({ type: "sound", name: "spray", x: s.x, y: s.y, area: STREET });
  // Si te ven los del barrio, van a por ti
  const owner = s.district;
  const witness = world.locals.find(l => l.gang === owner && dist(l, p) < 220 && !isDown(world, l));
  if (forJob) {
    p.job.step++;
    const back = p.job.steps[p.job.step];
    openDialog(p, NARRATOR, `Spray en mano y en un minuto la pared es vuestra${prev && prev.gang !== mine ? ` (tapando la de ${GANGS[prev.gang].tag})` : ""}. ` +
      (back ? `Ahora vuelve con ${GANGS[mine].leader.name}.` : ""));
  } else {
    gainGangRep(world, p, mine, 2, true);
    gainGangRep(world, p, owner, -3, true);
    openDialog(p, NARRATOR, `Firma de ${GANGS[mine].tag} bien grande. En ${GANGS[owner].name} no les va a hacer ninguna gracia.`);
  }
  if (witness) {
    witness.say = { text: "¡Eh! ¡¿Qué haces en nuestra pared?!", mood: "fight", at: world.time, until: world.time + 2.6 };
    gainGangRep(world, p, owner, -2, true);
    gangAttack(world, witness, p);
  }
}

/* ---------- Encargos de banda ---------- */
function offerJob(world, p, g) {
  const G = GANGS[g], r = repWith(p, g), lead = leaderOf(world, g);
  const kinds = GANG_JOBS.filter(j => j.min <= r || p.gang === g);
  const J = pick(world, kinds);
  const rival = pick(world, GANG_IDS.filter(x => isRival(g, x)));
  let target = null;
  if (J.kind === "paquete" || J.kind === "cobro") {
    const where = J.kind === "paquete" ? [g, G.ally].filter(Boolean) : [g];
    const pool = world.npcs.filter(n => !n.gang && !NOT_TARGETS.has(n.id) && where.includes(districtIdOf(n)));
    target = pick(world, pool.length ? pool : world.npcs.filter(n => !n.gang && !NOT_TARGETS.has(n.id)));
  } else {
    const type = J.kind === "firma" ? "wall" : "watch";
    target = pick(world, world.gangSpots.filter(s => s.type === type && s.district === rival));
  }
  if (!target) { say(p, lead, "Hoy está todo parado. Vuelve luego."); return; }
  const mult = p.gang === g ? rankOf(p).pay : 1;
  const reward = Math.round(randInt(world, J.reward[0], J.reward[1]) * mult / 5) * 5;
  const fill = s => s.replace("{target}", target.name).replace("{place}", target.place || target.name)
    .replace("{rival}", GANGS[rival].name).replace("{gang}", G.short);
  lsay(p, lead, `${fill(J.offer)} Te llevas ${reward} €.`,
    [opt("Aceptar", "gangAcceptJob"), opt("Ahora no")],
    { gang: g, kind: J.kind, reward, targetId: target.id, rival });
}

function startGangJob(world, p, { gang, kind, reward, targetId, rival }) {
  const G = GANGS[gang], J = GANG_JOBS.find(j => j.kind === kind), t = entityById(world, targetId);
  if (!J || !t || p.job) return;
  const fill = s => s.replace("{target}", t.name).replace("{place}", t.place || t.name)
    .replace("{rival}", GANGS[rival].short).replace("{gang}", G.short);
  const steps = [{ npc: t.id, text: fill(J.step), say: J.done }];
  if (kind === "firma" || kind === "vigilar")
    steps.push({ npc: G.leader.id, text: `Vuelve con ${G.leader.name} a contarlo`, say: kind === "firma" ? "Ya me han llegado las fotos. Así se hace." : "Buen ojo. Eso es lo que quería saber." });
  p.job = { giver: `gang:${gang}`, gang, kind, reward, rep: J.rep, gangRep: J.gangRep,
    rival, rivalRep: J.rivalRep || -1, limit: J.limit, steps, step: 0, time: 0 };
  addFloat(world, p, -24, `Encargo de ${G.short}`, G.colors.accent);
}

// Al terminar un encargo de banda (lo llama advanceJob en sim/jobs.js)
export function gangJobDone(world, p, job) {
  gainGangRep(world, p, job.gang, job.gangRep, true);
  // Las bandas rivales se enteran de para quién curras
  for (const x of GANG_IDS) if (isRival(job.gang, x)) gainGangRep(world, p, x, x === job.rival ? job.rivalRep : -1, true);
}

// El cobro: a veces el moroso no quiere pagar (se mira antes del paso normal del encargo)
export function gangJobIntercept(world, p, n) {
  const job = p.job;
  if (!job || !job.gang || job.kind !== "cobro" || job.steps[job.step].npc !== n.id || job.pressed) return false;
  job.pressed = true;
  if (random(world) < 0.6) return false;     // paga a la primera: sigue el encargo normal
  lsay(p, n, `¿Pasta? ¿Para ${GANGS[job.gang].short}? Ahora mismo no tengo nada, de verdad. Vuelve la semana que viene...`,
    [opt("Apretarle (que suelte la pasta)", "gangPress"), opt("Dejarlo estar (el encargo se pierde)", "gangDrop")], { npcId: n.id });
  return true;
}

/* ---------- Opciones de diálogo ---------- */
export const GANG_OPTIONS = {
  gangAskJob(world, p, { gang }) {
    if (!GANGS[gang] || p.job || hostileTo(p, gang) || (p.gang && p.gang !== gang)) return;
    offerJob(world, p, gang);
  },
  gangAcceptJob(world, p, ctx) {
    if (!GANGS[ctx.gang] || p.job) return;
    startGangJob(world, p, ctx);
    say(p, leaderOf(world, ctx.gang), "Venga. Y si te pillan, tú no nos conoces.");
  },
  gangPerks(world, p, { gang }) {
    const G = GANGS[gang];
    if (!G) return;
    say(p, leaderOf(world, gang), `Si eres de ${G.name}: ${G.perk.text}. Cada día cobras tu parte, en ${G.short === "Salnitre" ? "el puerto" : "nuestro barrio"} ` +
      `la Local te olvida antes y los nuestros te cubren si te pegas. Eso sí: ${G.rivals.map(x => GANGS[x].name).join(" y ")} pasarán a odiarte.`);
  },
  gangJoin(world, p, { gang }) {
    const G = GANGS[gang];
    if (!G || p.gang || repWith(p, gang) < GANG_REP.invite || p.rep < GANG_REP.inviteRep) return;
    p.gang = gang; p.gangHide = false; p.gangDay = dayOf(world);
    for (const x of GANG_IDS) if (isRival(gang, x)) gainGangRep(world, p, x, -10, true);
    addFloat(world, p, -30, `¡Eres de ${G.name}!`, G.colors.accent);
    say(p, leaderOf(world, gang), `Bienvenido a ${G.name}. Desde hoy llevas nuestros colores: cuídalos. ${G.perk.text}. ` +
      `Y ojo con ${G.rivals.map(x => GANGS[x].name).join(" y ")}: ahora eres su enemigo.`);
  },
  gangColors(world, p, { gang }) {
    if (p.gang !== gang) return;
    p.gangHide = !p.gangHide;
    say(p, leaderOf(world, gang), p.gangHide ? "Vale, de incógnito. Pero que no se te olvide de dónde eres."
      : "¡Eso es! Que se vea de qué barrio eres.");
  },
  gangLeaveAsk(world, p, { gang }) {
    if (p.gang !== gang) return;
    lsay(p, leaderOf(world, gang), "¿Te quieres ir? Aquí la puerta se abre una vez. Si sales, no vuelvas a pedir nada.",
      [opt("Sí, me voy", "gangLeave", { gang }), opt("No, era broma")], { gang });
  },
  gangLeave(world, p, { gang }) {
    if (p.gang !== gang) return;
    p.gang = null; p.gangHide = false;
    p.gangRep[gang] = Math.min(repWith(p, gang), GANG_LEAVE_REP);
    addFloat(world, p, -30, `Has dejado ${GANGS[gang].name}`, "#ff6b6b");
    say(p, leaderOf(world, gang), "Pues ya está. Para nosotros eres uno más de la calle. Y no de los buenos.");
  },
  gangPaint(world, p, { spotId }) {
    const s = (world.gangSpots || []).find(x => x.id === spotId);
    if (!s || !p.gang || !isRival(p.gang, s.district) || dist(s, p) > 80) return;
    const tag = world.graffiti[s.id];
    if (tag && tag.gang === p.gang && world.time - tag.t < 300) { openDialog(p, NARRATOR, "Vuestra firma ya está ahí, fresquita."); return; }
    paintWall(world, p, s, false);
  },
  gangPress(world, p, { npcId }) {
    const n = npcById(world, npcId), job = p.job;
    if (!n || !job || job.kind !== "cobro") return;
    const ch = 0.55 + Math.min(0.35, repWith(p, job.gang) / 200) + (p.hp == null ? 0.05 : -0.1);
    if (random(world) < ch) {
      addFloat(world, n, -26, "¡Vale, vale!", "#ffd34d");
      job.steps[job.step].say = "Toma, toma... ¡y dile que no vuelva a mandar a nadie!";
      addHeat(p, 0.5);
      // completa el encargo como si hubiera pagado a la primera
      advanceJob(world, p, n);
      return;
    }
    p.heat = Math.min(100, p.heat + 25);
    p.job = null;
    gainGangRep(world, p, job.gang, -2, true);
    addFloat(world, n, -26, "¡Socorro! ¡Policía!", "#ff6b6b");
    say(p, n, "¡Socorro! ¡Que me roban! (Se pone a gritar y salen vecinos a mirar. Te largas sin la pasta: encargo fallido.)");
  },
  gangDrop(world, p) {
    const job = p.job;
    if (!job || job.kind !== "cobro") return;
    p.job = null;
    gainGangRep(world, p, job.gang, -1, true);
    openDialog(p, NARRATOR, `Te vas con las manos vacías. A ${GANGS[job.gang].leader.name} no le va a gustar.`);
  },
  gangPayToll(world, p, { gang, toll }) {
    if (!GANGS[gang] || p.money < toll) return;
    p.money -= toll;
    addFloat(world, p, -26, `−${toll} € (peaje)`, "#ff8a6b");
    openDialog(p, NARRATOR, `Pagas y te dejan pasar entre risitas. En ${GANGS[gang].name} se acordarán de tu cara.`);
  },
  gangRefuseToll(world, p, { gang, memberId }) {
    const l = world.locals.find(x => x.id === memberId);
    if (!l || !GANGS[gang]) return;
    l.say = { text: "¿Ah, sí? ¡Pues ven aquí!", mood: "fight", at: world.time, until: world.time + 2.4 };
    gangAttack(world, l, p);
  },
};

// Pegar a uno de una banda (lo llama sim/brawl.js): ko = lo has tumbado
export function onGangPunch(world, p, target, ko) {
  const g = target && target.gang;
  if (!g) return;
  if (p.gang && isRival(p.gang, g)) {
    if (ko) gainGangRep(world, p, p.gang, 3, true);
    gainGangRep(world, p, g, ko ? -3 : -1, true);
    return;
  }
  gainGangRep(world, p, g, ko ? -4 : -1, true);
  if (p.gang === g && ko) { p.gang = null; p.gangRep[g] = GANG_LEAVE_REP; notice(p, NARRATOR, `Has tumbado a uno de los tuyos. ${GANGS[g].name} te echa a patadas.`); }
}

/* ---------- Avance ---------- */
export function tickGangs(world, dt) {
  ensureGangs(world);
  for (const p of Object.values(world.players)) {
    if (p.status !== "playing") continue;
    if (!p.gangRep) p.gangRep = {};

    // La parte del día
    if (p.gang) {
      const day = dayOf(world);
      if (p.gangDay == null) p.gangDay = day;
      if (day > p.gangDay) {
        p.gangDay = day;
        const G = GANGS[p.gang];
        const pay = Math.round(GANG_DAILY * rankOf(p).pay * gangPerk(p, "pay"));
        p.money += pay;
        notice(p, { name: G.leader.name, color: G.colors.accent }, `Un chaval de ${G.short} te pasa un sobre: tu parte del día, ${pay} €.`);
      }
    }

    // Vigilando una esquina
    if (p.gangWatch && p.job) {
      const s = (world.gangSpots || []).find(x => x.id === p.gangWatch.spot);
      const step = p.job.steps[p.job.step];
      if (!s || !step || step.npc !== s.id) p.gangWatch = null;
      else if (dist(s, p) > 110) { p.gangWatch.t = 15; }
      else if (!p.dialog) {
        p.gangWatch.t -= dt;
        if (p.gangWatch.t <= 0) {
          p.gangWatch = null;
          p.job.step++;
          addFloat(world, p, -26, "Ya has visto bastante", "#ffd34d");
          notice(p, NARRATOR, `Coches que paran, gente que mira dos veces... Ya tienes lo que querían. Vuelve con ${GANGS[p.job.gang].leader.name}.`);
        }
      }
    } else if (p.gangWatch) p.gangWatch = null;

    if (isInside(p) || isDown(world, p)) continue;
    territory(world, p);
    cover(world, p);
  }
}

// Gente de una banda que te tiene manía: te avisan, te piden peaje o van a por ti
function territory(world, p) {
  const T_ = GANG_TERRITORY;
  if (!p.gangWarn) p.gangWarn = {};
  if (!p.gangToll) p.gangToll = {};
  for (const l of world.locals) {
    if (!l.gang || Math.abs(l.x - p.x) > T_.warnR || Math.abs(l.y - p.y) > T_.warnR) continue;
    if (!hostileTo(p, l.gang) || isDown(world, l) || fightOf(world, l.id) || fightOf(world, "p:" + p.id)) continue;
    const d = dist(l, p), G = GANGS[l.gang];
    if (d > T_.warnR) continue;
    const warned = world.time - (p.gangWarn[l.gang] ?? -999);
    if (warned > T_.warnCd * 3) {
      p.gangWarn[l.gang] = world.time;
      l.say = { text: pick(world, [`¡Eh, tú! Esto es territorio de ${G.short}.`, "¿Te has perdido? Pues da la vuelta.", "Mira quién viene por aquí...", "Un paso más y te enteras."]),
        mood: "insult", at: world.time, until: world.time + 2.8 };
      l.act = { type: "insult", until: world.time + 2.8, fx: (p.x - l.x) / (d || 1), fy: (p.y - l.y) / (d || 1) };
      continue;
    }
    if (d > T_.attackR || warned < 2 || p.dialog) continue;
    if (world.time - (p.gangToll[l.gang] ?? -999) < T_.tollEvery) continue;
    p.gangToll[l.gang] = world.time;
    const toll = Math.max(10, Math.round(p.money * T_.toll));
    if (p.money < toll || repWith(p, l.gang) <= GANG_REP.hostile - 15) {
      l.say = { text: "¡A por él!", mood: "fight", at: world.time, until: world.time + 2.4 };
      gangAttack(world, l, p);
      continue;
    }
    openDialog(p, speakerOf(l), `${l.name.split(" (")[0]} te corta el paso con dos colegas detrás. «Por aquí se paga peaje: ${toll} €. O te vas por donde has venido... a rastras.»`,
      [opt(`Pagar ${toll} €`, "gangPayToll", { gang: l.gang, toll }), opt("Plantarle cara", "gangRefuseToll", { gang: l.gang, memberId: l.id })],
      { gang: l.gang });
  }
}

// En tu territorio, los tuyos te cubren: si te estás pegando con alguien, sale por patas
function cover(world, p) {
  if (!p.gang || districtIdOf(p) !== p.gang) return;
  const f = fightOf(world, "p:" + p.id);
  if (!f || world.time < f.start + 1.5) return;
  const otherRef = f.a === "p:" + p.id ? f.b : f.a;
  if (otherRef.startsWith("p:")) return;
  const friend = world.locals.find(l => l.gang === p.gang && dist(l, p) < 260 && !isDown(world, l));
  if (!friend) return;
  const foe = world.walkers.find(w => w.id === otherRef) || world.locals.find(l => l.id === otherRef) || world.npcs.find(n => n.id === otherRef);
  if (!foe || foe.gang === p.gang) return;
  friend.say = { text: pick(world, ["¡Eh! ¡Que es de los nuestros!", `¡${GANGS[p.gang].short} no se toca!`, "¡Déjalo o te comes la acera!"]),
    mood: "fight", at: world.time, until: world.time + 2.4 };
  scareOff(world, f, foe);
}
