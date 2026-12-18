/* =====================================================================
   ENTRE JUGADORES (modo online)
   Acciones nuevas (ver actions.js):
     { type: "social" }            T: tratar con el jugador más cercano (abre un menú)
     { type: "chat", text }        Enter: decir algo (bocadillo encima y registro de chat)
   Desde el menú: gestos, frases rápidas, darle dinero, venderle o regalarle
   género, avalarle para tu banda e invitarle a tu casa. Lo que necesita que
   el otro diga que sí va como OFERTA:
     q.offer = { id, kind: "goods" | "gang" | "home", from, fromName, item?, qty?, price?, gang?, home?, until, shown }
   Al aceptar, el servidor lo comprueba todo otra vez (distancia, dinero,
   sitio en la mochila...). Pegarse va aparte: Espacio (sim/brawl.js).
   Invitados en casa: world.homes[id].guests = { idJugador: true } (sim/properties.js: talkHome).
   ===================================================================== */
import { CACHEO_HEAT } from "../config.js";
import { ITEMS } from "../data/economy.js";
import { GANGS, GANG_REP, GANG_IDS } from "../data/gangs.js";
import { listingById, TIERS } from "../data/properties.js";
import { dist } from "../util.js";
import { addFloat } from "./world.js";
import { invTotal, sellPrice, invCap } from "./player.js";
import { openDialog, opt } from "./dialog.js";
import { sameArea, enterBuilding } from "./areas.js";
import { crimeCheck, policeSees, startCacheo } from "./police.js";
import { rankOf, repWith, isRival, gainGangRep, hostileTo } from "./gangs.js";
import { dayOf } from "./clock.js";
import { setWaypoint } from "./charla.js";
import { darNumero } from "./movil.js";

export const SOCIAL = {
  reach: 70,          // distancia para tratar con alguien (px)
  keep: 160,          // al aceptar una oferta, seguís a menos de esto
  offerT: 30,         // segundos para contestar
  chatMax: 80,        // letras por mensaje
  chatGap: 1.0,       // segundos entre mensajes
  gangMinRank: 55,    // reputación con tu banda para avalar a alguien (Soldado)
};
const ME_COLOR = "#4fe0d0";
const GESTURES = [
  { key: "hola",  label: "Saludar",              act: "greet",  say: "¡Ei! ¿Qué pasa?",  mood: "greet" },
  { key: "cinco", label: "Chocar esos cinco",    act: "greet",  say: "¡Choca!",          mood: "greet" },
  { key: "abrazo", label: "Darle un abrazo",     act: "greet",  say: "¡Mi gente!",       mood: "greet" },
  { key: "peineta", label: "Hacerle una peineta", act: "insult", say: "¡Toma ya!",        mood: "insult" },
];
const PHRASES = [
  ["¡Agua, que viene la Local!", "help"], ["¿Tienes algo?", "greet"], ["Sígueme", "greet"],
  ["¡Corre!", "fight"], ["¿Hacemos negocios?", "greet"],
];

/* ---------- Utilidades ---------- */
const online = q => q && q.status === "playing" && !q.invisible;   // (invisible: modo admin)
export function nearestPlayer(world, p, R = SOCIAL.reach) {
  let best = null, bd = R;
  for (const q of Object.values(world.players)) {
    if (q === p || !online(q) || !sameArea(q, p)) continue;
    const d = dist(q, p);
    if (d <= bd) { bd = d; best = q; }
  }
  return best;
}
// El otro jugador sigue ahí y a tiro
function other(world, p, pid, R = SOCIAL.reach + 20) {
  const q = world.players[pid];
  if (!online(q) || q === p || !sameArea(q, p)) return null;
  if (dist(q, p) > R) { addFloat(world, p, -24, "Está muy lejos", "#ddd"); return null; }
  return q;
}
const speakerOfP = q => ({ name: q.name || "Jugador", color: ME_COLOR });
function face(p, q) { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1; return { fx: dx / d, fy: dy / d }; }
function gesture(world, p, q, type, text, mood, dur = 2.4) {
  const f = face(p, q);
  p.act = { type, until: world.time + 1.6, ...f };
  p.fx = f.fx; p.fy = f.fy;
  if (text) p.say = { text, mood, at: world.time, until: world.time + dur };
}
const back = pid => opt("Volver", "socialMenu", { pid });
let offerSeq = 0;

