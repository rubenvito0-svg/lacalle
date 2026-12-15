/* =====================================================================
   BARES, PUBS, COCTELERÍAS Y DISCOTECAS (datos en data/ocio.js)

   - Horario: los pubs, coctelerías y discotecas abren por la tarde-noche
     (VENUE_TYPES.open). Cerrados no se puede entrar; a la hora de cerrar,
     te sacan a la calle. Los bares de siempre no cierran.
   - Discotecas: un portero en la puerta (solo cuando abre). Entrada con copa
     incluida, gratis si eres conocido o llevas colores de banda; ciego,
     con la Local detrás o fichado, no entras.
   - La barra: quien atiende te sirve lo de la carta del local (CARTA) para
     tomártelo allí o para llevar (a la bolsa, ver sim/consumo.js), y puedes
     invitar a una ronda (una vez por noche en cada sitio: +1 de reputación).
   - Dentro: pista de baile (bailar; con pastillas, más), billar y diana
     (apuestas pequeñas contra un parroquiano; borracho fallas más) y gramola
     (cambia la canción del local para todos: world.ocio.song).
   - La gente de la pista baila (act "dance") mientras el local está abierto;
     cerrado, todo el personal y la clientela tienen off: true.
   Estado: world.ocio = { song: { bid: n } }, por jugador p.ocio.
   ===================================================================== */
import { T } from "../config.js";
import { BUILDINGS, VENUE_BIDS } from "../data/map.js";
import { NARRATOR } from "../data/characters.js";
import { VENUE_TYPES, venueOpen, hourLabel, CARTA, CARTA_BY_NAME, CONSUMIBLES, SERVE_LINES } from "../data/ocio.js";
import { getInterior, doorFront, areaOf, bidOf, STREET } from "../data/interiorgen.js";
import { makeLocal, enterBuilding, leaveBuilding, interiorOf, sameArea } from "./areas.js";
import { addFloat, entityById } from "./world.js";
import { openDialog, opt, speakerOf, say } from "./dialog.js";
import { hourOf } from "./player.js";
import { dayOf } from "./clock.js";
import { wearsColors } from "./gangs.js";
import { offerOptions } from "./hustle.js";
import { efxOf, addBolsa, bolsaFree, applyConsumible, alcTramo, hasFx, desmayo } from "./consumo.js";
import { random, pick, rand } from "./random.js";
import { ALCOHOL, EFECTOS } from "../data/ocio.js";

export const OCIO_VERSION = 1;
const VENUES = new Set(VENUE_BIDS);
export const isVenueBid = bid => VENUES.has(bid);
const venueKind = bid => (BUILDINGS[bid] || {}).kind;
export const venueIsOpen = (world, bid) => !isVenueBid(bid) || venueOpen(venueKind(bid), hourOf(world));
const nightKey = world => dayOf(world) - (hourOf(world) < 12 ? 1 : 0);
const STAFF = new Set(["camarero", "coctelero"]);
const STAFF_ALWAYS = new Set(["camarero", "coctelero", "dj", "portero"]);

function mine(p) {
  if (!p.ocio) p.ocio = { in: {}, copa: {}, ronda: {}, marcha: 0, marchaKey: null, cd: {} };
  return p.ocio;
}
const roundMoney = v => Math.max(1, Math.round(v));
function priceOf(I, key) {
  const V = VENUE_TYPES[I.kind];
  return roundMoney(CONSUMIBLES[key].price * (V ? V.price : 1));
}
function cartaOf(I) {
  return CARTA_BY_NAME[I.name] || CARTA[I.kind] || CARTA.bar;
}

