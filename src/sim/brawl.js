/* =====================================================================
   ROCES Y PELEAS
   La gente que se cruza por la calle se saluda o se suelta algo, y muy de
   vez en cuando la cosa acaba a golpes. El jugador también puede pegar
   (acción "punch", tecla Espacio), con sus consecuencias: Policía, testigos,
   reputación y contactos mosqueados.

   Todo es serializable y vive en el mundo:
     persona.act  = { type, until, fx, fy, hitAt?, hurtAt? }    lo que está haciendo (lo lee el render)
                    type: greet | insult | fight | punch | down | flee | scared
     persona.say  = { text, mood, at, until }                   bocadillo (mood: greet | insult | fight | help)
     persona.hp   = 0..100                                      solo existe tras recibir algún golpe
     persona.meetCd                                             s hasta el próximo cruce (interno)
     world.fights = [{ a, b, start, end, next, byPlayer }]      peleas en marcha (ids; "p:<id>" = jugador)
   Los tiempos (until, at, hitAt...) son segundos de world.time, así el
   cliente online los entiende sin que el servidor mande nada cada tick.
   ===================================================================== */
import { dist, clamp } from "../util.js";
import { VIS } from "../data/map.js";
import { NARRATOR, POLICE, NO_WITNESS } from "../data/characters.js";
import { GREETS, GREET_REPLIES, INSULTS, INSULT_REPLIES, FIGHT_STARTS, PUNCH_SFX, WIN_LINES, QUIT_LINES,
  CROWD_LINES, VICTIM_SCARED, VICTIM_ANGRY, GIVE_UP_LINES, BACKUP_LINES, TEMPER, BRAWL } from "../data/brawl.js";
import { addFloat } from "./world.js";
import { playerZone, nightNow } from "./player.js";
import { policeSees, witnesses, NIGHT_POLICE_R, inCone } from "./police.js";
import { startChase } from "./persecucion.js";
import { relOf } from "./deals.js";
import { openDialog } from "./dialog.js";
import { quizaRobado } from "./movil.js";
import { PERCANCES } from "../data/movil.js";
import { isInside, sameArea, hitsArea, STREET } from "./areas.js";
import { random, rand, randInt, pick } from "./random.js";
import { gangPerk, onGangPunch } from "./gangs.js";

const PID = "p:";
const now = world => world.time;
export const actOf = (world, e) => (e && e.act && e.act.until > world.time ? e.act : null);
const busy = (world, e) => { const a = actOf(world, e); return !!a && a.type !== "flee"; };
export const isDown = (world, e) => { const a = actOf(world, e); return !!a && a.type === "down"; };
export const inFight = (world, e) => { const a = actOf(world, e); return !!a && a.type === "fight"; };

// Ganas de pegarse de alguien (0..1)
export function temperOf(e) {
  if (e.kind === "npc") return NO_WITNESS.has(e.id) ? 0.7 : 0.15;
  const k = e.kind === "local" ? e.role : e.name;
  return k in TEMPER ? TEMPER[k] : 0.1;
}

function fighterRef(world, ref) {
  if (ref.startsWith(PID)) return world.players[ref.slice(PID.length)] || null;
  return world.walkers.find(w => w.id === ref) || world.locals.find(l => l.id === ref) || world.npcs.find(n => n.id === ref) || null;
}
const refOf = (e, isPlayer) => (isPlayer ? PID + e.id : e.id);
const isPlayerRef = ref => ref.startsWith(PID);

