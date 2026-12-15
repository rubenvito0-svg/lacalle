/* =====================================================================
   TRABAJADORAS DE LA NOCHE (datos en data/nocturnas.js)
   Solo están en la calle de 21:30 a 5:30. De día siguen en el mundo, en su
   sitio, pero con "off: true": ni se dibujan ni se puede hablar con ellas.
   (Así el cambio viaja en online como un campo más, sin quitar entidades.)

   - Charlar: cada una tiene su vida y su guasa. Con paciencia te coge confianza
     (p.noche.like[id]) y te pasa chivatazos o te hace precio.
   - Pasar un rato: se resuelve fuera de cámara (diálogo con fx "fundido", que
     render/fundido.js pinta a negro). Cuesta dinero, te quita calor y te cura
     los golpes. Si la Local te ve contratar, multa al cliente.
   - Recados: tabaco cuando se les acaba.
   - El chulo (el Richi): algunas noches se planta junto a una de ellas. Puedes
     asustarle (con fama o con colores de banda), pagarle para que se largue o
     partirle la cara. Si le tumbas, ellas no lo olvidan.
   Estado: world.noche = { key, chulo: { at, fightBy } } y por jugador p.noche.
   ===================================================================== */
import { T } from "../config.js";
import { NARRATOR, POLICE } from "../data/characters.js";
import { ITEMS } from "../data/economy.js";
import { NOCHE, NOCHE_HORAS, NOCTURNAS, CHULO, CHULO_TENSE, CHULO_THANKS, NO_REGATEO, NO_MONEY, POLICE_CATCH, ASK_TABACO } from "../data/nocturnas.js";
import { tc, dist } from "../util.js";
import { STREET } from "./areas.js";
import { makeLocal } from "./areas.js";
import { addFloat } from "./world.js";
import { openDialog, opt, speakerOf } from "./dialog.js";
import { hourOf, sellPrice } from "./player.js";
import { dayOf } from "./clock.js";
import { policeSees } from "./police.js";
import { isDown, fightOf, gangAttack } from "./brawl.js";
import { wearsColors } from "./gangs.js";
import { makeRumor } from "./charla.js";
import { random, pick, rand } from "./random.js";

export const NOCHE_VERSION = 1;
const DEF = Object.fromEntries(NOCTURNAS.map(d => [d.id, d]));
export const isNocturna = e => !!(e && e.kind === "local" && e.role === "nocturna");
export const isChulo = e => !!(e && e.kind === "local" && e.role === "chulo");

// ¿Es hora de que estén en la calle?
export function nocheHours(world) {
  const h = hourOf(world);
  return h >= NOCHE_HORAS.from || h < NOCHE_HORAS.to;
}
// Una "noche" va de mediodía a mediodía: así la de las 23:00 y la de las 3:00 son la misma
const nightKey = world => dayOf(world) - (hourOf(world) < 12 ? 1 : 0);

/* ---------- Crear (también en partidas guardadas de antes) ---------- */
export function ensureNocturnas(world) {
  if (world.nocheV === NOCHE_VERSION) return;
  world.nocheV = NOCHE_VERSION;
  world.noche = world.noche || { key: null, chulo: null };
  NOCTURNAS.forEach((d, i) => {
    if (world.locals.some(l => l.id === d.id)) return;
    const [x, y] = d.where;
    const l = makeLocal(d.id, "nocturna", tc(x), tc(y), STREET, [0, 1], false, 7700 + i);
    Object.assign(l, { name: d.name, color: d.color, look: d.look, off: true });
    world.locals.push(l);
  });
  if (!world.locals.some(l => l.id === CHULO.id)) {
    const l = makeLocal(CHULO.id, "chulo", -1000, -1000, STREET, [0, 1], false, 7799);
    Object.assign(l, { name: CHULO.name, color: CHULO.color, look: CHULO.look, off: true });
    world.locals.push(l);
  }
}

const localById = (world, id) => world.locals.find(l => l.id === id);
const chuloOf = world => localById(world, CHULO.id);
// El chulo está dando la lata a esta (o a cualquiera, sin id)
const chuloAt = (world, id = null) => {
  const c = world.noche && world.noche.chulo;
  return !!c && (!id || c.at === id);
};

/* ---------- Estado por jugador ---------- */
function mine(p) {
  if (!p.noche) p.noche = { like: {}, chatT: {}, ratos: 0, met: {}, chuloKO: 0 };
  return p.noche;
}
const likeOf = (p, id) => (mine(p).like[id] || 0);
function addLike(p, id, n) {
  const m = mine(p);
  m.like[id] = Math.max(-5, Math.min(NOCHE.likeMax, (m.like[id] || 0) + n));
}
const isFriend = (p, id) => likeOf(p, id) >= NOCHE.friendLike;
export const ratoPrice = (p, id) => Math.round(NOCHE.price * (DEF[id] ? DEF[id].mult : 1) * (isFriend(p, id) ? NOCHE.friendDiscount : 1) / 5) * 5;

