/* =====================================================================
   CURROS DE LA CALLE: aparcacoches, músico, parabrisas, pedir, trile,
   timba, peleas, carreras, chatarra y repartos (datos en data/gigs.js).
   Los sitios son hustleSpots con type "gig" (los crea sim/world.js).
   Estado (serializable):
     p.gig      = { spotId, t, earned, n }       curro "de estar" en marcha
     p.delivery = { bid, name, left, pay, from } reparto pendiente
     p.gigStats = { fightWins, raceWins }        experiencia
     p.gigBan   = { spotId: segundos }           te han echado de esa timba
     spot.cd    = segundos hasta que vuelva a haber chatarra
   ===================================================================== */
import { canRace } from "./transporte.js";
import { CARRERA } from "../data/transporte.js";
import { T } from "../config.js";
import { dist } from "../util.js";
import { ITEMS } from "../data/economy.js";
import { GIG_TYPES, GIG_SPOTS } from "../data/gigs.js";
import { BUILDINGS } from "../data/map.js";
import { DOORS, doorFront } from "../data/interiorgen.js";
import { NARRATOR } from "../data/characters.js";
import { entityById, addFloat } from "./world.js";
import { addHeat, playerZone, nightNow, invTotal, invCap } from "./player.js";
import { crimeCheck, caught, policeSees, theftChance, riskLabel } from "./police.js";
import { zoneAt } from "./map.js";
import { openDialog, say, opt } from "./dialog.js";
import { sameArea } from "./areas.js";
import { random, rand, randInt, pick } from "./random.js";
import { addLoot } from "./street.js";
import { gainGangRep } from "./gangs.js";

export const GIG_RANGE = 70;      // distancia máxima al sitio mientras haces un curro "de estar"

const typeOf = s => GIG_TYPES[s.gig];
const defOf = s => GIG_SPOTS.find(d => d.id === s.id);
const speakerOf = s => ({ name: typeOf(s).name, color: "#e0b070" });
const stats = p => (p.gigStats ||= { fightWins: 0, raceWins: 0 });
const chanceText = ch => `${Math.round(ch * 100)} %`;

// Cada curro con ganancias suma con la banda del barrio
function gangRep(world, p, s, n = 1) {
  const d = defOf(s);
  if (d) gainGangRep(world, p, d.district, n);
}

