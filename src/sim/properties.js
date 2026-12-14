/* =====================================================================
   PROPIEDADES: comprar, vivir, alquilar y vender casas.
   Datos (categorías, casas en venta, interiores): data/properties.js

   Estado (todo serializable):
     world.homes["casa-3"] = { owner, ownerName, paid, rented, rentT, earned, since }
     world.homePoints      = carteles en la acera (use "sign") y camas (use "bed")
     player.homes          = ["casa-3", ...]  casas de ese jugador
   El escondite de cada casa es un alijo normal (sim/stashes.js) con acceso
   "owner": solo lo usa el dueño. Así sirve lo de siempre: guardar, cultivar,
   cortar... y la sospecha (más baja cuanto mejor es la casa).
   ===================================================================== */
import { T, CACHEO_HEAT } from "../config.js";
import { DAY_LENGTH } from "../data/economy.js";
import { NARRATOR } from "../data/characters.js";
import {
  TIERS, LISTINGS, listingById, listingByHomeBid, HOME_STASH_DEFS,
  RENT_PERIOD, RENT_YIELD_DAY, SELL_BACK, WAKE_HOUR,
} from "../data/properties.js";
import { getInterior, areaOf, STREET } from "../data/interiorgen.js";
import { addFloat } from "./world.js";
import { hourOf } from "./player.js";
import { enterBuilding, leaveBuilding } from "./areas.js";
import { openDialog, say, opt } from "./dialog.js";
import { policeSees, startCacheo } from "./police.js";
import { guestHomeOptions } from "./social.js";
import { tickStashes, getStash, stashTotal } from "./stashes.js";

export const AGENCY = { name: "Inmobiliaria Turia", color: "#4fc3f7" };
const HOME_COLOR = "#4fc3f7";

// 26150 → "26.150"
export const euros = n => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
const rentPerPeriod = L => Math.max(1, Math.round(L.price * RENT_YIELD_DAY * RENT_PERIOD / DAY_LENGTH));

/* ---------- Puesta en marcha (también para partidas guardadas de antes) ---------- */
export function ensureHomes(world) {
  if (world.homePoints) return;
  world.homes = world.homes || {};
  world.homePoints = [];
  for (const L of LISTINGS) {
    world.homePoints.push({ id: L.id, kind: "home", use: "sign", area: STREET, x: L.sign.x, y: L.sign.y,
      tier: L.tier, name: "", forSale: true, owner: null });
    const I = getInterior(L.homeBid);
    if (I.anchors.bed) world.homePoints.push({ id: `cama-${L.n}`, kind: "home", use: "bed", home: L.id,
      area: I.id, x: I.anchors.bed[0], y: I.anchors.bed[1], name: "Cama" });
  }
  // Escondite de cada casa, al fondo de su interior
  for (const d of HOME_STASH_DEFS) {
    if (world.stashPoints.some(s => s.id === d.id)) continue;
    const L = listingById(d.home), I = getInterior(L.homeBid);
    world.stashPoints.push({ id: d.id, kind: "stash", name: d.name, area: I.id, x: I.anchors.back[0], y: I.anchors.back[1] });
  }
  refreshSigns(world);
}

// Texto y estado de los carteles (lo leen los renders y viaja en online)
function refreshSigns(world) {
  for (const pt of world.homePoints) {
    if (pt.use !== "sign") continue;
    const L = listingById(pt.id), h = world.homes[pt.id], t = TIERS[L.tier];
    const name = h ? (h.rented ? `${t.name} de ${h.ownerName} (alquilado)` : `${t.name} de ${h.ownerName}`)
                   : `SE VENDE · ${t.name} · ${euros(L.price)}`;
    if (pt.name !== name) pt.name = name;
    pt.forSale = !h;
    pt.owner = h ? h.owner : null;
  }
}

const ownerOf = (world, id) => (world.homes[id] || {}).owner || null;
export const ownsHome = (p, id) => !!(p.homes && p.homes.includes(id));
export const homeOfArea = area => {
  const bid = area && area !== STREET ? Number(area.slice(1)) : -1;
  return listingByHomeBid(bid);
};

