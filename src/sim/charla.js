/* =====================================================================
   CHARLA CON LA GENTE DEL BARRIO
   Con peatones y gente parada, la opción "Charlar…" abre otro menú:
     - Darle palique: frases según quién es, la hora y tu fama.
     - Pedir fuego o un cigarro (u ofrecerle uno si llevas tabaco).
     - Preguntar por un sitio: te lo marca en el mapa (p.waypoint).
     - Rumores y chivatazos: la patrulla, contactos nuevos, precios, bandas.
     - Más…: ligar, hacerle un favor o amenazarle.
   Y en el cacheo de la Local, sobornar al agente (ver police.js: doCacheo).

   Estado (todo serializable, en el jugador):
     p.charla[id] = { like, talkAt, smokeAt, flirtAt, fails, ligue, favorAt }   trato con cada persona
     p.charlaMsgs = [{ at, speaker, text }]                                     mensajes que llegan más tarde
     p.waypoint   = { x, y, name, n }                                           destino para el mapa (render/mapa)
     p.cacheoPend = world.time límite para decidir en un cacheo
   Textos y ajustes en data/charla.js.
   ===================================================================== */
import { T } from "../config.js";
import { NARRATOR, POLICE } from "../data/characters.js";
import { ITEMS, SELLERS, BUYERS } from "../data/economy.js";
import { GANGS } from "../data/gangs.js";
import { listingById, TIERS } from "../data/properties.js";
import { GROUP_OF, TALK, TALK_NIGHT, TALK_HOT, TALK_FAMOUS, TALK_GANG, SMOKERS, FIRE_YES, SMOKE_YES, SMOKE_NO, SMOKE_KID,
  SMOKE_THANKS, SMOKE, ASK, ASK_DONT_KNOW, ASK_TOURIST, ASK_SHY, FLIRT_LINES, FLIRT_YES, FLIRT_NO, FLIRT_ANGRY, FLIRT_TAKEN,
  LIGUE_MSGS, FLIRT, THREAT_LINES, THREAT_PAY, THREAT_FIGHT, THREAT_CALL, THREAT_RICH, THREAT, RUMOR_PRICE, RUMOR_GOOD,
  RUMOR_ASK, FAVORS, FAVOR_GIFTS, FAVOR, BRIBE, BRIBE_YES, BRIBE_NO, CHARLA } from "../data/charla.js";
import { dist } from "../util.js";
import { entityById, npcById, activeCars, addFloat } from "./world.js";
import { nightNow } from "./player.js";
import { PERFUME, JOYAS } from "../data/ocio.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { sameArea, reachDist, streetPos } from "./areas.js";
import { crimeCheck, witnesses, cacheoGoods } from "./police.js";
import { alertPolice } from "./persecucion.js";
import { gangAttack, temperOf } from "./brawl.js";
import { districtIdOf, hostileTo, repWith, gainGangRep } from "./gangs.js";
import { random, randInt, pick } from "./random.js";

/* ---------- Utilidades ---------- */
export const groupOf = e => GROUP_OF[e.kind === "local" ? e.role : e.name] || "vecinos";
const isKid = e => groupOf(e) === "crios";
const isTeen = e => e.name === "Chaval" || e.role === "chavales";
function relC(p, id) {
  if (!p.charla) p.charla = {};
  return p.charla[id] || (p.charla[id] = { like: 0 });
}
const likeOf = (p, id) => (p.charla && p.charla[id] ? p.charla[id].like : 0);
function addLike(p, id, n) { const r = relC(p, id); r.like = Math.max(-5, Math.min(CHARLA.like.max, r.like + n)); }
// (tras reiniciarse el servidor world.time vuelve a 0: lo que quede "en el futuro" ya pasó)
const ago = (world, at) => (at == null || at > world.time ? Infinity : world.time - at);