/* ---------- Crear (también en partidas guardadas de antes) ---------- */
export function ensureOcio(world) {
  if (world.ocioV === OCIO_VERSION) return;
  world.ocioV = OCIO_VERSION;
  world.ocio = world.ocio || { song: {} };
  VENUE_BIDS.forEach((bid, k) => {
    const b = BUILDINGS[bid], I = getInterior(bid);
    // Portero en la puerta de las discotecas
    if (b.kind === "disco" && !world.locals.some(l => l.id === `portero-${bid}`)) {
      const [fi, fj] = doorFront(b);
      const side = b.door[2];
      const ox = side === "N" || side === "S" ? 0.9 : 0, oy = side === "E" || side === "W" ? 0.9 : 0;
      const l = makeLocal(`portero-${bid}`, "portero", (fi + 0.5 + ox) * T, (fj + 0.5 + oy) * T, STREET,
        side === "N" ? [0, -1] : side === "S" ? [0, 1] : side === "E" ? [1, 0] : [-1, 0], false, 8800 + k);
      Object.assign(l, { venue: bid, off: true, look: { build: "fuerte", hairStyle: "bald", height: 1.12 } });
      world.locals.push(l);
    }
    // Pista, billar, diana y gramola: sitios para usar con E
    const spot = (what, it, name) => {
      const id = `ocio-${bid}-${what}`;
      if (!it || world.hustleSpots.some(s => s.id === id)) return;
      const y = it.y < 1 ? 1.45 : it.y + it.h + 0.35;     // los de la pared, delante; los demás, por el lado sur
      world.hustleSpots.push({ id, kind: "hspot", type: "ocio", what, venue: bid, name, area: I.id,
        x: (it.x + it.w / 2) * T, y: (what === "pista" ? it.y + it.h / 2 : y) * T });
    };
    const find = t => I.items.find(it => it.t === t);
    spot("pista", find("pista"), "Pista de baile");
    spot("billar", find("pool"), "Mesa de billar");
    spot("diana", find("darts"), "Diana");
    spot("gramola", find("jukebox"), "Gramola");
    spot("piano", find("piano"), "Piano");
  });
}

/* ---------- La puerta ---------- */
// Al usar la puerta de un local de ocio. Devuelve true si se encarga (cerrado, portero...)
export function venueDoor(world, p, door) {
  const bid = door.bid;
  if (!isVenueBid(bid)) return false;
  const b = BUILDINGS[bid], V = VENUE_TYPES[b.kind];
  if (!venueIsOpen(world, bid)) {
    openDialog(p, { name: b.name, color: b.venue.neon }, `Persiana bajada. Abre de ${hourLabel(V.open[0])} a ${hourLabel(V.open[1])}.` +
      (b.kind === "disco" ? " Pegado en la puerta: «Reservado el derecho de admisión». Ya."
        : " Por la rendija se ve a alguien fregando el suelo."));
    return true;
  }
  if (b.kind === "disco") {
    const m = mine(p);
    if (m.in[bid] !== nightKey(world)) { porteroTalk(world, p, porteroOf(world, bid)); return true; }
  }
  return false;
}
const porteroOf = (world, bid) => world.locals.find(l => l.id === `portero-${bid}`);

function porteroTalk(world, p, l) {
  if (!l) return;
  const bid = l.venue, b = BUILDINGS[bid], V = VENUE_TYPES[b.kind];
  if (!venueIsOpen(world, bid)) { say(p, l, "Aún no se abre. Vuelve a partir de medianoche, campeón."); return; }
  const m = mine(p), tr = alcTramo(p);
  if (m.in[bid] === nightKey(world)) {
    openDialog(p, speakerOf(l), "Tú ya has pagado. Pasa, pasa.", [opt("Entrar", "ocioEntrar", { bid }), opt("Nada")], { bid });
    return;
  }
  if (tr && tr.min >= 85) { say(p, l, "Tú vas muy perjudicado. Hoy no entras. Ve a casa, bebe agua y mañana me lo agradeces."); return; }
  if (p.wanted || p.fichado > 0 || p.heat >= 70) { say(p, l, "Con la Local detrás no te quiero aquí dentro. Ni de broma."); return; }
  const vip = p.rep >= 10 || wearsColors(p);
  const opts = [];
  if (vip) opts.push(opt(wearsColors(p) ? "«Vengo con los míos» (gratis)" : "«Soy de la casa» (gratis, eres conocido)", "ocioEntrada", { bid, free: true }));
  opts.push(opt(`Pagar la entrada (${V.entry} €, copa incluida)`, "ocioEntrada", { bid }));
  opts.push(opt("Nada"));
  const line = pick(world, [
    `Entrada ${V.entry} euros con copa. Y sin liarla, que te conozco aunque no te conozca.`,
    `Esto es ${b.name}. ${V.entry} pavos con copa. ¿Entras o te quedas mirando?`,
    "A ver esas zapatillas... Pasan. Por los pelos.",
  ]);
  openDialog(p, speakerOf(l), (tr && tr.min >= 55 ? "Uf, vienes cargadito, ¿eh? Una tontería y fuera. " : "") + line, opts, { bid, targetId: l.id });
}

