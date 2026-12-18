/* =====================================================================
   ICONOS DEL MAPA: qué se marca y cómo se dibuja.
   Solo sale lo que un vecino sabría: contactos que conoces (aunque aún
   no hayas ido: te han dicho dónde paran), y lo demás solo si ya has
   pasado por allí. La patrulla solo aparece cuando la tienes cerca.
   ===================================================================== */
import { T } from "../../config.js";
import { BUILDINGS } from "../../data/map.js";
import { DOORS } from "../../data/interiorgen.js";
import { ITEMS, SELLERS, BUYERS, TRADERS } from "../../data/economy.js";
import { npcById } from "../../sim/world.js";
import { getStash, stashDef } from "../../sim/stashes.js";
import { streetPos, isInside } from "../../sim/areas.js";
import { dist } from "../../util.js";
import { GANGS, GANG_REP } from "../../data/gangs.js";
import { repWith, repLabel, hostileTo } from "../../sim/gangs.js";
import { TPOINTS } from "../../data/transporte.js";

// Categorías (se pueden ocultar desde la leyenda del mapa)
export const CATS = [
  { id: "encargos",   label: "Encargos y pedidos" },
  { id: "contactos",  label: "Contactos" },
  { id: "bandas",     label: "Bandas" },
  { id: "tiendas",    label: "Tiendas" },
  { id: "transporte", label: "Transporte" },
  { id: "casas",      label: "Casas" },
  { id: "escondites", label: "Escondites y mantas" },
  { id: "gente",      label: "Vecinos y jugadores" },
  { id: "tranquilas", label: "Zonas poco vigiladas" },
];

// Tiendas: color y letra (o dibujo) según el tipo de local
const SHOP = {
  bar: ["#b5532e", "cup", "Bar"], forn: ["#c08a3e", "F", "Forn"], farmacia: ["#2e9a55", "cross", "Farmàcia"],
  estanc: ["#7a2e2e", "T", "Estanc"], super: ["#2f6db0", "S", "Súper"], locutorio: ["#3d8a8a", "L", "Locutorio"],
  bazar: ["#c9764a", "B", "Bazar"], tienda: ["#8a5aa0", "t", "Tienda"], perruqueria: ["#c0508a", "P", "Perruqueria"],
  oficina: ["#4a5a7a", "O", "Oficina"], apuestas: ["#6b4fd6", "A", "Apuestas"], bugaderia: ["#4f9ac9", "W", "Bugaderia"],
  fruteria: ["#5a9a3a", "f", "Fruteria"], carnisseria: ["#a03a3a", "C", "Carnisseria"], taller: ["#5a5a5a", "wrench", "Taller"],
  almacen: ["#7a6a55", "N", "Nave"], mercat: ["#7a2e2e", "M", "Mercat"], esglesia: ["#6a5a4a", "church", "Església"],
  compro: ["#b08a1f", "€", "Compro Oro"], joyeria: ["#6a2c3a", "gem", "Joyería"],
  pub: ["#8a2a1a", "♪", "Pub"], cocteleria: ["#1a5a8a", "Y", "Coctelería"], disco: ["#a0206a", "♫", "Discoteca"],
};
// Se pueden mangar (ver SHOPLIFT en data/economy.js)
const MANGABLE = new Set(["estanc", "super", "bazar", "locutorio", "farmacia", "perruqueria", "tienda", "oficina", "apuestas"]);

// Lista de tiendas (se calcula una vez)
let shops = null;
function shopList() {
  if (shops) return shops;
  shops = [];
  BUILDINGS.forEach((b, bid) => {
    if (!b.name || !SHOP[b.kind]) return;
    const d = DOORS[bid];
    shops.push({ bid, x: d.x, y: d.y, name: b.name, kind: b.kind });
  });
  return shops;
}

const itemList = obj => Object.keys(obj).map(k => ITEMS[k] ? ITEMS[k].name.toLowerCase() : k).join(", ");
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;