/* ---------- Diálogo al usar el sitio ---------- */
export function talkGig(world, p, s) {
  const G = typeOf(s), sp = speakerOf(s);
  if (G.nightOnly && !nightNow(world)) { openDialog(p, sp, `${G.intro.split(".")[0]}... pero eso es de noche. Ahora aquí no hay nadie. Vuelve a partir de las diez.`); return; }
  const ban = (p.gigBan || {})[s.id] || 0;
  if (ban > 0) { openDialog(p, sp, `"Tú aquí no vuelves a entrar, tramposo." (Te dejan volver en ${Math.ceil(ban)} s.)`); return; }

  switch (G.mode) {
    case "stand": {
      if (p.gig && p.gig.spotId === s.id) {
        openDialog(p, sp, `Llevas ${p.gig.earned} € aquí. Quédate cerca para seguir ganando.`, [opt("Dejarlo por hoy", "gigStop"), opt("Seguir")], { spotId: s.id });
        return;
      }
      openDialog(p, sp, G.intro + (G.illegal ? " (Ojo: si la patrulla te ve, te multan.)" : ""),
        [opt(G.verb, "gigStart"), opt("Nada")], { spotId: s.id });
      return;
    }
    case "timba": {
      const opts = G.bets.filter(b => p.money >= b).map(b => opt(`Apostar ${b} €`, "gigBet", { bet: b, cheat: false }));
      if (p.rep >= G.cheat.rep && p.money >= G.bets[0]) opts.push(opt(`Dados cargados (${G.bets[0]} €)`, "gigBet", { bet: G.bets[0], cheat: true }));
      if (!opts.length) { openDialog(p, sp, `${G.intro} Aquí sin un mínimo de ${G.bets[0]} € no se sienta nadie.`); return; }
      openDialog(p, sp, `${G.intro} Si sacas más que la banca, doblas.`, [...opts, opt("Nada")], { spotId: s.id });
      return;
    }
    case "fight": {
      const ch = fightChance(p, G);
      const opts = [];
      if (p.money >= G.entry) opts.push(opt(`Pelear (entrada ${G.entry} €, ganas ${chanceText(ch)})`, "gigFight"));
      if (p.money >= G.bet) opts.push(opt(`Apostar ${G.bet} € por uno`, "gigFightBet"));
      if (!opts.length) { openDialog(p, sp, `${G.intro} Sin ${G.bet} € ni mires.`); return; }
      openDialog(p, sp, `${G.intro} Llevas ${stats(p).fightWins} peleas ganadas.`, [...opts, opt("Nada")], { spotId: s.id });
      return;
    }
    case "race": {
      const ch = raceChance(p, G);
      const opts = [];
      if (canRace(p) && p.money >= CARRERA.entry) opts.push(opt(`Correr con tu ciclomotor por las calles (entrada ${CARRERA.entry} €)`, "carreraStart"));   // sim/transporte.js
      if (p.money >= G.entry) opts.push(opt(`Correr (entrada ${G.entry} €, ganas ${chanceText(ch)})`, "gigRace"));
      if (p.money >= G.bet) opts.push(opt(`Apostar ${G.bet} € por una moto`, "gigRaceBet"));
      if (!opts.length) { openDialog(p, sp, `${G.intro} Sin pasta para la entrada, a mirar desde la acera.`); return; }
      openDialog(p, sp, `${G.intro} Llevas ${stats(p).raceWins} carreras ganadas.`, [...opts, opt("Nada")], { spotId: s.id });
      return;
    }
    case "scrap": {
      const opts = [];
      if ((s.cd || 0) <= 0) opts.push(opt("Recoger chatarra", "gigScrap"));
      if (nightNow(world) && (s.copperCd || 0) <= 0) opts.push(opt(`Arrancar cable de cobre (${riskLabel(theftChance(world, p, G.copper.base, null))})`, "gigCopper"));
      const text = (s.cd || 0) > 0 ? "Alguien ha pasado antes que tú: solo quedan cuatro hierros oxidados." : G.intro;
      if (!opts.length) { openDialog(p, sp, text); return; }
      openDialog(p, sp, `${text}${nightNow(world) ? " De noche, el cable de la farola de al lado está a tiro." : ""}`, [...opts, opt("Nada")], { spotId: s.id });
      return;
    }
    case "deliver": {
      if (p.delivery) {
        openDialog(p, sp, `Primero entrega lo que llevas en ${p.delivery.name}. Te quedan ${Math.ceil(p.delivery.left)} s.`,
          [opt("Abandonar el reparto", "gigDropDelivery"), opt("Vale")], { spotId: s.id });
        return;
      }
      openDialog(p, sp, G.intro, [opt("Coger un reparto", "gigDeliver"), opt("Nada")], { spotId: s.id });
      return;
    }
  }
}

const fightChance = (p, G) => Math.min(G.max, G.base + stats(p).fightWins * G.perWin + p.rep * 0.005);
const raceChance = (p, G) => Math.min(G.max, G.base + stats(p).raceWins * G.perWin);

// Busca una puerta de destino para un reparto: un portal o local a cierta distancia
function deliveryTarget(world, s) {
  const near = BUILDINGS.map((b, i) => ({ b, i, d: dist(DOORS[i], s) }))
    .filter(x => x.d > 6 * T && x.d < 26 * T && x.b.kind !== "esglesia" && x.b.kind !== "mercat");
  return near.length ? pick(world, near) : null;
}
const doorStreet = b => { const [i, j] = doorFront(b); return zoneAt((i + 0.5) * T, (j + 0.5) * T).name; };