/* ---------- La barra ---------- */
export const isBarStaff = (world, l) => {
  if (!l || l.kind !== "local" || !STAFF.has(l.role)) return false;
  const I = interiorOf(l);
  return !!I && (I.kind === "bar" || isVenueBid(I.bid));
};

export function talkBarra(world, p, l) {
  const I = interiorOf(l);
  const m = mine(p);
  const opts = [opt("Pedir algo…", "ocioCarta", { targetId: l.id })];
  if (cartaOf(I).some(k => CONSUMIBLES[k].llevar)) opts.push(opt("Algo para llevar…", "ocioCarta", { targetId: l.id, llevar: true }));
  const n = countHere(world, I.id);
  if (n >= 2) opts.push(opt(`Invitar a una ronda (${rondaPrice(I, n)} €)`, "ocioRonda", { targetId: l.id }));
  opts.push(...offerOptions(world, p, l, 1));
  opts.push(opt("Charlar…", "charla", { targetId: l.id }), opt("Nada"));
  const free = m.copa[I.bid] === nightKey(world);
  const lines = {
    bar: ["¿Qué va a ser?", "Dime, cariño.", "¿Lo de siempre? Ah, que no eres de siempre."],
    pub: ["¡¿Qué te pongo?!", "Dime rápido, que hay cola.", "¿Qué va a ser, campeón?"],
    cocteleria: ["Bienvenido. ¿Te apetece algo especial?", "¿Algo fresquito o algo con carácter?"],
    disco: ["¡¿QUÉ TE PONGO?!", "¡Dime! ¡Más alto, que no te oigo!", "¿Tienes el tique de la copa? ¡Venga!"],
  }[I.kind] || ["¿Qué va a ser?"];
  openDialog(p, speakerOf(l), pick(world, lines) + (free ? " (Tienes la copa de la entrada: la primera es gratis.)" : ""), opts.slice(0, 6), { targetId: l.id });
}
const countHere = (world, area) => world.locals.filter(x => x.area === area && !x.off && !STAFF_ALWAYS.has(x.role)).length;
const rondaPrice = (I, n) => roundMoney(Math.min(8, n) * 1.5 * ((VENUE_TYPES[I.kind] || {}).price || 1));

function staffTarget(world, p, ctx) {
  const l = entityById(world, ctx.targetId);
  if (!l || !isBarStaff(world, l) || !sameArea(l, p) || l.off) return null;
  return l;
}