function face(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  return { fx: dx / d, fy: dy / d };
}
// Alguien sentado (terraza, banco) se levanta antes de pelear, huir o encajar un golpe,
// y da un paso atrás para no quedarse dentro de la silla. Se vuelve a sentar al calmarse.
const SEATED_OK = new Set(["greet", "insult"]);
function standUp(e) {
  if (!e.sit) return;
  e.seat = { x: e.x, y: e.y };
  const [fx, fy] = e.face || [0, 1];
  e.x -= fx * 14; e.y -= fy * 14;
  e.sit = false;
}
function sitBack(e) {
  if (!e.seat) return;
  e.x = e.seat.x; e.y = e.seat.y; e.sit = true;
  delete e.seat;
}
function setAct(world, e, type, dur, toward, extra = null) {
  if (e.kind === "local" && !SEATED_OK.has(type)) standUp(e);
  const f = toward ? face(e, toward) : { fx: e.act ? e.act.fx : 0, fy: e.act ? e.act.fy : 1 };
  e.act = { type, until: now(world) + dur, ...f, ...(extra || {}) };
}
function setSay(world, e, text, mood, delay = 0, dur = 2.4) {
  e.say = { text, mood, at: now(world) + delay, until: now(world) + delay + dur };
}

/* ---------- Cruces entre la gente de la calle ---------- */
// Candidatos: peatones y gente parada de la calle, cerca de algún jugador y libres
function candidates(world) {
  const players = Object.values(world.players).filter(p => p.status === "playing" && !isInside(p));
  if (!players.length) return [];
  const R = BRAWL.nearPlayerR;
  const nearSome = e => players.some(p => Math.abs(p.x - e.x) < R && Math.abs(p.y - e.y) < R);
  const out = [];
  for (const w of world.walkers) if (!(w.meetCd > 0) && !w.backTo && !busy(world, w) && !(w.robbedCd > 0) && nearSome(w)) out.push(w);
  for (const l of world.locals) if (!l.off && !l.backTo && (l.area || STREET) === STREET && !(l.meetCd > 0) && !busy(world, l) && nearSome(l)) out.push(l);
  return out;
}

function scanMeetings(world) {
  const list = candidates(world);
  const R = BRAWL.meetR, cell = new Map();
  const key = (i, j) => i * 100003 + j;
  for (const e of list) {
    const k = key(Math.floor(e.x / R), Math.floor(e.y / R));
    (cell.get(k) || cell.set(k, []).get(k)).push(e);
  }
  const used = new Set();
  for (const a of list) {
    if (used.has(a) || a.kind !== "walker") continue;      // siempre empieza alguien que va andando
    const ci = Math.floor(a.x / R), cj = Math.floor(a.y / R);
    let b = null;
    for (let i = ci - 1; i <= ci + 1 && !b; i++) for (let j = cj - 1; j <= cj + 1 && !b; j++) {
      for (const o of cell.get(key(i, j)) || []) if (o !== a && !used.has(o) && dist(a, o) < R) { b = o; break; }
    }
    if (!b) continue;
    used.add(a); used.add(b);
    meet(world, a, b);
  }
}

function meet(world, a, b) {
  const [lo, hi] = BRAWL.meetCd;
  a.meetCd = rand(world, lo, hi); b.meetCd = rand(world, lo, hi);
  const r = random(world);
  if (r < BRAWL.greet) {
    setAct(world, a, "greet", 2.2, b); setAct(world, b, "greet", 2.2, a);
    setSay(world, a, pick(world, GREETS), "greet");
    setSay(world, b, pick(world, GREET_REPLIES), "greet", 0.9);
  } else if (r < BRAWL.greet + BRAWL.insult) {
    setAct(world, a, "insult", 2.8, b); setAct(world, b, "insult", 2.8, a);
    setSay(world, a, pick(world, INSULTS), "insult");
    setSay(world, b, pick(world, INSULT_REPLIES), "insult", 1);
    // Si los dos son de pegarse, alguna vez acaba a golpes
    const both = temperOf(a) * temperOf(b);
    if (both > 0 && random(world) < BRAWL.escalate * Math.min(1, both * 2.2)) {
      startFight(world, a, false, b, false, 2.2);
      setSay(world, a, pick(world, FIGHT_STARTS), "fight", 2.1);
    }
  } else {
    a.meetCd *= 0.4; b.meetCd *= 0.4;   // ni se han mirado
  }
}

