/* =====================================================================
   COMPRAVENTA: proveedores, clientes de calle y peristas
   Quién vende y quién compra está en data/economy.js (SELLERS, BUYERS).
   Un mismo personaje puede hacer las dos cosas (el Rata vende hierba y
   compra móviles). Tras cada trato se vuelve a abrir su menú, para poder
   comprar o vender varias unidades seguidas.
   ===================================================================== */
import { gangPerk } from "./gangs.js";
import { VIS } from "../data/map.js";
import { LINES } from "../data/characters.js";
import { ITEMS, SELLERS, BUYERS, TIPS, DEALS, BULK } from "../data/economy.js";
import { npcById, addFloat } from "./world.js";
import { invTotal, addHeat, checkGoal, buyPrice, sellPrice, playerZone, invCap } from "./player.js";
import { crimeCheck, caught } from "./police.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { missionSafeSale } from "./missions.js";
import { JOYAS } from "../data/ocio.js";
import { MOCHILA_SHOP } from "../data/mochilas.js";
import { random } from "./random.js";
import { dealMult, riskCut, addSale, loyalty, loyaltyLabel, isAngry, canHaggle, tryHaggle,
         debtOf, canCredit, ordersFor, deliverOrder, relOf, cutSold } from "./deals.js";

export const MAX_TRADE_OPTS = 5;   // como mucho 5 opciones + "Nada" (teclas 1-6)

export const isTrader = id => !!(SELLERS[id] || BUYERS[id]);

// ¿Tiene este jugador algo que esta persona compra? (para iconos y menús)
export function wantedItems(n, p) {
  const b = BUYERS[n.id];
  if (!b) return [];
  return Object.keys(b.wants).filter(k => p.inv[k] > 0);
}
export const canSellTo = (n, p) => {
  const b = BUYERS[n.id];
  if (ordersFor(p, n.id).some(o => p.inv[o.item] >= o.qty)) return true;   // pedido listo para entregar
  return !!b && wantedItems(n, p).length > 0 && (b.fence || n.stock > 0) && !isAngry(p, n.id);
};
export const sellsTo = (n, p) => {
  const s = SELLERS[n.id];
  return !!s && p.rep >= (s.rep || 0);
};

// Te presentan a otro contacto (una vez): queda apuntado en tu mapa
function tipFor(world, p, n) {
  for (const [id, text] of TIPS[n.id] || []) {
    if (p.known[id]) continue;
    p.known[id] = true;
    const t = npcById(world, id);
    addFloat(world, p, -44, `Nuevo contacto: ${t.name}`, "#c3a9ff");
    return " " + text;
  }
  return "";
}

function mood(world, item) {
  const m = world.market[item];
  return m > 1.12 ? "La cosa está cara esta semana." : m < 0.9 ? "Hoy te lo dejo bien." : "";
}

// Precio de compra/venta con esta persona (mercado × su trato × confianza y regateo)
const buyUnit = (world, p, n, k) => Math.max(1, Math.round(buyPrice(world, k, SELLERS[n.id].sells[k]) * dealMult(p, n.id, false) * gangPerk(p, "buy")));
// con joyas puestas (p.bling) te ven con pinta de ir en serio y pagan un pelín más (data/ocio.js JOYAS)
const sellUnit = (world, p, n, k) => Math.max(1, Math.round(sellPrice(world, k, BUYERS[n.id].wants[k]) * dealMult(p, n.id, true) * (1 + (p.bling || 0) * JOYAS.sell)));

// Lote al por mayor: varias unidades con descuento
const bulkPrice = (world, p, n) => { const b = BULK[n.id]; return Math.round(buyUnit(world, p, n, b.item) * b.qty * b.mult); };