/* ---------- Sitios: pista, billar, diana, gramola, piano ---------- */
export function talkOcioSpot(world, p, s) {
  const speaker = { name: s.name, color: "#ff4fa0" };
  if (!venueIsOpen(world, s.venue)) { openDialog(p, speaker, "Está todo recogido: el local está cerrado."); return; }
  const m = mine(p);
  const cd = (m.cd[s.id] || 0) - world.time;
  if (s.what === "pista") {
    const pills = hasFx(p, "pastillas");
    openDialog(p, speaker, pills ? "La música te atraviesa. Hoy la pista es tuya." : "La pista está a reventar. El bajo te retumba en el pecho.",
      [opt("Bailar", "ocioBailar", { spotId: s.id }), opt("Mirar desde la barra")], { spotId: s.id });
    return;
  }
  if (cd > 0) { openDialog(p, speaker, "Ahora está ocupado. Espera un poco."); return; }
  if (s.what === "billar") {
    openDialog(p, speaker, "Un parroquiano está colocando las bolas. «¿Una partidita? Cinco euros al que gane.»",
      [opt("Jugar (5 €)", "ocioJuego", { spotId: s.id, bet: 5 }), opt("Jugar fuerte (15 €)", "ocioJuego", { spotId: s.id, bet: 15 }), opt("Nada")], { spotId: s.id });
  } else if (s.what === "diana") {
    openDialog(p, speaker, "Tres dardos cada uno, el que más saque. «¿Tres euros?»",
      [opt("Tirar (3 €)", "ocioJuego", { spotId: s.id, bet: 3 }), opt("Nada")], { spotId: s.id });
  } else if (s.what === "gramola") {
    openDialog(p, speaker, "Una gramola de las de antes, con lucecitas. Un euro, una canción.",
      [opt("Poner otra canción (1 €)", "ocioGramola", { spotId: s.id }), opt("Nada")], { spotId: s.id });
  } else if (s.what === "piano") {
    openDialog(p, speaker, "Un piano de cola negro como la noche. Nadie lo toca desde 1998.",
      [opt("Tocar algo", "ocioPiano", { spotId: s.id }), opt("Nada")], { spotId: s.id });
  }
}
function spotTarget(world, p, ctx) {
  const s = entityById(world, ctx.spotId);
  if (!s || s.type !== "ocio" || !sameArea(s, p) || Math.hypot(s.x - p.x, s.y - p.y) > 140) return null;
  if (!venueIsOpen(world, s.venue)) return null;
  return s;
}