// Todo lo que se marca para este jugador. fog: lo que ya ha visto (niebla.js)
export function collectMarkers(world, p, target, fog, { mini = false } = {}) {
  const out = [];
  const me = streetPos(p);
  const add = (e, m) => { const s = streetPos(e); if (s) out.push({ ...m, x: s.x, y: s.y }); };
  const special = new Set();

  // Encargo, pedidos y deudas
  if (target) { add(target, { cat: "encargos", type: "job", name: target.name, sub: "Objetivo del encargo", color: "#ffd34d" }); special.add(target.id); }
  for (const o of p.orders || []) {
    const n = npcById(world, o.npc); if (!n) continue;
    const ready = (p.inv[o.item] || 0) >= o.qty;
    add(n, { cat: "encargos", type: "order", name: n.name, sub: `Pedido: ${o.qty} de ${ITEMS[o.item].name.toLowerCase()} · ${mmss(o.left)}${ready ? " · ¡lo tienes!" : ""}`, color: ready ? "#7fe08a" : "#9fd6c0" });
    special.add(n.id);
  }
  for (const id in p.debts || {}) {
    const n = npcById(world, id); if (!n) continue;
    add(n, { cat: "encargos", type: "debt", name: n.name, sub: `Le debes ${p.debts[id].owed} € · ${mmss(p.debts[id].left)}`, color: "#ff6b6b" });
    special.add(n.id);
  }

  // Personajes: contactos que conoces y vecinos de los sitios por donde has pasado
  for (const n of world.npcs) {
    if (special.has(n.id)) continue;
    const pos = streetPos(n);
    if (n.gang && GANGS[n.gang]) {   // líderes de banda: si has pasado por allí o ya te conocen
      const G = GANGS[n.gang], r = repWith(p, n.gang);
      if (!fog.seenAt(pos.x, pos.y) && r < GANG_REP.known && p.gang !== n.gang) continue;
      out.push({ cat: "bandas", type: "gang", glyph: G.tag[0], name: `${n.name} · ${G.name}`, x: pos.x, y: pos.y, color: G.colors.accent,
        dark: G.colors.shirt, sub: p.gang === n.gang ? "Tu banda" : `Reputación ${Math.floor(r)}: ${repLabel(r)}${hostileTo(p, n.gang) ? " · ¡van a por ti!" : ""}` });
      continue;
    }
    if (TRADERS.has(n.id)) {
      if (!p.known[n.id]) continue;
      const S = SELLERS[n.id], B = BUYERS[n.id];
      const role = S ? "proveedor" : B && B.fence ? "perista" : "cliente";
      const parts = [];
      if (S) parts.push(`Vende ${itemList(S.sells)}`);
      if (B) parts.push(`${B.fence ? "Te coge" : "Compra"} ${itemList(B.wants)}`);
      out.push({ cat: "contactos", type: role, name: n.name, sub: parts.join(" · "), x: pos.x, y: pos.y,
        color: role === "proveedor" ? "#3fb6a8" : role === "perista" ? "#b07fe0" : "#7fd05a", away: n.present === false, unseen: !fog.seenAt(pos.x, pos.y) });
    } else if (!mini && fog.seenAt(pos.x, pos.y)) {
      out.push({ cat: "gente", type: "vecino", name: n.name, sub: n.place ? `Suele estar en ${n.place}` : "", x: pos.x, y: pos.y, color: n.color || "#ccc" });
    }
  }

  // Casas: las tuyas siempre; las que se venden, si has pasado por delante
  for (const pt of world.homePoints || []) {
    if (pt.use !== "sign") continue;
    const mine = (pt.list || []).filter(u => u.owner === p.id || u.tenant === p.id);
    if (mine.length) out.push({ cat: "casas", type: "home", name: pt.boss ? pt.name : mine.map(u => u.text.split(":")[0]).join(" · "), sub: mine.some(u => u.owner === p.id) ? "Tu casa" : "Vives aquí de alquiler", x: pt.x, y: pt.y, color: "#4fc3f7", rented: mine.some(u => u.owner === p.id && (u.st === "alquiler" || u.st === "alquilada")) });
    else if (pt.boss) out.push({ cat: "casas", type: pt.forSale ? "sale" : "home", name: pt.name, sub: "Súper ático del centro", x: pt.x, y: pt.y, color: "#ffd34d" });
    else if (pt.forSale && fog.seenAt(pt.x, pt.y)) out.push({ cat: "casas", type: "sale", name: pt.name, sub: (pt.list || []).filter(u => u.st !== "privada" && u.st !== "alquilada").map(u => u.text).slice(0, 3).join(" · ") || "Se vende o se alquila", x: pt.x, y: pt.y, color: "#ff9f43" });
  }

  // Escondites: los tuyos siempre; los demás si sabes dónde están
  for (const pt of world.stashPoints) {
    const def = stashDef(pt.id); if (!def) continue;
    const mine = getStash(world, pt.id, p.id);
    if (def.access.type === "owner" && !mine) continue;   // el de una casa que no es tuya
    const pos = streetPos(pt);
    if (!mine && !fog.seenAt(pos.x, pos.y)) continue;
    const a = def.access;
    const how = a.type === "free" ? "Lo puede usar cualquiera" : a.type === "rent" ? `Alquiler: ${a.price} €` : a.type === "rep" ? `Hace falta reputación ${a.rep}` : "En tu casa";
    out.push({ cat: "escondites", type: mine ? "stash" : "stashFree", name: pt.name, sub: mine ? `Tu escondite · riesgo ${def.riskLabel}` : how, x: pos.x, y: pos.y, color: mine ? "#8fbf6a" : "#b9a77a" });
  }
  // Sitios para la manta
  if (!mini) for (const h of world.hustleSpots || []) {
    if (h.type !== "manta" || !fog.seenAt(h.x, h.y)) continue;
    const here = p.manta && p.manta.spotId === h.id;
    out.push({ cat: "escondites", type: "manta", name: h.name || "Sitio para la manta", sub: here ? "Tu manta está montada aquí" : "Buen sitio para montar la manta", x: h.x, y: h.y, color: "#e0a24a" });
  }

  // Transporte (sim/transporte.js): Valenbisi, talleres, gasolineras, taxis y depósito si ya has pasado;
  // lo tuyo aparcado, siempre (en el mapa grande)
  const TP = { valenbisi: ["#d8262f", "V", "Estación de Valenbisi"], taller: ["#5a5a5a", "wrench", "Taller: bicis, patinetes y ciclomotores"],
    gasolinera: ["#e0a020", "G", "Gasolina y punto de carga"], taxi: ["#3fbf5f", "T", "Parada de taxis"], deposito: ["#2a5bd7", "D", "Depósito de la grúa"] };
  if (!mini) for (const t of TPOINTS) {
    if (!fog.seenAt(t.x, t.y) && t.type !== "valenbisi") continue;
    const [color, glyph, sub] = TP[t.type];
    out.push({ cat: "transporte", type: "shop", glyph, name: t.name, sub, x: t.x, y: t.y, color, small: true });
  }
  for (const v of p.garaje || []) {
    if (v.where !== "calle" || v.vtype === "valenbisi") continue;
    out.push({ cat: "transporte", type: "shop", glyph: "B", name: `Tu ${v.name.toLowerCase()}`, sub: v.locked ? "Aparcada con candado" : v.onRoad ? "En la calzada: ¡ojo con la grúa!" : "Aparcada", x: v.x, y: v.y, color: "#9fd6ff" });
  }

  // Tiendas (solo en el mapa grande)
  if (!mini) for (const s of shopList()) {
    if (!fog.seenAt(s.x, s.y)) continue;
    const [color, glyph, label] = SHOP[s.kind];
    out.push({ cat: "tiendas", type: "shop", glyph, name: s.name, sub: label + (MANGABLE.has(s.kind) ? " · se puede mangar" : ""), x: s.x, y: s.y, color, small: true });
  }

  // Otros jugadores (online)
  for (const q of Object.values(world.players)) {
    if (q === p) continue;
    add(q, { cat: "gente", type: "player", name: q.name || "Jugador", sub: "Otro jugador", color: "#d6a21f" });
  }

  // La patrulla, solo si la tienes cerca y estás en la calle
  if (!isInside(p)) for (const c of world.cars) {
    if (!c.police || c.hidden > 0 || dist(c, me) > 15 * T) continue;
    out.push({ cat: "patrulla", type: "police", name: "Policía Local", sub: "¡Ojo! Patrulla cerca", x: c.x, y: c.y, color: "#3a6cf0" });
  }
  return out;
}

