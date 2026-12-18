/* =====================================================================
   PROPIEDADES: el mercado de viviendas del barrio.
   Datos (categorías, portales, viviendas, interiores): data/properties.js

   Cada portal tiene varias viviendas. Cada vivienda es de UNA persona:
     - De la inmobiliaria (no sale en world.homes): se puede comprar o alquilar.
     - De un jugador: nadie más puede comprarla. El dueño puede vivir en ella,
       ponerla en alquiler (vive un inquilino bot hasta que la alquila un
       jugador, que entonces vive en ella y le paga a él) o ponerla en venta.
     - En venta (online): durante 24 h cualquier jugador puede comprarla al
       precio que puso el dueño. Si nadie la compra, la inmobiliaria se la
       queda pagando el AGENCY_BUY de su valor y vuelve a estar a la venta.
   En el centro está "La casa de el boss", que nace a nombre de Ruxen.

   Estado (todo serializable; online lo guarda el servidor, ver server/index.js):
     world.homes[id] = { owner, ownerName, paid, since, guests?,
                         rent: null | { tenant, tenantName, t, earned },   // tenant null = inquilino bot
                         sale: null | { price, until },                     // until: Date.now() en ms
                         rented }                                           // = !!rent (lo leen social.js y los renders)
     world.homeBank[pid] = { money, notes }   cobros para quien no está en el barrio
     world.homePoints = buzones de los portales (use "sign") y camas (use "bed")
     player.homes = ["viv-12-0", ...]  viviendas suyas · player.rentHome = la que tiene alquilada
   El escondite de cada vivienda es un alijo normal (sim/stashes.js) con acceso
   "owner": lo usa quien vive en ella (el dueño o su inquilino).
   ===================================================================== */
import { CACHEO_HEAT, T, PH } from "../config.js";
import { DAY_LENGTH } from "../data/economy.js";
import { NARRATOR } from "../data/characters.js";
import {
  TIERS, LISTINGS, PORTALS, listingById, portalById, listingByHomeBid, HOME_STASH_DEFS, homeTitle,
  RENT_PERIOD, RENT_YIELD_DAY, WAKE_HOUR, BOSS_ID, BOSS_OWNER, BOSS_PRICE,
} from "../data/properties.js";
import { getInterior, areaOf, STREET } from "../data/interiorgen.js";
import { addFloat } from "./world.js";
import { hourOf } from "./player.js";
import { enterBuilding, leaveBuilding, hitsArea } from "./areas.js";
import { openDialog, say, opt } from "./dialog.js";
import { policeSees, startCacheo } from "./police.js";
import { guestHomeOptions } from "./social.js";
import { tickStashes, getStash, stashTotal } from "./stashes.js";

export const AGENCY = { name: "Inmobiliaria Turia", color: "#4fc3f7" };
const HOME_COLOR = "#4fc3f7";
const BOSS_COLOR = "#ffd34d";
export const HOMES_V = 2;                    // versión del mercado (partidas de antes: se migran)
export const SALE_HOURS = 24;                // tiempo que una vivienda está en venta entre jugadores
export const AGENCY_BUY = 0.9;               // si nadie la compra, la inmobiliaria paga el 90 % de su valor
const SALE_MULTS = [1, 1.25, 1.5, 2];        // precios que puedes pedir (sobre su valor)

// 26150 → "26.150 €"
export const euros = n => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
export const rentPerPeriod = L => Math.max(1, Math.round(L.price * RENT_YIELD_DAY * RENT_PERIOD / DAY_LENGTH));
const nowMs = () => Date.now();
const hoursLeft = until => Math.max(0, (until - nowMs()) / 3600000);
const leftText = until => { const h = hoursLeft(until); return h >= 1 ? `${Math.floor(h)} h y ${Math.floor((h % 1) * 60)} min` : `${Math.max(1, Math.ceil(h * 60))} min`; };
const present = (world, pid) => { const p = pid && world.players[pid]; return p && p.status !== "offline" ? p : null; };
const tierName = L => L.name || TIERS[L.tier].name;
const speakerFor = L => L.boss ? { name: L.name, color: BOSS_COLOR } : { name: TIERS[L.tier].name, color: HOME_COLOR };