/* ---------- Opciones de los diálogos ---------- */
export const OCIO_OPTIONS = {
  ocioEntrada(world, p, { bid, free }) {
    const l = porteroOf(world, bid);
    if (!l || l.off || Math.hypot(l.x - p.x, l.y - p.y) > 140) return;
    const V = VENUE_TYPES[venueKind(bid)], m = mine(p);
    if (free && !(p.rep >= 10 || wearsColors(p))) return;
    if (!free) {
      if (p.money < V.entry) { say(p, l, "Sin pasta no hay fiesta. Lo siento, bueno, no lo siento."); return; }
      p.money -= V.entry;
      addFloat(world, p, -26, `-${V.entry} €`, "#ffb347");
      m.copa[bid] = nightKey(world);
    }
    m.in[bid] = nightKey(world);
    enterBuilding(world, p, bid);
    addFloat(world, p, -26, free ? "Pasa, pasa" : "Sello en la mano", "#ff4fa0");
  },
  ocioEntrar(world, p, { bid }) {
    const l = porteroOf(world, bid);
    if (!l || l.off || Math.hypot(l.x - p.x, l.y - p.y) > 140 || mine(p).in[bid] !== nightKey(world)) return;
    enterBuilding(world, p, bid);
  },

  ocioCarta(world, p, ctx) {
    const l = staffTarget(world, p, ctx);
    if (!l) return;
    const I = interiorOf(l), m = mine(p);
    const free = m.copa[I.bid] === nightKey(world) && !ctx.llevar;
    const keys = cartaOf(I).filter(k => !ctx.llevar || CONSUMIBLES[k].llevar).slice(0, 5);
    const opts = keys.map(k => {
      const C = CONSUMIBLES[k], price = priceOf(I, k);
      const name = ctx.llevar ? C.llevar : C.name;
      return opt(`${name} (${free && C.alc > 0 ? "gratis" : price + " €"})`, "ocioPedir", { targetId: l.id, item: k, llevar: !!ctx.llevar });
    });
    opts.push(opt("Nada, gracias"));
    openDialog(p, speakerOf(l), ctx.llevar ? `Para llevar tengo esto. (En la bolsa te caben ${bolsaFree(p)} cosas más; C para tomártelas.)` : "Esto es lo que hay:", opts, { targetId: l.id });
  },

  ocioPedir(world, p, ctx) {
    const l = staffTarget(world, p, ctx);
    if (!l) return;
    const I = interiorOf(l), C = CONSUMIBLES[ctx.item];
    if (!C || !cartaOf(I).includes(ctx.item)) return;
    const m = mine(p);
    const free = !ctx.llevar && C.alc > 0 && m.copa[I.bid] === nightKey(world);
    const price = free ? 0 : priceOf(I, ctx.item);
    if (p.money < price) { say(p, l, "Uy, no te llega. Aquí no se fía, que luego no vuelve nadie."); return; }
    if (ctx.llevar) {
      if (!C.llevar) return;
      if (bolsaFree(p) < C.size) { say(p, l, "No te cabe nada más en la bolsa. Tómate algo antes (tecla C)."); return; }
      p.money -= price;
      addBolsa(p, ctx.item, 1);
      addFloat(world, p, -26, `-${price} € · ${C.llevar}`, "#ffe9a0");
      say(p, l, `${pick(world, SERVE_LINES[I.kind] || SERVE_LINES.bar)} (${C.llevar} a la bolsa. Pulsa C cuando quieras tomártelo.)`);
      return;
    }
    // ¿le sirves a quien va ciego?
    const tr = alcTramo(p);
    if (tr && tr.min >= 85 && C.alc > 0 && random(world) < 0.5) {
      say(p, l, "Mira, majo, tú ya has bebido bastante. Te pongo un agua y me lo agradeces mañana.");
      return;
    }
    p.money -= price;
    if (free) delete m.copa[I.bid];
    const fx = applyConsumible(world, p, ctx.item);
    addFloat(world, p, -26, free ? "Copa de la entrada" : `-${price} €`, "#ffb347");
    if (efxOf(p).alc >= ALCOHOL.limite) { desmayo(world, p); return; }
    openDialog(p, speakerOf(l), `${pick(world, SERVE_LINES[I.kind] || SERVE_LINES.bar)} (${C.name}${price ? `, ${price} €` : ""}. ${fx})`,
      [opt("Otra cosa…", "ocioCarta", { targetId: l.id }), opt("Ya está")], { targetId: l.id });
  },

  ocioRonda(world, p, ctx) {
    const l = staffTarget(world, p, ctx);
    if (!l) return;
    const I = interiorOf(l), n = countHere(world, I.id), price = rondaPrice(I, n);
    if (n < 2) return;
    if (p.money < price) { say(p, l, "Para invitar a todo el mundo hay que tener, ¿eh? Y tú no tienes."); return; }
    p.money -= price;
    const m = mine(p), key = nightKey(world);
    const first = m.ronda[I.bid] !== key;
    m.ronda[I.bid] = key;
    if (first) p.rep += 1;
    efxOf(p).alc += 8;
    // la gente lo celebra
    for (const x of world.locals) if (x.area === I.id && !x.off && !STAFF_ALWAYS.has(x.role)) {
      x.say = { text: pick(world, ["¡Grande!", "¡Eso es un señor!", "¡Por ti!", "¡Salud!", "¡Este sí que sabe!"]), at: world.time + random(world) * 0.6, until: world.time + 3, mood: "happy" };
      if (!x.sit) x.act = { type: "cheer", until: world.time + 2 };
    }
    world.events.push({ type: "sound", name: "vasos", x: p.x, y: p.y, area: p.area });
    addFloat(world, p, -26, `-${price} €${first ? " · +1 rep" : ""}`, "#ffd34d");
    say(p, l, `¡Ronda para todos, invita ${p.name || "el de la barra"}! (${price} €.${first ? " Esto se recuerda en el barrio: +1 de reputación." : " Ya invitaste esta noche: hoy solo te llevas el cariño."})`);
  },

  ocioBailar(world, p, ctx) {
    const s = spotTarget(world, p, ctx);
    if (!s) return;
    const m = mine(p), key = nightKey(world);
    if (m.marchaKey !== key) { m.marchaKey = key; m.marcha = 0; m.repDance = false; }
    const pills = hasFx(p, "pastillas"), tr = alcTramo(p);
    p.act = { type: "dance", until: world.time + 6 };
    const e = efxOf(p);
    e.alc = Math.max(0, e.alc - 4);    // se suda
    if (tr && tr.min >= 85 && random(world) < 0.35) {
      p.act = { type: "down", until: world.time + 1.5 };
      p.hp = Math.max(10, (p.hp == null ? 100 : p.hp) - 10);
      addFloat(world, p, -26, "¡Piñazo!", "#ff6b6b");
      openDialog(p, NARRATOR, "Te vienes arriba, haces un giro... y acabas en el suelo. Medio local lo ha visto. El otro medio lo ha grabado.");
      return;
    }
    m.marcha += pills ? (EFECTOS.pastillas.dance || 2) : 1;
    let text = pick(world, ["Te dejas llevar por el ritmo.", "Bailas como si nadie mirara. Miran, pero da igual.", "La pista entera salta a la vez. Durante un momento, todo va bien."]);
    if (m.marcha >= 4 && !m.repDance) {
      m.repDance = true;
      p.rep += 1;
      addFloat(world, p, -40, "+1 rep", "#ffd34d");
      text += " Se te ha hecho un corro alrededor: mañana se hablará de tus pasos en el barrio (+1 de reputación).";
    }
    // en la pista se hacen amigos... y alguno te pide algo
    const near = world.locals.filter(x => x.area === s.area && !x.off && x.role === "bailon" && Math.hypot(x.x - p.x, x.y - p.y) < 90);
    if (near.length && random(world) < 0.4) {
      const x = pick(world, near);
      x.say = { text: pick(world, ["¡Así se baila!", "¡Tú sí que sabes!", "¡Uooo!", "¿Llevas algo? Lo digo por... nada, nada."]), at: world.time, until: world.time + 3, mood: "happy" };
    }
    if (pills) text += " (Con la pastilla, la música te parece eterna. Ya vendrá el bajón.)";
    addFloat(world, p, -26, "♪ ♫", "#ff4fa0");
    openDialog(p, NARRATOR, text);
  },

  ocioJuego(world, p, ctx) {
    const s = spotTarget(world, p, ctx);
    if (!s || (s.what !== "billar" && s.what !== "diana")) return;
    const bet = s.what === "diana" ? 3 : ctx.bet === 15 ? 15 : 5;
    const m = mine(p);
    if ((m.cd[s.id] || 0) > world.time) return;
    if (p.money < bet) { openDialog(p, NARRATOR, "«¿Y con qué pagas si pierdes? Anda, anda.»"); return; }
    m.cd[s.id] = world.time + 8;
    const e = efxOf(p);
    let ch = (s.what === "billar" ? 0.5 : 0.45) - e.alc / 220;
    if (hasFx(p, "maria")) ch -= 0.05;
    if (hasFx(p, "coca")) ch += 0.03;
    if (hasFx(p, "bajon")) ch -= 0.08;
    ch = Math.max(0.1, Math.min(0.7, ch));
    const win = random(world) < ch;
    p.money += win ? bet : -bet;
    addFloat(world, p, -26, win ? `+${bet} €` : `-${bet} €`, win ? "#ffd34d" : "#ff6b6b");
    const tr = alcTramo(p);
    const text = s.what === "billar"
      ? (win ? "Metes la negra con efecto y todo. El parroquiano paga refunfuñando." : tr && tr.min >= 55 ? "Le das a la bola blanca... y a la lámpara. Pierdes." : "Te deja sin tiro y remata. Pierdes.")
      : (win ? "¡Diana! El otro mira el dardo como si le hubiera traicionado." : tr && tr.min >= 55 ? "Uno de tus dardos acaba en la puerta del baño. Pierdes." : "Por un punto. Pierdes.");
    openDialog(p, NARRATOR, `${text} (${win ? "+" : "−"}${bet} €)`);
  },

  ocioGramola(world, p, ctx) {
    const s = spotTarget(world, p, ctx);
    if (!s || s.what !== "gramola") return;
    if (p.money < 1) { openDialog(p, NARRATOR, "No tienes ni un euro. La gramola te mira con pena."); return; }
    const m = mine(p);
    if ((m.cd[s.id] || 0) > world.time) return;
    m.cd[s.id] = world.time + 6;
    p.money -= 1;
    world.ocio.song[s.venue] = ((world.ocio.song[s.venue] || 0) + 1) % 4;
    addFloat(world, p, -26, "♪ Suena tu canción", "#ff9f2a");
    openDialog(p, NARRATOR, pick(world, ["Eliges una a ciegas. Alguien de la barra grita «¡TEMAZO!».", "Pones una de las de antes. Medio pub canta el estribillo.", "La gramola se lo piensa... y suena. Un clásico."]));
  },

  ocioPiano(world, p, ctx) {
    const s = spotTarget(world, p, ctx);
    if (!s || s.what !== "piano") return;
    const m = mine(p);
    if ((m.cd[s.id] || 0) > world.time) return;
    m.cd[s.id] = world.time + 20;
    const tr = alcTramo(p);
    const good = !tr || tr.min < 55 ? random(world) < 0.5 : random(world) < 0.15;
    world.events.push({ type: "sound", name: good ? "piano" : "pianoMal", x: s.x, y: s.y, area: s.area });
    if (good && random(world) < 0.6) {
      const tip = 2 + Math.floor(random(world) * 6);
      p.money += tip;
      addFloat(world, p, -26, `+${tip} € de propina`, "#ffd34d");
      openDialog(p, NARRATOR, `Te sale algo parecido a un bolero. Una pareja te deja ${tip} € en la copa. Quién lo diría.`);
    } else openDialog(p, NARRATOR, good ? "Tocas «Para Elisa» con tres dedos. Nadie aplaude, pero nadie se va." : "Aporreas las teclas. El coctelero te mira y tú dejas de tocar. Solo.");
  },
};

