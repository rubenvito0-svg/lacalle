/* =====================================================================
   BUSCARSE LA VIDA: venta ambulante y mangar en tiendas
   - Venta ambulante: ofrecer género a la gente parada (bancos, terrazas,
     bares, paradas...) y a los peatones. Pagan menos que un cliente fijo
     y alguno puede llamar a la Local.
   - Mangar: en estancos, súpers, bazares, locutorios... distraes al de la
     caja y te llevas algo. Cada local tarda un rato en "olvidarte"
     (world.shopCd["b<edificio>"]).
   Qué quiere cada rol y qué hay en cada tienda: data/economy.js
   (STREET_DEMAND, WALKER_DEMAND, SHOPLIFT).
   ===================================================================== */
import { ITEMS, STREET_DEMAND, WALKER_DEMAND, STREET_SALE_CD, SHOPLIFT, COLGADO_GOODS, COLGADO_RESTOCK, LOOKOUT, MANTA } from "../data/economy.js";
import { NARRATOR } from "../data/characters.js";
import { INV_CAP } from "../config.js";
import { dist } from "../util.js";
import { invTotal } from "./player.js";
import { VIS } from "../data/map.js";
import { ROLES } from "../data/names.js";
import { entityById, addFloat } from "./world.js";
import { addHeat, checkGoal, sellPrice, playerZone, nightNow } from "./player.js";
import { cutSold } from "./deals.js";
import { talkGig } from "./gigs.js";
import { policeSees } from "./police.js";
import { crimeCheck, caught, theftChance, riskLabel } from "./police.js";
import { startChase } from "./persecucion.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { random, rand, randInt, pick } from "./random.js";
import { interiorOf, sameArea } from "./areas.js";
import { attemptTheft, addLoot } from "./street.js";

/* ---------- Venta ambulante ---------- */
const demandOf = e => e.kind === "walker" ? WALKER_DEMAND : STREET_DEMAND[e.role] || null;

// Lo que llevas que esta persona podría querer
export function streetWanted(e, p) {
  const d = demandOf(e);
  if (!d || (e.saleCd || 0) > 0) return [];
  return Object.keys(d.wants).filter(k => p.inv[k] > 0);
}
const streetUnit = (world, e, k) => Math.max(1, Math.round(sellPrice(world, k, demandOf(e).wants[k])));

// Opciones "Ofrecer X (precio)" para un diálogo (como mucho "max")
export function offerOptions(world, p, e, max = 3) {
  return streetWanted(e, p).slice(0, max).map(k =>
    opt(`Ofrecer ${ITEMS[k].name.toLowerCase()} (${streetUnit(world, e, k)} €)`, "offerGoods", { targetId: e.id, item: k }));
}

const colgadoUnit = (world, l) => Math.max(1, Math.round(sellPrice(world, l.goods, COLGADO_GOODS[l.goods])));

/* ---------- Mangar en tiendas ---------- */
const shopOf = l => {
  if (l.kind !== "local" || l.role !== "dependiente") return null;
  const I = interiorOf(l);
  return I && SHOPLIFT[I.kind] ? { I, def: SHOPLIFT[I.kind] } : null;
};

// Al hablar con alguien de la gente "parada" (calle o interiores)
export function talkLocal(world, p, l) {
  const lines = (ROLES[l.role] || ROLES.vecino).lines;
  const line = lines[l.lineIdx % lines.length];
  l.lineIdx++;

  const shop = shopOf(l);
  if (shop) {
    const cd = world.shopCd[shop.I.id] || 0;
    if (cd > 0) { say(p, l, `${line} (Te tiene vigilado desde lo de antes: no te quita ojo.)`); return; }
    const ch = theftChance(world, p, shop.def.base, l);
    openDialog(p, speakerOf(l), `${line} Ves ${shop.def.what}.`,
      [opt(`Distraerle y mangar (${riskLabel(ch)})`, "shoplift", { targetId: l.id }), opt("Charlar…", "charla", { targetId: l.id }), opt("Nada")],
      { targetId: l.id });
    return;
  }

  const offers = offerOptions(world, p, l);
  // Un colgado te vende lo que se ha "encontrado"
  if (l.role === "colgado" && l.goods) {
    const unit = colgadoUnit(world, l);
    offers.unshift(opt(`Comprarle ${ITEMS[l.goods].unit} (${unit} €)`, "buyFromLocal", { targetId: l.id, unit }));
  }
  if (offers.length) {
    openDialog(p, speakerOf(l), `${line} (Te mira de reojo: igual le interesa algo.)`, [...offers, opt("Charlar…", "charla", { targetId: l.id }), opt("Nada")], { targetId: l.id });
    return;
  }
  // Charlar con la gente (sim/charla.js)
  openDialog(p, speakerOf(l), line, [opt("Charlar…", "charla", { targetId: l.id }), opt("Nada")], { targetId: l.id });
}