/* ---------- Puesta en marcha (también para partidas guardadas de antes) ---------- */
export function ensureHomes(world) {
  if (world.homesV === HOMES_V && world.homePoints) return;
  if (!world.homesV) migrateOldHomes(world);      // -1: recién cargado del servidor (ver loadHomesState)
  world.homes = world.homes || {};
  world.homeBank = world.homeBank || {};
  world.homePoints = [];
  for (const P of PORTALS) {
    world.homePoints.push({ id: P.id, kind: "home", use: "sign", area: STREET, x: P.sign.x, y: P.sign.y,
      name: "", boss: !!P.boss, count: P.homes.length, forSale: true, owners: [], tenants: [], list: [] });
  }
  for (const L of LISTINGS) {
    const I = getInterior(L.homeBid);
    if (I.anchors.bed) world.homePoints.push({ id: `cama-${L.n}`, kind: "home", use: "bed", home: L.id,
      area: I.id, x: I.anchors.bed[0], y: I.anchors.bed[1], name: "Cama" });
  }
  // Escondite de cada vivienda, al fondo de su interior
  world.stashPoints = world.stashPoints.filter(s => !String(s.id).startsWith("hogar-"));
  for (const d of HOME_STASH_DEFS) {
    const L = listingById(d.home), I = getInterior(L.homeBid);
    world.stashPoints.push({ id: d.id, kind: "stash", name: d.name, area: I.id, x: I.anchors.back[0], y: I.anchors.back[1] });
  }
  // La casa de el boss nace a nombre de Ruxen (solo la primera vez: si la vende, es del que la compre)
  if (!world.homesSeeded) {
    if (listingById(BOSS_ID) && !world.homes[BOSS_ID]) world.homes[BOSS_ID] = newOwner("u:" + BOSS_OWNER.key, BOSS_OWNER.name, BOSS_PRICE, world);
    world.homesSeeded = true;
  }
  world.homesV = HOMES_V;
  syncPlayers(world);
  refreshSigns(world);
}

// Partidas de antes (casas "casa-N" sueltas): se devuelve lo pagado y lo que había en el escondite
function migrateOldHomes(world) {
  if (!world.homes) return;
  for (const id of Object.keys(world.homes)) {
    if (listingById(id)) continue;
    const h = world.homes[id];
    const p = world.players[h.owner];
    if (p) {
      p.money += h.paid || 0;
      p.notices = p.notices || [];
      p.notices.push({ speaker: AGENCY, text: `Hemos reorganizado el barrio: ahora cada portal tiene varias viviendas. Te devolvemos lo que pagaste por tu casa (${euros(h.paid || 0)}) y lo que guardabas allí. Pásate por los buzones de los portales para elegir otra.` });
    }
    delete world.homes[id];
  }
  for (const key of Object.keys(world.stashes || {})) {
    if (!key.startsWith("hogar-")) continue;
    const s = world.stashes[key], p = world.players[s.owner];
    if (p) giveBack(p, s);
    delete world.stashes[key];
  }
  for (const p of Object.values(world.players)) { p.homes = []; p.rentHome = null; }
}

const newOwner = (pid, name, paid, world) => ({ owner: pid, ownerName: name, paid, since: world.time, rent: null, sale: null, rented: false });

/* ---------- Quién es quién ---------- */
export const ownsHome = (p, id) => !!(p.homes && p.homes.includes(id));
// ¿Vive aquí? (el dueño si no la tiene alquilada, o su inquilino)
export function livesIn(world, p, id) {
  const h = (world.homes || {})[id];
  if (!h) return false;
  if (h.rent) return h.rent.tenant === p.id;
  return h.owner === p.id;
}
export const homeOfArea = area => {
  const bid = area && area !== STREET ? Number(area.slice(1)) : -1;
  return listingByHomeBid(bid);
};

// player.homes y player.rentHome salen de world.homes (así nunca se desincronizan)
function syncPlayers(world) {
  const own = {}, rent = {};
  for (const id in world.homes) {
    const h = world.homes[id];
    if (h.owner) (own[h.owner] || (own[h.owner] = [])).push(id);
    if (h.rent && h.rent.tenant) rent[h.rent.tenant] = id;
  }
  for (const p of Object.values(world.players)) {
    const mine = own[p.id] || [];
    if (!p.homes || p.homes.length !== mine.length || mine.some((id, i) => p.homes[i] !== id)) p.homes = mine;
    const r = rent[p.id] || null;
    if ((p.rentHome || null) !== r) p.rentHome = r;
  }
}

// Estado de una vivienda para el buzón: "venta" | "alquiler" | "ocupada" | "privada" | "subasta"
function unitState(world, L) {
  const h = world.homes[L.id];
  if (!h) return { st: "libre", who: "Inmobiliaria Turia", price: L.price, rent: rentPerPeriod(L) };
  if (h.sale) return { st: "venta", who: h.ownerName, owner: h.owner, price: h.sale.price, until: h.sale.until };
  if (h.rent && !h.rent.tenant) return { st: "alquiler", who: h.ownerName, owner: h.owner, rent: rentPerPeriod(L) };
  if (h.rent) return { st: "alquilada", who: h.ownerName, owner: h.owner, tenant: h.rent.tenant, tenantName: h.rent.tenantName };
  return { st: "privada", who: h.ownerName, owner: h.owner };
}