/* ---------- Menú (tecla T) ---------- */
export function openSocial(world, p) {
  if (p.dialog) return;
  const q = nearestPlayer(world, p);
  if (!q) {
    addFloat(world, p, -24, world.online ? "No hay ningún jugador cerca" : "Aquí no hay más jugadores (prueba el modo online)", "#ddd");
    return;
  }
  socialMenu(world, p, q);
}
// E o clic sobre otro jugador: el mismo menú que con la T (lo llama sim/actions.js)
export function socialWith(world, p, pid) {
  if (p.dialog) return;
  const q = world.players[pid];
  if (!online(q) || q === p || !sameArea(q, p)) return;
  if (dist(q, p) > SOCIAL.reach + 20) { addFloat(world, p, -24, "Acércate más", "#ddd"); return; }
  socialMenu(world, p, q);
}
function socialMenu(world, p, q) {
  const opts = [
    opt("Gestos…", "socialGestures"),
    opt("Frases rápidas…", "socialPhrases"),
    opt("Darle dinero…", "socialMoney"),
    opt("Venderle o pasarle género…", "socialGoods"),
    opt("Invitarle…", "socialInvite"),
    opt("Darle tu número", "socialNumero"),
    opt("Nada"),
  ];
  const gang = q.gang && !q.gangHide && GANGS[q.gang] ? ` Lleva los colores de ${GANGS[q.gang].name}.` : "";
  openDialog(p, speakerOfP(q), `${q.name || "Otro jugador"} está a tu lado.${gang} ¿Qué haces?`, opts, { pid: q.id });
}

/* ---------- Ofertas (el otro tiene que aceptar) ---------- */
function makeOffer(world, p, q, o) {
  if (q.offer && q.offer.until > world.time) { addFloat(world, p, -24, `${q.name} está con otra cosa`, "#ddd"); return false; }
  q.offer = { id: `${p.id}#${++offerSeq}#${Math.round(world.time)}`, from: p.id, fromName: p.name || "Alguien", until: world.time + SOCIAL.offerT, shown: false, ...o };
  addFloat(world, p, -24, "Oferta enviada…", ME_COLOR);
  return true;
}
function offerText(o) {
  if (o.kind === "goods") {
    const what = `${o.qty} ${o.qty === 1 ? ITEMS[o.item].unit || ITEMS[o.item].name.toLowerCase() : "de " + ITEMS[o.item].name.toLowerCase()}`;
    return o.price > 0 ? `${o.fromName} te ofrece ${what} por ${o.price} €.` : `${o.fromName} te quiere regalar ${what}.`;
  }
  if (o.kind === "gang") return `${o.fromName} te avala para entrar en ${GANGS[o.gang].name}. Si aceptas, llevarás sus colores (y sus rivales irán a por ti).`;
  if (o.kind === "home") return `${o.fromName} te invita a su ${TIERS[listingById(o.home).tier].name.toLowerCase()}. Te lo marca en el mapa: entra por el cartel de la puerta.`;
  return "";
}
function showOffer(world, q) {
  const o = q.offer;
  o.shown = true;
  openDialog(q, { name: o.fromName, color: ME_COLOR }, `${offerText(o)} (Tienes ${Math.max(1, Math.round(o.until - world.time))} s para contestar.)`,
    [opt("Aceptar", "socialAccept"), opt("Rechazar", "socialDecline")], { offerId: o.id });
}
function takeOffer(q, offerId) {
  const o = q.offer;
  if (!o || o.id !== offerId) return null;
  q.offer = null;
  return o;
}
function tell(world, who, text, color = ME_COLOR) { if (who) addFloat(world, who, -30, text, color); }