/* ---------- Dibujo ---------- */
function house(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.05); ctx.lineTo(x + r, y - r * 0.1); ctx.lineTo(x + r * 0.75, y - r * 0.1);
  ctx.lineTo(x + r * 0.75, y + r * 0.85); ctx.lineTo(x - r * 0.75, y + r * 0.85); ctx.lineTo(x - r * 0.75, y - r * 0.1);
  ctx.lineTo(x - r, y - r * 0.1); ctx.closePath();
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath();
}
function glyphText(ctx, txt, x, y, size, color = "#fff") {
  ctx.fillStyle = color; ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(txt, x, y + 0.5);
}

// r: radio base en px. t: reloj de animación
export function drawIcon(ctx, m, x, y, r, t, hot = false) {
  if (hot) r *= 1.3;
  ctx.save();
  ctx.lineWidth = Math.max(1, r * 0.18); ctx.strokeStyle = "rgba(25,18,12,.85)";
  const dim = m.away || m.unseen;
  if (dim) ctx.globalAlpha = 0.72;
  switch (m.type) {
    case "job": {
      const b = Math.sin(t * 4) * r * 0.15;
      ctx.fillStyle = "rgba(255,211,77,.25)"; ctx.beginPath(); ctx.arc(x, y, r * (1.6 + 0.3 * Math.sin(t * 3)), 0, Math.PI * 2); ctx.fill();
      star(ctx, x, y + b, r * 1.25); ctx.fillStyle = m.color; ctx.fill(); ctx.stroke();
      glyphText(ctx, "!", x, y + b + r * 0.05, r * 1.0, "#2a1d0a");
      break;
    }
    case "order": case "debt": {
      const w = r * 1.7, h = r * 1.2;
      ctx.fillStyle = m.color; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      if (m.type === "order") { ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x, y + h * 0.1); ctx.lineTo(x + w / 2, y - h / 2); ctx.stroke(); }
      else glyphText(ctx, "€", x, y, r * 1.05, "#2a0a0a");
      break;
    }
    case "proveedor": case "cliente": case "perista": {
      ctx.beginPath(); ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.15, y); ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r * 1.15, y); ctx.closePath();
      ctx.fillStyle = m.color; ctx.fill(); ctx.stroke();
      glyphText(ctx, m.type === "perista" ? "♦" : "€", x, y, r * 0.95, "#10261f");
      if (m.unseen) glyphText(ctx, "?", x + r * 1.1, y - r * 1.0, r * 0.9, "#fff3c4");
      break;
    }
    case "home": case "sale": {
      house(ctx, x, y, r * 1.1); ctx.fillStyle = m.color; ctx.fill(); ctx.stroke();
      if (m.type === "home") { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y + r * 0.25, r * 0.28, 0, Math.PI * 2); ctx.fill(); }
      else glyphText(ctx, "€", x, y + r * 0.3, r * 0.85, "#3a1d00");
      break;
    }
    case "stash": case "stashFree": {
      const s = r * 1.6;
      ctx.fillStyle = m.type === "stash" ? m.color : "rgba(185,167,122,.55)";
      ctx.fillRect(x - s / 2, y - s / 2, s, s); ctx.strokeRect(x - s / 2, y - s / 2, s, s);
      ctx.beginPath(); ctx.moveTo(x - s / 2, y - s * 0.12); ctx.lineTo(x + s / 2, y - s * 0.12); ctx.stroke();
      if (m.type === "stashFree") glyphText(ctx, "?", x, y + s * 0.12, r * 0.8, "#3a2a10");
      break;
    }
    case "manta": {
      const w = r * 1.8, h = r * 1.1;
      ctx.fillStyle = m.color; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = "rgba(120,30,30,.7)"; for (let k = 0; k < 3; k++) ctx.fillRect(x - w / 2 + (k + 0.5) * w / 3 - 1, y - h / 2, 2, h);
      break;
    }
    case "shop": {
      const s = r * 1.5;
      ctx.fillStyle = m.color; ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.25); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#fff"; ctx.fillStyle = "#fff"; ctx.lineWidth = Math.max(1, r * 0.2);
      if (m.glyph === "cross") { ctx.fillRect(x - s * 0.08, y - s * 0.3, s * 0.16, s * 0.6); ctx.fillRect(x - s * 0.3, y - s * 0.08, s * 0.6, s * 0.16); }
      else if (m.glyph === "cup") { ctx.fillRect(x - s * 0.25, y - s * 0.15, s * 0.35, s * 0.35); ctx.beginPath(); ctx.arc(x + s * 0.13, y + s * 0.02, s * 0.11, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
      else if (m.glyph === "church") { ctx.fillRect(x - s * 0.06, y - s * 0.32, s * 0.12, s * 0.64); ctx.fillRect(x - s * 0.22, y - s * 0.16, s * 0.44, s * 0.12); }
      else if (m.glyph === "gem") { ctx.beginPath(); ctx.moveTo(x, y - s * 0.28); ctx.lineTo(x + s * 0.25, y); ctx.lineTo(x, y + s * 0.28); ctx.lineTo(x - s * 0.25, y); ctx.closePath(); ctx.fill(); }
      else if (m.glyph === "wrench") { ctx.beginPath(); ctx.moveTo(x - s * 0.25, y + s * 0.25); ctx.lineTo(x + s * 0.15, y - s * 0.15); ctx.stroke(); ctx.beginPath(); ctx.arc(x + s * 0.17, y - s * 0.17, s * 0.13, 0, Math.PI * 2); ctx.stroke(); }
      else glyphText(ctx, m.glyph, x, y, s * 0.62);
      break;
    }
    case "gang": {   // escudo con la inicial de la banda
      const s = r * 1.25;
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y + s * 0.2);
      ctx.quadraticCurveTo(x + s * 0.6, y + s * 0.9, x, y + s * 1.25); ctx.quadraticCurveTo(x - s * 0.6, y + s * 0.9, x - s, y + s * 0.2); ctx.closePath();
      ctx.fillStyle = m.dark || "#222"; ctx.fill(); ctx.strokeStyle = m.color; ctx.lineWidth = Math.max(1.5, r * 0.28); ctx.stroke();
      glyphText(ctx, m.glyph, x, y - s * 0.05, r * 1.15, m.color);
      break;
    }
    case "player": {
      ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "police": {
      const on = Math.floor(t * 6) % 2 === 0;
      ctx.fillStyle = on ? "rgba(255,60,60,.35)" : "rgba(60,110,255,.35)";
      ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f4f6ff"; ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 1.2); ctx.strokeRect(x - r, y - r * 0.6, r * 2, r * 1.2);
      ctx.fillStyle = "#2a55c8"; ctx.fillRect(x - r, y - r * 0.12, r * 2, r * 0.3);
      ctx.fillStyle = on ? "#ff3b3b" : "#3b6bff"; ctx.fillRect(x - r * 0.35, y - r * 0.9, r * 0.7, r * 0.35);
      break;
    }
    default: {   // vecinos
      ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
    }
  }
  ctx.restore();
}