// Texto del buzón y datos que leen los renders (viajan en online con homePoints)
function refreshSigns(world) {
  for (const pt of world.homePoints) {
    if (pt.use !== "sign") continue;
    const P = portalById(pt.id);
    if (!P) continue;
    const owners = [], tenants = [], list = [];
    let free = 0, firstFree = null;
    for (const id of P.homes) {
      const L = listingById(id), u = unitState(world, L);
      if (u.owner) owners.push(u.owner);
      if (u.tenant) tenants.push(u.tenant);
      const buyable = u.st === "libre" || u.st === "venta" || u.st === "alquiler";
      if (buyable) { free++; if (!firstFree) firstFree = id; }
      const who = u.st === "libre" ? "SE VENDE / SE ALQUILA"
        : u.st === "venta" ? `${u.who} la vende · ${euros(u.price)}`
        : u.st === "alquiler" ? `de ${u.who} · SE ALQUILA`
        : u.st === "alquilada" ? `de ${u.who} · vive ${u.tenantName}`
        : `de ${u.who}`;
      list.push({ id, label: L.label, tier: L.tier, st: u.st, owner: u.owner || null, tenant: u.tenant || null, text: `${L.boss ? L.name : `${L.label} · ${TIERS[L.tier].name}`}: ${who}` });
    }
    let name;
    if (P.boss) {
      const u = list[0];
      name = u.st === "venta" ? `${L0(P).name} · EN VENTA · ${euros(unitState(world, L0(P)).price)}`
        : u.st === "libre" ? `${L0(P).name} · SE VENDE · ${euros(L0(P).price)}`
        : `${L0(P).name} · de ${unitState(world, L0(P)).who}`;
    } else {
      name = `Portal · ${P.homes.length} viviendas${free ? ` · ${free} libre${free > 1 ? "s" : ""}` : " · todo ocupado"}`;
    }
    const key = JSON.stringify(list);
    if (pt.name !== name) pt.name = name;
    if (pt.listKey !== key) { pt.listKey = key; pt.list = list; pt.owners = owners; pt.tenants = tenants; }
    pt.forSale = free > 0;
    pt.firstFree = firstFree;
  }
}
const L0 = P => listingById(P.homes[0]);

/* ---------- Dinero que va a otro jugador (esté o no en el barrio) ---------- */
// (a quien está desconectado no se le toca el personaje: lo suyo espera en world.homeBank)
const bankOf = (world, pid) => world.homeBank[pid] || (world.homeBank[pid] = { money: 0, notes: [], inv: {} });
function credit(world, pid, amount, note, float) {
  if (!pid || !(amount > 0)) return;
  const p = present(world, pid);
  if (p) {
    p.money += amount;
    if (float && p.status === "playing") addFloat(world, p, -40, float, HOME_COLOR);
    if (note) (p.notices = p.notices || []).push({ speaker: AGENCY, text: note });
    return;
  }
  const b = bankOf(world, pid);
  b.money += amount;
  if (note) { b.notes.push(note); if (b.notes.length > 8) b.notes.shift(); }
}
function notice(world, pid, text) {
  const p = present(world, pid);
  if (p) (p.notices = p.notices || []).push({ speaker: AGENCY, text });
  else if (pid) { const b = bankOf(world, pid); b.notes.push(text); if (b.notes.length > 8) b.notes.shift(); }
}
function payBank(world) {
  for (const pid in world.homeBank) {
    const p = world.players[pid];
    if (!p || p.status === "offline") continue;
    const b = world.homeBank[pid];
    delete world.homeBank[pid];
    for (const k in b.inv || {}) if (b.inv[k] > 0) p.inv[k] = (p.inv[k] || 0) + b.inv[k];
    if (b.money > 0) { p.money += b.money; addFloat(world, p, -40, `+${euros(b.money)} (inmobiliaria)`, HOME_COLOR); }
    if (b.notes.length) (p.notices = p.notices || []).push({ speaker: AGENCY, text: `Mientras no estabas: ${b.notes.join(" ")}${b.money > 0 ? ` En total te hemos ingresado ${euros(b.money)}.` : ""}` });
  }
}

// Lo que había en el escondite vuelve a la persona (dinero y género)
function giveBack(p, s) {
  if (!p || !s) return;
  p.inv = p.inv || {};
  p.money += s.money || 0;
  for (const k in s.inv || {}) if (s.inv[k] > 0) p.inv[k] = (p.inv[k] || 0) + s.inv[k];
}
function emptyHomeStash(world, L, pid) {
  const key = `${HOME_STASH_DEFS[L.n].id}:${pid}`, s = world.stashes[key];
  if (!s) return;
  const p = present(world, pid);
  if (p) giveBack(p, s);
  else { const b = bankOf(world, pid); giveBack(b, s); }   // lo recoge al volver (payBank)
  delete world.stashes[key];
}

function kickOut(world, L, only = null) {
  const area = areaOf(L.homeBid);
  for (const q of Object.values(world.players)) if (q.area === area && (!only || q.id === only)) { leaveBuilding(world, q); q.dialog = null; }
}