/* ---------- Peleas ---------- */
export function fightOf(world, ref) {
  return (world.fights || []).find(f => f.a === ref || f.b === ref) || null;
}
// Un jugador puede tener varias peleas a la vez (p. ej. media banda encima); un NPC, solo una
export const fightsOf = (world, ref) => (world.fights || []).filter(f => f.a === ref || f.b === ref);
const fightBetween = (world, r1, r2) => (world.fights || []).find(f => (f.a === r1 && f.b === r2) || (f.a === r2 && f.b === r1)) || null;
export function endFightsOf(world, ref) {
  if (world.fights) world.fights = world.fights.filter(f => f.a !== ref && f.b !== ref);
}

/* ---------- Moverse por la calle (perseguir y volver a su sitio) ----------
   persona.backTo = { x, y, t }   sitio al que vuelve cuando se calma (se apunta al empezar a moverse) */
const BODY = 5;
function stepToward(e, tx, ty, speed, dt, stop = 0) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d <= stop + 0.5) return true;
  const s = Math.min(d - stop, speed * dt);
  const nx = e.x + dx / d * s, ny = e.y + dy / d * s, area = e.area || STREET;
  const free = hitsArea(area, e.x, e.y, BODY);          // si ya está metido en algo (terraza, portal), que no se atasque
  if (free || !hitsArea(area, nx, e.y, BODY)) e.x = nx;
  if (free || !hitsArea(area, e.x, ny, BODY)) e.y = ny;
  return false;
}
function markHome(e) { if (!e.backTo) e.backTo = { x: e.x, y: e.y, t: 0 }; }
// Ya tranquilo, vuelve andando a donde estaba (si se atasca, aparece allí al rato)
function walkHome(world, e, dt) {
  const a = actOf(world, e);
  if (a && a.type !== "flee") return;
  if (e.fleeAt != null || fightOf(world, e.id)) return;
  const B = e.backTo, base = e.speed || 45, sp = a ? base * 2.4 : base;
  B.t = (B.t || 0) + dt;
  const ox = e.x, oy = e.y;
  if (stepToward(e, B.x, B.y, sp, dt) || B.t > 20 || (B.t > 3 && ox === e.x && oy === e.y)) {
    e.x = B.x; e.y = B.y; delete e.backTo;
  } else if (!a) {
    const d = face(e, B); e.face = [d.fx, d.fy];
  }
}

function startFight(world, a, aPlayer, b, bPlayer, delay = 0, byPlayer = false, gang = false) {
  if (!world.fights) world.fights = [];
  const ra = refOf(a, aPlayer), rb = refOf(b, bPlayer);
  if (fightBetween(world, ra, rb)) return null;
  // un jugador puede estar ya en otra pelea si es él quien pega o si le cae la banda encima
  if ((fightOf(world, ra) && !(aPlayer && (byPlayer || gang))) || (fightOf(world, rb) && !(bPlayer && (byPlayer || gang)))) return null;
  const t = now(world);
  const f = { a: ra, b: rb, start: t + delay, end: t + delay + BRAWL.fightMax * (aPlayer || bPlayer ? 3 : 1), next: t + delay + 0.3, byPlayer };
  if (gang) { f.gang = true; f.next += 0.6; }   // refuerzos: pegan algo menos seguido (si no, te funden en dos segundos)
  world.fights.push(f);
  for (const [e, o] of [[a, b], [b, a]]) {
    if (e.hp == null) e.hp = 100;
    if (!(aPlayer && e === a) && !(bPlayer && e === b)) setAct(world, e, delay ? "insult" : "fight", delay || 1.2, o);
  }
  if (gang) return f;   // refuerzos: la gente ya se ha enterado
  // La gente de alrededor se entera
  let shouted = 0;
  for (const l of world.locals) {
    if (shouted >= 2 || l.off || l === a || l === b || !sameArea(l, a) || dist(l, a) > 140 || busy(world, l)) continue;
    setSay(world, l, pick(world, CROWD_LINES), "help", delay + rand(world, 0.5, 2));
    shouted++;
  }
  for (const w of world.walkers) {
    if (shouted >= 3 || w === a || w === b || dist(w, a) > 120 || busy(world, w)) continue;
    setSay(world, w, pick(world, CROWD_LINES), "help", delay + rand(world, 0.8, 2.5));
    setAct(world, w, "scared", delay + 3, a);
    shouted++;
  }
  return f;
}