export const HUSTLE_OPTIONS = {
  offerGoods(world, p, { targetId, item }) {
    const e = entityById(world, targetId);
    if (!e || (e.kind !== "local" && e.kind !== "walker") || !sameArea(e, p)) return;
    if (!streetWanted(e, p).includes(item)) return;
    const d = demandOf(e), it = ITEMS[item];
    if (!crimeCheck(world, p, "venta de género en plena calle")) return;
    e.saleCd = rand(world, STREET_SALE_CD[0], STREET_SALE_CD[1]);
    if (random(world) >= d.accept) {
      if (random(world) < d.snitch) {
        p.heat = Math.min(100, p.heat + 30);
        addFloat(world, p, -26, "Llama a la Local", "#ff6b6b");
        say(p, e, "¿Pero tú qué te has creído? Ahora mismo llamo a la policía.");
      } else {
        addFloat(world, p, -26, "No le interesa", "#ddd");
        say(p, e, pick(world, ["Uy, no, no, gracias.", "Paso, tío.", "¿Eso de dónde ha salido? Mejor no.", "Ahora no llevo suelto."]));
      }
      return;
    }
    // Hasta en la calle puede haber un secreta (menos que con un cliente de los de siempre)
    if (random(world) < VIS[playerZone(p).vis].undercover * 0.7 * (it.kind === "droga" ? 1.3 : 1)) { caught(world, p, true); return; }
    const unit = streetUnit(world, e, item);
    if (cutSold(world, p, item)) { p.money += unit; p.inv[item]--; addFloat(world, p, -26, `+${unit} €`, "#ffd34d");
      say(p, e, "Oye... esto está cortado con harina. Que no te vuelva a ver."); return; }
    p.money += unit; p.inv[item]--;
    addHeat(p, it.heat * 0.8);
    addFloat(world, p, -26, `+${unit} €`, "#ffd34d");
    checkGoal(p);
    say(p, e, pick(world, ["Venga, va. Pero rapidito.", "Trato. Y tú no me has visto.", "Me lo quedo. Lárgate antes de que me arrepienta."]));
  },

  buyFromLocal(world, p, { targetId, unit }) {
    const l = entityById(world, targetId);
    if (!l || l.role !== "colgado" || !l.goods || !sameArea(l, p) || unit !== colgadoUnit(world, l)) return;
    const it = ITEMS[l.goods];
    if (p.money < unit) { say(p, l, "¿Sin pasta? Pues nada, tío, se lo vendo a otro."); return; }
    if (invTotal(p) + it.size > INV_CAP) { say(p, l, "Si no te cabe, no te cabe. Vacía esa mochila."); return; }
    if (!crimeCheck(world, p, "comprar género robado")) return;
    p.money -= unit; p.inv[l.goods]++;
    addHeat(p, 0.3);
    addFloat(world, p, -26, `+1 ${it.name.toLowerCase()}`, it.color);
    l.goods = null; l.goodsCd = rand(world, COLGADO_RESTOCK[0], COLGADO_RESTOCK[1]);
    say(p, l, "Trato hecho. Ni idea de quién era, ¿eh? Me lo he encontrado.");
  },

  setupManta(world, p, { spotId }) {
    const s = entityById(world, spotId);
    if (!s || s.type !== "manta" || p.manta || !sameArea(s, p) || !mantaGoods(p).length) return;
    if (!crimeCheck(world, p, "venta ambulante ilegal")) return;
    p.manta = { spotId, t: rand(world, MANTA.every[0], MANTA.every[1]), sold: 0, cash: 0 };
    addFloat(world, p, -26, "Manta montada", "#c9b48a");
  },

  packManta(world, p) { endManta(world, p, "Recoges la manta."); },

  burgle(world, p, { spotId, base }) {
    const s = entityById(world, spotId);
    if (!s || s.type !== "flat" || !sameArea(s, p) || (world.shopCd[s.area] || 0) > 0) return;
    if (base !== (nightNow(world) ? 0.4 : 0.55)) return;
    attemptTheft(world, p, {
      base, victim: null,
      loot: () => {
        const [k, a, b] = pick(world, FLAT_LOOT);
        if (k !== "cash") return addLoot(p, k, randInt(world, a, b));
        const c = randInt(world, a, b); p.money += c; checkGoal(p); return `Un sobre con ${c} €`;
      },
      crime: "robo en vivienda",
      failText: "Salta un vecino al rellano en pijama: \"¡Al ladrón! ¡Que llamo a la policía!\". Se encienden las luces de toda la escalera.",
      onDone: () => { world.shopCd[s.area] = rand(world, 120, 180); },
    });
  },

  shoplift(world, p, { targetId }) {
    const l = entityById(world, targetId);
    const shop = l && shopOf(l);
    if (!shop || !sameArea(l, p) || (world.shopCd[shop.I.id] || 0) > 0) return;
    const [kind, a, b] = pick(world, shop.def.loot);
    attemptTheft(world, p, {
      base: shop.def.base, victim: l,
      loot: () => addLoot(p, kind, randInt(world, a, b)),
      crime: "hurto en un comercio",
      failText: `${l.name} te pilla con la mano en la masa: "¡Eh! ¡Suelta eso o llamo a la policía!". Los clientes se te quedan mirando.`,
      onDone: () => { world.shopCd[shop.I.id] = rand(world, shop.def.cd[0], shop.def.cd[1]); },
    });
  },
};