export function talkTrader(world, p, n, note = "") {
  p.known[n.id] = true;
  const s = SELLERS[n.id], b = BUYERS[n.id];
  const opts = [];          // tratos (compra/venta)
  const extra = [];         // pedidos, deudas, fiado, regateo
  const parts = [];
  const debt = debtOf(p, n.id);

  // Lo que debes va primero: sin pagar no hay más tratos con él
  if (debt) {
    const left = Math.max(0, Math.ceil(debt.left));
    extra.push(opt(`Pagar deuda (${debt.owed} €)`, "payDebt"));
    parts.push(`Me debes ${debt.owed} € y te quedan ${left} s. No me hagas ir a buscarte.`);
  }
  for (const o of ordersFor(p, n.id)) {
    if (p.inv[o.item] >= o.qty) extra.unshift(opt(`Entregar pedido (${o.qty} ${ITEMS[o.item].name.toLowerCase()}, ${o.pay} €)`, "deliverOrder", { orderId: o.id }));
    else parts.push(`¿Y lo mío? ${o.qty} de ${ITEMS[o.item].name.toLowerCase()}, que llevas ${p.inv[o.item]}.`);
  }
  if (isAngry(p, n.id)) {
    const text = [note || "Hoy no me hables, que me has tocado las narices.", ...parts].join(" ");
    if (!extra.length) { say(p, n, text); return; }
    openDialog(p, speakerOf(n), text, [...extra, opt("Nada")], { npcId: n.id });
    return;
  }

  if (s) {
    if (p.rep < (s.rep || 0)) {
      if (!b || !wantedItems(n, p).length) { say(p, n, `${note}${s.locked} (reputación ${p.rep}/${s.rep})`); return; }
    } else if (!debt) {
      for (const k of Object.keys(s.sells)) {
        const unit = buyUnit(world, p, n, k);
        opts.push(opt(`Pillar ${ITEMS[k].name.toLowerCase()} (${unit} €)`, "buyItem", { item: k, unit }));
      }
      parts.push(mood(world, Object.keys(s.sells)[0]));
      parts.push(`${Object.keys(s.sells).map(k => `${ITEMS[k].name} a ${buyUnit(world, p, n, k)} € ${ITEMS[k].unit}`).join(", ")}.`);
      const bulk = BULK[n.id];
      if (bulk && p.rep >= bulk.rep) {
        const total = bulkPrice(world, p, n);
        opts.unshift(opt(`Lote: ${bulk.qty} ${ITEMS[bulk.item].name.toLowerCase()} (${total} €)`, "buyBulk", { total }));
      }
      if (canCredit(p, n.id)) extra.push(opt("Que me lo fíe", "askCredit"));
    }
  }

  let selling = false;
  if (b) {
    const have = wantedItems(n, p);
    if (b.fence) {
      for (const k of have) {
        const unit = sellUnit(world, p, n, k);
        opts.push(opt(`Vender ${ITEMS[k].name.toLowerCase()} (${unit} €/u × ${p.inv[k]})`, "sellItem", { item: k, unit }));
        selling = true;
      }
      if (!have.length && !s) parts.push(`Si traes ${Object.keys(b.wants).map(k => ITEMS[k].name.toLowerCase()).join(" o ")}, hablamos.`);
    } else if (n.stock <= 0) {
      parts.push("Ya voy servido. Vuelve luego.");
    } else if (have.length) {
      const z = playerZone(p);
      for (const k of have) {
        const unit = sellUnit(world, p, n, k);
        opts.push(opt(`Vender ${ITEMS[k].name.toLowerCase()} (${unit} €)`, "sellItem", { item: k, unit }));
        selling = true;
      }
      parts.push(`Estás en ${z.name}: visibilidad ${VIS[z.vis].label}.`);
    } else {
      parts.push(`¿Traes ${Object.keys(b.wants).map(k => ITEMS[k].name.toLowerCase()).join(", ")}? ¿No? Pues no me hagas perder el tiempo.`);
    }
  }

  // Regatear (vendiendo: que pague más; comprando: que te lo deje más barato)
  const r = relOf(p, n.id);
  if (r.haggleT > 0) parts.unshift(r.haggleMult > 1 ? "Venga, te lo pago mejor. Pero no te acostumbres." : "Vale, te lo dejo más barato. Solo por hoy.");
  else if (opts.length && canHaggle(p, n.id)) extra.push(opt("Regatear", "haggle", { selling }));

  const lv = loyalty(p, n.id);
  if (lv) parts.push(`(Cliente ${loyaltyLabel(lv)}.)`);
  const tip = tipFor(world, p, n);
  const text = [note || LINES[n.id][0], ...parts, tip].map(s => s.trim()).filter(Boolean).join(" ");
  const all = [...extra.filter(o => o.act === "deliverOrder" || o.act === "payDebt"), ...opts,
               ...extra.filter(o => o.act !== "deliverOrder" && o.act !== "payDebt")];
  all.splice(MAX_TRADE_OPTS - (MOCHILA_SHOP.has(n.id) ? 1 : 0));
  if (MOCHILA_SHOP.has(n.id)) all.push(opt("Mochilas más grandes…", "mochilaTienda", { npc: n.id }));   // el bazar (sim/mochilas.js)
  if (!all.length) { say(p, n, text); return; }
  all.push(opt("Nada"));
  openDialog(p, speakerOf(n), text, all, { npcId: n.id });
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
export const TRADE_OPTIONS = {
  buyItem(world, p, { npcId, item, unit }) {
    const n = npcById(world, npcId), s = n && SELLERS[n.id];
    if (!s || !(item in s.sells) || p.rep < (s.rep || 0) || debtOf(p, n.id) || isAngry(p, n.id)) return;
    if (unit !== buyUnit(world, p, n, item)) { talkTrader(world, p, n, "Espera, que el precio ha cambiado. "); return; }
    if (p.money < unit) { say(p, n, "Sin pasta no hay nada. Aquí no se fía."); return; }
    if (invTotal(p) + ITEMS[item].size > invCap(p)) { say(p, n, "No te cabe ni un chicle en esa mochila."); return; }
    if (!crimeCheck(world, p, "comprar droga")) return;
    p.money -= unit;
    addHeat(p, 0.3 + ITEMS[item].heat * 0.3);
    if (s.scam && random(world) < s.scam) {           // a veces te la juegan
      addFloat(world, p, -26, `−${unit} €`, "#ff6b6b");
      say(p, n, "Uy... se me ha acabado justo ahora. Mañana te lo doy, palabra. (Te la ha colado.)");
      return;
    }
    p.inv[item]++;
    addSale(world, p, n.id);
    addFloat(world, p, -26, `+1 ${ITEMS[item].name.toLowerCase()}`, ITEMS[item].color);
    talkTrader(world, p, n, "Ahí tienes. Y no me conoces. ");
  },

  sellItem(world, p, { npcId, item, unit }) {
    const n = npcById(world, npcId), b = n && BUYERS[n.id];
    if (!b || !(item in b.wants) || p.inv[item] <= 0) return;
    if ((!b.fence && n.stock <= 0) || isAngry(p, n.id)) return;
    if (unit !== sellUnit(world, p, n, item)) { talkTrader(world, p, n, "Espera, que el precio ha cambiado. "); return; }
    if (!crimeCheck(world, p, "trapicheo")) return;
    const it = ITEMS[item];
    if (b.fence) {
      const q = p.inv[item];
      p.money += unit * q; p.inv[item] = 0;
      addHeat(p, it.heat * 0.5);
      addSale(world, p, n.id, q);
      addFloat(world, p, -26, `+${unit * q} €`, "#ffd34d");
      checkGoal(p);
      talkTrader(world, p, n, "Hecho. Ni factura ni preguntas. ");
      return;
    }
    // Cliente de calle: puede ser un secreta (más en zonas vigiladas y con mercancía gorda)
    // (un cliente de confianza casi seguro que no es un secreta)
    // (durante la primera venta del tutorial no hay secretas: ver sim/missions.js)
    const risk = missionSafeSale(p) ? 0 : VIS[playerZone(p).vis].undercover * (it.sev >= 2 ? 1.4 : 1) * riskCut(p, n.id);
    if (random(world) < risk) { caught(world, p, true); return; }
    const complained = cutSold(world, p, item, n.id);
    p.money += unit; p.inv[item]--; n.stock--; n.restock = b.restock;
    if (complained) { addFloat(world, p, -26, `+${unit} €`, "#ffd34d"); say(p, n, "¿Esto qué es, talco? Me lo quedo porque ya está pagado, pero no vuelvas en un rato."); return; }
    addHeat(p, it.heat);
    addSale(world, p, n.id);
    addFloat(world, p, -26, `+${unit} €`, "#ffd34d");
    checkGoal(p);
    talkTrader(world, p, n, "Vale. ");
  },

  buyBulk(world, p, { npcId, total }) {
    const n = npcById(world, npcId), b = n && BULK[n.id];
    if (!b || p.rep < b.rep || debtOf(p, n.id) || isAngry(p, n.id) || total !== bulkPrice(world, p, n)) return;
    if (p.money < total) { say(p, n, "Un lote se paga entero y por adelantado. Vuelve con la pasta."); return; }
    if (invTotal(p) + ITEMS[b.item].size * b.qty > invCap(p)) { say(p, n, "Eso no te cabe. Vacía la mochila o vete a por un escondite."); return; }
    if (!crimeCheck(world, p, "compra de un alijo")) return;
    p.money -= total; p.inv[b.item] += b.qty;
    addHeat(p, 0.6 + ITEMS[b.item].heat * 0.6);
    addSale(world, p, n.id, 2);
    addFloat(world, p, -26, `+${b.qty} ${ITEMS[b.item].name.toLowerCase()}`, ITEMS[b.item].color);
    talkTrader(world, p, n, "Mercancía de la buena, al por mayor. Muévela rápido. ");
  },

  haggle(world, p, { npcId, selling }) {
    const n = npcById(world, npcId);
    if (!n || !isTrader(n.id) || !canHaggle(p, n.id) || isAngry(p, n.id)) return;
    if (tryHaggle(world, p, n.id, !!selling)) {
      addFloat(world, p, -26, selling ? `+${Math.round(DEALS.haggle.gain * 100)} % precio` : "Rebaja", "#7fe08a");
      talkTrader(world, p, n, "Mira que eres pesado... ");
    } else {
      addFloat(world, p, -26, "Se ha mosqueado", "#ff6b6b");
      say(p, n, "¿Me estás vacilando? Vuelve cuando se me pase, que hoy ya no trato contigo.");
    }
  },

  // Fiado: te adelanta género (lo que quepa, hasta un máximo) y se lo pagas luego con recargo
  askCredit(world, p, { npcId }) {
    const n = npcById(world, npcId), s = n && SELLERS[n.id];
    if (!s || !canCredit(p, n.id) || isAngry(p, n.id)) return;
    const C = DEALS.credit;
    const item = Object.keys(s.sells)[0];
    const room = Math.floor((invCap(p) - invTotal(p)) / ITEMS[item].size);
    const q = Math.min(C.maxUnits, room);
    if (q <= 0) { say(p, n, "¿Y dónde te lo meto? Vacía esa mochila primero."); return; }
    if (!crimeCheck(world, p, "trapicheo")) return;
    const owed = Math.round(buyPrice(world, item, s.sells[item]) * q * C.markup);
    p.inv[item] += q;
    p.debts[n.id] = { owed, left: C.time };
    addHeat(p, 0.3);
    addFloat(world, p, -26, `+${q} ${ITEMS[item].name.toLowerCase()}`, ITEMS[item].color);
    addFloat(world, p, -44, `Debes ${owed} €`, "#ff8a6b");
    say(p, n, `Toma ${q} de ${ITEMS[item].name.toLowerCase()}. Me debes ${owed} € y tienes ${Math.floor(C.time / 60)} minutos y pico. ` +
              "Si no me pagas, te encuentro yo. Y no te va a gustar.");
  },

  payDebt(world, p, { npcId }) {
    const n = npcById(world, npcId), d = n && debtOf(p, n.id);
    if (!d) return;
    const paid = Math.min(p.money, d.owed);
    if (paid <= 0) { say(p, n, "¿Vienes a pagar sin un duro? Ve a buscarlo. El reloj sigue corriendo."); return; }
    p.money -= paid; d.owed -= paid;
    addFloat(world, p, -26, `−${paid} €`, "#ff8a6b");
    if (d.owed <= 0) {
      delete p.debts[n.id];
      addSale(world, p, n.id);           // pagar bien da confianza
      p.rep += 1;
      addFloat(world, p, -44, "+1 reputación", "#c3a9ff");
      talkTrader(world, p, n, "Así me gusta, cumpliendo. ");
    } else talkTrader(world, p, n, `Algo es algo. Faltan ${d.owed} €. `);
  },

  deliverOrder(world, p, { npcId, orderId }) {
    const n = npcById(world, npcId);
    if (!n) return;
    if (!crimeCheck(world, p, "trapicheo")) return;
    if (deliverOrder(world, p, n, orderId)) talkTrader(world, p, n, "Justo lo que te pedí. Así da gusto. ");
  },
};