function endFight(world, f) {
  world.fights = world.fights.filter(x => x !== f);
}

// Un golpe de "from" a "to" (cualquiera de los dos puede ser el jugador)
function landHit(world, from, to, toPlayer, dmg) {
  const t = now(world);
  const fromAct = from.act && from.act.type === "punch" ? "punch" : "fight";
  setAct(world, from, fromAct, fromAct === "punch" ? 0.35 : 1.2, to, { hitAt: t });
  to.hp = Math.max(0, (to.hp == null ? 100 : to.hp) - dmg);
  const keep = actOf(world, to);
  if (!keep || keep.type !== "down") {
    const type = toPlayer ? (keep && keep.type === "punch" ? "punch" : "fight") : (keep && keep.type === "scared" ? "scared" : "fight");
    setAct(world, to, type, toPlayer ? 0.5 : 1.2, from, { hurtAt: t, hitAt: keep && keep.hitAt });
  }
  // un pequeño empujón hacia atrás (los peatones vuelven solos a su ruta)
  if (!toPlayer && to.kind === "walker") { const d = face(from, to); to.x += d.fx * 3; to.y += d.fy * 3; }
  if (random(world) < 0.7) addFloat(world, to, -30, pick(world, PUNCH_SFX), toPlayer ? "#ff6b6b" : "#ffd27a");
}

function knockDown(world, loser, loserPlayer, winner) {
  setAct(world, loser, "down", BRAWL.downT, winner);
  setSay(world, loser, "Ayyy...", "help", 0.3, 2);
  addFloat(world, loser, -34, "¡K.O.!", "#ffb347");
  if (loserPlayer) return;
  setSay(world, winner, pick(world, WIN_LINES), "fight", 0.4);
  // al levantarse, se larga corriendo
  loser.fleeAt = now(world) + BRAWL.downT;
}