/* ---------- Diálogos ---------- */
export function talkHome(world, p, pt) {
  ensureHomes(world);
  if (pt.use === "bed") return talkBed(world, p, pt);
  const L = listingById(pt.id), t = TIERS[L.tier], h = world.homes[L.id];

  if (!h) {
    const opts = [];
    const why = p.rep < t.rep ? ` (Piden reputación ${t.rep}; tienes ${p.rep}.)` : "";
    opts.push(opt(`Comprar (${euros(L.price)})`, "buyHome"));
    opts.push(opt("Nada"));
    openDialog(p, AGENCY,
      `${t.name}${L.label === "ático" ? "" : `, ${L.label}`}. ${t.blurb} Precio: ${euros(L.price)}.${why} ` +
      `Escondite de ${t.cap} huecos (riesgo ${t.riskLabel})${t.grow ? ", sitio para cultivar" : ""}${t.safe ? ", caja fuerte" : ""}.`,
      opts, { homeId: L.id });
    return;
  }

  if (h.owner !== p.id) {
    const guest = guestHomeOptions(world, p, L, h);    // te han invitado (sim/social.js)
    if (guest) { openDialog(p, { name: t.name, color: HOME_COLOR }, `Es la casa de ${h.ownerName}. Te ha invitado: tienes la puerta abierta.`, guest, { homeId: L.id }); return; }
    say(p, { name: t.name, color: HOME_COLOR }, h.rented
      ? `Aquí viven unos inquilinos de ${h.ownerName}. Por la mirilla te miran mal.`
      : `Es la casa de ${h.ownerName}. Llamas al timbre... y no abre nadie.`);
    return;
  }

  const opts = [];
  if (!h.rented) {
    opts.push(opt("Entrar en casa", "enterHome"));
    opts.push(opt(`Alquilarla (${euros(rentPerPeriod(L))} cada cuarto de día)`, "rentOutHome"));
  } else {
    opts.push(opt("Echar a los inquilinos", "evictHome"));
  }
  opts.push(opt(`Vender (${euros(Math.floor(h.paid * SELL_BACK))})`, "sellHome"));
  opts.push(opt("Nada"));
  openDialog(p, { name: `Tu ${t.name.toLowerCase()}`, color: HOME_COLOR },
    h.rented ? `Tienes inquilinos: llevas cobrados ${euros(h.earned)}. Próximo pago en ${Math.ceil(h.rentT)} s.`
             : `${t.name}${L.label === "ático" ? "" : `, ${L.label}`}. Tu casa. Aquí no entra la Local sin orden judicial.`,
    opts, { homeId: L.id });
}