/* ---------- Cada fotograma ---------- */
export function tickOcio(world, dt) {
  ensureOcio(world);
  const open = {};
  for (const bid of VENUE_BIDS) open[bid] = venueIsOpen(world, bid);
  for (const l of world.locals) {
    // portero: en su puerta mientras está abierto
    if (l.role === "portero" && l.venue != null) { const off = !open[l.venue]; if (l.off !== off && !(l.act && l.act.type === "fight")) l.off = off; continue; }
    const bid = bidOf(l.area || STREET);
    if (bid < 0 || !(bid in open)) continue;
    // cerrado: no hay nadie (salvo una pelea a medias)
    const off = !open[bid];
    if (l.off !== off && !(l.act && (l.act.type === "fight" || l.act.type === "down"))) l.off = off;
    // la gente de la pista baila
    if (!l.off && l.role === "bailon" && !l.sit && (!l.act || (l.act.type === "dance" && l.act.until - world.time < 1.5))) {
      l.act = { type: "dance", until: world.time + rand(world, 4, 8) };
    }
    if (!l.off && l.role === "dj" && (!l.act || (l.act.type === "dance" && l.act.until - world.time < 1.5))) {
      l.act = { type: "dance", until: world.time + 6, dj: true };
    }
  }
  // A la hora de cerrar, a la calle
  for (const p of Object.values(world.players)) {
    if (p.status !== "playing") continue;
    const bid = bidOf(p.area || STREET);
    if (bid < 0 || !(bid in open) || open[bid]) continue;
    if (p.dialog && p.dialog.fx === "fundido") continue;
    leaveBuilding(world, p);
    const b = BUILDINGS[bid];
    p.notices.push({ speaker: { name: b.name, color: b.venue.neon },
      text: b.kind === "disco" ? "Se encienden las luces de golpe y todo el mundo parece un fantasma. «¡Venga, que cerramos! ¡A la calle!»"
        : "«¡Última ronda... y era la de hace media hora! Venga, que cerramos.» Te acompañan amablemente a la puerta." });
  }
}
