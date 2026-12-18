/* =====================================================================
   ESCONDITES Y ALIJO
   Un alijo es { defId, owner, inv, money, suspicion, rentLeft, graceLeft }
   guardado en world.stashes["<defId>:<playerId>"].
   Lo que hay en un alijo no se pierde en cacheos ni multas, pero cada uso
   genera sospecha y, si sube, alguien puede encontrarlo.
   ===================================================================== */
import { CACHEO_HEAT } from "../config.js";
import { VIS } from "../data/map.js";
import { STASH_DEFS, STASH_CHECK_PERIOD, SUSPICION_DECAY } from "../data/stashes.js";
import { NARRATOR, POLICE } from "../data/characters.js";
import { ITEMS, CRAFT } from "../data/economy.js";
import { addFloat, emptyInv, npcById } from "./world.js";
import { invTotal, invSpace, invSeverity, checkGoal, invCap } from "./player.js";
import { areaZone } from "./areas.js";
import { crimeCheck, witnesses } from "./police.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { random, randInt } from "./random.js";
import { gangPerk } from "./gangs.js";
import { homeStashDef } from "../data/properties.js";

// Escondites fijos del barrio y los de las casas que se compran (data/properties.js)
export const stashDef = id => STASH_DEFS.find(d => d.id === id) || homeStashDef(id);
const keyOf = (defId, playerId) => `${defId}:${playerId}`;

export const getStash = (world, defId, playerId) => world.stashes[keyOf(defId, playerId)] || null;

function ensureStash(world, defId, playerId) {
  const key = keyOf(defId, playerId);
  if (!world.stashes[key]) {
    world.stashes[key] = { defId, owner: playerId, inv: emptyInv(), money: 0, suspicion: 0, rentLeft: 0, graceLeft: 0 };
  }
  return world.stashes[key];
}

export const stashTotal = s => invSpace(s.inv);   // espacio ocupado (cada mercancía tiene su tamaño)

export function stashContents(s) {
  const parts = Object.keys(ITEMS).filter(k => s.inv[k] > 0).map(k => `${s.inv[k]} de ${ITEMS[k].name.toLowerCase()}`);
  if (s.money > 0) parts.push(`${s.money} €`);
  return parts.length ? parts.join(", ") : "nada";
}

// Pasa mercancía de un inventario a otro sin superar el espacio libre del destino
function moveGoods(from, to, room) {
  let moved = 0;
  for (const k of Object.keys(ITEMS)) {
    const q = Math.min(from[k], Math.floor(room / ITEMS[k].size));
    from[k] -= q; to[k] += q; moved += q; room -= q * ITEMS[k].size;
  }
  return moved;
}

export const suspicionLabel = v => v < 20 ? "baja" : v < 50 ? "media" : "alta";

// Avisos que se mostrarán como diálogo en cuanto el jugador esté libre
function notify(p, speaker, text) { if (p) p.notices.push({ speaker, text }); }

// ¿Puede este jugador usar ahora este escondite?
function canUse(def, s, p) {
  if (def.access.type === "rep") return p.rep >= def.access.rep;
  if (def.access.type === "rent") return !!s && s.rentLeft > 0;
  if (def.access.type === "owner") return !!(p.homes && p.homes.includes(def.access.home)) || p.rentHome === def.access.home;   // dueño o inquilino (sim/properties.js)
  return true;
}

/* ---------- Diálogos ---------- */

export function talkStash(world, p, point) {
  const def = stashDef(point.id);
  const owner = def.owner ? npcById(world, def.owner) : null;
  const s = getStash(world, def.id, p.id);

  if (def.access.type === "rep" && p.rep < def.access.rep) {
    say(p, owner, `${def.lockedText} (reputación ${p.rep}/${def.access.rep})`);
    return;
  }
  if (def.access.type === "owner" && !canUse(def, s, p)) {
    openDialog(p, { name: def.name, color: def.color }, def.lockedText);
    return;
  }
  if (def.access.type === "rent" && !canUse(def, s, p)) {
    const { price } = def.access;
    const debt = s && s.graceLeft > 0;
    openDialog(p, speakerOf(owner),
      debt ? `Me debes el alquiler. Paga ${price} € o en ${Math.ceil(s.graceLeft)} s me quedo con lo que hay dentro (${stashContents(s)}).`
           : def.offerText,
      [opt(`${debt ? "Pagar" : "Alquilar"} (${price} €)`, "rentStash"), opt("Nada")],
      { stashId: def.id });
    return;
  }
  openStashMenu(p, def, ensureStash(world, def.id, p.id));
}