// La persona sigue ahí y a tiro (en online el mundo no se para mientras hablas)
function target(world, p, id) {
  const e = entityById(world, id);
  if (!e || (e.kind !== "walker" && e.kind !== "local") || !sameArea(e, p)) return null;
  if (reachDist(p, e) > CHARLA.reach) { addFloat(world, p, -24, "Se ha ido", "#ddd"); return null; }
  return e;
}
// Le hace un gesto al jugador y suelta su frase
function react(world, e, p, type, text, mood = "greet", dur = 2.6) {
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
  if (!e.act || e.act.until < world.time || e.act.type === "greet") e.act = { type, until: world.time + 2, fx: dx / d, fy: dy / d };
  if (text) e.say = { text, mood, at: world.time, until: world.time + dur };
  if (e.kind === "walker") e.wait = Math.max(e.wait || 0, CHARLA.stopWalker);   // se para a hablar
}
const ctxOf = e => ({ targetId: e.id });
const back = e => opt("Volver", "charla", ctxOf(e));

// Para el mapa: destino marcado (render/mapa/index.js lo convierte en ruta)
export function setWaypoint(p, at, name) {
  const s = streetPos(at);
  p.waypoint = { x: s.x, y: s.y, name, n: ((p.waypoint && p.waypoint.n) || 0) + 1 };
}
// Mensaje que llega más tarde (p. ej. un ligue que te escribe)
function later(world, p, delay, speaker, text) {
  if (!p.charlaMsgs) p.charlaMsgs = [];
  if (p.charlaMsgs.length < 6) p.charlaMsgs.push({ at: world.time + delay, speaker, text });
}

/* ---------- Menú principal ---------- */
export function talkCharla(world, p, e) {
  const like = likeOf(p, e.id);
  const hi = isKid(e) ? "¿Qué quieres?" : like >= 6 ? "¡Hombre! ¿Qué pasa, cómo va eso?" : like >= 2 ? "Ah, eres tú. ¿Qué tal?"
    : like < 0 ? "¿Tú otra vez? A ver, ¿qué quieres?" : "¿Sí? Dime.";
  react(world, e, p, "greet", null);
  const opts = [
    opt("Darle palique", "charlaTalk"),
    opt(p.inv.tabaco > 0 ? "Ofrecerle un cigarro" : "Pedir fuego o un cigarro", "charlaSmoke"),
    opt("Preguntar por un sitio…", "charlaAskMenu"),
    opt("Rumores y chivatazos", "charlaRumor"),
  ];
  if (!isKid(e)) opts.push(opt("Más…", "charlaMore"));
  opts.push(opt("Adiós"));
  openDialog(p, speakerOf(e), hi, opts, ctxOf(e));
}

/* ---------- Palique ---------- */
function smallTalk(world, p, e) {
  const g = groupOf(e), r = relC(p, e.id);
  if (p.gang && !p.gangHide && GANGS[p.gang] && random(world) < 0.25) return TALK_GANG.replace("{gang}", GANGS[p.gang].name);
  if (p.heat >= 60 && random(world) < 0.35) return pick(world, TALK_HOT);
  if (p.rep >= 12 && random(world) < 0.2) return pick(world, TALK_FAMOUS);
  if (nightNow(world) && random(world) < 0.3) return pick(world, TALK_NIGHT);
  const lines = TALK[g] || TALK.vecinos;
  r.line = ((r.line == null ? randInt(world, 0, lines.length - 1) : r.line) + 1) % lines.length;
  return lines[r.line];
}

/* ---------- Rumores ---------- */
const DIRS = ["al este", "al sureste", "al sur", "al suroeste", "al oeste", "al noroeste", "al norte", "al noreste"];
const dirText = (from, to) => DIRS[((Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) % 8) + 8) % 8];
const streetsAway = d => Math.max(1, Math.round(d / T / 7));