const saySpeech = (world, e, text, mood = "greet", secs = 3) => { e.say = { text, mood, at: world.time, until: world.time + secs }; };
const nsay = (p, l, text, options = null, ctx = null) => openDialog(p, speakerOf(l), text, options, ctx);

/* ---------- Hablar con ellas ---------- */
export function talkNocturna(world, p, l) {
  const d = DEF[l.id];
  if (!d || l.off) return;
  const m = mine(p);
  const first = !m.met[l.id];
  m.met[l.id] = true;
  const line = d.lines[l.lineIdx++ % d.lines.length];
  const intro = first ? `(${d.intro}) ` : "";

  // Con el chulo encima, está a otra cosa
  if (chuloAt(world, l.id)) {
    nsay(p, l, intro + pick(world, CHULO_TENSE),
      [opt("¿Te está molestando ese?", "nocheChuloAsk", { targetId: l.id }), opt("Mejor me voy")], { targetId: l.id });
    return;
  }

  const price = ratoPrice(p, l.id);
  const sees = !!policeSees(world, p);
  const opts = [
    opt(`Pasar un rato (${price} €${sees ? " · ¡la Local mira!" : ""})`, "nocheRato", { targetId: l.id }),
    opt("Charlar un poco", "nocheCharla", { targetId: l.id }),
  ];
  if (!isFriend(p, l.id)) opts.push(opt("¿Me haces precio?", "nocheRegatear", { targetId: l.id }));
  else opts.push(opt("¿Qué se cuenta la noche?", "nocheChivato", { targetId: l.id }));
  if ((p.inv.tabaco || 0) > 0) opts.push(opt("¿Quieres tabaco?", "nocheTabaco", { targetId: l.id }));
  opts.push(opt("Nada, buenas noches"));
  const friend = isFriend(p, l.id) ? " (Te tiene confianza: te hace precio.)" : "";
  nsay(p, l, intro + line + friend, opts, { targetId: l.id });
}

// El chulo
export function talkChulo(world, p, c) {
  if (c.off || !chuloAt(world)) return;
  const victim = localById(world, world.noche.chulo.at);
  const scare = p.rep >= NOCHE.chulo.scareRep || wearsColors(p);
  const opts = [
    opt(scare ? "Déjala en paz. Ya. (te conocen en el barrio)" : "Déjala en paz (no te tiene miedo)", "nocheChuloScare", { targetId: c.id }),
    opt(`Toma ${NOCHE.chulo.bribe} € y lárgate esta noche`, "nocheChuloBribe", { targetId: c.id }),
    opt("Partirle la cara", "nocheChuloFight", { targetId: c.id }),
    opt("Nada"),
  ];
  const m = mine(p);
  const first = !m.met[c.id];
  m.met[c.id] = true;
  nsay(p, c, (first ? `(${CHULO.intro}) ` : "") + pick(world, CHULO.lines) + (victim ? ` (Está encima de ${victim.name}.)` : ""), opts, { targetId: c.id });
}

/* ---------- El rato (fuera de cámara) ---------- */
function fundido(p, l, text) {
  openDialog(p, speakerOf(l), text);
  p.dialog.fx = "fundido";       // render/fundido.js: pantalla a negro y "Un rato después..."
}

function rato(world, p, l) {
  const d = DEF[l.id], price = ratoPrice(p, l.id);
  if (p.money < price) { nsay(p, l, pick(world, NO_MONEY)); return; }
  // La Local mirando: multa al cliente por la ordenanza, y a ella también le cae
  const cop = policeSees(world, p);
  if (cop) {
    const fine = Math.min(p.money, NOCHE.fine);
    p.money -= fine;
    p.heat = Math.min(100, p.heat + 15 * NOCHE.fineHeat);
    p.cacheoCd = Math.max(p.cacheoCd, 20);
    addFloat(world, p, -26, `-${fine} € (multa)`, "#ff6b6b");
    addLike(p, l.id, -2);
    saySpeech(world, l, "¡Gracias, figura! Ahora me multan a mí también...", "insult", 3.5);
    openDialog(p, POLICE, `${pick(world, POLICE_CATCH)} (−${fine} €, sube el calor. Y ${d.name} no te lo va a agradecer.)`);
    return;
  }
  p.money -= price;
  p.heat = Math.round(p.heat * NOCHE.heatMult);
  if (p.hp != null) delete p.hp;           // los golpes, curados
  const m = mine(p);
  m.ratos++;
  addLike(p, l.id, 1);
  addFloat(world, p, -26, `-${price} €`, "#ffb347");
  fundido(p, l, `${pick(world, d.rato)} (−${price} €. Has estado un rato quitado de en medio: el calor baja y los golpes ya no duelen.)`);
}