function acceptGoods(world, q, p, o) {
  const it = ITEMS[o.item];
  if (!it || (p.inv[o.item] || 0) < o.qty) { tell(world, q, `${p.name} ya no lo tiene`, "#ff6b6b"); return; }
  if (q.money < o.price) { tell(world, q, "No te llega el dinero", "#ff6b6b"); tell(world, p, `A ${q.name} no le llega`, "#ff6b6b"); return; }
  if (invTotal(q) + o.qty * it.size > invCap(q)) { tell(world, q, "No te cabe en la mochila", "#ff6b6b"); tell(world, p, `A ${q.name} no le cabe`, "#ff6b6b"); return; }
  // Un trato en plena calle: si la patrulla mira, el que vende se la juega (sim/police.js)
  if (o.price > 0 && !crimeCheck(world, p, "venta de género en plena calle")) { tell(world, q, "¡La Local! Trato cancelado", "#ff6b6b"); return; }
  // La coca cortada viaja con el gramo (sim/deals.js: p.cut)
  if (o.item === "coca" && p.cut) {
    const moved = Math.max(0, Math.min(o.qty, p.cut - (p.inv.coca - o.qty)));
    p.cut -= moved; q.cut = (q.cut || 0) + moved;
  }
  p.inv[o.item] -= o.qty; q.inv[o.item] = (q.inv[o.item] || 0) + o.qty;
  p.money += o.price; q.money -= o.price;
  const name = it.name.toLowerCase();
  tell(world, q, `+${o.qty} ${name}${o.price ? ` · −${o.price} €` : ""}`, "#7fe08a");
  tell(world, p, `−${o.qty} ${name}${o.price ? ` · +${o.price} €` : ""}`, "#7fe08a");
  gesture(world, p, q, "greet", o.price ? "Un placer hacer negocios." : "Cortesía de la casa.", "greet");
}
function acceptGang(world, q, p, o) {
  const g = o.gang, G = GANGS[g];
  if (!G || p.gang !== g) return;
  if (q.gang) { tell(world, q, "Ya tienes banda", "#ff6b6b"); return; }
  if (repWith(q, g) <= GANG_REP.hostile) { tell(world, q, `${G.short} no te quiere ni en pintura`, "#ff6b6b"); return; }
  q.gangRep = q.gangRep || {};
  q.gangRep[g] = Math.max(repWith(q, g), GANG_REP.invite);
  q.gang = g; q.gangHide = false; q.gangDay = dayOf(world);
  for (const x of GANG_IDS) if (isRival(g, x)) gainGangRep(world, q, x, -10, true);
  addFloat(world, q, -30, `¡Eres de ${G.name}!`, G.colors.accent);
  tell(world, p, `${q.name} ya es de ${G.short}`, G.colors.accent);
  q.notices.push({ speaker: { name: G.leader.name, color: G.colors.accent }, text: `Así que vienes de parte de ${p.name}... Bienvenido a ${G.name}. ` +
    `Desde hoy llevas nuestros colores: ${G.perk.text}. Y ojo, que ahora sus rivales también son los tuyos.` });
}
function acceptHome(world, q, p, o) {
  const L = listingById(o.home), h = world.homes && world.homes[o.home];
  if (!L || !h || h.owner !== p.id || h.rented) return;
  h.guests = { ...(h.guests || {}), [q.id]: true };
  const sign = (world.homePoints || []).find(s => s.use === "sign" && s.id === L.portal);   // el buzón de su portal
  if (sign) setWaypoint(q, sign, `Casa de ${p.name}`);
  tell(world, q, "Invitación aceptada: mira el mapa", ME_COLOR);
  tell(world, p, `${q.name} va para tu casa`, ME_COLOR);
}