function spotFor(world, p, spotId, mode) {
  const s = entityById(world, spotId);
  if (!s || s.type !== "gig" || !sameArea(s, p) || typeOf(s).mode !== mode) return null;
  if (typeOf(s).nightOnly && !nightNow(world)) return null;
  if (((p.gigBan || {})[s.id] || 0) > 0) return null;
  return s;
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
export const GIG_OPTIONS = {
  gigStart(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "stand");
    if (!s || p.gig) return;
    if (p.manta) { say(p, speakerOf(s), "Primero recoge la manta."); return; }
    if (typeOf(s).illegal && !crimeCheck(world, p)) return;
    p.gig = { spotId: s.id, t: rand(world, ...typeOf(s).every), earned: 0, n: 0 };
    addFloat(world, p, -26, typeOf(s).verb, "#e0b070");
  },

  gigStop(world, p) { endGig(world, p, "Lo dejas por hoy."); },

  gigBet(world, p, { spotId, bet, cheat }) {
    const s = spotFor(world, p, spotId, "timba"), G = s && typeOf(s);
    if (!s || !G.bets.includes(bet) || p.money < bet || (cheat && (p.rep < G.cheat.rep || bet !== G.bets[0]))) return;
    const sp = speakerOf(s);
    if (cheat && random(world) < G.cheat.caught) {
      p.money -= bet; p.rep = Math.max(0, p.rep - 2);
      (p.gigBan ||= {})[s.id] = 240;
      addFloat(world, p, -26, `−${bet} € · −2 reputación`, "#ff6b6b");
      openDialog(p, sp, "Uno de los jugadores coge tus dados y los tira contra la mesa: \"¡Cargados!\". Te quitan la apuesta y te echan a empujones.");
      return;
    }
    const me = randInt(world, 2, 12), bank = randInt(world, 2, 12);
    const win = random(world) < (cheat ? G.cheat.win : G.win);
    if (win) {
      p.money += bet; addFloat(world, p, -26, `+${bet} €`, "#ffd34d"); gangRep(world, p, s);
      openDialog(p, sp, `Sacas ${Math.max(me, bank)} contra ${Math.min(me, bank)}. ¡Doblas! ${pick(world, ["Los otros se miran con mala cara.", "\"Otra, otra\", dice el de la gorra.", "La banca escupe al suelo."])}`,
        [opt("Otra ronda", "gigAgain"), opt("Plantarse")], { spotId: s.id });
    } else {
      p.money -= bet; addFloat(world, p, -26, `−${bet} €`, "#ff6b6b");
      openDialog(p, sp, `Sacas ${Math.min(me, bank)} contra ${Math.max(me, bank)}. La banca se lo lleva.`,
        [opt("Otra ronda", "gigAgain"), opt("Plantarse")], { spotId: s.id });
    }
  },

  // Volver a abrir el diálogo del sitio (otra ronda, otra pelea...)
  gigAgain(world, p, { spotId }) {
    const s = entityById(world, spotId);
    if (s && s.type === "gig" && sameArea(s, p)) talkGig(world, p, s);
  },

  gigFight(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "fight"), G = s && typeOf(s);
    if (!s || p.money < G.entry) return;
    p.money -= G.entry;
    const sp = speakerOf(s);
    if (random(world) < fightChance(p, G)) {
      const prize = randInt(world, G.prize[0], G.prize[1]);
      p.money += prize; stats(p).fightWins++; p.rep += 1;
      addFloat(world, p, -26, `+${prize} €`, "#ffd34d"); addFloat(world, p, -44, "+1 reputación", "#c3a9ff");
      gangRep(world, p, s, 2);
      openDialog(p, sp, `${pick(world, ["Un gancho al hígado y se acabó.", "Aguantas tres asaltos y lo tumbas en el cuarto.", "Le esquivas dos y le metes uno limpio."])} El corro grita tu nombre. Te llevas ${prize} €.`,
        [opt("Otra pelea", "gigAgain"), opt("Irte")], { spotId: s.id });
    } else {
      p.heat = Math.min(100, p.heat + 10);
      addFloat(world, p, -26, `−${G.entry} €`, "#ff6b6b");
      openDialog(p, sp, `${pick(world, ["Te tumba al segundo golpe.", "Te pilla con la guardia baja y ves las estrellas.", "Aguantas lo que puedes, pero te tiran al suelo."])} Pierdes la entrada y te vas con la cara hinchada.`);
    }
  },

  gigFightBet(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "fight"), G = s && typeOf(s);
    if (!s || p.money < G.bet) return;
    betOn(world, p, s, G, ["el calvo", "el del tatuaje", "el de Nazaret", "el de la camiseta del Llevant"]);
  },

  gigRace(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "race"), G = s && typeOf(s);
    if (!s || p.money < G.entry) return;
    if (!crimeCheck(world, p)) return;
    p.money -= G.entry;
    const sp = speakerOf(s);
    if (random(world) < G.crash) {
      p.heat = Math.min(100, p.heat + 40);
      addFloat(world, p, -26, "¡Piñazo!", "#ff6b6b");
      openDialog(p, sp, "En la rotonda se te va la moto y acabas contra un contenedor. Los vecinos se asoman y alguien ya está llamando a la Local (+calor).");
      return;
    }
    if (random(world) < raceChance(p, G)) {
      const prize = randInt(world, G.prize[0], G.prize[1]);
      p.money += prize; stats(p).raceWins++; p.rep += 1; addHeat(p, 0.5);
      addFloat(world, p, -26, `+${prize} €`, "#ffd34d");
      gangRep(world, p, s, 2);
      openDialog(p, sp, `Rueda con rueda hasta el último semáforo y les sacas medio cuerpo. ¡${prize} € para ti!`,
        [opt("Otra carrera", "gigAgain"), opt("Irte")], { spotId: s.id });
    } else {
      addFloat(world, p, -26, `−${G.entry} €`, "#ff6b6b");
      openDialog(p, sp, `${pick(world, ["Te pasan en la última recta.", "Se te cala en la salida.", "Llegas tercero, comiéndote el humo."])} Pierdes la entrada.`);
    }
  },

  gigRaceBet(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "race"), G = s && typeOf(s);
    if (!s || p.money < G.bet) return;
    betOn(world, p, s, G, ["la Vespino roja", "la Derbi trucada", "la Yamaha del Kevin", "la scooter sin matrícula"]);
  },

  gigScrap(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "scrap"), G = s && typeOf(s);
    if (!s || (s.cd || 0) > 0) return;
    if (invTotal(p) + ITEMS.chatarra.size > invCap(p)) { addFloat(world, p, -24, "Mochila llena", "#ddd"); return; }
    const got = addLoot(p, "chatarra", randInt(world, G.qty[0], G.qty[1]));
    s.cd = rand(world, G.cd[0], G.cd[1]);
    addFloat(world, p, -26, got, "#b0a090");
  },

  gigCopper(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "scrap"), G = s && typeOf(s);
    if (!s || !nightNow(world) || (s.copperCd || 0) > 0) return;
    if (invTotal(p) + ITEMS.cobre.size > invCap(p)) { addFloat(world, p, -24, "Mochila llena", "#ddd"); return; }
    if (!crimeCheck(world, p)) return;
    s.copperCd = rand(world, 200, 300);
    if (random(world) < theftChance(world, p, G.copper.base, null)) {
      addFloat(world, p, -26, addLoot(p, "cobre", randInt(world, G.copper.qty[0], G.copper.qty[1])), "#d9844a");
      addHeat(p, 1);
    } else {
      p.heat = Math.min(100, p.heat + 30);
      openDialog(p, NARRATOR, "Saltan chispas, la farola se apaga y medio bloque se queda a oscuras. Se oyen persianas subiendo. Mejor sal de aquí (+calor).");
    }
  },

  gigDeliver(world, p, { spotId }) {
    const s = spotFor(world, p, spotId, "deliver"), G = s && typeOf(s);
    if (!s || p.delivery) return;
    const t = deliveryTarget(world, s);
    if (!t) return;
    const tiles = t.d / T;
    const pay = Math.round(randInt(world, G.pay[0], G.pay[1]) + tiles * G.perTile);
    const left = Math.round(G.time[0] + tiles * G.time[1]);
    const name = `${t.b.name || "un portal"} (${doorStreet(t.b)})`;
    p.delivery = { bid: t.i, name, left, pay, from: s.id };
    openDialog(p, speakerOf(s), `Lleva esta bolsa a ${name}. Tienes ${left} s y te pago ${pay} €, más lo que te den de propina. ¡Que no se enfríe!`);
  },

  gigDropDelivery(world, p) {
    if (!p.delivery) return;
    p.delivery = null; p.rep = Math.max(0, p.rep - 1);
    addFloat(world, p, -26, "Reparto abandonado (−1 reputación)", "#ff8a6b");
  },
};

