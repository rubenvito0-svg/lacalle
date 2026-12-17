/* =====================================================================
   TRATOS CON LOS CONTACTOS: clientela fiel, regateo, fiado y pedidos
   Todo vive en el jugador (serializable):
     p.rel[npcId]  = { sales, haggleCd, haggleT, haggleMult, angryT }
     p.debts[npcId] = { owed, left }            lo que debes y cuánto te queda
     p.orders      = [{ id, npc, item, qty, pay, left }]
     p.orderT      = segundos hasta el próximo mensaje de un cliente
   Los parámetros están en data/economy.js (DEALS).
   ===================================================================== */
import { ITEMS, SELLERS, BUYERS, DEALS, CRAFT } from "../data/economy.js";
import { npcById, addFloat } from "./world.js";
import { sellPrice, checkGoal } from "./player.js";
import { speakerOf } from "./dialog.js";
import { random, rand, randInt, pick } from "./random.js";
import { gainGangRep, districtIdOf } from "./gangs.js";
import { movilMsg, recibe } from "./movil.js";
import { caught } from "./police.js";
import { PINCHAZO } from "../data/movil.js";

/* ---------- Relación con cada contacto ---------- */
export function relOf(p, npcId) {
  if (!p.rel[npcId]) p.rel[npcId] = { sales: 0, haggleCd: 0, haggleT: 0, haggleMult: 1, angryT: 0 };
  return p.rel[npcId];
}
export const peekRel = (p, npcId) => p.rel[npcId] || null;

// Nivel de confianza (0..maxLevel): sube cada pocos tratos
export function loyalty(p, npcId) {
  const r = peekRel(p, npcId);
  return r ? Math.min(DEALS.loyalty.maxLevel, Math.floor(r.sales / DEALS.loyalty.perLevel)) : 0;
}
export const loyaltyLabel = lv => ["", "conocido", "habitual", "de confianza", "de la casa", "familia"][lv] || "";

// Multiplicador de precio con esta persona: confianza y regateo (si está vigente)
export function dealMult(p, npcId, selling) {
  const r = peekRel(p, npcId);
  const h = r && r.haggleT > 0 ? r.haggleMult : 1;
  if (!selling) return Math.min(1, h);                  // comprando: solo el regateo (rebaja)
  return (1 + loyalty(p, npcId) * DEALS.loyalty.priceBonus) * Math.max(1, h);
}
// Un cliente de confianza es menos probable que sea un secreta
export const riskCut = (p, npcId) => 1 - loyalty(p, npcId) * DEALS.loyalty.riskCut;

export function addSale(world, p, npcId, n = 1) {
  const r = relOf(p, npcId);
  const before = loyalty(p, npcId);
  r.sales += n;
  const npc = npcById(world, npcId);
  if (npc && !npc.gang) gainGangRep(world, p, districtIdOf(npc), 0.5 * Math.min(n, 4));   // la banda del barrio se entera
  const after = loyalty(p, npcId);
  if (after > before) {
    const who = npcById(world, npcId);
    addFloat(world, p, -62, `${who ? who.name : "Contacto"}: ${loyaltyLabel(after)}`, "#9fd6c0");
  }
}

export const isAngry = (p, npcId) => { const r = peekRel(p, npcId); return !!r && r.angryT > 0; };
export const canHaggle = (p, npcId) => { const r = peekRel(p, npcId); return !r || (r.haggleCd <= 0 && r.haggleT <= 0); };

// Regatear: sale bien → mejor precio un rato; sale mal → se mosquea y no trata contigo
export function tryHaggle(world, p, npcId, selling) {
  const H = DEALS.haggle;
  const r = relOf(p, npcId);
  const ch = Math.max(0.15, Math.min(0.85, H.base + p.rep * H.perRep + loyalty(p, npcId) * H.perLoyal));
  r.haggleCd = H.cd;
  if (random(world) < ch) {
    r.haggleT = H.window;
    r.haggleMult = selling ? 1 + H.gain : 1 - H.gain * 0.6;
    return true;
  }
  r.angryT = H.angry;
  return false;
}

/* ---------- Coca cortada ---------- */
// Al vender una unidad: ¿era de la cortada? Si lo era, a veces el cliente se da cuenta (devuelve true).
// Se llama ANTES de quitarla de la mochila.
export function cutSold(world, p, item, npcId = null) {
  if (item !== "coca" || !(p.cut > 0) || p.inv.coca <= 0) return false;
  const wasCut = random(world) < p.cut / p.inv.coca;
  if (!wasCut) return false;
  p.cut--;
  if (random(world) >= CRAFT.cut.complain) return false;
  p.rep = Math.max(0, p.rep - 1);
  addFloat(world, p, -44, "¡Está cortada! (−1 reputación)", "#ff6b6b");
  if (npcId) { const r = relOf(p, npcId); r.sales = Math.max(0, r.sales - 2); r.angryT = Math.max(r.angryT, 60); }
  return true;
}

/* ---------- Fiado ---------- */
export const debtOf = (p, npcId) => p.debts[npcId] || null;
export const canCredit = (p, npcId) => !!SELLERS[npcId] && p.rep >= DEALS.credit.rep && !debtOf(p, npcId);

/* ---------- Pedidos ---------- */
export const ordersFor = (p, npcId) => p.orders.filter(o => o.npc === npcId);