function tickFight(world, f, dt) {
  const t = now(world);
  const A = fighterRef(world, f.a), B = fighterRef(world, f.b);
  const aP = isPlayerRef(f.a), bP = isPlayerRef(f.b);
  if (!A || !B || isDown(world, A) || isDown(world, B)
      || (aP && A.status !== "playing") || (bP && B.status !== "playing")) { endFight(world, f); return; }
  // Si te escapas (te alejas mucho o te metes en un local), el que te perseguía se rinde
  const vsPlayer = aP !== bP;
  if (!sameArea(A, B) || dist(A, B) > (vsPlayer ? BRAWL.chaseR : 140)) {
    if (vsPlayer && t >= f.start) {
      const e = aP ? B : A;
      if (!isDown(world, e)) { setSay(world, e, pick(world, GIVE_UP_LINES), "insult"); setAct(world, e, "insult", 1.5, aP ? A : B); }
    }
    endFight(world, f); return;
  }
  if (t < f.start) return;

  // La patrulla lo ve: se acabó la fiesta
  const cop = policeNear(world, A) || policeNear(world, B);
  if (cop) {
    cop.hold = 2.5;
    addFloat(world, cop, -30, "¡Alto! ¡Policía!", "#4d8dff");
    for (const [e, isP, o] of [[A, aP, B], [B, bP, A]]) {
      if (isP) { endFightsOf(world, refOf(e, true)); startChase(world, e, cop, "agresión en la vía pública"); continue; }   // ¡a correr! (sim/persecucion.js)
      setSay(world, e, "¡Vale, vale!", "help", 0.2);
      setAct(world, e, "flee", BRAWL.fleeT, null);
      e.fleeAt = null;
      void o;
    }
    endFight(world, f);
    return;
  }

  // Se cansan
  if (t > f.end) {
    for (const [e, isP, o] of [[A, aP, B], [B, bP, A]]) if (!isP) { setSay(world, e, pick(world, QUIT_LINES), "insult"); setAct(world, e, "insult", 1.5, o); }
    endFight(world, f);
    return;
  }

  // Mientras dura, se miran y se mantienen en guardia
  for (const [e, isP, o, oP] of [[A, aP, B, bP], [B, bP, A, aP]]) {
    if (isP) continue;
    let a = actOf(world, e);
    if (!a || a.type !== "fight") { setAct(world, e, "fight", 1.2, o, a ? { hitAt: a.hitAt, hurtAt: a.hurtAt } : null); a = e.act; }
    else { const d = face(e, o); a.fx = d.fx; a.fy = d.fy; a.until = t + 1.2; }
    // Si el jugador se aleja, va a por él corriendo (y luego vuelve a su sitio).
    // Entre NPC solo se acercan un poco los que andan.
    const d = dist(e, o);
    a.run = false;
    if ((oP || e.kind === "walker") && d > 26) {
      markHome(e);
      stepToward(e, o.x, o.y, oP ? BRAWL.chaseSpeed * (e.gang ? 1.08 : 1) : 40, dt, 22);
      a.run = oP && d > 40;
    }
  }

  if (t < f.next) return;
  f.next = t + rand(world, BRAWL.punchGap[0], BRAWL.punchGap[1]) * (f.gang ? BRAWL.backupSlow : 1);
  // Quién pega: el jugador pega con su tecla, así que aquí solo pegan los NPC
  const npcs = [[A, aP, B, bP], [B, bP, A, aP]].filter(x => !x[1]);
  if (!npcs.length) return;
  const near = npcs.filter(x => dist(x[0], x[2]) <= 34);
  if (!near.length) return;                                // no llega: sigue persiguiendo
  const [atk, , def, defP] = pick(world, near);
  if (random(world) < 0.22) { addFloat(world, def, -30, "¡Fallo!", "#ddd"); setAct(world, atk, "fight", 1.2, def, { hitAt: t }); return; }
  const dmg = randInt(world, BRAWL.dmg[0], BRAWL.dmg[1]);
  landHit(world, atk, def, defP, dmg);
  if (def.hp <= 0) {
    knockDown(world, def, defP, atk);
    if (defP) playerBeaten(world, def, atk);
    endFight(world, f);
  }
}

function policeNear(world, e) {
  if (isInside(e)) return null;
  const R = VIS[playerZone(e).vis].policeR * (nightNow(world) ? NIGHT_POLICE_R : 1);
  for (const c of world.cars) if (c.police && !(c.hidden > 0) && inCone(c, e, R)) return c;   // cono de visión (police.js)
  return null;
}

/* ---------- El jugador pega (tecla Espacio) ---------- */
function punchTarget(world, p) {
  const fx = p.fx || 0, fy = (p.fx || p.fy) ? p.fy : 1;
  let best = null, bestS = Infinity;
  const consider = e => {
    if (!sameArea(e, p) || isDown(world, e)) return;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > BRAWL.playerReach) return;
    const front = d < 1 ? 1 : (dx * fx + dy * fy) / d;
    if (front < -0.1 && d > 20) return;             // detrás de ti, no
    const s = d - front * 12;                       // mejor lo que tienes delante
    if (s < bestS) { bestS = s; best = e; }
  };
  for (const n of world.npcs) if (n.present) consider(n);
  for (const l of world.locals) if (!l.off) consider(l);
  if (!isInside(p)) for (const w of world.walkers) consider(w);
  // En online también se puede pegar a otros jugadores (sim/social.js para lo demás)
  if (world.online) for (const q of Object.values(world.players)) if (q !== p && q.status === "playing" && !q.invisible) consider(q);
  return best;
}