/* ---------- Diálogos ---------- */
export function talkHome(world, p, pt) {
  ensureHomes(world);
  if (pt.use === "bed") return talkBed(world, p, pt);
  const P = portalById(pt.id);
  if (!P) return;
  if (P.homes.length === 1) return talkUnit(world, p, listingById(P.homes[0]));
  // Buzones del portal: una línea por vivienda, con de quién es
  const opts = P.homes.map(id => {
    const L = listingById(id), u = unitState(world, L);
    const tag = u.owner === p.id ? " (TUYA)" : u.tenant === p.id ? " (vives aquí)" : "";
    const st = u.st === "libre" ? `libre · ${euros(L.price)}`
      : u.st === "venta" ? `en venta · ${euros(u.price)}`
      : u.st === "alquiler" ? `de ${u.who} · se alquila`
      : u.st === "alquilada" ? `de ${u.who} · vive ${u.tenantName}`
      : `de ${u.who}`;
    return opt(`${L.label} · ${TIERS[L.tier].name} — ${st}${tag}`, "homeUnit", { homeId: id });
  });
  opts.push(opt("Nada"));
  const b = P.bid;
  openDialog(p, { name: "Buzones del portal", color: HOME_COLOR },
    `Una fila de buzones con nombres escritos a boli. ${P.homes.length} viviendas en este portal. ¿Cuál miras?`, opts, { portal: P.id, bid: b });
}

function talkUnit(world, p, L) {
  const t = TIERS[L.tier], h = world.homes[L.id], sp = speakerFor(L);
  const title = homeTitle(L);
  const extras = `Escondite de ${t.cap} huecos (riesgo ${t.riskLabel})${t.grow ? ", sitio para cultivar" : ""}${t.safe ? ", caja fuerte" : ""}.`;
  const rentTxt = `${euros(rentPerPeriod(L))} cada cuarto de día`;

  // De la inmobiliaria: comprar o alquilar
  if (!h) {
    const why = p.rep < t.rep ? ` (Para comprar piden reputación ${t.rep}; tienes ${p.rep}.)` : "";
    const opts = [opt(`Comprar (${euros(L.price)})`, "buyHome")];
    opts.push(opt(`Alquilar (${rentTxt})`, "rentHome"));
    opts.push(opt("Nada"));
    openDialog(p, AGENCY, `${title}. ${t.blurb} Precio: ${euros(L.price)}. O de alquiler: ${rentTxt}.${why} ${extras}`, opts, { homeId: L.id });
    return;
  }

  // Tuya
  if (h.owner === p.id) {
    const opts = [];
    let text;
    if (h.sale) {
      text = `${title}. Está EN VENTA por ${euros(h.sale.price)}. Quedan ${leftText(h.sale.until)}: si nadie la compra, la inmobiliaria te la paga a ${euros(L.price * AGENCY_BUY)}.`;
      opts.push(opt("Entrar en casa", "enterHome"));
      opts.push(opt("Quitarla de la venta", "unsellHome"));
    } else if (h.rent && h.rent.tenant) {
      text = `${title}. Vive ${h.rent.tenantName} de alquiler y te paga ${rentTxt}. Llevas cobrados ${euros(h.rent.earned)}.`;
      opts.push(opt(`Echar a ${h.rent.tenantName}`, "evictHome"));
    } else if (h.rent) {
      text = `${title}. Está en alquiler: de momento vive un inquilino de la inmobiliaria (${rentTxt} mientras estés por el barrio). Si la alquila un jugador, el inquilino se va y te paga él. Llevas cobrados ${euros(h.rent.earned)}.`;
      opts.push(opt("Quitarla del alquiler", "evictHome"));
    } else {
      text = L.boss ? `${title}. Tu casa, boss. Vale ${euros(L.price)}. Aquí no entra la Local ni con orden judicial.`
        : `${title}. Tu casa. Vale ${euros(L.price)}. Aquí no entra la Local sin orden judicial.`;
      opts.push(opt("Entrar en casa", "enterHome"));
      opts.push(opt(`Ponerla en alquiler (${rentTxt})`, "rentOutHome"));
      opts.push(opt(world.online ? "Ponerla en venta (24 h)" : `Vender a la inmobiliaria (${euros(L.price * AGENCY_BUY)})`, world.online ? "saleMenu" : "sellHome"));
    }
    opts.push(opt("Nada"));
    openDialog(p, { name: L.boss ? `${L.name} (tuya)` : `Tu ${t.name.toLowerCase()}`, color: L.boss ? BOSS_COLOR : HOME_COLOR }, text, opts, { homeId: L.id });
    return;
  }

  // Vives aquí de alquiler
  if (h.rent && h.rent.tenant === p.id) {
    openDialog(p, sp, `${title}, de ${h.ownerName}. Vives aquí de alquiler: ${rentTxt}. Próximo pago en ${Math.ceil(h.rent.t)} s.`,
      [opt("Entrar en casa", "enterHome"), opt("Dejar el alquiler", "leaveRentHome"), opt("Nada")], { homeId: L.id });
    return;
  }

  // De otra persona
  const opts = [];
  const guest = guestHomeOptions(world, p, L, h);    // te han invitado (sim/social.js)
  if (guest) opts.push(...guest.slice(0, -1));
  let text = `${title}. Es de ${h.ownerName}.`;
  if (h.sale) {
    text += ` La vende por ${euros(h.sale.price)} (quedan ${leftText(h.sale.until)}; si nadie la compra, se la queda la inmobiliaria).`;
    if (p.rep < t.rep) text += ` Piden reputación ${t.rep}; tienes ${p.rep}.`;
    opts.push(opt(`Comprársela a ${h.ownerName} (${euros(h.sale.price)})`, "buyHome"));
  }
  if (h.rent && !h.rent.tenant) {
    text += ` Se alquila: ${rentTxt}. Ahora vive un inquilino de paso que se irá si la alquilas tú.`;
    opts.push(opt(`Alquilársela a ${h.ownerName} (${rentTxt})`, "rentHome"));
  } else if (h.rent) {
    text += ` Vive ${h.rent.tenantName} de alquiler.`;
  }
  if (!opts.length) {
    say(p, sp, h.rent ? `${text} Por la mirilla te miran mal.` : `${text} Llamas al timbre... y no abre nadie.`);
    return;
  }
  opts.push(opt("Nada"));
  openDialog(p, sp, `${text} ${extras}`, opts, { homeId: L.id });
}