// Un pedido nuevo de un cliente (llega por el móvil: sin móvil, o apagado, no te llega)
function newOrder(world, p) {
  const O = DEALS.orders;
  const pool = Object.keys(BUYERS).filter(id => !BUYERS[id].fence && p.known[id] && loyalty(p, id) >= O.minLoyal
    && !p.orders.some(o => o.npc === id));
  if (!pool.length) return;
  orderFrom(world, p, pick(world, pool));
}
// También cuando llamas tú a un cliente y le preguntas si le hace falta algo (sim/movil.js)
export function orderFrom(world, p, id) {
  const O = DEALS.orders;
  if (!BUYERS[id] || BUYERS[id].fence || p.orders.some(o => o.npc === id) || !recibe(p)) return null;
  const n = npcById(world, id);
  if (!n) return null;
  const item = pick(world, Object.keys(BUYERS[id].wants));
  const qty = randInt(world, O.qty[0], O.qty[1]);
  const unit = Math.round(sellPrice(world, item, BUYERS[id].wants[item]) * O.premium);
  const left = Math.round(rand(world, O.time[0], O.time[1]));
  const got = movilMsg(world, p, { de: id, nombre: n.name, color: n.color, sucio: true,
    text: `Oye, ¿me traes ${qty} de ${ITEMS[item].name.toLowerCase()}? Estoy en ${n.place}. ` +
          `Te pago ${unit * qty} € si llegas en ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}.` });
  if (!got) return null;     // bloqueado
  p.orderSeq = (p.orderSeq || 0) + 1;
  const o = { id: p.orderSeq, npc: id, item, qty, pay: unit * qty, left, tap: got.tapped || undefined };
  p.orders.push(o);
  return o;
}

/* ---------- Avance en el tiempo (lo llama update.js) ---------- */
export function tickDeals(world, p, dt) {
  p.cut = Math.min(p.cut || 0, p.inv.coca);          // si te requisan o la guardas, deja de contar
  for (const id in p.rel) {
    const r = p.rel[id];
    if (r.haggleCd > 0) r.haggleCd -= dt;
    if (r.haggleT > 0) { r.haggleT -= dt; if (r.haggleT <= 0) r.haggleMult = 1; }
    if (r.angryT > 0) r.angryT -= dt;
  }

  // Deudas vencidas: viene alguien de su parte a cobrar
  for (const id in p.debts) {
    const d = p.debts[id];
    d.left -= dt;
    if (d.left > 0) continue;
    const n = npcById(world, id);
    let text = `Un colega de ${n.name} te para en la calle: "Se te ha pasado el plazo, listo." `;
    const cash = Math.min(p.money, d.owed);
    p.money -= cash; d.owed -= cash;
    const taken = [];
    for (const k of Object.keys(ITEMS)) {           // lo que falte, en mercancía
      while (d.owed > 0 && p.inv[k] > 0) { p.inv[k]--; d.owed -= Math.max(1, ITEMS[k].sell); taken.push(k); }
    }
    if (cash) text += `Te quita ${cash} € `;
    if (taken.length) text += `${cash ? "y" : "Te quita"} ${taken.length} cosas de la mochila `;
    if (!cash && !taken.length) text += "No llevas nada, así que te deja un recuerdo en la cara ";
    text += `(−${DEALS.credit.penaltyRep} reputación). En el barrio se sabe quién no paga.`;
    p.rep = Math.max(0, p.rep - DEALS.credit.penaltyRep);
    relOf(p, id).sales = Math.max(0, relOf(p, id).sales - DEALS.loyalty.perLevel);
    relOf(p, id).angryT = 120;
    delete p.debts[id];
    p.notices.push({ speaker: speakerOf(n), text });
  }

  // Pedidos: caducan, y de vez en cuando escribe un cliente
  for (const o of p.orders) o.left -= dt;
  for (const o of p.orders.filter(o => o.left <= 0)) {
    const n = npcById(world, o.npc);
    const r = relOf(p, o.npc);
    r.sales = Math.max(0, r.sales - 2);
    movilMsg(world, p, { de: o.npc, nombre: n.name, color: n.color, text: "Déjalo, ya me lo ha traído otro. Si no puedes, no digas que sí." });
  }
  p.orders = p.orders.filter(o => o.left > 0);
  p.orderT -= dt;
  if (p.orderT <= 0) {
    p.orderT = rand(world, DEALS.orders.every[0], DEALS.orders.every[1]);
    if (p.orders.length < DEALS.orders.max) newOrder(world, p);
  }
}

// Entregar un pedido (sin riesgo de secreta: es alguien que ya conoces)
export function deliverOrder(world, p, n, orderId) {
  const o = p.orders.find(o => o.id === orderId && o.npc === n.id);
  if (!o || p.inv[o.item] < o.qty) return false;
  // El pedido llegó al móvil pinchado: a veces, en vez del cliente, te espera un secreta (sim/movil.js)
  if (o.tap && random(world) < PINCHAZO.secreta) {
    p.orders = p.orders.filter(x => x !== o);
    caught(world, p, true);
    return false;          // la escena de la detención manda (sim/jail.js)
  }
  let complained = false;
  for (let k = 0; k < o.qty; k++) { complained = cutSold(world, p, o.item, n.id) || complained; p.inv[o.item]--; }
  p.money += o.pay;
  if (!complained) { p.rep += 1; addSale(world, p, n.id, o.qty); }
  p.orders = p.orders.filter(x => x !== o);
  addFloat(world, p, -26, `+${o.pay} €`, "#ffd34d");
  if (!complained) addFloat(world, p, -44, "+1 reputación", "#c3a9ff");
  checkGoal(p);
  return true;
}