// Apostar por alguien (peleas o carreras): 50 % de doblar
function betOn(world, p, s, G, names) {
  if (!s || p.money < G.bet) return;
  const who = pick(world, names);
  if (random(world) < 0.5) {
    p.money += G.bet; addFloat(world, p, -26, `+${G.bet} €`, "#ffd34d"); gangRep(world, p, s);
    openDialog(p, speakerOf(s), `Apuestas por ${who}... ¡y gana! Cobras ${G.bet * 2} €.`, [opt("Otra apuesta", "gigAgain"), opt("Irte")], { spotId: s.id });
  } else {
    p.money -= G.bet; addFloat(world, p, -26, `−${G.bet} €`, "#ff6b6b");
    openDialog(p, speakerOf(s), `Apuestas por ${who}... y pierde. Adiós a tus ${G.bet} €.`, [opt("Otra apuesta", "gigAgain"), opt("Irte")], { spotId: s.id });
  }
}

/* ---------- Repartos: se entregan al usar la puerta de destino ---------- */
// Devuelve true si el uso de la puerta era una entrega (y no hay que entrar)
export function tryDeliver(world, p, door) {
  const d = p.delivery;
  if (!d || door.kind !== "door" || door.bid !== d.bid) return false;
  const G = GIG_TYPES.reparto;
  const tip = randInt(world, G.tip[0], G.tip[1]);
  p.money += d.pay + tip;
  addFloat(world, p, -26, `+${d.pay + tip} €${tip ? ` (propina ${tip})` : ""}`, "#ffd34d");
  const from = entityById(world, d.from);
  if (from) gangRep(world, p, from);
  p.delivery = null;
  openDialog(p, { name: "Cliente", color: "#e0b070" }, tip ? "¡Qué rápido! Toma, para ti." : "Ya era hora. Estaba medio frío.");
  return true;
}