export function playerPunch(world, p) {
  const t = now(world);
  if (p.punchAt > t) p.punchAt = null;   // marca de otro reloj (servidor reiniciado): no cuenta
  if (p.dialog || isDown(world, p) || (p.punchAt != null && t - p.punchAt < BRAWL.playerCd)) return;
  p.punchAt = t;
  const target = punchTarget(world, p);
  setAct(world, p, "punch", 0.35, target, { hitAt: t });
  if (!target) { if (!p.fx && !p.fy) { p.act.fx = 0; p.act.fy = 1; } else { p.act.fx = p.fx; p.act.fy = p.fy; } return; }
  p.fx = p.act.fx; p.fy = p.act.fy;
  if (world.players[target.id] === target) return punchPlayer(world, p, target, t);

  const pref = refOf(p, true);
  const fair = !!fightBetween(world, pref, target.id);   // ya os estabais pegando
  const first = !fair;
  // (si cambias de rival, el de antes no se olvida: sigue a por ti)

  landHit(world, p, target, false, Math.round(randInt(world, BRAWL.playerDmg[0], BRAWL.playerDmg[1]) * gangPerk(p, "punch")));
  if (target.gang) {
    onGangPunch(world, p, target, target.hp <= 0);   // bandas (sim/gangs.js)
    gangBackup(world, target, p, BRAWL.backupMax);   // y sus colegas salen a defenderle
  }

  // Consecuencias de empezar tú (o de pegar a alguien que no se defiende)
  const witnessN = witnesses(world, p, target);
  if (first || !fightOf(world, target.id)) {
    p.heat = Math.min(100, p.heat + BRAWL.heatPunch + BRAWL.heatWitness * Math.min(5, witnessN));
    if (target.kind === "npc") {
      const r = relOf(p, target.id); r.angryT = Math.max(r.angryT, 240); r.sales = Math.max(0, r.sales - 3);
    }
  }
  const seenBy = policeSees(world, p);
  if (seenBy) {                                  // te han visto pegar: persecución (sim/persecucion.js)
    endFightsOf(world, pref);
    startChase(world, p, seenBy, "agresión en la vía pública");
    return;
  }

  if (target.hp <= 0) {
    endFightsOf(world, target.id);
    knockDown(world, target, false, p);
    if (target.fought) {
      const gain = witnessN >= 2 ? 2 : 1;
      p.rep += gain;
      addFloat(world, p, -46, `+${gain} reputación`, "#7fe08a");
      setSay(world, p, pick(world, WIN_LINES), "fight", 0.3);
    } else {
      const loss = witnessN >= 2 ? 2 : 1;
      p.rep = Math.max(0, p.rep - loss);
      addFloat(world, p, -46, `−${loss} reputación (abusón)`, "#ff6b6b");
    }
    return;
  }

  // Primera vez que le pegas: ¿te la devuelve o sale corriendo?
  if (first) {
    if (random(world) < temperOf(target)) {
      target.fought = true;
      setSay(world, target, pick(world, VICTIM_ANGRY), "fight");
      startFight(world, p, true, target, false, 0, true);
    } else {
      setSay(world, target, pick(world, VICTIM_SCARED), "help");
      if (target.kind === "walker") { setAct(world, target, "flee", BRAWL.fleeT, null); target.robbedCd = 60; }
      else setAct(world, target, "scared", 3, p);
    }
  }
}