/* ---------- Opciones ---------- */
const target = (world, p, ctx, chulo = false) => {
  const l = localById(world, ctx.targetId);
  if (!l || l.off || (chulo ? !isChulo(l) : !isNocturna(l)) || dist(l, p) > 120) return null;
  return l;
};

export const NOCHE_OPTIONS = {
  nocheRato(world, p, ctx) {
    const l = target(world, p, ctx);
    if (l) rato(world, p, l);
  },
  nocheCharla(world, p, ctx) {
    const l = target(world, p, ctx);
    if (!l) return;
    const d = DEF[l.id], m = mine(p);
    const line = d.lines[l.lineIdx++ % d.lines.length];
    let extra = "";
    if (world.time - (m.chatT[l.id] ?? -1e9) >= NOCHE.chatLikeCd) {
      m.chatT[l.id] = world.time;
      const was = isFriend(p, l.id);
      addLike(p, l.id, 1);
      if (!was && isFriend(p, l.id)) extra = ` (${d.name} ya te tiene confianza: te hará precio y te contará lo que ve por la noche.)`;
    }
    nsay(p, l, line + extra, [opt("Volver", "nocheVolver", { targetId: l.id }), opt("Me voy, que descanses")], { targetId: l.id });
  },
  nocheVolver(world, p, ctx) {
    const l = target(world, p, ctx);
    if (l) talkNocturna(world, p, l);
  },
  nocheRegatear(world, p, ctx) {
    const l = target(world, p, ctx);
    if (!l) return;
    addLike(p, l.id, -1);
    saySpeech(world, l, "¿Rebaja? Ja.", "insult", 2.5);
    nsay(p, l, `${pick(world, NO_REGATEO)} (Con ella se gana confianza charlando, no regateando.)`);
  },
  nocheChivato(world, p, ctx) {
    const l = target(world, p, ctx);
    if (!l || !isFriend(p, l.id)) return;
    nsay(p, l, `${makeRumor(world, p, l)} Pero no se lo digas a nadie, ¿eh?`);
  },
  nocheTabaco(world, p, ctx) {
    const l = target(world, p, ctx);
    if (!l || !(p.inv.tabaco > 0)) return;
    const pay = Math.round(sellPrice(world, "tabaco") * NOCHE.tabacoPay);
    p.inv.tabaco--;
    p.money += pay;
    addLike(p, l.id, 2);
    addFloat(world, p, -26, `+${pay} €`, "#7fe08a");
    nsay(p, l, `${ASK_TABACO} ¡Uy, un ${ITEMS.tabaco.unit.replace(/^el /, "")} entero! Toma, ${pay} €, y te debo una. Eres un sol.`);
  },
  nocheChuloAsk(world, p, ctx) {
    const l = target(world, p, ctx);
    if (!l) return;
    const c = chuloOf(world);
    nsay(p, l, "Es el Richi. Dice que la esquina es suya y que le tenemos que pagar. Nadie le ha dado vela en este entierro, pero como es grande... Si le dices algo tú, igual se va. O igual te la lía. Tú verás.",
      [opt("Ahora hablo yo con él", "nocheChuloGo", { targetId: c ? c.id : null }), opt("Mejor no me meto")], { targetId: l.id });
  },
  nocheChuloGo(world, p, ctx) {
    const c = target(world, p, ctx, true);
    if (c) talkChulo(world, p, c);
  },
  nocheChuloScare(world, p, ctx) {
    const c = target(world, p, ctx, true);
    if (!c) return;
    if (p.rep >= NOCHE.chulo.scareRep || wearsColors(p)) {
      saySpeech(world, c, pick(world, CHULO.scared), "help", 3);
      chuloGone(world, p, false);
      return;
    }
    // No le impones: se ríe y te la devuelve
    saySpeech(world, c, "¿Tú? ¿A mí? Ven aquí, que te enseño yo.", "fight", 2.5);
    startChuloFight(world, p, c);
  },
  nocheChuloBribe(world, p, ctx) {
    const c = target(world, p, ctx, true);
    if (!c) return;
    const b = NOCHE.chulo.bribe;
    if (p.money < b) { nsay(p, c, "¿Con eso? Ni para gomina. Desaparece."); return; }
    p.money -= b;
    addFloat(world, p, -26, `-${b} €`, "#ffb347");
    saySpeech(world, c, pick(world, CHULO.bribed), "greet", 3);
    // Pagar funciona, pero a ellas no les hace tanta gracia como verle correr
    chuloGone(world, p, false, 0.5);
  },
  nocheChuloFight(world, p, ctx) {
    const c = target(world, p, ctx, true);
    if (!c) return;
    saySpeech(world, c, "¿Me buscas? ¡Pues me encuentras!", "fight", 2.5);
    startChuloFight(world, p, c);
  },
};