function talkBed(world, p, pt) {
  if (!livesIn(world, p, pt.home)) { say(p, NARRATOR, "Esa cama no es tuya. Ni se te ocurra."); return; }
  const opts = [];
  if (!world.online) opts.push(opt(`Dormir hasta las ${WAKE_HOUR}:00`, "sleepHome"));
  opts.push(opt("Echar una cabezadita", "restHome"));
  opts.push(opt("Nada"));
  const L = listingById(pt.home);
  openDialog(p, { name: "Cama", color: HOME_COLOR },
    L.tier === "pisucho" || L.tier === "habitacion" ? "Un colchón que ha visto cosas. Huele a humedad, pero es tu colchón."
      : L.boss ? "Cama king size con sábanas de seda. Hasta el colchón tiene escolta." : "Tu cama. Aquí nadie te busca.",
    opts, { homeId: pt.home });
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
function homeCtx(world, homeId) {
  const L = listingById(homeId);
  return L ? { L, t: TIERS[L.tier], h: world.homes[L.id] } : null;
}

// Fin de un alquiler de un jugador: se lleva lo suyo y la casa queda libre
function endTenancy(world, L, h, why) {
  const pid = h.rent && h.rent.tenant;
  if (!pid) return;
  emptyHomeStash(world, L, pid);
  kickOut(world, L, pid);
  if (why) notice(world, pid, why);
  if (h.owner) h.rent = null;
  else delete world.homes[L.id];          // de la inmobiliaria: vuelve a estar libre
  h.rented = !!h.rent;
}

// Venta cerrada: pasa a otro dueño (o vuelve a la inmobiliaria si buyer es null)
function transfer(world, L, h, buyer) {
  emptyHomeStash(world, L, h.owner);
  kickOut(world, L);
  if (buyer) world.homes[L.id] = newOwner(buyer.id, buyer.name || "alguien", h.sale ? h.sale.price : L.price, world);
  else delete world.homes[L.id];
}

export const HOME_OPTIONS = {
  homeUnit(world, p, { homeId }) {
    const L = listingById(homeId);
    if (L) talkUnit(world, p, L);
  },

  buyHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c) return;
    const { L, t, h } = c;
    if (h && !h.owner && h.rent) { say(p, AGENCY, `Ahora mismo vive ${h.rent.tenantName} de alquiler. Hasta que no lo deje, no se vende.`); return; }
    if (h && (!h.sale || h.owner === p.id)) { say(p, AGENCY, "Esa vivienda ya tiene dueño. Las cosas de palacio van despacio, pero esta ya está vendida."); return; }
    const price = h ? h.sale.price : L.price;
    if (p.rep < t.rep) {
      say(p, AGENCY, `Uy, para esta casa pedimos referencias. Vuelve cuando te conozca más gente en el barrio (reputación ${t.rep}).`);
      return;
    }
    if (p.money < price) {
      say(p, AGENCY, `Te faltan ${euros(price - p.money)}. Aquí no aceptamos "te lo pago la semana que viene".`);
      return;
    }
    p.money -= price;
    if (h) {
      const seller = h.owner, sellerName = h.ownerName;
      credit(world, seller, price, `${p.name || "Alguien"} te ha comprado ${L.boss ? L.name : `tu ${t.name.toLowerCase()} (${L.label})`} por ${euros(price)}.`, `+${euros(price)} venta`);
      if (h.rent && !h.rent.tenant) h.rent = null;
      transfer(world, L, h, p);
      world.homes[L.id].paid = price;
      world.events.push({ type: "homeSold", home: L.id, from: sellerName, to: p.name, price });
    } else {
      world.homes[L.id] = newOwner(p.id, p.name || "ti", price, world);
      // si vivía alguien de alquiler de la inmobiliaria, no se compra (ver talkUnit)
    }
    syncPlayers(world);
    p.rep += t.repGain;
    refreshSigns(world);
    addFloat(world, p, -26, `−${euros(price)} · ¡casa nueva!`, HOME_COLOR);
    let text = `¡Enhorabuena! Las llaves de ${L.boss ? L.name : `${t.name.toLowerCase()} (${L.label})`} son tuyas. +${t.repGain} de reputación.`;
    if (t.heat > 0) {
      p.heat = Math.min(100, p.heat + t.heat);
      text += ` Eso sí: pagar ${euros(price)} en billetes de 50 no pasa desapercibido. Alguien estará haciendo preguntas (+calor).`;
    }
    openDialog(p, AGENCY, text, [opt("Entrar en casa", "enterHome"), opt("Luego")], { homeId: L.id });
  },

  // Alquilar una vivienda (a la inmobiliaria o a otro jugador): el primer pago, por adelantado
  rentHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c) return;
    const { L, h } = c;
    const free = !h || (h.rent && !h.rent.tenant && h.owner !== p.id && !h.sale);
    if (!free) { say(p, AGENCY, "Esa ya no se alquila. Llegas tarde: aquí los pisos vuelan."); return; }
    if (p.rentHome) { const R = listingById(p.rentHome); say(p, AGENCY, `Ya vives de alquiler en ${R ? homeTitle(R) : "otro sitio"}. Deja ese primero, que no eres un fondo buitre.`); return; }
    const amount = rentPerPeriod(L);
    if (p.money < amount) { say(p, AGENCY, `Para entrar hay que pagar el primer mes por adelantado: ${euros(amount)}. Y no lo tienes.`); return; }
    p.money -= amount;
    let rec = h;
    if (!rec) rec = world.homes[L.id] = { owner: null, ownerName: AGENCY.name, paid: 0, since: world.time, rent: null, sale: null, rented: false };
    rec.rent = { tenant: p.id, tenantName: p.name || "alguien", t: RENT_PERIOD, earned: (rec.rent && rec.rent.earned) || 0 };
    rec.rented = true;
    if (rec.owner) {
      rec.rent.earned += amount;
      credit(world, rec.owner, amount, `${p.name || "Alguien"} se ha ido a vivir de alquiler a ${L.boss ? L.name : `tu ${TIERS[L.tier].name.toLowerCase()} (${L.label})`}. El inquilino de paso se ha ido.`, `+${euros(amount)} alquiler`);
    }
    syncPlayers(world);
    refreshSigns(world);
    addFloat(world, p, -26, `−${euros(amount)} · ¡piso alquilado!`, HOME_COLOR);
    openDialog(p, rec.owner ? { name: rec.ownerName, color: HOME_COLOR } : AGENCY,
      `Hecho: ${homeTitle(L)} es tu casa mientras pagues ${euros(amount)} cada cuarto de día${rec.owner ? ` a ${rec.ownerName}` : ""}. Se cobra solo mientras estés por el barrio. Si no llegas, te echan.`,
      [opt("Entrar en casa", "enterHome"), opt("Luego")], { homeId: L.id });
  },

  leaveRentHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || !c.h.rent || c.h.rent.tenant !== p.id) return;
    const owner = c.h.owner;
    endTenancy(world, c.L, c.h, null);
    if (owner) {
      c.h.rent = { tenant: null, tenantName: "", t: RENT_PERIOD, earned: 0 };   // vuelve el inquilino bot
      c.h.rented = true;
      notice(world, owner, `${p.name || "Tu inquilino"} ha dejado ${homeTitle(c.L)}. Ha vuelto un inquilino de la inmobiliaria.`);
    }
    syncPlayers(world);
    refreshSigns(world);
    say(p, AGENCY, "Hecho: has dejado el piso. Lo que tenías en el escondite te lo has llevado.");
  },

  enterHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || !livesIn(world, p, homeId)) return;
    // Meterse en casa delante de la patrulla yendo "caliente" no cuela
    const cop = policeSees(world, p);
    if (cop && !p.wanted && p.heat >= CACHEO_HEAT && p.cacheoCd <= 0) { startCacheo(world, p, cop); return; }
    enterBuilding(world, p, c.L.homeBid);
  },

  rentOutHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || c.h.owner !== p.id || c.h.rent || c.h.sale) return;
    c.h.rent = { tenant: null, tenantName: "", t: RENT_PERIOD, earned: 0 };
    c.h.rented = true;
    kickOut(world, c.L);
    refreshSigns(world);
    say(p, AGENCY, `Hecho: la anunciamos para alquilar a ${euros(rentPerPeriod(c.L))} cada cuarto de día. Mientras ningún jugador la alquile, vive una pareja de Erasmus (te pagan mientras estés por el barrio). Mientras esté alquilada no puedes entrar (ni a tu escondite).`);
  },

  evictHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || c.h.owner !== p.id || !c.h.rent) return;
    if (c.h.rent.tenant) {
      const name = c.h.rent.tenantName;
      endTenancy(world, c.L, c.h, `${p.name || "El dueño"} te ha echado de ${homeTitle(c.L)}. Lo de tu escondite te lo hemos devuelto.`);
      say(p, { name, color: "#c9b8a0" }, "¡Pues vale! Ya me busco otro piso... ¡y me llevo la tostadora!");
    } else {
      c.h.rent = null; c.h.rented = false;
      say(p, { name: "Inquilinos", color: "#c9b8a0" }, "Vale, vale, ya nos vamos... ¡y nos llevamos la tostadora!");
    }
    syncPlayers(world);
    refreshSigns(world);
  },

  // Online: elegir precio de venta
  saleMenu(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || c.h.owner !== p.id || c.h.sale) return;
    if (c.h.rent) { say(p, AGENCY, "Con inquilinos dentro no hay quien la venda. Quítala del alquiler primero."); return; }
    const s = getStash(world, HOME_STASH_DEFS[c.L.n].id, p.id);
    if (s && (stashTotal(s) > 0 || s.money > 0 || s.grow)) { say(p, AGENCY, "Antes de venderla, vacía el escondite. No quiero saber qué guardas ahí, pero llévatelo."); return; }
    const opts = SALE_MULTS.map(m => opt(`${euros(c.L.price * m)}${m === 1 ? " (lo que vale)" : ` (+${Math.round((m - 1) * 100)} %)`}`, "sellHome", { mult: m }));
    opts.push(opt("Mejor no"));
    openDialog(p, AGENCY, `¿Por cuánto la pones? Durante ${SALE_HOURS} h cualquiera puede comprártela a ese precio. Si nadie la compra, nos la quedamos nosotros por ${euros(c.L.price * AGENCY_BUY)} (el ${Math.round(AGENCY_BUY * 100)} % de lo que vale).`, opts, { homeId });
  },

  sellHome(world, p, { homeId, mult }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || c.h.owner !== p.id || c.h.sale) return;
    if (c.h.rent) { say(p, AGENCY, "Con inquilinos dentro no hay quien la venda. Quítala del alquiler primero."); return; }
    const s = getStash(world, HOME_STASH_DEFS[c.L.n].id, p.id);
    if (s && (stashTotal(s) > 0 || s.money > 0 || s.grow)) { say(p, AGENCY, "Antes de venderla, vacía el escondite. No quiero saber qué guardas ahí, pero llévatelo."); return; }
    if (world.online) {
      const m = SALE_MULTS.includes(mult) ? mult : 1;
      const price = Math.round(c.L.price * m);
      c.h.sale = { price, until: nowMs() + SALE_HOURS * 3600000 };
      refreshSigns(world);
      world.events.push({ type: "homeOnSale", home: c.L.id, owner: p.name, price });
      say(p, AGENCY, `Puesta en venta por ${euros(price)}. Tienes un cartel en el portal durante ${SALE_HOURS} h. Si alguien la compra, el dinero te llega aunque no estés conectado.`);
      return;
    }
    // En local no hay más jugadores: la compra la inmobiliaria al momento
    const got = Math.floor(c.L.price * AGENCY_BUY);
    transfer(world, c.L, c.h, null);
    syncPlayers(world);
    refreshSigns(world);
    p.money += got;
    addFloat(world, p, -26, `+${euros(got)}`, "#7fe08a");
    say(p, AGENCY, `Vendida. Aquí tienes ${euros(got)}, menos nuestra comisión, que ya está descontada. Un placer.`);
  },

  unsellHome(world, p, { homeId }) {
    const c = homeCtx(world, homeId);
    if (!c || !c.h || c.h.owner !== p.id || !c.h.sale) return;
    c.h.sale = null;
    refreshSigns(world);
    say(p, AGENCY, "Quitada de la venta. Quien se lo pierde, se lo pierde.");
  },

  // Dormir (solo en local): la hora salta hasta la mañana, se enfría el calor y se guarda la partida
  sleepHome(world, p, { homeId }) {
    if (world.online || !livesIn(world, p, homeId) || homeOfArea(p.area)?.id !== homeId) return;
    const h = hourOf(world);
    const hours = ((WAKE_HOUR - h + 24) % 24) || 24;
    const skipped = hours / 24 * DAY_LENGTH;
    world.time += skipped;
    // las plantas crecen, la sospecha baja, los alquileres corren (a pasos de 1 s, como si estuvieras despierto)
    for (let left = skipped; left > 0; left -= 1) tickStashes(world, Math.min(1, left));
    tickHomesRent(world, skipped);
    p.heat = 0;
    world.events.push({ type: "save" });
    addFloat(world, p, -26, "Zzz... partida guardada", HOME_COLOR);
    say(p, NARRATOR, `Duermes ${Math.round(hours)} horas del tirón. Son las ${WAKE_HOUR}:00 y en la calle ya nadie se acuerda de ti.`);
  },

  restHome(world, p, { homeId }) {
    if (!livesIn(world, p, homeId) || homeOfArea(p.area)?.id !== homeId) return;
    p.heat = 0;
    world.events.push({ type: "save" });
    addFloat(world, p, -26, "Calor a cero · partida guardada", HOME_COLOR);
  },
};