/* ---------- Entre jugadores (online) ---------- */
// Pegarle a otro jugador: él se defiende con su propia tecla. Al tumbarle, te quedas parte de su cartera.
function punchPlayer(world, p, q, t) {
  const pref = refOf(p, true), qref = refOf(q, true);
  const fair = !!fightBetween(world, pref, qref);
  landHit(world, p, q, true, Math.round(randInt(world, BRAWL.playerDmg[0], BRAWL.playerDmg[1]) * gangPerk(p, "punch")));
  const witnessN = witnesses(world, p, q);
  if (!fair) {
    // empiezas tú: calor y pelea en marcha (si el otro ya estaba en otra, solo el golpe)
    p.heat = Math.min(100, p.heat + BRAWL.heatPunch + BRAWL.heatWitness * Math.min(5, witnessN));
    const g = fightOf(world, qref);
    if (!g) { startFight(world, p, true, q, true, 0, true); addFloat(world, q, -46, `¡${p.name || "Alguien"} va a por ti! (Espacio)`, "#ff6b6b"); }
  }
  const seenBy = policeSees(world, p);
  if (seenBy) {
    endFightsOf(world, pref);
    startChase(world, p, seenBy, "agresión en la vía pública");
    return;
  }
  if (q.hp > 0) return;
  endFightsOf(world, qref);
  knockDown(world, q, true, p);
  setSay(world, p, pick(world, WIN_LINES), "fight", 0.4);
  const before = q.money;
  playerBeaten(world, q, p);
  const took = before - q.money;
  if (took > 0) { p.money += took; addFloat(world, p, -46, `+${took} € de ${q.name || "su cartera"}`, "#7fe08a"); }
  if (fair || witnessN >= 2) { p.rep += 1; addFloat(world, p, -60, "+1 reputación", "#7fe08a"); }
  void t;
}

// Te han dado una paliza
function playerBeaten(world, p, by) {
  const lost = Math.min(p.money, Math.round(p.money * 0.25));
  p.money -= lost;
  p.rep = Math.max(0, p.rep - 1);
  p.hp = 0;
  if (lost && by) setSay(world, by, "¡Esto me lo quedo!", "fight", 0.6);
  p.notices.push({ speaker: NARRATOR, text: `Te han dejado tirado en la acera${by ? ` (${by.name})` : ""}. ` +
    (lost ? `Al levantarte te faltan ${lost} €` : "Por suerte no llevabas un duro") + " y en el barrio se comenta (−1 reputación)." });
  quizaRobado(world, p, PERCANCES.paliza, "Mientras estabas en el suelo, alguien te ha vaciado el bolsillo de atrás.");   // sim/movil.js
}

/* ---------- Bandas (sim/gangs.js) ---------- */
// Uno de una banda va a por el jugador
export function gangAttack(world, e, p) {
  if (fightOf(world, refOf(p, true)) || isDown(world, p)) return null;
  e.fought = true;
  const f = startFight(world, e, false, p, true, 0.8);
  if (f) gangBackup(world, e, p, BRAWL.backupMax - 1);   // nunca va solo
  return f;
}
// Le pegas a uno de una banda (o él a ti): los de su banda que estén cerca le defienden.
// Si eres de la misma banda, os separan en vez de pegarte.
export function gangBackup(world, mate, p, max) {
  const g = mate.gang;
  if (!g || max <= 0 || isDown(world, p) || p.status !== "playing") return 0;
  const pref = refOf(p, true), R = BRAWL.backupR;
  const pool = [...world.locals, ...world.npcs].filter(l => l !== mate && l.gang === g && !l.off && (l.kind !== "npc" || l.present)
    && sameArea(l, p) && Math.abs(l.x - p.x) < R && Math.abs(l.y - p.y) < R && dist(l, p) < R
    && !isDown(world, l) && !fightOf(world, l.id) && !(l.hp != null && l.hp < 40));
  pool.sort((a, b) => dist(a, p) - dist(b, p));
  if (p.gang === g) {
    const l = pool[0];
    if (l && !l.say) setSay(world, l, pick(world, ["¡Eh, eh! ¡Que somos familia!", "¡Parad ya, que sois de los nuestros!", "¿Qué hacéis, pegándoos entre nosotros?"]), "help", 0.3);
    return 0;
  }
  let n = 0;
  for (const l of pool) {
    if (n >= max || fightsOf(world, pref).length >= BRAWL.maxOnPlayer) break;
    const delay = rand(world, 0.3, 1.1);
    if (!startFight(world, l, false, p, true, delay, false, true)) continue;
    l.fought = true;
    setSay(world, l, pick(world, BACKUP_LINES), "fight", delay * 0.5);
    n++;
  }
  if (n) addFloat(world, p, -46, n > 1 ? `¡Vienen ${n} más de la banda!` : "¡Viene otro de la banda!", "#ff6b6b");
  return n;
}
// Alguien de la banda del jugador se mete: el rival de la pelea sale por patas
export function scareOff(world, f, foe) {
  endFight(world, f);
  setSay(world, foe, pick(world, ["¡Vale, vale, que sois muchos!", "¡Me piro!", "¡Esto no queda así!"]), "help", 0.4);
  if (foe.kind === "walker") { setAct(world, foe, "flee", BRAWL.fleeT, null); foe.robbedCd = 60; }
  else setAct(world, foe, "scared", 3, null);
}