function openStashMenu(p, def, s) {
  const opts = [];
  const fits = Object.keys(ITEMS).some(k => p.inv[k] > 0 && stashTotal(s) + ITEMS[k].size <= def.cap);
  if (fits) opts.push(opt("Dejar mercancía", "stashGoods"));
  if (p.money > 0) opts.push(opt(`Dejar dinero (${p.money} €)`, "stashMoney"));
  if (stashTotal(s) > 0 || s.money > 0) opts.push(opt("Coger todo", "takeAll"));
  // Producir: plantas de maría (solo en escondites grandes) y cortar la coca
  let grow = "";
  if (def.grow) {
    if (!s.grow) opts.push(opt(`Plantar maría (${CRAFT.grow.seed} €)`, "plantWeed"));
    else if (s.grow.left > 0) grow = ` Plantas: listas en ${Math.ceil(s.grow.left)} s (huelen: sube la sospecha).`;
    else { opts.unshift(opt("Cosechar la maría", "harvestWeed")); grow = " ¡Las plantas están listas!"; }
  }
  if (p.inv.coca >= CRAFT.cut.from) opts.push(opt(`Cortar coca (${CRAFT.cut.from} → ${CRAFT.cut.to})`, "cutCoca"));
  opts.push(opt("Nada"));
  const rent = def.access.type === "rent" ? ` Alquiler pagado: ${Math.ceil(s.rentLeft)} s.` : "";
  openDialog(p, { name: def.name, color: def.color },
    `Dentro: ${stashContents(s)}. Espacio ${stashTotal(s)}/${def.cap}. Riesgo ${def.riskLabel}, sospecha ${suspicionLabel(s.suspicion)}.${rent}${grow}`,
    opts, { stashId: def.id });
}

// Cada uso deja rastro: más en zonas visibles, con testigos o si vas "caliente"
function raiseSuspicion(world, p, def, s, mult = 1) {
  const pt = world.stashPoints.find(q => q.id === def.id);
  const z = areaZone(pt.area, pt.x, pt.y);
  const owner = def.owner ? npcById(world, def.owner) : null;   // el dueño es cómplice, no testigo
  let add = VIS[z.vis].heat * def.risk * mult * (1 + 0.3 * Math.min(4, witnesses(world, p, owner)));
  if (p.heat >= CACHEO_HEAT) add *= 1.5;
  s.suspicion = Math.min(100, s.suspicion + add);
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
export const STASH_OPTIONS = {
  rentStash(world, p, { stashId }) {
    const def = stashDef(stashId);
    if (!def || def.access.type !== "rent") return;
    const owner = npcById(world, def.owner);
    let s = getStash(world, def.id, p.id);
    if (s && s.rentLeft > 0) return;
    const { price, period } = def.access;
    if (p.money < price) { say(p, owner, "Sin pasta no hay trastero. Aquí no se fía."); return; }
    p.money -= price;
    s = s || ensureStash(world, def.id, p.id);
    s.rentLeft = period; s.graceLeft = 0;
    addFloat(world, p, -26, `−${price} €`, "#ffb04d");
    openStashMenu(p, def, s);
  },

  stashGoods(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !canUse(def, s, p) || invTotal(p) === 0) return;
    if (!crimeCheck(world, p, "esconder mercancía")) return;               // meter género delante de la patrulla...
    const moved = moveGoods(p.inv, s.inv, def.cap - stashTotal(s));
    if (!moved) return;
    raiseSuspicion(world, p, def, s);
    addFloat(world, p, -26, `Guardas ${moved}`, "#9fd6c0");
    openStashMenu(p, def, s);
  },

  stashMoney(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !canUse(def, s, p) || p.money <= 0) return;
    s.money += p.money;
    addFloat(world, p, -26, `Guardas ${p.money} €`, "#ffd34d");
    p.money = 0;
    raiseSuspicion(world, p, def, s, 0.5);           // el dinero abulta menos
    openStashMenu(p, def, s);
  },

  plantWeed(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !def.grow || s.grow || !canUse(def, s, p)) return;
    if (p.money < CRAFT.grow.seed) { addFloat(world, p, -26, "No te llega para semillas", "#ddd"); openStashMenu(p, def, s); return; }
    p.money -= CRAFT.grow.seed;
    s.grow = { left: CRAFT.grow.time };
    addFloat(world, p, -26, `−${CRAFT.grow.seed} € · plantas puestas`, "#8fcf6a");
    openStashMenu(p, def, s);
  },

  harvestWeed(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !s.grow || s.grow.left > 0 || !canUse(def, s, p)) return;
    const got = Math.round(randInt(world, CRAFT.grow.yield[0], CRAFT.grow.yield[1]) * (def.growMult || 1));   // las casas grandes rinden más
    const room = Math.floor((def.cap - stashTotal(s)) / ITEMS.maria.size);
    const kept = Math.min(got, room);
    s.inv.maria += kept; s.grow = null;
    raiseSuspicion(world, p, def, s, 0.5);
    addFloat(world, p, -26, kept < got ? `+${kept} maría (no cabía más)` : `+${kept} maría al escondite`, "#8fcf6a");
    openStashMenu(p, def, s);
  },

  // Cortar: de cada 2 gramos salen 3, pero todos quedan "cortados" (p.cut) y algún cliente se quejará
  cutCoca(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !canUse(def, s, p) || p.inv.coca < CRAFT.cut.from) return;
    const { from, to } = CRAFT.cut;
    const pairs = Math.floor(p.inv.coca / from);
    const room = Math.floor((invCap(p) - invTotal(p)) / ITEMS.coca.size);
    const n = Math.min(pairs, Math.floor(room / (to - from)));
    if (n <= 0) { addFloat(world, p, -26, "Hace falta sitio en la mochila", "#ddd"); openStashMenu(p, def, s); return; }
    p.inv.coca += n * (to - from);
    p.cut = Math.min(p.inv.coca, (p.cut || 0) + n * to);
    addFloat(world, p, -26, `+${n * (to - from)} coca (cortada)`, "#f2f2f2");
    openStashMenu(p, def, s);
  },

  takeAll(world, p, { stashId }) {
    const def = stashDef(stashId), s = def && getStash(world, def.id, p.id);
    if (!s || !canUse(def, s, p)) return;
    if (stashTotal(s) > 0 && !crimeCheck(world, p, "sacar mercancía de un escondite")) return;
    const moved = moveGoods(s.inv, p.inv, invCap(p) - invTotal(p));
    const cash = s.money;
    p.money += cash; s.money = 0;
    if (!moved && !cash) return;
    raiseSuspicion(world, p, def, s, moved ? 1 : 0.5);
    addFloat(world, p, -26, [moved && `+${moved} mercancía`, cash && `+${cash} €`].filter(Boolean).join(" · "), "#7fe08a");
    checkGoal(p);
    openStashMenu(p, def, s);
  },
};