/* ---------- Avance en el tiempo ---------- */
function tickHomesRent(world, dt) {
  for (const id in world.homes) {
    const h = world.homes[id];
    if (!h.rent) continue;
    const L = listingById(id);
    if (!L) continue;
    h.rent.t -= dt;
    while (h.rent.t <= 0) {
      h.rent.t += RENT_PERIOD;
      const amount = rentPerPeriod(L);
      if (h.rent.tenant) {
        // Inquilino jugador: paga solo mientras está en el barrio
        const q = present(world, h.rent.tenant);
        if (!q) break;
        if (q.money < amount) {
          if (h.owner) notice(world, h.owner, `${h.rent.tenantName} no ha podido pagar el alquiler de ${homeTitle(L)} y se ha ido. Vuelve a estar en alquiler.`);
          const owner = h.owner;
          endTenancy(world, L, h, `No has podido pagar el alquiler de ${homeTitle(L)} (${euros(amount)}). Te han echado; lo de tu escondite te lo has llevado.`);
          if (owner) { h.rent = { tenant: null, tenantName: "", t: RENT_PERIOD, earned: 0 }; h.rented = true; }
          syncPlayers(world);
          break;
        }
        q.money -= amount;
        if (q.status === "playing") addFloat(world, q, -40, `−${euros(amount)} alquiler`, "#ffb347");
        h.rent.earned += amount;
        credit(world, h.owner, amount, null, `+${euros(amount)} alquiler`);
      } else {
        // Inquilino bot: paga al dueño mientras el dueño anda por el barrio
        const p = present(world, h.owner);
        if (!p) break;
        p.money += amount; h.rent.earned += amount;
        if (p.status === "playing") addFloat(world, p, -40, `+${euros(amount)} alquiler`, HOME_COLOR);
      }
    }
  }
}