function rumorPolice(world, p) {
  const at = streetPos(p);
  let best = null, bd = Infinity;
  for (const c of activeCars(world)) if (c.police) { const d = dist(c, at); if (d < bd) { bd = d; best = c; } }
  const cops = (world.cops || []).length;
  if (!best || bd > 60 * T) return { text: "La Local está tranquila ahora mismo. Ni un zeta en un buen rato." };
  return { text: `Hay un zeta rondando ${dirText(at, best)}, a unas ${streetsAway(bd)} calles. ${cops ? "Y hay agentes a pie dando vueltas." : "Ojo, que a veces se bajan del coche."}` };
}
function rumorContact(world, p, e) {
  const d = districtIdOf(e) || districtIdOf(p);
  const unknown = [...Object.keys(SELLERS), ...Object.keys(BUYERS)].filter(id => !p.known[id] && npcById(world, id));
  if (!unknown.length) return null;
  const near = unknown.filter(id => districtIdOf(npcById(world, id)) === d);
  const id = pick(world, near.length ? near : unknown), n = npcById(world, id);
  const what = SELLERS[id] ? "Mueve género" : BUYERS[id] && BUYERS[id].fence ? "Compra cacharros sin preguntar" : "Siempre anda buscando algo";
  p.known[id] = true;
  setWaypoint(p, n, n.name);
  return { text: `¿Conoces a ${n.name}? ${what}, por ${n.place || "aquí cerca"}. (Te lo marca en el mapa.)` };
}
function rumorMarket(world) {
  const ks = Object.keys(ITEMS).sort((a, b) => world.market[b] - world.market[a]);
  const hi = ks[0], lo = ks[ks.length - 1];
  if (world.market[hi] < 1.08) return { text: `Los precios están normales. Aunque de noche la fiesta siempre se paga mejor.` };
  return { text: `Dicen que ${ITEMS[hi].name.toLowerCase()} se está pagando de lujo estos días. Y ${ITEMS[lo].name.toLowerCase()}, por los suelos.` };
}
function rumorGang(world, p, e) {
  const d = districtIdOf(e) || districtIdOf(p);
  const G = d && GANGS[d];
  if (!G) return null;
  if (hostileTo(p, d)) return { text: `Los de ${G.name} preguntan por ti. Y no para invitarte a una caña. Yo no me pasearía por aquí.` };
  const r = repWith(p, d);
  return { text: r >= 10 ? `En ${G.name} se habla bien de ti. ${G.leader.name} se fija en la gente que cumple.`
    : `Aquí manda ${G.name}. Si quieres currar en el barrio, tarde o temprano tendrás que hablar con ${G.leader.name}.` };
}
function rumorHome(world, p, e) {
  const at = streetPos(e);
  const free = (world.homePoints || []).filter(h => h.use === "sign" && !(world.homes || {})[h.id]).sort((a, b) => dist(a, at) - dist(b, at));
  if (!free.length) return null;
  const h = free[0], L = listingById(h.id);
  setWaypoint(p, h, `${TIERS[L.tier].name} en venta`);
  const tier = TIERS[L.tier].name.toLowerCase(), label = L.label && L.label !== tier ? `, ${L.label}` : "";
  return { text: `Venden un ${tier} ${dist(h, at) < 25 * T ? "aquí al lado" : "no muy lejos"}${label}. (Te lo marca en el mapa.)` };
}
export function makeRumor(world, p, e) {
  const g = e ? groupOf(e) : "calle";
  const kinds = g === "calle" ? ["police", "police", "contact", "gang", "market"] : g === "mayores" ? ["contact", "home", "police", "gang", "market"]
    : ["contact", "market", "police", "gang", "home"];
  p.rumorIdx = ((p.rumorIdx || 0) + 1) % kinds.length;
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[(p.rumorIdx + i) % kinds.length];
    const r = k === "police" ? rumorPolice(world, p) : k === "contact" ? rumorContact(world, p, e || p) : k === "market" ? rumorMarket(world)
      : k === "gang" ? rumorGang(world, p, e || p) : rumorHome(world, p, e || p);
    if (r) return r.text;
  }
  return "Nada nuevo. Este barrio está más aburrido que un domingo por la tarde.";
}