/* ---------- Avance en el tiempo ---------- */

// Alguien encuentra el alijo: la policía (si había mucha sospecha) o cualquiera
function discover(world, s, def, p) {
  // Con caja fuerte (casas buenas) el dinero no se lo llevan
  const kept = def.safe ? s.money : 0;
  if (kept) s.money = 0;
  const lost = stashContents(s) + (kept ? ` (el dinero de la caja fuerte, ${kept} €, sigue ahí)` : "");
  if (s.suspicion >= 40 && random(world) < 0.5) {
    // cuanto más gordo lo que había, más te vigilan después
    if (p) p.heat = Math.min(100, p.heat + 20 + Math.min(30, invSeverity(s.inv) * 3));
    notify(p, POLICE, `Registro en ${def.name}. Se han llevado ${lost}. Ahora te tienen más vigilado (+calor).`);
  } else {
    notify(p, NARRATOR, `Alguien ha dado con tu alijo en ${def.name}: ${lost}. Ni rastro de quién ha sido.`);
  }
  s.inv = emptyInv(); s.money = kept; s.suspicion = 0; s.grow = null;
}

export function tickStashes(world, dt) {
  world.stashCheckT -= dt;
  const check = world.stashCheckT <= 0;
  if (check) world.stashCheckT = STASH_CHECK_PERIOD;

  for (const key of Object.keys(world.stashes)) {
    const s = world.stashes[key];
    const def = stashDef(s.defId);
    const p = world.players[s.owner];
    s.suspicion = Math.max(0, s.suspicion - SUSPICION_DECAY * dt);
    // Las plantas crecen... y huelen
    if (s.grow && s.grow.left > 0) {
      s.grow.left -= dt * (p ? gangPerk(p, "grow") : 1);   // Les Granotes: mà verda (sim/gangs.js)
      s.suspicion = Math.min(100, s.suspicion + CRAFT.grow.smell * def.risk * dt + SUSPICION_DECAY * dt * 0.5);
      if (s.grow.left <= 0) notify(p, { name: def.name, color: def.color }, "Las plantas de maría ya están para cosechar.");
    }

    // Alquiler: vence → plazo para pagar → el dueño se lo queda
    if (def.access.type === "rent") {
      const owner = speakerOf(npcById(world, def.owner));
      if (s.rentLeft > 0) {
        s.rentLeft -= dt;
        if (s.rentLeft <= 0) {
          s.graceLeft = def.access.grace;
          notify(p, owner, `Se te ha acabado el alquiler. Tienes ${def.access.grace} s para pagarme o me quedo con lo que haya dentro.`);
        }
      } else if (s.graceLeft > 0) {
        s.graceLeft -= dt;
        if (s.graceLeft <= 0) {
          if (stashTotal(s) > 0 || s.money > 0) notify(p, owner, `No has pagado. Lo que tenías dentro ahora es mío: ${stashContents(s)}.`);
          delete world.stashes[key];
          continue;
        }
      }
    }

    // Revisión periódica: ¿alguien encuentra el alijo?
    if (check && (stashTotal(s) > 0 || (s.money > 0 && !def.safe))) {   // en una caja fuerte el dinero solo no corre peligro
      const chance = def.leak + (s.suspicion / 100) ** 2 * 0.6;
      if (random(world) < chance) discover(world, s, def, p);
    }
  }
}