/* ---------- Avance ---------- */
export function tickBrawl(world, dt) {
  const t = now(world);
  // Temporizadores de cada persona
  for (const list of [world.walkers, world.locals, world.npcs]) for (const e of list) {
    if (e.meetCd > 0) e.meetCd -= dt;
    if (e.backTo) walkHome(world, e, dt);
    if (e.say && e.say.until < t) delete e.say;
    if (e.act && e.act.until < t) {
      delete e.act;
      if (e.fleeAt != null) {   // se levanta y se larga
        if (e.kind === "walker") { setAct(world, e, "flee", BRAWL.fleeT, null); e.robbedCd = 60; }
        e.fleeAt = null;
      }
    }
    if (e.hp != null && !(e.act && (e.act.type === "fight" || e.act.type === "down"))) {
      e.hp = Math.min(100, e.hp + BRAWL.hpRegen * dt);
      if (e.hp >= 100) { delete e.hp; delete e.fought; }
    }
    if (e.seat && !e.act && !e.backTo && e.hp == null && e.fleeAt == null) sitBack(e);   // ya tranquilo: vuelve a su silla
  }
  for (const p of Object.values(world.players)) {
    if (p.say && p.say.until < t) delete p.say;
    if (p.act && p.act.until < t) delete p.act;
    if (p.hp != null && !fightOf(world, refOf(p, true)) && !isDown(world, p)) {
      p.hp = Math.min(100, p.hp + BRAWL.hpRegen * dt);
      if (p.hp >= 100) delete p.hp;
    }
  }
  if (world.fights && world.fights.length) for (const f of [...world.fights]) tickFight(world, f, dt);

  world.brawlScanT = (world.brawlScanT || 0) - dt;
  if (world.brawlScanT <= 0) { world.brawlScanT = BRAWL.scanPeriod; scanMeetings(world); }
}

// Para probar desde la consola (import("/src/sim/brawl.js") y forceEncounter(calle.world, jugador)): la pelea más cercana posible al jugador
export function forceEncounter(world, p, kind = "fight") {
  const ws = world.walkers.filter(w => !busy(world, w) && dist(w, p) < 600).sort((a, b) => dist(a, p) - dist(b, p));
  const fighters = ws.filter(w => temperOf(w) > 0.3);
  const [a, b] = kind === "fight" ? fighters : ws;
  if (!a || !b) return false;
  b.x = a.x + 22; b.y = a.y;
  if (kind === "greet") {
    setAct(world, a, "greet", 2.6, b); setAct(world, b, "greet", 2.6, a);
    setSay(world, a, pick(world, GREETS), "greet"); setSay(world, b, pick(world, GREET_REPLIES), "greet", 0.6);
  } else if (kind === "insult") {
    setAct(world, a, "insult", 3, b); setAct(world, b, "insult", 3, a);
    setSay(world, a, pick(world, INSULTS), "insult"); setSay(world, b, pick(world, INSULT_REPLIES), "insult", 0.6);
  } else {
    setSay(world, a, pick(world, INSULTS), "insult");
    setSay(world, b, pick(world, FIGHT_STARTS), "fight", 0.8);
    startFight(world, a, false, b, false, 1.2);
  }
  a.meetCd = b.meetCd = 40;
  return [a.id, b.id];
}