/* ---------- La manta y los pisos ---------- */
const mantaGoods = p => Object.keys(MANTA.wants).filter(k => p.inv[k] > 0);
const FLAT_LOOT = [["joyas", 1, 2], ["portatil", 1, 1], ["movil", 1, 2], ["cash", 20, 70]];

export function talkHustleSpot(world, p, s) {
  if (s.type === "gig") return talkGig(world, p, s);     // curros de la calle (sim/gigs.js)
  const speaker = { name: s.name, color: "#c9b48a" };
  if (s.type === "manta") {
    if (p.manta) { openDialog(p, speaker, "Ya tienes la manta puesta. Quédate cerca y la gente irá comprando.", [opt("Recoger la manta", "packManta"), opt("Seguir")], { spotId: s.id }); return; }
    const have = mantaGoods(p);
    if (!have.length) { openDialog(p, speaker, `Buen sitio para poner la manta, pasa mucha gente. Aquí se vende ${Object.keys(MANTA.wants).map(k => ITEMS[k].name.toLowerCase()).join(", ")}. No llevas nada de eso.`); return; }
    openDialog(p, speaker, "Buen sitio para poner la manta: pasa mucha gente. Si te quedas cerca irán comprando solos. Si asoma la patrulla, sal corriendo.",
      [opt("Montar la manta", "setupManta"), opt("Nada")], { spotId: s.id });
    return;
  }
  // Puerta de un piso
  const cd = world.shopCd[s.area] || 0;
  if (cd > 0) { openDialog(p, speaker, "Han puesto una cadena nueva y se oye la tele dentro. Mejor otro día."); return; }
  const base = nightNow(world) ? 0.4 : 0.55;           // de día la gente está trabajando
  const ch = theftChance(world, p, base, null);
  openDialog(p, speaker, `Una puerta vieja con la cerradura de toda la vida. ${nightNow(world) ? "Es de noche: seguramente haya alguien durmiendo." : "A estas horas no parece que haya nadie."}`,
    [opt(`Reventar la puerta (${riskLabel(ch)})`, "burgle", { spotId: s.id, base }), opt("Nada")], { spotId: s.id });
}

// Avance en el tiempo: enfriamientos de tiendas y de la gente a la que ya le ofreciste
function endManta(world, p, text) {
  if (!p.manta) return;
  const { sold, cash } = p.manta;
  p.manta = null;
  addFloat(world, p, -26, sold ? `${text} ${sold} vendidos, +${cash} €` : text, "#c9b48a");
}

// Mientras tienes la manta puesta y estás cerca, pasa gente y compra
function tickManta(world, p, dt) {
  const m = p.manta;
  const s = entityById(world, m.spotId);
  if (!s || !sameArea(s, p) || dist(s, p) > MANTA.range) { endManta(world, p, "Te alejas y recoges la manta."); return; }
  { const cop = policeSees(world, p); if (cop) { p.manta = null; startChase(world, p, cop, "venta ambulante ilegal"); return; } }
  m.t -= dt;
  if (m.t > 0) return;
  m.t = rand(world, MANTA.every[0], MANTA.every[1]);
  const have = mantaGoods(p);
  if (!have.length) { endManta(world, p, "Lo has vendido todo."); return; }
  const k = pick(world, have);
  const unit = Math.max(1, Math.round(sellPrice(world, k, MANTA.wants[k])));
  p.inv[k]--; p.money += unit; m.sold++; m.cash += unit;
  addHeat(p, MANTA.heat);
  addFloat(world, p, -26, `${ITEMS[k].name}: +${unit} €`, "#ffd34d");
  checkGoal(p);
}

export function tickHustle(world, dt) {
  for (const p of Object.values(world.players)) if (p.manta && p.status === "playing" && !p.dialog) tickManta(world, p, dt);
  for (const id in world.shopCd) { world.shopCd[id] -= dt; if (world.shopCd[id] <= 0) delete world.shopCd[id]; }
  for (const l of world.locals) {
    if (l.saleCd > 0) l.saleCd -= dt;
    if (l.goodsCd > 0) { l.goodsCd -= dt; if (l.goodsCd <= 0) l.goods = pick(world, Object.keys(COLGADO_GOODS)); }
    // Aguadores: avisan cuando la patrulla se acerca (solo si hay algún jugador cerca para oírlo)
    if (l.role === "aguador") {
      if (l.warnCd > 0) { l.warnCd -= dt; continue; }
      if (!Object.values(world.players).some(p => p.area === l.area && dist(p, l) < 420)) continue;
      if (world.cars.some(c => c.police && !(c.hidden > 0) && dist(c, l) < LOOKOUT.range)) {
        addFloat(world, l, -24, "¡Agua! ¡La Local!", "#7fb8ff");
        l.warnCd = LOOKOUT.cd;
      }
    }
  }
  for (const w of world.walkers) if (w.saleCd > 0) w.saleCd -= dt;
}