// Tú: un círculo con una flecha de navegación que mira hacia donde andas
// (el giro se suaviza para que no salte de golpe al cambiar de dirección)
let meAng = null;
export function drawMe(ctx, x, y, fx, fy, r, t) {
  if (fx || fy) {
    const target = Math.atan2(fy || 0, fx || 0);
    if (meAng === null) meAng = target;
    let d = target - meAng;
    d = Math.atan2(Math.sin(d), Math.cos(d));   // por el camino corto
    meAng += Math.abs(d) < 0.01 ? d : d * 0.3;
  }
  const a = meAng ?? Math.PI / 2;
  x = Math.round(x); y = Math.round(y);
  ctx.save();
  // halo suave
  ctx.fillStyle = `rgba(31,214,196,${0.16 + 0.08 * Math.sin(t * 3)})`;
  ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2); ctx.fill();
  // cono de vista hacia donde miras
  const cone = ctx.createRadialGradient(x, y, r, x, y, r * 3.4);
  cone.addColorStop(0, "rgba(31,214,196,.45)"); cone.addColorStop(1, "rgba(31,214,196,0)");
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r * 3.4, a - 0.5, a + 0.5); ctx.closePath(); ctx.fill();
  // cuerpo
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.arc(x + 1, y + 1.5, r * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#14b8a8"; ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, Math.PI * 2); ctx.fill();
  // flecha recta y simétrica
  ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(r * 0.62, 0); ctx.lineTo(-r * 0.42, -r * 0.48); ctx.lineTo(-r * 0.2, 0); ctx.lineTo(-r * 0.42, r * 0.48); ctx.closePath();
  ctx.fillStyle = "#fff"; ctx.lineJoin = "round"; ctx.fill();
  ctx.restore();
}

// Chincheta del destino
export function drawPin(ctx, x, y, r, t, color = "#d8352a") {
  const b = Math.abs(Math.sin(t * 3)) * r * 0.4;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y, r * 0.7, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y - b);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-r * 0.4, -r * 0.8, -r * 1.1, -r * 1.3, -r * 1.1, -r * 2.1);
  ctx.arc(0, -r * 2.1, r * 1.1, Math.PI, 0); ctx.bezierCurveTo(r * 1.1, -r * 1.3, r * 0.4, -r * 0.8, 0, 0); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(40,10,5,.9)"; ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -r * 2.1, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