// Ventas entre jugadores que han pasado de las 24 h: se las queda la inmobiliaria
function tickSales(world) {
  const now = nowMs();
  for (const id of Object.keys(world.homes)) {
    const h = world.homes[id];
    if (!h.sale || h.sale.until > now) continue;
    const L = listingById(id);
    const got = Math.floor(L.price * AGENCY_BUY);
    const owner = h.owner;
    transfer(world, L, h, null);
    credit(world, owner, got, `Nadie compró ${homeTitle(L)} en ${SALE_HOURS} h, así que nos la hemos quedado nosotros: te hemos pagado ${euros(got)}.`, `+${euros(got)} venta`);
  }
}

// Local: si te llamas Ruxen, la casa de el boss es tuya
function bossLocal(world) {
  if (world.online) return;
  const h = world.homes[BOSS_ID];
  if (!h || h.owner !== "u:" + BOSS_OWNER.key) return;
  const p = Object.values(world.players).find(q => String(q.name || "").toLowerCase() === BOSS_OWNER.key);
  if (p) { h.owner = p.id; h.ownerName = p.name; }
}

// La 0.15.0 sacaba de algunas viviendas dentro de la pared del portal: quien se quedó
// encajado (también en partidas guardadas así) aparece en el hueco libre más cercano
function unstick(world) {
  for (const p of Object.values(world.players)) {
    if ((p.area || STREET) !== STREET || p.status === "offline" || !hitsArea(STREET, p.x, p.y, PH)) continue;
    let best = null, bd = Infinity;
    for (let dy = -3 * T; dy <= 3 * T; dy += T / 4) for (let dx = -3 * T; dx <= 3 * T; dx += T / 4) {
      const d = dx * dx + dy * dy;
      if (d < bd && !hitsArea(STREET, p.x + dx, p.y + dy, PH)) { bd = d; best = [p.x + dx, p.y + dy]; }
    }
    if (best) { p.x = best[0]; p.y = best[1]; }
  }
}