/* ---------- Opciones ---------- */
export const SOCIAL_OPTIONS = {
  socialMenu(world, p, { pid }) { const q = other(world, p, pid); if (q) socialMenu(world, p, q); },
  socialNumero(world, p, { pid }) { const q = other(world, p, pid, 400); if (q) darNumero(world, p, q); },   // el móvil (sim/movil.js)

  socialGestures(world, p, { pid }) {
    const q = other(world, p, pid);
    if (q) openDialog(p, speakerOfP(q), "¿Qué gesto le haces?", [...GESTURES.map(g => opt(g.label, "socialGesture", { g: g.key })), back(pid)], { pid });
  },
  socialGesture(world, p, { pid, g }) {
    const q = other(world, p, pid), G = GESTURES.find(x => x.key === g);
    if (!q || !G) return;
    gesture(world, p, q, G.act, G.say, G.mood);
    if (g === "cinco") {
      // Si el otro también te ha chocado hace poco: ¡choque!
      if (q.five && q.five.to === p.id && world.time - q.five.at < 6) {
        addFloat(world, p, -44, "¡Chócala! ✋", "#ffd34d"); addFloat(world, q, -44, "¡Chócala! ✋", "#ffd34d");
        world.events.push({ type: "sound", name: "golpe", x: p.x, y: p.y, area: p.area || "street" });
        q.five = null;
      } else p.five = { to: q.id, at: world.time };
    }
    if (g === "peineta") addFloat(world, q, -30, `${p.name} te hace una peineta`, "#ffb347");
  },

  socialPhrases(world, p, { pid }) {
    const q = other(world, p, pid);
    if (q) openDialog(p, speakerOfP(q), "¿Qué le dices?", [...PHRASES.map((ph, i) => opt(`«${ph[0]}»`, "socialPhrase", { i })), back(pid)], { pid });
  },
  socialPhrase(world, p, { pid, i }) {
    const q = other(world, p, pid, 400), ph = PHRASES[i];
    if (!ph) return;
    if (q) gesture(world, p, q, ph[1] === "fight" ? "insult" : "greet", ph[0], ph[1]);
    else p.say = { text: ph[0], mood: ph[1], at: world.time, until: world.time + 2.4 };
    world.events.push({ type: "chat", id: p.id, name: p.name, text: ph[0], x: p.x, y: p.y, area: p.area || "street" });
  },

  socialMoney(world, p, { pid }) {
    const q = other(world, p, pid);
    if (!q) return;
    const amounts = [10, 50, 100, 500].filter(a => a <= p.money);
    if (!amounts.length) { addFloat(world, p, -24, "No llevas ni para un café", "#ddd"); return; }
    openDialog(p, speakerOfP(q), `Llevas ${p.money} €. ¿Cuánto le das?`, [...amounts.map(a => opt(`${a} €`, "socialGiveMoney", { amount: a })), back(pid)], { pid });
  },
  socialGiveMoney(world, p, { pid, amount }) {
    const q = other(world, p, pid), a = Math.floor(Number(amount));
    if (!q || !(a > 0) || a > p.money) return;
    p.money -= a; q.money += a;
    gesture(world, p, q, "greet", "Toma, invita la casa.", "greet");
    tell(world, p, `−${a} € para ${q.name}`, "#ffb347");
    tell(world, q, `+${a} € de ${p.name}`, "#7fe08a");
  },

  socialGoods(world, p, { pid }) {
    const q = other(world, p, pid);
    if (!q) return;
    const items = Object.keys(ITEMS).filter(k => p.inv[k] > 0).slice(0, 5);
    if (!items.length) { addFloat(world, p, -24, "No llevas nada encima", "#ddd"); return; }
    openDialog(p, speakerOfP(q), "¿Qué le pasas?", [...items.map(k => opt(`${ITEMS[k].name} (llevas ${p.inv[k]})`, "socialGoodsItem", { item: k })), back(pid)], { pid });
  },
  socialGoodsItem(world, p, { pid, item }) {
    const q = other(world, p, pid), it = ITEMS[item];
    if (!q || !it || !(p.inv[item] > 0)) return;
    const n = p.inv[item], unit = sellPrice(world, item);
    const o = [opt(`1 por ${unit} € (precio de calle)`, "socialOffer", { item, qty: 1, price: unit })];
    if (n > 1) o.push(opt(`Todo (${n}) por ${unit * n} €`, "socialOffer", { item, qty: n, price: unit * n }));
    o.push(opt(`${n > 1 ? "Todo" : "1"} a precio de colega (${Math.round(unit * n * 0.7)} €)`, "socialOffer", { item, qty: n, price: Math.round(unit * n * 0.7) }));
    o.push(opt(`Regalárselo (${n})`, "socialOffer", { item, qty: n, price: 0 }));
    o.push(back(pid));
    openDialog(p, speakerOfP(q), `${it.name}: en la calle se paga a unos ${unit} € la unidad. ¿Cómo se lo dejas?`, o, { pid });
  },
  socialOffer(world, p, { pid, item, qty, price }) {
    const q = other(world, p, pid);
    qty = Math.floor(Number(qty)); price = Math.max(0, Math.floor(Number(price)));
    if (!q || !ITEMS[item] || !(qty > 0) || (p.inv[item] || 0) < qty || !Number.isFinite(price)) return;
    if (makeOffer(world, p, q, { kind: "goods", item, qty, price })) gesture(world, p, q, "greet", price ? "¿Te interesa?" : "Toma, pa' ti.", "greet");
  },

  socialInvite(world, p, { pid }) {
    const q = other(world, p, pid);
    if (!q) return;
    const o = [];
    if (p.gang && GANGS[p.gang]) {
      const ok = repWith(p, p.gang) >= SOCIAL.gangMinRank;
      o.push(opt(ok ? `A ${GANGS[p.gang].name} (avalarle)` : `A ${GANGS[p.gang].name} (hay que ser ${"Soldado"} o más)`, "socialInviteGang"));
    }
    const homes = (p.homes || []).filter(id => world.homes && world.homes[id] && !world.homes[id].rented).slice(0, 3);
    for (const id of homes) {
      const L = listingById(id);
      o.push(opt(`A tu ${TIERS[L.tier].name.toLowerCase()} (${L.label})`, "socialInviteHome", { home: id }));
    }
    if (!o.length) { addFloat(world, p, -24, "No tienes banda ni casa a la que invitar", "#ddd"); return; }
    openDialog(p, speakerOfP(q), "¿A dónde le invitas?", [...o, back(pid)], { pid });
  },
  socialInviteGang(world, p, { pid }) {
    const q = other(world, p, pid);
    if (!q || !p.gang || !GANGS[p.gang]) return;
    const G = GANGS[p.gang];
    if (repWith(p, p.gang) < SOCIAL.gangMinRank) { addFloat(world, p, -24, `Aún eres ${rankOf(p).name}: nadie te hace caso`, "#ff6b6b"); return; }
    if (q.gang) { addFloat(world, p, -24, q.gang === p.gang ? "Ya es de los tuyos" : "Ya tiene banda", "#ddd"); return; }
    if (hostileTo(q, p.gang) && repWith(q, p.gang) <= GANG_REP.hostile) { addFloat(world, p, -24, `${G.short} no le traga`, "#ff6b6b"); return; }
    makeOffer(world, p, q, { kind: "gang", gang: p.gang });
  },
  socialInviteHome(world, p, { pid, home }) {
    const q = other(world, p, pid), h = world.homes && world.homes[home];
    if (!q || !h || h.owner !== p.id || h.rented) return;
    makeOffer(world, p, q, { kind: "home", home });
  },

  socialAccept(world, q, { offerId }) {
    const o = takeOffer(q, offerId);
    if (!o) return;
    const p = world.players[o.from];
    if (!online(p) || !sameArea(p, q) || dist(p, q) > SOCIAL.keep) {
      if (o.kind !== "home" || !online(p)) { tell(world, q, "Se ha ido", "#ddd"); return; }
    }
    if (o.kind === "goods") acceptGoods(world, q, p, o);
    else if (o.kind === "gang") acceptGang(world, q, p, o);
    else if (o.kind === "home") acceptHome(world, q, p, o);
  },
  socialDecline(world, q, { offerId }) {
    const o = takeOffer(q, offerId);
    if (!o) return;
    tell(world, world.players[o.from], `${q.name} dice que no`, "#ffb347");
  },

  // Entrar en la casa de otro jugador que te ha invitado (cartel de la puerta, ver sim/properties.js)
  homeGuestEnter(world, p, { homeId }) {
    const L = listingById(homeId), h = world.homes && world.homes[homeId];
    if (!L || !h || h.rented || !(h.guests && h.guests[p.id])) return;
    const cop = policeSees(world, p);
    if (cop && !p.wanted && p.heat >= CACHEO_HEAT && p.cacheoCd <= 0) { startCacheo(world, p, cop); return; }
    enterBuilding(world, p, L.homeBid);
  },
};