/* ---------- Curros "de estar" y tiempos ---------- */
function endGig(world, p, text) {
  if (!p.gig) return;
  const { earned, spotId } = p.gig;
  p.gig = null;
  const s = entityById(world, spotId);
  if (earned > 0 && s) gangRep(world, p, s);
  addFloat(world, p, -26, earned ? `${text} Total: +${earned} €` : text, "#e0b070");
}

function tickStand(world, p, dt) {
  const g = p.gig, s = entityById(world, g.spotId);
  if (!s || !sameArea(s, p) || dist(s, p) > GIG_RANGE) { endGig(world, p, "Te alejas y lo dejas."); return; }
  const G = typeOf(s);
  if (G.illegal && policeSees(world, p)) { p.gig = null; caught(world, p, false); return; }
  g.t -= dt;
  if (g.t > 0) return;
  g.t = rand(world, G.every[0], G.every[1]);
  if (random(world) < G.bad) {
    addFloat(world, p, -26, G.badText, "#ff8a6b");
    if (G.illegal) { p.rep = Math.max(0, p.rep - 1); p.heat = Math.min(100, p.heat + 20); endGig(world, p, "Recoges los cubiletes a toda prisa."); }
    return;
  }
  let pay = randInt(world, G.pay[0], G.pay[1]);
  if (G.visBonus) { const v = playerZone(p).vis; pay += v === "alta" ? 2 : v === "media" ? 1 : 0; }
  if (G.mode === "stand" && !G.illegal && nightNow(world)) pay = Math.max(1, Math.round(pay * 0.7));   // de noche pasa menos gente
  p.money += pay; g.earned += pay; g.n++;
  if (G.illegal) addHeat(p, 0.4);
  addFloat(world, p, -26, `+${pay} €`, "#ffd34d");
}

// Crea los sitios de los curros (también en partidas guardadas de antes de que existieran)
export function ensureGigSpots(world) {
  if (world.hustleSpots.some(s => s.type === "gig")) return;
  for (const d of GIG_SPOTS) world.hustleSpots.push({ id: d.id, kind: "hspot", type: "gig", gig: d.type, name: d.name,
    area: "street", x: (d.tx + 0.5) * T, y: (d.ty + 0.5) * T, cd: 0, copperCd: 0 });
}

export function tickGigs(world, dt) {
  ensureGigSpots(world);
  for (const s of world.hustleSpots) if (s.type === "gig") {
    if (s.cd > 0) s.cd -= dt;
    if (s.copperCd > 0) s.copperCd -= dt;
  }
  for (const p of Object.values(world.players)) {
    if (p.status !== "playing") continue;
    if (p.gigBan) for (const id in p.gigBan) { p.gigBan[id] -= dt; if (p.gigBan[id] <= 0) delete p.gigBan[id]; }
    if (p.gig && !p.dialog) tickStand(world, p, dt);
    if (p.delivery) {
      p.delivery.left -= dt;
      if (p.delivery.left <= 0) {
        p.delivery = null; p.rep = Math.max(0, p.rep - 1);
        p.notices.push({ speaker: { name: "Repartos", color: "#e0b070" }, text: "El cliente ha cancelado el pedido: ha tardado demasiado. (−1 reputación)" });
      }
    }
  }
}