let slowT = 0;
export function tickHomes(world, dt) {
  ensureHomes(world);
  tickHomesRent(world, dt);
  slowT -= dt;
  if (slowT > 0) return;
  slowT = 1;
  bossLocal(world);
  unstick(world);
  tickSales(world);
  payBank(world);
  syncPlayers(world);
  refreshSigns(world);
}

/* ---------- Guardado del mercado (online: lo usa server/index.js) ---------- */
// Lo que hay que guardar: dueños, alquileres, ventas, cobros pendientes y los escondites de las viviendas
export function homesState(world) {
  const stashes = {};
  for (const k in world.stashes) if (k.startsWith("hogar-")) stashes[k] = world.stashes[k];
  return { v: HOMES_V, seeded: !!world.homesSeeded, homes: world.homes || {}, bank: world.homeBank || {}, stashes };
}
export function loadHomesState(world, data) {
  if (!data || data.v !== HOMES_V) return false;
  world.homes = {};
  for (const id in data.homes || {}) if (listingById(id)) world.homes[id] = data.homes[id];
  world.homeBank = data.bank || {};
  world.homesSeeded = !!data.seeded;
  for (const k in world.stashes) if (k.startsWith("hogar-")) delete world.stashes[k];
  Object.assign(world.stashes, data.stashes || {});
  world.homesV = -1;             // que ensureHomes rehaga carteles (sin migrar nada)
  ensureHomes(world);
  return true;
}