function startChuloFight(world, p, c) {
  if (fightOf(world, c.id)) return;
  c.fought = false;
  if (gangAttack(world, c, p)) world.noche.chulo.fightBy = p.id;
}

// El chulo se va (asustado, pagado o tumbado). Las chicas lo agradecen.
function chuloGone(world, p, ko, likeMult = 1) {
  const ch = world.noche.chulo;
  if (!ch) return;
  const victim = localById(world, ch.at);
  world.noche.chulo = null;
  const c = chuloOf(world);
  if (c) { c.goneAt = world.time + (ko ? 4 : 2.5); }   // se queda un momento (tirado o soltando su frase) y se va
  if (!p) return;
  const m = mine(p);
  if (victim) {
    addLike(p, victim.id, Math.round(NOCHE.chulo.likeSaved * likeMult));
    saySpeech(world, victim, ko ? "¡Toma ya! ¡Y no vuelvas!" : "Uf... gracias.", "greet", 3);
  }
  for (const d of NOCTURNAS) if (!victim || d.id !== victim.id) addLike(p, d.id, Math.round(NOCHE.chulo.likeOthers * likeMult));
  if (ko) {
    m.chuloKO++;
    p.rep += NOCHE.chulo.koRep;
    addFloat(world, p, -30, `+${NOCHE.chulo.koRep} reputación`, "#ffe08a");
  }
  if (victim) p.notices.push({ speaker: speakerOf(victim),
    text: pick(world, CHULO_THANKS) + (ko ? ` (+${NOCHE.chulo.koRep} reputación. Las de la noche se lo cuentan unas a otras: te tienen más confianza.)` : " (Las de la noche te tienen más confianza.)") });
}

/* ---------- Avance ---------- */
export function tickNocturnas(world, dt) {
  ensureNocturnas(world);
  const on = nocheHours(world);
  const N = world.noche;
  // Una noche nueva: ¿viene el chulo hoy?
  if (on && N.key !== nightKey(world)) {
    N.key = nightKey(world);
    N.chulo = random(world) < NOCHE.chulo.chance ? { at: pick(world, NOCTURNAS).id, fightBy: null } : null;
  }
  if (!on && N.chulo) N.chulo = null;

  for (const d of NOCTURNAS) {
    const l = localById(world, d.id);
    if (!l) continue;
    const off = !on;
    if (l.off !== off && !fightOf(world, l.id)) l.off = off;
  }

  // El chulo: junto a su víctima, dando la lata
  const c = chuloOf(world);
  if (!c) return;
  if (c.goneAt != null) {
    if (world.time >= c.goneAt && !fightOf(world, c.id)) { c.off = true; c.goneAt = null; c.x = c.y = -1000; }
    return;
  }
  const ch = N.chulo;
  if (!ch) { if (!c.off && !fightOf(world, c.id)) { c.off = true; c.x = c.y = -1000; } return; }
  const v = localById(world, ch.at);
  if (!v) { N.chulo = null; return; }
  if (c.off) {
    c.off = false;
    const [ox, oy] = (DEF[v.id] && DEF[v.id].chulo) || [1.4, 0];
    c.x = v.x + T * ox; c.y = v.y + T * oy;
    c.face = [-Math.sign(ox), -Math.sign(oy)];
    c.nagT = rand(world, 2, 4);
    delete c.hp; delete c.act;
  }
  // Si cae (por el diálogo o a puñetazo limpio con Espacio), se acabó por esta noche
  if (isDown(world, c)) {
    let p = ch.fightBy && world.players[ch.fightBy];
    if (!p) p = Object.values(world.players).filter(q => q.status === "playing" && (q.area || STREET) === STREET && dist(q, c) < 120)
      .sort((a, b) => dist(a, c) - dist(b, c))[0] || null;
    chuloGone(world, p, true);
    return;
  }
  if (ch.fightBy) {
    if (!fightOf(world, c.id)) ch.fightBy = null;    // la pelea ha terminado sin tumbarle (o te ha tumbado él)
    return;
  }
  if (fightOf(world, c.id)) return;
  // Le suelta cosas a ella de vez en cuando (solo si hay alguien cerca para verlo)
  c.nagT -= dt;
  if (c.nagT <= 0) {
    c.nagT = rand(world, NOCHE.chulo.sayEvery[0], NOCHE.chulo.sayEvery[1]);
    const someone = Object.values(world.players).some(p => p.status === "playing" && (p.area || STREET) === STREET && dist(p, c) < 400);
    if (someone) {
      saySpeech(world, c, pick(world, CHULO.nags), "insult", 3);
      c.act = { type: "insult", until: world.time + 3, fx: c.face[0], fy: c.face[1] };
    }
  }
}