function talkBed(world, p, pt) {
  if (!ownsHome(p, pt.home)) { say(p, NARRATOR, "Esa cama no es tuya. Ni se te ocurra."); return; }
  const opts = [];
  if (!world.online) opts.push(opt(`Dormir hasta las ${WAKE_HOUR}:00`, "sleepHome"));
  opts.push(opt("Echar una cabezadita", "restHome"));
  opts.push(opt("Nada"));
  const L = listingById(pt.home);
  openDialog(p, { name: "Cama", color: HOME_COLOR },
    L.tier === "pisucho" ? "Un colchón en el suelo. Huele a humedad, pero es tu colchón."
                         : "Tu cama. Aquí nadie te busca.",
    opts, { homeId: pt.home });
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
function homeCtx(world, p, homeId) {
  const L = listingById(homeId);
  return L ? { L, t: TIERS[L.tier], h: world.homes[L.id] } : null;
}

function kickOut(world, L) {
  const area = areaOf(L.homeBid);
  for (const q of Object.values(world.players)) if (q.area === area) { leaveBuilding(world, q); q.dialog = null; }
}

function releaseHome(world, id) {
  const L = listingById(id), h = world.homes[id];
  if (!L || !h) return;
  const p = world.players[h.owner];
  if (p && p.homes) p.homes = p.homes.filter(x => x !== id);
  // el escondite se vacía (lo que no te llevaste se queda para la próxima persona... o para la basura)
  delete world.stashes[`${HOME_STASH_DEFS[L.n].id}:${h.owner}`];
  delete world.homes[id];
  kickOut(world, L);
  refreshSigns(world);
}

export const HOME_OPTIONS = {
  buyHome(world, p, { homeId }) {
    const c = homeCtx(world, p, homeId);
    if (!c || c.h) return;
    const { L, t } = c;
    if (p.rep < t.rep) {
      say(p, AGENCY, `Uy, para esta casa pedimos referencias. Vuelve cuando te conozca más gente en el barrio (reputación ${t.rep}).`);
      return;
    }
    if (p.money < L.price) {
      say(p, AGENCY, `Te faltan ${euros(L.price - p.money)}. Aquí no aceptamos "te lo pago la semana que viene".`);
      return;
    }
    p.money -= L.price;
    world.homes[L.id] = { owner: p.id, ownerName: p.name || "ti", paid: L.price, rented: false, rentT: RENT_PERIOD, earned: 0, since: world.time };
    p.homes = [...(p.homes || []), L.id];
    p.rep += t.repGain;
    refreshSigns(world);
    addFloat(world, p, -26, `−${euros(L.price)} · ¡casa nueva!`, HOME_COLOR);
    let text = `¡Enhorabuena! Las llaves del ${t.name.toLowerCase()} (${L.label}) son tuyas. +${t.repGain} de reputación.`;
    if (t.heat > 0) {
      p.heat = Math.min(100, p.heat + t.heat);
      text += ` Eso sí: pagar ${euros(L.price)} en billetes de 50 no pasa desapercibido. Alguien estará haciendo preguntas (+calor).`;
    }
    openDialog(p, AGENCY, text, [opt("Entrar en casa", "enterHome"), opt("Luego")], { homeId: L.id });
  },

  enterHome(world, p, { homeId }) {
    const c = homeCtx(world, p, homeId);
    if (!c || !c.h || c.h.owner !== p.id || c.h.rented) return;
    // Meterse en casa delante de la patrulla yendo "caliente" no cuela
    const cop = policeSees(world, p);
    if (cop && !p.wanted && p.heat >= CACHEO_HEAT && p.cacheoCd <= 0) { startCacheo(world, p, cop); return; }
    enterBuilding(world, p, c.L.homeBid);
  },

  rentOutHome(world, p, { homeId }) {
    const c = homeCtx(world, p, homeId);
    if (!c || !c.h || c.h.owner !== p.id || c.h.rented) return;
    c.h.rented = true; c.h.rentT = RENT_PERIOD;
    kickOut(world, c.L);
    refreshSigns(world);
    say(p, AGENCY, `Hecho: mañana entra una pareja de Erasmus. Cobrarás ${euros(rentPerPeriod(c.L))} cada cuarto de día. Mientras vivan ahí no puedes entrar (ni a tu escondite).`);
  },

  evictHome(world, p, { homeId }) {
    const c = homeCtx(world, p, homeId);
    if (!c || !c.h || c.h.owner !== p.id || !c.h.rented) return;
    c.h.rented = false;
    refreshSigns(world);
    say(p, { name: "Inquilinos", color: "#c9b8a0" }, "Vale, vale, ya nos vamos... ¡y nos llevamos la tostadora!");
  },

  sellHome(world, p, { homeId }) {
    const c = homeCtx(world, p, homeId);
    if (!c || !c.h || c.h.owner !== p.id) return;
    if (c.h.rented) { say(p, AGENCY, "Con inquilinos dentro no hay quien la venda. Échalos primero."); return; }
    const s = getStash(world, HOME_STASH_DEFS[c.L.n].id, p.id);
    if (s && (stashTotal(s) > 0 || s.money > 0 || s.grow)) { say(p, AGENCY, "Antes de vender, vacía la casa. No quiero saber qué guardas ahí, pero llévatelo."); return; }
    const got = Math.floor(c.h.paid * SELL_BACK);
    releaseHome(world, homeId);
    p.money += got;
    addFloat(world, p, -26, `+${euros(got)}`, "#7fe08a");
    say(p, AGENCY, `Vendida. Aquí tienes ${euros(got)}, menos nuestra comisión, que ya está descontada. Un placer.`);
  },

  // Dormir (solo en local): la hora salta hasta la mañana, se enfría el calor y se guarda la partida
  sleepHome(world, p, { homeId }) {
    if (world.online || !ownsHome(p, homeId) || homeOfArea(p.area)?.id !== homeId) return;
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
    if (!ownsHome(p, homeId) || homeOfArea(p.area)?.id !== homeId) return;
    p.heat = 0;
    world.events.push({ type: "save" });
    addFloat(world, p, -26, "Calor a cero · partida guardada", HOME_COLOR);
  },
};

/* ---------- Avance en el tiempo ---------- */
function tickHomesRent(world, dt) {
  for (const id in world.homes) {
    const h = world.homes[id];
    if (!h.rented) continue;
    h.rentT -= dt;
    while (h.rentT <= 0) {
      h.rentT += RENT_PERIOD;
      const amount = rentPerPeriod(listingById(id));
      const p = world.players[h.owner];
      if (!p) break;
      p.money += amount; h.earned += amount;
      if (p.status === "playing") addFloat(world, p, -40, `+${euros(amount)} alquiler`, HOME_COLOR);
    }
  }
}

export function tickHomes(world, dt) {
  ensureHomes(world);
  // Si el dueño ya no está en el mundo (online: se fue hace rato), la casa vuelve a estar en venta
  for (const id in world.homes) if (!world.players[world.homes[id].owner]) releaseHome(world, id);
  tickHomesRent(world, dt);
  refreshSigns(world);
}