/* ---------- Preguntar por un sitio ---------- */
function findPlace(world, p, e, key) {
  const at = streetPos(e), d = districtIdOf(e) || districtIdOf(p);
  const nearest = list => list.sort((a, b) => dist(streetPos(a), at) - dist(streetPos(b), at))[0] || null;
  if (key === "seller" || key === "buyer") {
    const ids = Object.keys(key === "seller" ? SELLERS : BUYERS).filter(id => npcById(world, id));
    const n = nearest(ids.map(id => npcById(world, id)));
    if (!n) return null;
    p.known[n.id] = true;
    return { at: n, name: n.name, text: `Pregunta por ${n.name}, en ${n.place || "la calle de al lado"}. Pero de mi parte no, ¿eh?` };
  }
  if (key === "home") { const t = rumorHome(world, p, e); return t ? { text: t.text } : null; }
  if (key === "gang") {
    const G = d && GANGS[d], n = G && npcById(world, G.leader.id);
    if (!n) return null;
    return { at: n, name: G.leader.name, text: `Aquí manda ${G.name}. Su jefe es ${G.leader.name}. Suele estar por ${n.place || "su esquina"}.` };
  }
  if (key === "gig") {
    const s = nearest((world.hustleSpots || []).filter(s => s.type === "gig"));
    if (!s) return null;
    return { at: s, name: s.name, text: `Prueba en «${s.name}». Ahí siempre hay algo que rascar.` };
  }
  return null;
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
export const CHARLA_OPTIONS = {
  charla(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (e) talkCharla(world, p, e);
  },

  charlaTalk(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e) return;
    const r = relC(p, e.id), line = smallTalk(world, p, e);
    if (ago(world, r.talkAt) > CHARLA.like.talkCd) { addLike(p, e.id, CHARLA.like.talk); r.talkAt = world.time; }
    react(world, e, p, "greet", null);
    openDialog(p, speakerOf(e), line, [opt("Seguir hablando", "charlaTalk"), opt("Otra cosa…", "charla"), opt("Adiós")], ctxOf(e));
  },

  charlaSmoke(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e) return;
    const r = relC(p, e.id);
    if (isKid(e)) { react(world, e, p, "insult", SMOKE_KID, "insult"); say(p, e, SMOKE_KID); return; }
    if (p.inv.tabaco > 0) {          // le invitas tú (un cigarro de tu cartón no se nota)
      if (!SMOKERS.has(e.kind === "local" ? e.role : e.name)) { say(p, e, pick(world, SMOKE_NO)); return; }
      if (ago(world, r.smokeAt) > SMOKE.cd) addLike(p, e.id, SMOKE.likeGive);
      r.smokeAt = world.time;
      const t = pick(world, SMOKE_THANKS);
      react(world, e, p, "greet", t);
      say(p, e, `${t} (Le cae bien que le invites: os echáis un cigarro juntos y te relajas.)`);
      p.heat = Math.max(0, p.heat - SMOKE.calmHeat);
      return;
    }
    if (!SMOKERS.has(e.kind === "local" ? e.role : e.name) || likeOf(p, e.id) < -1) { say(p, e, pick(world, SMOKE_NO)); return; }
    if (ago(world, r.smokeAt) < SMOKE.cd) { say(p, e, "¿Otro? ¿Tú te crees que esto me lo regalan?"); return; }
    r.smokeAt = world.time;
    const t = pick(world, random(world) < 0.5 ? FIRE_YES : SMOKE_YES);
    react(world, e, p, "greet", t);
    p.heat = Math.max(0, p.heat - SMOKE.calmHeat);
    say(p, e, `${t} (Un par de caladas y te calmas un poco.)`);
  },

  charlaAskMenu(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e) return;
    openDialog(p, speakerOf(e), "¿Qué buscas?", [...ASK.map(a => opt(a.label, "charlaAsk", { what: a.key })), back(e)], ctxOf(e));
  },

  charlaAsk(world, p, { targetId, what }) {
    const e = target(world, p, targetId);
    if (!e || !ASK.some(a => a.key === what)) return;
    const g = groupOf(e);
    if (g === "turistas") { say(p, e, ASK_TOURIST); return; }
    if (g === "crios") { say(p, e, pick(world, ASK_DONT_KNOW)); return; }
    const shady = what === "seller" || what === "buyer";
    if (shady && (g === "pijos" || g === "mayores") && likeOf(p, e.id) < 4) { say(p, e, ASK_SHY); return; }
    if (random(world) < 0.15 && likeOf(p, e.id) < 2) { say(p, e, pick(world, ASK_DONT_KNOW)); return; }
    const f = findPlace(world, p, e, what);
    if (!f) { say(p, e, pick(world, ASK_DONT_KNOW)); return; }
    if (f.at) setWaypoint(p, f.at, f.name);
    react(world, e, p, "greet", null);
    say(p, e, f.text + (f.at ? " (Lo tienes marcado en el mapa.)" : ""));
  },

  charlaRumor(world, p, { targetId, paid }) {
    const e = target(world, p, targetId);
    if (!e) return;
    const g = groupOf(e), like = likeOf(p, e.id);
    if (g === "crios" || g === "turistas") { say(p, e, g === "crios" ? "¡Mi primo dice que el Valencia va a ganar la Champions!" : "Rumors? No entiendo, sorry."); return; }
    if (!paid && like < 3 && !RUMOR_GOOD.has(g) && random(world) < 0.5) {
      say(p, e, "¿Rumores? Yo de eso no sé nada. Pregunta a los del banco de la plaza, que se enteran de todo.");
      return;
    }
    if (!paid && like < 3) {
      openDialog(p, speakerOf(e), pick(world, RUMOR_ASK),
        [opt(`Darle ${RUMOR_PRICE} €`, "charlaRumor", { paid: true }), opt("Paso")], ctxOf(e));
      return;
    }
    if (paid) {
      if (p.money < RUMOR_PRICE) { say(p, e, "Sin pasta no hay cuento, amigo."); return; }
      p.money -= RUMOR_PRICE;
      addFloat(world, p, -26, `−${RUMOR_PRICE} €`, "#ffb347");
    }
    const text = makeRumor(world, p, e);
    react(world, e, p, "greet", "Psst...", "help");
    openDialog(p, speakerOf(e), `(En voz baja) ${text}`, [opt("¿Algo más?", "charlaRumor"), opt("Gracias")], ctxOf(e));
    if (!paid) relC(p, e.id).like = Math.max(0, like - 1);   // cada favor gasta un poco de confianza
  },

  charlaMore(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e) return;
    const opts = [];
    if (!isTeen(e) && !isKid(e) && e.role !== "mossen") opts.push(opt("Ligar", "charlaFlirt"));
    const favs = FAVORS[groupOf(e)] || FAVORS.vecinos;
    const fav = favs[(e.lineIdx || 0) % favs.length];
    opts.push(opt(`Hacerle un favor: ${fav[0].toLowerCase()}`, "charlaFavor"));
    if (!isKid(e)) opts.push(opt("Amenazarle", "charlaThreat"));
    opts.push(back(e));
    openDialog(p, speakerOf(e), "¿Y bien?", opts, ctxOf(e));
  },

  charlaFlirt(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e || isTeen(e) || isKid(e)) return;
    const r = relC(p, e.id);
    if (r.ligue) { say(p, e, FLIRT_TAKEN); return; }
    if (ago(world, r.flirtAt) < FLIRT.cd) {
      const t = pick(world, FLIRT_ANGRY);
      react(world, e, p, "insult", t, "insult");
      addLike(p, e.id, -2);
      say(p, e, t);
      return;
    }
    r.flirtAt = world.time;
    const line = pick(world, FLIRT_LINES);
    p.say = { text: line, mood: "greet", at: world.time, until: world.time + 2.6 };
    const perfumado = p.efx && p.efx.t && p.efx.t.perfume > 0;   // perfume y joyas puestas (sim/consumo.js)
    const ch = Math.min(FLIRT.max, FLIRT.base + r.like * FLIRT.perLike + p.rep * FLIRT.perRep + (nightNow(world) ? FLIRT.night : 0)
      + (perfumado ? PERFUME.flirt : 0) + (p.bling || 0) * JOYAS.flirt);
    if (random(world) < ch) {
      r.ligue = true;
      addLike(p, e.id, 3);
      p.ligues = (p.ligues || 0) + 1;
      const t = pick(world, FLIRT_YES);
      react(world, e, p, "greet", "❤", "greet");
      addFloat(world, p, -30, "❤ ¡Tienes su número!", "#ff7ab6");
      let extra = "";
      if (p.ligues <= FLIRT.repFirst) { p.rep += 1; extra = " (+1 reputación: en el barrio se comenta que tienes labia.)"; }
      say(p, e, `«${line}» ... ${t}${extra}`);
      // Un rato después te escribe (y a veces trae chivatazo)
      later(world, p, randInt(world, 60, 150), { name: `Mensaje de ${e.name}`, color: "#ff7ab6" }, "__rumor__:" + pick(world, LIGUE_MSGS));
    } else {
      r.fails = (r.fails || 0) + 1;
      const t = pick(world, FLIRT_NO);
      react(world, e, p, r.fails >= 2 ? "insult" : "greet", t, r.fails >= 2 ? "insult" : "greet");
      say(p, e, `«${line}» ... ${t}`);
    }
  },

  charlaFavor(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e) return;
    const r = relC(p, e.id);
    const favs = FAVORS[groupOf(e)] || FAVORS.vecinos;
    const fav = favs[(e.lineIdx || 0) % favs.length];
    if (ago(world, r.favorAt) < FAVOR.npcCd) { say(p, e, "Ya me has ayudado antes, gracias. No hace falta, de verdad."); return; }
    if (ago(world, p.favorAt) < FAVOR.cd) { say(p, e, "Tranqui, que se te ve con prisa. Otro día."); return; }
    const cost = fav[2] || 0;
    if (cost > p.money) { say(p, e, "¿Tú tampoco llevas suelto? Vaya dos."); return; }
    p.money -= cost;
    r.favorAt = p.favorAt = world.time;
    e.lineIdx = (e.lineIdx || 0) + 1;
    addLike(p, e.id, FAVOR.like);
    p.favors = (p.favors || 0) + 1;
    const bits = [];
    if (p.favors % FAVOR.repEvery === 0) { p.rep += 1; bits.push("+1 reputación"); }
    const d = districtIdOf(e);
    if (d && GANGS[d]) gainGangRep(world, p, d, 1);
    let gift = "";
    if (random(world) < FAVOR.tipChance && groupOf(e) !== "crios") {
      const c = randInt(world, FAVOR.tip[0], FAVOR.tip[1]);
      p.money += c; gift = ` ${pick(world, FAVOR_GIFTS)} (+${c} €)`; bits.push(`+${c} €`);
    }
    react(world, e, p, "greet", "¡Gracias!");
    if (bits.length) addFloat(world, p, -30, bits.join(" · "), "#7fe08a");
    say(p, e, `(${fav[0]}.) ${fav[1]}${gift}`);
  },

  charlaThreat(world, p, { targetId }) {
    const e = target(world, p, targetId);
    if (!e || isKid(e)) return;
    if (!crimeCheck(world, p, "amenazas en plena calle")) return;    // la patrulla lo ve: persecución
    const line = pick(world, THREAT_LINES);
    p.say = { text: line, mood: "insult", at: world.time, until: world.time + 2.4 };
    p.act = { type: "insult", until: world.time + 1.5, fx: e.x - p.x, fy: e.y - p.y };
    addLike(p, e.id, -4);
    const wit = witnesses(world, p, e);
    p.heat = Math.min(100, p.heat + THREAT.heat + 4 * Math.min(4, wit));
    if (e.gang || temperOf(e) >= THREAT.fightTemper) {       // se encara: pelea (sim/brawl.js)
      e.say = { text: pick(world, THREAT_FIGHT), mood: "fight", at: world.time, until: world.time + 2.4 };
      gangAttack(world, e, p);
      say(p, e, `«${line}» ... Mal día para ir de duro: se te encara.`);
      return;
    }
    if (e.robbedCd > 0) { say(p, e, "¡Ya me has sacado bastante! ¡Socorro!"); alertPolice(world, p, "amenazas"); return; }
    const [lo, hi] = THREAT_RICH.has(e.name) ? THREAT.richMoney : THREAT.money;
    const c = randInt(world, lo, hi);
    p.money += c;
    p.rep = Math.max(0, p.rep - 1);
    e.robbedCd = 90;
    const t = pick(world, THREAT_PAY);
    e.say = { text: t, mood: "help", at: world.time, until: world.time + 2.4 };
    e.act = { type: e.kind === "walker" ? "flee" : "scared", until: world.time + 5, fx: e.x - p.x, fy: e.y - p.y };
    addFloat(world, p, -30, `+${c} € · −1 reputación`, "#ffb347");
    let text = `«${line}» ... ${t} Te da ${c} €. En el barrio esto no se olvida (−1 reputación).`;
    if (random(world) < THREAT.callPolice + 0.05 * wit) { text += " " + THREAT_CALL; alertPolice(world, p, "amenazas", 1); }
    say(p, NARRATOR, text);
  },

  /* ---------- Cacheo: pagar o sobornar (police.js abre el diálogo) ---------- */
  cacheoAccept(world, p) {
    if (!p.cacheoPend) return;
    p.cacheoPend = null;
    cacheoGoods(world, p, 1, "Vacías los bolsillos sin rechistar.");
  },
  cacheoBribe(world, p, { i }) {
    if (!p.cacheoPend) return;
    const amount = BRIBE.amounts[i];
    if (amount == null) return;
    p.cacheoPend = null;
    if (p.money < amount) { cacheoGoods(world, p); return; }
    const ch = BRIBE.chance[i] + p.rep * BRIBE.perRep + (nightNow(world) ? BRIBE.night : 0) + (p.fichado > 0 ? BRIBE.fichado : 0);
    p.money -= amount;
    if (random(world) < ch) {
      p.heat = Math.max(0, p.heat - 15);
      addFloat(world, p, -26, `−${amount} € · soborno`, "#ffb347");
      openDialog(p, POLICE, pick(world, BRIBE_YES));
    } else {
      p.rep = Math.max(0, p.rep - BRIBE.failRep);
      cacheoGoods(world, p, BRIBE.failFineMult, `${pick(world, BRIBE_NO)} Los ${amount} € también se los quedan, «como prueba». (−${BRIBE.failRep} reputación)`);
    }
  },
};

/* ---------- Avance ---------- */
export function tickCharla(world, dt) {
  for (const p of Object.values(world.players)) {
    if (p.status !== "playing") continue;
    // En online, si no decides en el cacheo, el agente decide por ti
    if (p.cacheoPend && world.time > p.cacheoPend) {
      p.cacheoPend = null;
      if (p.dialog && p.dialog.speaker && p.dialog.speaker.name === POLICE.name) p.dialog = null;
      cacheoGoods(world, p, 1, "El agente se cansa de esperar y te vacía él los bolsillos.");
    }
    if (p.charlaMsgs && p.charlaMsgs.length && !p.wanted) {
      const m = p.charlaMsgs.find(m => m.at <= world.time);
      if (m) {
        p.charlaMsgs = p.charlaMsgs.filter(x => x !== m);
        const text = m.text.startsWith("__rumor__:") ? m.text.slice(10).replace("{rumor}", makeRumor(world, p, null)) : m.text;
        p.notices.push({ speaker: m.speaker, text });
      }
    }
  }
}