// Opciones del cartel cuando la casa es de otro y te ha invitado (lo llama talkHome)
export function guestHomeOptions(world, p, L, h) {
  if (!h || h.rented || !(h.guests && h.guests[p.id])) return null;
  return [opt(`Entrar (te ha invitado ${h.ownerName})`, "homeGuestEnter", { homeId: L.id }), opt("Ahora no")];
}

/* ---------- Chat (Enter) ---------- */
export function chat(world, p, raw) {
  if (typeof raw !== "string") return;
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, SOCIAL.chatMax);
  if (!text || (p.chatAt != null && p.chatAt <= world.time && world.time - p.chatAt < SOCIAL.chatGap)) return;
  p.chatAt = world.time;
  p.say = { text, mood: "chat", at: world.time, until: world.time + 3 + text.length * 0.06 };
  world.events.push({ type: "chat", id: p.id, name: p.name, text, x: p.x, y: p.y, area: p.area || "street" });
}

/* ---------- Avance: enseñar y caducar ofertas ---------- */
export function tickSocial(world, dt) {
  for (const q of Object.values(world.players)) {
    const o = q.offer;
    if (!o) continue;
    if (o.until <= world.time || !online(q)) {
      if (q.dialog && q.dialog.ctx && q.dialog.ctx.offerId === o.id) q.dialog = null;
      q.offer = null;
      tell(world, world.players[o.from], `${q.name} no contesta`, "#ddd");
      continue;
    }
    if (!o.shown && !q.dialog && !q.wanted) showOffer(world, q);
  }
}
