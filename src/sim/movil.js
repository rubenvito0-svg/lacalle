/* =====================================================================
   EL MÓVIL (fase 14 de la hoja de ruta)
   Un teléfono en el bolsillo que no para de sonar. Todo es estado del
   jugador (viaja en online y se guarda con la partida):
     p.movil = {
       modelo   "ladrillo" | "bazar" | "taronja" | "promax" | null (te lo han robado)
       bat      batería (0-100, a saltos de 1: así en online no viaja el móvil entero cada fotograma)
       roto     pantalla rota              mojado true mientras está en arroz (hasta secoAt)
       funda    funda puesta (data/movil.js FUNDAS)   fundas  las que tienes
       fondo    índice de FONDOS            tono   índice de TONOS
       silencio, avion                      (true / false)
       msgs     [{ id, de, nombre, color, text, t, leido, sucio, via }]   (los más nuevos al final)
       seq      contador de mensajes        bloq   { contacto: true }
       contactos { "u:…": { nombre } }      jugadores que te han dado su número (online)
       grupos   { "g:…": { nombre, miembros: [ids] } }
       fotos    [{ id, t, txt, excl, vendida }]
       cd       { npc: hasta cuándo }       para no llamar al mismo cliente cada minuto
       prepago  usos que le quedan a la tarjeta de prepago (0 = no tienes)
       escaner  true si llevas el escáner de la Local (ilegal)
       pinchUntil hasta cuándo te escucha la Policía el móvil (tú no lo sabes)
       anuncios [{ id, item, qty, price, t }]   app de segunda mano (Rastro)
       ligar    { i, matches: [nombre] }         app de citas
       movs     movimientos del banco           ingresoDia { d, n }
     }
     p.banco   dinero en la cuenta (no te lo quitan en un cacheo ni en una paliza)
     p.gps     { id?, x?, y?, area?, name }   destino del GPS (sale en la flecha y el mapa)
   La pantalla es un diálogo con speaker.phone = true: render/movil.js lo dibuja
   como un teléfono. Así funciona igual en local y en online sin mandar nada más.
   ===================================================================== */
import { T } from "../config.js";
import { dist } from "../util.js";
import { NARRATOR, LINES } from "../data/characters.js";
import { ITEMS, SELLERS, BUYERS } from "../data/economy.js";
import { GANGS } from "../data/gangs.js";
import {
  MODELOS, MODELO_ORDER, VENDE_MOVIL, FUNDAS, FONDOS, TONOS, BATERIA, MSG_MAX, FOTOS_MAX, AMIGO_LEALTAD, MSG_CADA,
  LLAMADA_CD, ABOGADO, RADIO_TAXI, BANCO, RASTRO, TIMOS, CAMARA, PERFILES, MATCH_MSG, LIGAR_MATCH, PREPAGO, ESCANER,
  PINCHAZO, RING_POLI, PERCANCES, TITULARES_FIJOS, GALERIA_TXT, AMIGO_LINES, REME_LINES, BANDA_LINES, SPAM_LINES,
} from "../data/movil.js";
import { openDialog, opt, speakerOf } from "./dialog.js";
import { addFloat, npcById, entityById } from "./world.js";
import { random, rand, pick } from "./random.js";
import { hourOf, playerZone, invTotal, sellPrice, invCap } from "./player.js";
import { dayOf } from "./clock.js";
import { STREET, isInside, areaOfEntity, streetPos } from "./areas.js";
import { bidOf } from "../data/interiorgen.js";
import { homeOfArea, ownsHome } from "./properties.js";
import { listingById } from "../data/properties.js";
import { isVenueBid } from "./ocio.js";
import { loyalty, orderFrom } from "./deals.js";
import { missionObjective } from "./missions.js";
import { talkTaxi } from "./transporte.js";
import { talkTrader, isTrader } from "./trade.js";
import { setWaypoint } from "./charla.js";

const fmt = n => `${Math.round(n)} €`;
const clock = world => { const h = hourOf(world), hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh}:${String(mm).padStart(2, "0")}`; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;
const LOCUTORIOS = new Set(["edu", "hassan"]);
const OSCURO = "hassan";             // el del lado oscuro: prepago y escáner

/* ---------- Estado ---------- */
export function movilOf(p) {
  if (!p.movil) p.movil = { modelo: "ladrillo", bat: 85, roto: false, mojado: false, funda: null, fundas: [], fondo: 0, tono: 0, silencio: false, avion: false,
    msgs: [], seq: 0, bloq: {}, contactos: {}, grupos: {}, fotos: [], cd: {}, prepago: 0, escaner: false, pinchUntil: 0, anuncios: [], ligar: { i: 0, matches: [] }, movs: [] };
  const m = p.movil;
  m.msgs ||= []; m.bloq ||= {}; m.contactos ||= {}; m.grupos ||= {}; m.fotos ||= []; m.cd ||= {}; m.anuncios ||= []; m.ligar ||= { i: 0, matches: [] }; m.movs ||= []; m.fundas ||= [];
  return m;
}
const modeloOf = p => (p.movil && p.movil.modelo ? MODELOS[p.movil.modelo] : null);
export const tieneApps = p => { const M = modeloOf(p); return !!M && M.apps; };
// ¿Se puede usar ahora? (tenerlo, con batería, seco, y no estar en el calabozo)
export function usable(p) {
  const m = p.movil;
  return !!(m && m.modelo && m.bat > 0 && !m.mojado && !p.jail && !p.arrest);
}
// ¿Le llegan mensajes? (además, sin modo avión)
export const recibe = p => usable(p) && !p.movil.avion;
export const unread = p => (p.movil ? p.movil.msgs.filter(x => !x.leido).length : 0);
const PHONE = (p, name, color = "#4fe0d0") => ({ name, color, phone: true, modelo: p.movil && p.movil.modelo });
const back = (label = "Atrás") => opt(label, "movilHome");
const gastar = (p, k = BATERIA.appGasto) => { if (p.movil) p.movilAcc = (p.movilAcc || 0) - k; };

/* ---------- Mensajes ---------- */
// Manda un mensaje al móvil de p. Devuelve false si no le ha llegado.
// o: { de, nombre, color, text, sucio, via, grupo }
export function movilMsg(world, p, o) {
  const m = movilOf(p);
  if (!recibe(p) || m.bloq[o.de]) return false;
  const via = o.sucio && m.prepago > 0 ? "prepago" : "movil";
  m.seq = (m.seq || 0) + 1;
  m.msgs.push({ id: m.seq, de: o.de, nombre: o.nombre, color: o.color || "#4fe0d0", text: String(o.text).slice(0, 220), t: world.time, leido: false, sucio: !!o.sucio, via, grupo: o.grupo || null });
  if (m.msgs.length > MSG_MAX) m.msgs.splice(0, m.msgs.length - MSG_MAX);
  if (o.sucio && via === "prepago") { m.prepago--; if (m.prepago <= 0) movilAviso(world, p, "La tarjeta de prepago ya está quemada: cómprate otra en el locutorio de Sant Vicent."); }
  ring(world, p, o);
  // Con el móvil pinchado, los mensajes de trato los lee la Policía (y se nota en el calor)
  const tapped = !!(o.sucio && via === "movil" && pinchado(world, p));
  if (tapped) p.heat = Math.min(100, (p.heat || 0) + PINCHAZO.calor);
  return { via, tapped };
}
// Un aviso del propio teléfono (batería baja, tarjeta quemada...): no suena, solo vibra
function movilAviso(world, p, text) {
  const m = movilOf(p);
  m.seq++; m.msgs.push({ id: m.seq, de: "sistema", nombre: "Aviso del teléfono", color: "#9aa0a8", text, t: world.time, leido: false });
  if (m.msgs.length > MSG_MAX) m.msgs.splice(0, m.msgs.length - MSG_MAX);
}
// Suena (o vibra). Si no está en silencio y hay un agente cerca, te oye.
function ring(world, p, o) {
  const m = p.movil, at = { x: p.x, y: p.y, area: p.area || STREET };
  world.events.push({ type: "sound", name: m.silencio ? "vibra" : "movil", tono: m.tono || 0, modelo: m.modelo, id: p.id, ...at });
  addFloat(world, p, -40, `📱 ${o.nombre}`, m.silencio ? "#9aa0a8" : "#4fe0d0");
  if (m.silencio) return;
  const cop = (world.cops || []).find(k => (k.area || STREET) === at.area && dist(k, p) < RING_POLI)
    || (!isInside(p) && world.cars.find(c => c.police && !(c.hidden > 0) && dist(c, p) < RING_POLI));
  if (!cop) return;
  if (p.wanted) { p.wanted.seen = true; p.wanted.lost = 0; p.wanted.lx = p.x; p.wanted.ly = p.y; addFloat(world, p, -58, "¡Te ha delatado el tono!", "#ff6b6b"); }
  else if (p.heat >= 30) { p.heat = Math.min(100, p.heat + 20); addFloat(world, p, -58, "El agente se gira al oír el tono…", "#ffb3a0"); }
}

/* ---------- Pinchazos y cacheos (los llaman police.js, jail.js y persecucion.js) ---------- */
export function pinchar(world, p, secs = PINCHAZO.tras) { const m = movilOf(p); m.pinchUntil = Math.max(m.pinchUntil || 0, world.time + secs); }
export const pinchado = (world, p) => !!(p.movil && (p.movil.pinchUntil || 0) > world.time);
const sucios = p => (p.movil ? p.movil.msgs.filter(x => x.sucio && x.via !== "prepago").length : 0);
// En un cacheo: el escáner se lo quedan y si hay mensajes de trato, los leen. Devuelve { lost, fine }.
export function movilCacheo(world, p) {
  const m = p.movil;
  if (!m) return { lost: "", fine: 0 };
  let lost = "", fine = 0;
  if (m.escaner) { m.escaner = false; lost = "el escáner de la Local"; fine += ESCANER.multa; }
  const n = m.modelo && !m.mojado ? sucios(p) : 0;
  if (n) { fine += n * PINCHAZO.multaMsg; pinchar(world, p); }
  return { lost, leen: n, fine };
}
// En una detención: cada pocos mensajes comprometedores, más gravedad
export const movilSev = p => Math.floor(sucios(p) / 3) * PINCHAZO.sevMsg + (p.movil && p.movil.escaner ? ESCANER.sev : 0);

/* ---------- Percances ---------- */
export function movilRobado(world, p, why) {
  const m = p.movil;
  if (!m || !m.modelo) return false;
  const M = MODELOS[m.modelo];
  m.modelo = null; m.msgs = []; m.fotos = []; m.roto = false; m.mojado = false; m.funda = null;
  p.notices.push({ speaker: NARRATOR, text: `${why} Se han llevado tu ${M.name}${m.escaner ? " (el escáner lo llevabas aparte, menos mal)" : ""}. Mensajes y fotos, a tomar viento. Edu (Locutorio) o Hassan, en Sant Vicent, venden otro.` });
  addFloat(world, p, -46, "¡Sin móvil!", "#ff6b6b");
  return true;
}
// Que pase o no, según lo apetecible del modelo
export function quizaRobado(world, p, base, why) {
  const M = modeloOf(p);
  if (M && random(world) < base * M.robo) return movilRobado(world, p, why);
  return false;
}
export function movilCae(world, p, base = PERCANCES.caida) {
  const m = p.movil, M = modeloOf(p);
  if (!M || m.roto || random(world) > base) return;
  if (!M.rompe) { addFloat(world, p, -46, "Se te cae el ladrillo… y se raja la acera", "#c9e8a0"); return; }
  const prot = m.funda && FUNDAS[m.funda] ? FUNDAS[m.funda].prot : 0;
  if (random(world) < prot) { addFloat(world, p, -46, "Se te cae el móvil… ¡la funda lo salva!", "#7fe08a"); return; }
  m.roto = true;
  addFloat(world, p, -46, "¡Crac! Pantalla rota", "#ff6b6b");
}

/* ---------- Noticias ---------- */
export function pushNews(world, text) {
  world.news ||= [];
  world.news.push({ t: world.time, text });
  if (world.news.length > 16) world.news.shift();
}

/* ---------- GPS: destino para la flecha (render/overlay.js jobTarget) ---------- */
export function gpsTarget(world, p) {
  const g = p.gps;
  if (!g || !usable(p)) return null;
  if (g.id) { const e = npcById(world, g.id) || entityById(world, g.id); return e ? e : null; }
  return { x: g.x, y: g.y, area: g.area || STREET, name: g.name };
}

/* ---------- La pantalla de inicio (tecla Q) ---------- */
export function openMovil(world, p) {
  if (p.dialog || p.arrest) return;
  if (p.jail) return openDialog(p, NARRATOR, "El móvil lo tiene el guardia en una bolsita con tus cordones. Te lo devuelven al salir.");
  const m = movilOf(p);
  if (!m.modelo) return openDialog(p, NARRATOR, "Te palpas el bolsillo: nada. Sin móvil. Edu (Locutorio) o Hassan, en el locutorio de Sant Vicent, venden de segunda mano desde 15 €.");
  if (m.mojado) return openDialog(p, NARRATOR, `El móvil está metido en arroz, con la pantalla negra. Le quedan ${mmss((m.secoAt || 0) - world.time)} de secarse (en el locutorio te lo secan en un momento por ${PERCANCES.secar} €).`);
  if (m.bat <= 0) return openDialog(p, NARRATOR, "Sin batería. Pantalla negra y tu cara reflejada. Cárgalo en casa, en un bar o en el locutorio.");
  home(world, p);
}
function home(world, p) {
  const m = movilOf(p), M = modeloOf(p), n = unread(p);
  gastar(p, 0.1);
  const o = [];
  const a = (label, act, ic, args) => { const x = opt(label, act, args); x.ic = ic; o.push(x); return x; };
  a(n ? `Mensajes (${n})` : "Mensajes", "movilMsgs", "✉");
  a("Contactos", "movilContactos", "☎");
  if (M.apps) {
    a("GPS", "movilGps", "➤");
    a("Banco", "movilBanco", "€");
    a("Cámara", "movilCamara", "◉");
    a("Galería", "movilGaleria", "▦");
    a("Noticias", "movilNoticias", "☰");
    a("Rastro", "movilRastro", "♻");
    a("Lligar", "movilLligar", "♥");
    a("Calendario", "movilCalendario", "▤");
  }
  if (m.escaner) a("Escáner", "movilEscaner", "◎");
  a("Ajustes", "movilAjustes", "⚙");
  const x = opt("Guardar el móvil", "none"); x.ic = "✕"; o.push(x);
  const st = [m.silencio ? "en silencio" : null, m.avion ? "modo avión" : null, m.prepago > 0 ? `prepago (${m.prepago} tratos)` : null, m.roto ? "pantalla rota" : null].filter(Boolean).join(" · ");
  openDialog(p, PHONE(p, M.name, "#4fe0d0"), `${clock(world)} · ${Math.round(m.bat)} %${st ? " · " + st : ""}${p.gps ? `\nGPS: ${p.gps.name}` : ""}`, o, { home: true });
}

/* ---------- Mensajes ---------- */
// Conversaciones: la última de cada remitente, las más recientes primero
function convs(p) {
  const m = movilOf(p), seen = new Map();
  for (let i = m.msgs.length - 1; i >= 0; i--) { const x = m.msgs[i], k = x.grupo || x.de; if (!seen.has(k)) seen.set(k, { k, x, n: 0 }); if (!x.leido) seen.get(k).n++; }
  return [...seen.values()];
}
const nombreDe = (p, k) => {
  const m = movilOf(p);
  if (m.grupos[k]) return m.grupos[k].nombre;
  const last = [...m.msgs].reverse().find(x => x.de === k);
  return (m.contactos[k] && m.contactos[k].nombre) || (last && last.nombre) || k;
};
function msgsApp(world, p, { page = 0 } = {}) {
  gastar(p);
  const cs = convs(p), per = 6, list = cs.slice(page * per, page * per + per);
  const o = list.map(c => opt(`${nombreDe(p, c.k)}${c.n ? ` (${c.n})` : ""}`, "movilConv", { k: c.k }));
  if (cs.length > (page + 1) * per) o.push(opt("Más…", "movilMsgs", { page: page + 1 }));
  const s = sucios(p);
  if (s) o.push(opt(`Borrar los mensajes de trato (${s})`, "movilBorrarSucios"));
  o.push(back());
  const text = cs.length ? cs.slice(0, 1).map(c => `Último: ${c.x.nombre}: «${c.x.text.slice(0, 70)}${c.x.text.length > 70 ? "…" : ""}»`).join("") : "No tienes mensajes. Qué tranquilidad (o qué soledad).";
  openDialog(p, PHONE(p, "Mensajes"), text, o, { page });
}
function conv(world, p, { k }) {
  const m = movilOf(p);
  const list = m.msgs.filter(x => (x.grupo || x.de) === k);
  for (const x of list) x.leido = true;
  const isPlayer = k.startsWith("u:") || k === "local" || !!m.grupos[k] || !!m.contactos[k];
  const lines = list.slice(-6).map(x => `${x.de === p.id ? "Tú" : x.nombre}${x.via === "prepago" ? " [prepago]" : ""}: ${x.text}`);
  const o = [];
  if (isPlayer && world.online) o.push(opt("Escribir…", "movilWrite", { to: k }));
  const npc = npcById(world, k);
  if (npc) { o.push(opt("Llamar", "movilCall", { id: k })); o.push(opt("Ponerlo en el GPS", "movilGpsSet", { id: k })); }
  if (m.ligar.matches.includes(k)) o.push(opt("«¿Quedamos?»", "movilQuedar", { k }));
  if (m.grupos[k] && world.online) o.push(opt("Añadir a alguien al grupo…", "movilGrupoAdd", { g: k }));
  o.push(opt("Borrar la conversación", "movilBorrarConv", { k }));
  if (k !== "sistema" && !m.grupos[k]) o.push(opt(m.bloq[k] ? "Desbloquear" : "Bloquear", "movilBloq", { k }));
  o.push(opt("Atrás", "movilMsgs"));
  openDialog(p, PHONE(p, nombreDe(p, k)), lines.join("\n") || "(vacío)", o, { k, conv: true });
}
// Escribir: el cliente ve ctx.smsTo y abre la caja de texto (render/social.js)
function write(world, p, { to }) {
  openDialog(p, PHONE(p, `Para: ${nombreDe(p, to)}`), "Escribe tu mensaje y pulsa Enter. Esc para volver.", [opt("Atrás", "movilConv", { k: to })], { smsTo: to, k: to });
}
// Acción { type: "sms", to, text } (sim/actions.js)
export function sendSms(world, p, to, raw) {
  if (typeof raw !== "string" || typeof to !== "string" || !recibe(p) || !world.online) return;
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
  if (!text) return;
  const m = movilOf(p);
  const g = m.grupos[to];
  const dests = g ? g.miembros.filter(id => id !== p.id) : [to];
  if (!g && !m.contactos[to]) return;
  // en tu móvil se guarda en la conversación con esa persona (o con el grupo)
  m.seq++; m.msgs.push({ id: m.seq, de: p.id, nombre: p.name || "Tú", text, t: world.time, leido: true, grupo: to });
  for (const id of dests) {
    const q = world.players[id];
    if (!q || q.status === "offline") continue;
    const qm = movilOf(q);
    if (!g && !qm.contactos[p.id]) qm.contactos[p.id] = { nombre: p.name || "Alguien" };
    if (g && !qm.grupos[to]) qm.grupos[to] = { nombre: g.nombre, miembros: [...g.miembros] };
    movilMsg(world, q, { de: p.id, nombre: g ? `${p.name} (${g.nombre})` : p.name, color: "#ffb347", text, grupo: g ? to : p.id });
  }
  gastar(p, 0.3);
  conv(world, p, { k: to });
}

/* ---------- Contactos y llamadas ---------- */
const SERVICIOS = [
  { id: "reme", nombre: "Iaia Reme" },
  { id: "abogada", nombre: ABOGADO.name },
  { id: "taxi", nombre: RADIO_TAXI.name },
];
function contactList(world, p) {
  const m = movilOf(p);
  const out = SERVICIOS.map(s => ({ k: s.id, nombre: s.nombre, tipo: "serv" }));
  for (const id of Object.keys(p.known || {})) { const n = npcById(world, id); if (n && p.known[id] && id !== "reme") out.push({ k: id, nombre: n.name, tipo: "npc" }); }
  if (p.gang && GANGS[p.gang]) out.push({ k: "banda", nombre: GANGS[p.gang].leader.name, tipo: "serv" });
  for (const id in m.contactos) out.push({ k: id, nombre: m.contactos[id].nombre, tipo: "jug" });
  for (const id in m.grupos) out.push({ k: id, nombre: m.grupos[id].nombre, tipo: "grupo" });
  return out;
}
function contactos(world, p, { page = 0 } = {}) {
  gastar(p);
  const all = contactList(world, p), per = 6;
  const o = all.slice(page * per, page * per + per).map(c => opt(`${c.nombre}${movilOf(p).bloq[c.k] ? " (bloqueado)" : ""}`, "movilContacto", { k: c.k }));
  if (all.length > (page + 1) * per) o.push(opt("Más…", "movilContactos", { page: page + 1 }));
  o.push(back());
  openDialog(p, PHONE(p, "Contactos"), `${all.length} contactos. La agenda crece cuando conoces gente (y cuando te dan su número).`, o, { page });
}
function contacto(world, p, { k }) {
  const m = movilOf(p), c = contactList(world, p).find(x => x.k === k);
  if (!c) return contactos(world, p);
  const o = [];
  if (c.tipo === "jug" || c.tipo === "grupo") { if (world.online) o.push(opt("Escribir…", "movilWrite", { to: k })); o.push(opt("Ver la conversación", "movilConv", { k })); }
  else o.push(opt("Llamar", "movilCall", { id: k }));
  if (c.tipo === "jug" && world.online) {
    o.push(opt("Hacer un grupo con esta persona", "movilGrupoNew", { k }));
    if (tieneApps(p)) o.push(opt("Mandarle dinero (banco)…", "movilTransfer", { k }));
  }
  if (c.tipo === "npc") o.push(opt("Ponerlo en el GPS", "movilGpsSet", { id: k }));
  if (c.tipo !== "serv" && c.tipo !== "grupo") o.push(opt(m.bloq[k] ? "Desbloquear" : "Bloquear", "movilBloq", { k }));
  o.push(opt("Atrás", "movilContactos"));
  const n = npcById(world, k);
  openDialog(p, PHONE(p, c.nombre), n ? `Suele estar en ${n.place}.` : c.tipo === "jug" ? "Otro jugador del barrio." : c.tipo === "grupo" ? `Grupo de ${m.grupos[k].miembros.length}.` : "Servicio.", o, { k });
}
function call(world, p, { id }) {
  const m = movilOf(p);
  gastar(p, 1);
  const tapped = pinchado(world, p) && m.prepago <= 0;
  const sp = sx => ({ ...sx, phone: true, call: true, modelo: m.modelo });
  if (id === "reme") {
    const ob = missionObjective(world, p);
    return openDialog(p, sp({ name: "Iaia Reme", color: "#e0a0c0" }), ob
      ? `"¿Nene? ¿Eres tú? Ay, que no oigo… Mira, lo tuyo: ${ob.text.replace(/\.$/, "")}. Y abrígate."`
      : `"${pick(world, REME_LINES)}"`, [opt("Colgar", "movilHome")]);
  }
  if (id === "abogada") {
    const o = [opt(`Una consulta (${ABOGADO.consulta} €)`, "movilAbogada", { q: "consulta" })];
    if (p.fichado > 0) o.push(opt(`Que te saque de la lista de fichados (${ABOGADO.ficha} €)`, "movilAbogada", { q: "ficha" }));
    o.push(opt("Colgar", "movilHome"));
    return openDialog(p, sp(ABOGADO), "\"Despacho de Amparo Climent, dígame. Si es por lo de siempre, ya sabe que la primera consulta se paga.\"", o);
  }
  if (id === "taxi") {
    if (isInside(p)) return openDialog(p, sp(RADIO_TAXI), "\"Sal a la calle, que el taxi no entra en los bares. Bueno, una vez entró uno, pero eso es otra historia.\"", [opt("Colgar", "movilHome")]);
    if (p.money < RADIO_TAXI.recargo) return openDialog(p, sp(RADIO_TAXI), "\"El servicio por teléfono son 2 € de recargo. ¿No? Pues a pata.\"", [opt("Colgar", "movilHome")]);
    p.money -= RADIO_TAXI.recargo;
    return talkTaxi(world, p, { x: p.x, y: p.y }, sp({ name: `${RADIO_TAXI.name} (+${RADIO_TAXI.recargo} € de recargo)`, color: RADIO_TAXI.color }));
  }
  if (id === "banda") {
    const G = p.gang && GANGS[p.gang];
    if (!G) return home(world, p);
    return openDialog(p, sp({ name: G.leader.name, color: G.leader.color }), `"${pick(world, BANDA_LINES)}"`, [opt("Colgar", "movilHome")]);
  }
  const n = npcById(world, id);
  if (!n) return home(world, p);
  const o = [];
  const b = BUYERS[id], s = SELLERS[id];
  const cd = (m.cd[id] || 0) - world.time;
  if (b && !b.fence && !p.orders.some(x => x.npc === id)) o.push(opt(cd > 0 ? `«¿Te hace falta algo?» (en ${Math.ceil(cd)} s)` : "«¿Te hace falta algo?»", "movilPedir", { id }));
  if (s) o.push(opt("«¿Tienes género?»", "movilGenero", { id }));
  o.push(opt("«¿Qué se cuenta?»", "movilCharla", { id }));
  o.push(opt("Colgar", "movilHome"));
  if (tapped && (b || s)) { p.heat = Math.min(100, p.heat + PINCHAZO.calor); }
  const lines = LINES[id];
  openDialog(p, sp(speakerOf(n)), `${tapped ? "(Se oye un clic raro en la línea.) " : ""}"¿Sí? ${lines ? lines[(n.lineIdx || 0) % lines.length] : "Dime."}"`, o, { id });
}
function pedir(world, p, { id }) {
  const m = movilOf(p), n = npcById(world, id);
  if (!n) return home(world, p);
  if ((m.cd[id] || 0) > world.time) return openDialog(p, PHONE(p, n.name, n.color), "\"Que ya te he dicho que de momento nada. Pesao.\"", [opt("Colgar", "movilHome")]);
  m.cd[id] = world.time + LLAMADA_CD;
  if (loyalty(p, id) < 1 && random(world) < 0.5) return openDialog(p, PHONE(p, n.name, n.color), "\"¿Y tú quién eres? ¿Quién te ha dado este número? Ya te llamaré yo.\"", [opt("Colgar", "movilHome")]);
  const o = orderFrom(world, p, id);
  if (!o) return openDialog(p, PHONE(p, n.name, n.color), "\"Ahora mismo voy servido, gracias. Otro día.\"", [opt("Colgar", "movilHome")]);
  openDialog(p, PHONE(p, n.name, n.color), `"Pues mira, ya que llamas: ${o.qty} de ${ITEMS[o.item].name.toLowerCase()}. Te pago ${o.pay} €. Estoy en ${n.place}."`, [opt("Ponerlo en el GPS", "movilGpsSet", { id }), opt("Colgar", "movilHome")]);
}
function genero(world, p, { id }) {
  const n = npcById(world, id), s = SELLERS[id];
  if (!n || !s) return home(world, p);
  const items = Object.keys(s.sells).map(k => ITEMS[k].name.toLowerCase()).join(", ");
  openDialog(p, PHONE(p, n.name, n.color), `"Por teléfono no se habla de eso, ¿estás tonto? …Pásate por ${n.place}. Tengo ${items}."`, [opt("Ponerlo en el GPS", "movilGpsSet", { id }), opt("Colgar", "movilHome")]);
}
function charla(world, p, { id }) {
  const n = npcById(world, id);
  if (!n) return home(world, p);
  openDialog(p, PHONE(p, n.name, n.color), `"${pick(world, AMIGO_LINES)}"`, [opt("Colgar", "movilHome")]);
}
function abogada(world, p, { q }) {
  const sp = { ...ABOGADO, phone: true, call: true };
  const price = q === "ficha" ? ABOGADO.ficha : ABOGADO.consulta;
  if (p.money < price) return openDialog(p, sp, `"Son ${price} €. Cuando los tenga, me llama. Buenas tardes."`, [opt("Colgar", "movilHome")]);
  p.money -= price;
  const m = movilOf(p);
  if (q === "ficha") { p.fichado = 0; return openDialog(p, sp, "\"Hecho. Un par de llamadas a quien yo me sé y ya no le tienen en la lista. Y que no se repita, que me compromete.\"", [opt("Colgar", "movilHome")]); }
  const parts = [];
  parts.push(pinchado(world, p) ? "Le voy a decir una cosa y no se la he dicho yo: tiene el teléfono pinchado. Para los tratos, un prepago, y borre lo que tenga." : "Por lo que sé, su teléfono está limpio. De momento.");
  if (p.fichado > 0) parts.push("Y le tienen fichado: no se deje ver por las patrullas.");
  const s = sucios(p);
  if (s) parts.push(`Lleva ${s} mensajes que en un cacheo le pueden buscar la ruina. Bórrelos.`);
  openDialog(p, sp, `"${parts.join(" ")}"`, [opt("Colgar", "movilHome")]);
}

/* ---------- Grupos y dinero entre jugadores (online) ---------- */
function grupoNew(world, p, { k }) {
  const q = world.players[k];
  if (!world.online || !q) return openDialog(p, PHONE(p, "Grupos"), "Esa persona no está conectada ahora mismo.", [back()]);
  const m = movilOf(p), id = `g:${p.id}:${Math.round(world.time)}`;
  const g = { nombre: `Los de ${p.name || "aquí"}`, miembros: [p.id, k] };
  m.grupos[id] = g;
  movilOf(q).grupos[id] = { ...g, miembros: [...g.miembros] };
  movilMsg(world, q, { de: p.id, nombre: g.nombre, color: "#ffb347", text: `${p.name} te ha metido en el grupo «${g.nombre}».`, grupo: id });
  conv(world, p, { k: id });
}
function grupoAdd(world, p, { g, k }) {
  const m = movilOf(p), G = m.grupos[g];
  if (!G) return home(world, p);
  if (!k) {
    const cand = Object.keys(m.contactos).filter(id => !G.miembros.includes(id) && world.players[id]);
    return openDialog(p, PHONE(p, G.nombre), cand.length ? "¿A quién metes?" : "No tienes a nadie más conectado para meter.",
      [...cand.slice(0, 6).map(id => opt(m.contactos[id].nombre, "movilGrupoAdd", { g, k: id })), opt("Atrás", "movilConv", { k: g })]);
  }
  G.miembros.push(k);
  for (const id of G.miembros) { const q = world.players[id]; if (q) movilOf(q).grupos[g] = { nombre: G.nombre, miembros: [...G.miembros] }; }
  const q = world.players[k];
  if (q) movilMsg(world, q, { de: p.id, nombre: G.nombre, color: "#ffb347", text: `${p.name} te ha metido en el grupo «${G.nombre}».`, grupo: g });
  conv(world, p, { k: g });
}
// Dar tu número a otro jugador (menú T, sim/social.js)
export function darNumero(world, p, q) {
  if (!q || !p.movil || !p.movil.modelo) { addFloat(world, p, -24, "No tienes móvil", "#ddd"); return; }
  const qm = movilOf(q);
  qm.contactos[p.id] = { nombre: p.name || "Alguien" };
  movilMsg(world, q, { de: p.id, nombre: p.name || "Alguien", color: "#ffb347", text: "Este es mi número. Escríbeme.", grupo: p.id });
  addFloat(world, p, -24, `Le das tu número a ${q.name}`, "#4fe0d0");
}

/* ---------- Banco ---------- */
const banco = p => (p.banco ||= 0);
function mov(p, text) { const m = movilOf(p); m.movs.push(text); if (m.movs.length > 8) m.movs.shift(); }
function bancoApp(world, p) {
  gastar(p);
  const m = movilOf(p), d = dayOf(world);
  if (!m.ingresoDia || m.ingresoDia.d !== d) m.ingresoDia = { d, n: 0 };
  const o = [opt("Ingresar…", "movilIngresar"), opt("Sacar…", "movilSacar")];
  if (world.online && Object.keys(m.contactos).length) o.push(opt("Mandar dinero a un contacto…", "movilTransfer"));
  o.push(opt("Movimientos", "movilMovs"), back());
  openDialog(p, PHONE(p, BANCO.name, "#ffd34d"), `Saldo: ${fmt(banco(p))}\nEn el bolsillo: ${fmt(p.money)}\nIngresado hoy por la app: ${m.ingresoDia.n} de ${BANCO.ingresoDia} €\nLo del banco no te lo quita nadie en la calle.`, o);
}
function ingresar(world, p, { n }) {
  const m = movilOf(p), d = dayOf(world);
  if (!m.ingresoDia || m.ingresoDia.d !== d) m.ingresoDia = { d, n: 0 };
  const cap = Math.min(p.money, BANCO.ingresoDia - m.ingresoDia.n);
  if (n == null) {
    const o = BANCO.montos.filter(x => x <= cap).map(x => opt(`${x} €`, "movilIngresar", { n: x }));
    if (cap > 0 && !BANCO.montos.includes(cap)) o.push(opt(`Todo lo que se pueda (${fmt(cap)})`, "movilIngresar", { n: cap }));
    o.push(opt("Atrás", "movilBanco"));
    return openDialog(p, PHONE(p, BANCO.name, "#ffd34d"), cap > 0 ? "¿Cuánto ingresas?" : "Hoy ya no te deja ingresar más por la app (o no llevas nada). «Para importes mayores, pase usted por la oficina.» La oficina cerró en 2012.", o);
  }
  n = Math.floor(Number(n));
  if (!(n > 0) || n > cap) return bancoApp(world, p);
  p.money -= n; p.banco = banco(p) + n; m.ingresoDia.n += n;
  mov(p, `+${n} € ingreso`);
  bancoApp(world, p);
}
function sacar(world, p, { n }) {
  if (n == null) {
    const b = banco(p);
    const o = BANCO.montos.filter(x => x <= b).map(x => opt(`${x} €`, "movilSacar", { n: x }));
    if (b > 0 && !BANCO.montos.includes(b)) o.push(opt(`Todo (${fmt(b)})`, "movilSacar", { n: b }));
    o.push(opt("Atrás", "movilBanco"));
    return openDialog(p, PHONE(p, BANCO.name, "#ffd34d"), b > 0 ? "¿Cuánto sacas? (Retirada sin tarjeta: el cajero te escupe los billetes)" : "Saldo cero. El banco te manda un emoji triste.", o);
  }
  n = Math.floor(Number(n));
  if (!(n > 0) || n > banco(p)) return bancoApp(world, p);
  p.banco -= n; p.money += n;
  mov(p, `−${n} € retirada`);
  bancoApp(world, p);
}
function transfer(world, p, { k, n }) {
  const m = movilOf(p);
  if (!world.online) return bancoApp(world, p);
  if (!k) {
    const cand = Object.keys(m.contactos).filter(id => world.players[id]);
    return openDialog(p, PHONE(p, BANCO.name, "#ffd34d"), cand.length ? "¿A quién se lo mandas?" : "No tienes a nadie conectado en la agenda.",
      [...cand.slice(0, 6).map(id => opt(m.contactos[id].nombre, "movilTransfer", { k: id })), opt("Atrás", "movilBanco")]);
  }
  const q = world.players[k];
  if (!q) return bancoApp(world, p);
  if (n == null) {
    const o = BANCO.montos.filter(x => x <= banco(p)).map(x => opt(`${x} €`, "movilTransfer", { k, n: x }));
    o.push(opt("Atrás", "movilBanco"));
    return openDialog(p, PHONE(p, BANCO.name, "#ffd34d"), `Saldo: ${fmt(banco(p))}. ¿Cuánto le mandas a ${m.contactos[k].nombre}?`, o);
  }
  n = Math.floor(Number(n));
  if (!(n > 0) || n > banco(p)) return bancoApp(world, p);
  p.banco -= n; q.banco = banco(q) + n;
  mov(p, `−${n} € a ${m.contactos[k].nombre}`); mov(q, `+${n} € de ${p.name}`);
  movilMsg(world, q, { de: "banco", nombre: BANCO.name, color: "#ffd34d", text: `Has recibido ${n} € de ${p.name}. Concepto: «pa' unas cañas».` });
  bancoApp(world, p);
}
function movs(world, p) {
  const m = movilOf(p);
  openDialog(p, PHONE(p, "Movimientos", "#ffd34d"), m.movs.length ? [...m.movs].reverse().join("\n") : "Sin movimientos. Una cuenta muy aburrida.", [opt("Atrás", "movilBanco")]);
}

/* ---------- Cámara y galería ---------- */
function camara(world, p) {
  gastar(p);
  const M = modeloOf(p);
  openDialog(p, PHONE(p, "Cámara", "#ff6b9a"), `Cámara de ${M.cam >= 3 ? "cine" : M.cam === 2 ? "las buenas" : "patata"}. Si pillas algo gordo (una pelea, una persecución), ${CAMARA.periodico} te la compra.`,
    [opt("Hacer una foto", "movilFoto"), opt("Hacerte un selfie", "movilFoto", { selfie: true }), back()]);
}
function exclusiva(world, p) {
  const R = 360, area = areaOfEntity(p);
  if ((world.cops || []).some(k => k.mode === "chase" && (k.area || STREET) === area && dist(k, p) < R)) return "Una persecución de la Local";
  for (const q of Object.values(world.players)) if (q !== p && q.wanted && q.wanted.kind === "chase" && dist(q, p) < R) return `La Local persiguiendo a ${q.name}`;
  for (const list of [world.walkers, world.locals]) for (const e of list) {
    if ((e.area || STREET) === area && e.act && (e.act.type === "fight" || e.act.type === "down") && e.act.until > world.time && dist(e, p) < R) return "Una pelea en plena calle";
  }
  if (world.cars.some(c => c.police && c.mode === "chase" && dist(c, p) < R)) return "Un zeta a toda pastilla";
  return null;
}
function foto(world, p, { selfie }) {
  const m = movilOf(p), M = modeloOf(p);
  gastar(p, 0.6);
  const z = playerZone(p);
  const ex = !selfie && M.cam > 0 ? exclusiva(world, p) : null;
  const txt = selfie ? `Selfie en ${z.name}` : ex || `${pick(world, GALERIA_TXT)} · ${z.name}`;
  m.seq++;
  m.fotos.push({ id: `${p.id}-${m.seq}`, t: world.time, txt, hora: clock(world), excl: !!ex, vendida: false, roto: !!m.roto });
  if (m.fotos.length > FOTOS_MAX) m.fotos.shift();
  world.events.push({ type: "sound", name: "camara", x: p.x, y: p.y, area: p.area || STREET });
  world.events.push({ type: "foto", id: p.id, fotoId: m.fotos[m.fotos.length - 1].id });   // el cliente guarda la imagen (main.js)
  addFloat(world, p, -36, ex ? "📸 ¡Exclusiva!" : "📸 ¡Clic!", ex ? "#ffd34d" : "#fff");
  p.act = { type: "selfie", until: world.time + 0.8, fx: p.fx || 0, fy: p.fy || 1 };
}
function galeria(world, p) {
  gastar(p);
  const m = movilOf(p), M = modeloOf(p);
  const fs = [...m.fotos].reverse();
  const o = [];
  const ex = fs.find(f => f.excl && !f.vendida);
  if (ex && M.cam > 0) o.push(opt(`Mandar la exclusiva a ${CAMARA.periodico} (+${CAMARA.exclusiva[M.cam]} €)`, "movilVenderFoto", { id: ex.id }));
  if (fs.length) o.push(opt("Borrarlas todas", "movilBorrarFotos"));
  o.push(back());
  openDialog(p, PHONE(p, "Galería", "#ff6b9a"), fs.length ? fs.slice(0, 6).map(f => `${f.hora} · ${f.txt}${f.excl ? (f.vendida ? " (publicada)" : " ★") : ""}`).join("\n") : "Ni una foto. ¿Para qué te compras un móvil con cámara?", o, { fotos: fs.slice(0, 6).map(f => f.id) });
}
function venderFoto(world, p, { id }) {
  const m = movilOf(p), M = modeloOf(p), f = m.fotos.find(x => x.id === id);
  if (!f || !f.excl || f.vendida || !M) return galeria(world, p);
  const pay = CAMARA.exclusiva[M.cam] * (f.roto ? 0.5 : 1);
  f.vendida = true;
  p.banco = banco(p) + pay;
  mov(p, `+${pay} € ${CAMARA.periodico}`);
  pushNews(world, `EXCLUSIVA: ${f.txt}, captado por un lector (${f.hora})`);
  movilMsg(world, p, { de: "periodico", nombre: CAMARA.periodico, color: "#e8e8e8", text: `¡Nos la quedamos! Te hemos ingresado ${pay} €${f.roto ? " (la mitad, que con esa pantalla rota la foto sale con una raya)" : ""}. Sale en portada mañana.` });
  galeria(world, p);
}

/* ---------- Noticias ---------- */
function noticias(world, p, { page = 0 } = {}) {
  gastar(p);
  const day = dayOf(world);
  const out = [];
  for (const n of [...(world.news || [])].reverse()) out.push(n.text);
  // Lo que más se mueve en el mercado
  const mk = world.market || {};
  const k = Object.keys(mk).sort((a, b) => Math.abs(mk[b] - 1) - Math.abs(mk[a] - 1))[0];
  if (k && ITEMS[k] && Math.abs(mk[k] - 1) > 0.05) out.push(`${mk[k] > 1 ? "Sube" : "Baja"} un ${Math.round(Math.abs(mk[k] - 1) * 100)} % el precio de ${ITEMS[k].name.toLowerCase()} en la calle, según fuentes que prefieren no dar su nombre`);
  // La banda con más firmas en paredes
  const cnt = {};
  for (const id in world.graffiti || {}) { const g = world.graffiti[id].gang; cnt[g] = (cnt[g] || 0) + 1; }
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  if (top && GANGS[top]) out.push(`Las firmas de ${GANGS[top].name} aparecen ya en ${cnt[top]} paredes del barrio`);
  for (let i = 0; i < 3; i++) out.push(TITULARES_FIJOS[(day * 3 + i) % TITULARES_FIJOS.length]);
  const per = 4, list = out.slice(page * per, page * per + per);
  const o = [];
  if (out.length > (page + 1) * per) o.push(opt("Más titulares", "movilNoticias", { page: page + 1 }));
  o.push(back());
  openDialog(p, PHONE(p, CAMARA.periodico, "#e8e8e8"), list.map(t => `• ${t}`).join("\n"), o, { page });
}

/* ---------- Rastro (segunda mano) ---------- */
const precioBase = (world, item) => sellPrice(world, item, 1);
function rastro(world, p) {
  gastar(p);
  const m = movilOf(p);
  const o = [];
  if (m.anuncios.length < RASTRO.max) o.push(opt("Anunciar algo de la mochila…", "movilAnunciar"));
  for (const a of m.anuncios) o.push(opt(`Quitar: ${a.qty} ${ITEMS[a.item].name.toLowerCase()} a ${a.price} €`, "movilQuitarAnuncio", { id: a.id }));
  if (world.online) o.push(opt("Ver lo que venden otros jugadores", "movilRastroOtros"));
  o.push(back());
  const txt = m.anuncios.length ? `Tus anuncios: ${m.anuncios.length} de ${RASTRO.max}. Cuanto más barato, antes vuela. El dinero llega al banco.` : "Vende lo que te sobra a particulares. Lo que anuncias sale de la mochila (lo guardas en casa de tu primo hasta que lo recojan).";
  openDialog(p, PHONE(p, "Rastro", "#9fd65a"), txt, o);
}
function anunciar(world, p, { item, mult }) {
  const m = movilOf(p);
  if (!item) {
    const items = RASTRO.items.filter(k => ITEMS[k] && p.inv[k] > 0);
    return openDialog(p, PHONE(p, "Rastro", "#9fd65a"), items.length ? "¿Qué anuncias?" : "No llevas nada que se venda en el Rastro (móviles, joyas, perfumes, portátiles o tabaco).",
      [...items.map(k => opt(`${ITEMS[k].name} (tienes ${p.inv[k]})`, "movilAnunciar", { item: k })), opt("Atrás", "movilRastro")]);
  }
  if (!RASTRO.items.includes(item) || !(p.inv[item] > 0) || m.anuncios.length >= RASTRO.max) return rastro(world, p);
  const base = precioBase(world, item);
  if (mult == null) {
    return openDialog(p, PHONE(p, "Rastro", "#9fd65a"), `El perista te da ${base} € por uno. ¿A cuánto lo pones?`,
      [...RASTRO.precios.map(x => opt(`${Math.round(base * x)} €${x <= 0.9 ? " (chollo)" : x >= 1.6 ? " (a ver si cuela)" : ""}`, "movilAnunciar", { item, mult: x })), opt("Atrás", "movilRastro")]);
  }
  if (!RASTRO.precios.includes(mult)) return rastro(world, p);
  p.inv[item]--;
  m.seq++;
  m.anuncios.push({ id: m.seq, item, qty: 1, price: Math.round(base * mult), ratio: mult, t: world.time });
  rastro(world, p);
}
function quitarAnuncio(world, p, { id }) {
  const m = movilOf(p), a = m.anuncios.find(x => x.id === id);
  if (!a) return rastro(world, p);
  if (invTotal(p) + ITEMS[a.item].size > invCap(p)) return openDialog(p, PHONE(p, "Rastro", "#9fd65a"), "No te cabe en la mochila. Haz sitio primero.", [opt("Atrás", "movilRastro")]);
  p.inv[a.item] += a.qty;
  m.anuncios = m.anuncios.filter(x => x !== a);
  rastro(world, p);
}
function rastroOtros(world, p, { pid, id } = {}) {
  const all = [];
  for (const q of Object.values(world.players)) if (q !== p && q.movil) for (const a of q.movil.anuncios || []) all.push({ q, a });
  if (pid && id != null) {
    const it = all.find(x => x.q.id === pid && x.a.id === id);
    if (!it) return rastroOtros(world, p);
    const { q, a } = it;
    if (banco(p) + p.money < a.price) return openDialog(p, PHONE(p, "Rastro", "#9fd65a"), "No te llega (ni sumando lo del banco).", [opt("Atrás", "movilRastroOtros")]);
    if (invTotal(p) + ITEMS[a.item].size > invCap(p)) return openDialog(p, PHONE(p, "Rastro", "#9fd65a"), "No te cabe en la mochila.", [opt("Atrás", "movilRastroOtros")]);
    const fromBank = Math.min(banco(p), a.price);
    p.banco -= fromBank; p.money -= a.price - fromBank;
    p.inv[a.item] += a.qty;
    q.banco = banco(q) + a.price;
    q.movil.anuncios = q.movil.anuncios.filter(x => x !== a);
    mov(q, `+${a.price} € Rastro`);
    movilMsg(world, q, { de: "rastro", nombre: "Rastro", color: "#9fd65a", text: `${p.name} te ha comprado ${ITEMS[a.item].name.toLowerCase()} por ${a.price} €. Ya lo tienes en el banco.` });
    return rastroOtros(world, p);
  }
  const o = all.slice(0, 6).map(({ q, a }) => opt(`${ITEMS[a.item].name} de ${q.name}: ${a.price} €`, "movilRastroOtros", { pid: q.id, id: a.id }));
  o.push(opt("Atrás", "movilRastro"));
  openDialog(p, PHONE(p, "Rastro", "#9fd65a"), all.length ? "Lo que venden otros (pagas primero con lo del banco):" : "Nadie vende nada ahora mismo.", o);
}

/* ---------- Lligar (citas) ---------- */
function lligar(world, p, { like } = {}) {
  gastar(p);
  const m = movilOf(p), L = m.ligar;
  if (like != null) {
    const prev = PERFILES[L.i % PERFILES.length];
    let bonus = (p.efx && p.efx.t && p.efx.t.perfume > 0 ? 0.15 : 0) + ((MODELOS[m.modelo] || {}).rep ? 0.1 : 0);
    if (like && !L.matches.includes(`cita:${prev[0]}`) && random(world) < LIGAR_MATCH + bonus) {
      L.matches.push(`cita:${prev[0]}`);
      if (L.matches.length > 8) L.matches.shift();
      (m.cola ||= []).push({ at: world.time + rand(world, 4, 12), de: `cita:${prev[0]}`, nombre: prev[0], text: pick(world, MATCH_MSG) });
      addFloat(world, p, -36, "💘 ¡Match!", "#ff6b9a");
    }
    L.i++;
  }
  const f = PERFILES[L.i % PERFILES.length];
  openDialog(p, PHONE(p, "Lligar", "#ff6b9a"), `${f[0]}, ${f[1]}\n«${f[2]}»`,
    [opt("♥ Me gusta", "movilLligar", { like: true }), opt("✕ Paso", "movilLligar", { like: false }), opt(`Tus matches (${L.matches.length})`, "movilMatches"), back()]);
}
function matches(world, p) {
  const L = movilOf(p).ligar;
  openDialog(p, PHONE(p, "Lligar", "#ff6b9a"), L.matches.length ? "Tus matches. Escríbeles algo, que no muerden." : "Ningún match aún. Prueba con perfume, que dicen que ayuda.",
    [...L.matches.slice(-6).map(k => opt(k.slice(5), "movilConv", { k })), opt("Atrás", "movilLligar")]);
}
function quedar(world, p, { k }) {
  const m = movilOf(p);
  m.cola ||= [];
  m.cola.push({ at: world.time + rand(world, 3, 8), de: k, nombre: k.slice(5), text: pick(world, ["Uy, esta semana imposible, tengo lío. ¿La que viene?", "¡Vale! Ya te digo yo el día 😊", "Jajaja eres rápido/a eh. Primero un café y vemos.", "Me encantaría, pero mi gato tiene veterinario. Otro día seguro."]) });
  m.seq++; m.msgs.push({ id: m.seq, de: p.id, nombre: "Tú", text: "¿Quedamos un día de estos?", t: world.time, leido: true, grupo: k });
  conv(world, p, { k });
}

/* ---------- Calendario ---------- */
function calendario(world, p) {
  gastar(p);
  const L = [];
  for (const o of p.orders || []) { const n = npcById(world, o.npc); L.push(`${mmss(o.left)} · Entregar ${o.qty} de ${ITEMS[o.item].name.toLowerCase()} a ${n ? n.name : "un cliente"}`); }
  for (const id in p.debts || {}) { const d = p.debts[id], n = npcById(world, id); L.push(`${mmss(d.left)} · Pagar ${d.owed} € a ${n ? n.name : "alguien"}`); }
  if (p.delivery) L.push(`${mmss(p.delivery.left)} · Reparto a ${p.delivery.name}`);
  for (const k in world.stashes || {}) { const s = world.stashes[k]; if (s.owner === p.id && s.rentLeft > 0) L.push(`${mmss(s.rentLeft)} · Se acaba el alquiler de un escondite`); }
  const day = dayOf(world);
  if (p.transit && p.transit.abono > day) L.push(`${p.transit.abono - day} días · Caduca el abono del bus`);
  if (p.transit && p.transit.bono > 0) L.push(`Bono del bus: ${p.transit.bono} viajes`);
  for (const a of movilOf(p).anuncios) L.push(`En el Rastro: ${ITEMS[a.item].name.toLowerCase()} a ${a.price} €`);
  if (p.jail) L.push(`${mmss(p.jail.left)} · Salir del calabozo`);
  openDialog(p, PHONE(p, "Calendario", "#9fc4ff"), `Día ${day} · ${clock(world)}\n` + (L.length ? L.slice(0, 7).join("\n") : "Nada apuntado. Día libre: ¿horchata?"), [back()]);
}

/* ---------- Ajustes ---------- */
function ajustes(world, p) {
  const m = movilOf(p), M = modeloOf(p);
  const o = [
    opt(`Tono: ${TONOS[m.tono || 0]}`, "movilAjuste", { k: "tono" }),
    opt(`Silencio: ${m.silencio ? "sí" : "no"}`, "movilAjuste", { k: "silencio" }),
    opt(`Modo avión: ${m.avion ? "sí" : "no"}`, "movilAjuste", { k: "avion" }),
  ];
  if (M.apps) o.push(opt(`Fondo: ${FONDOS[m.fondo || 0].name}`, "movilAjuste", { k: "fondo" }));
  if (m.fundas.length) o.push(opt(`Funda: ${m.funda ? FUNDAS[m.funda].name : "sin funda"}`, "movilAjuste", { k: "funda" }));
  o.push(back());
  openDialog(p, PHONE(p, "Ajustes", "#9aa0a8"), `${M.name}${m.roto ? " (pantalla rota)" : ""} · batería ${Math.round(m.bat)} %.\nEn silencio, el móvil solo vibra: si estás escondido de la Local, mejor.`, o);
}
function ajuste(world, p, { k }) {
  const m = movilOf(p);
  if (k === "tono") { m.tono = ((m.tono || 0) + 1) % TONOS.length; world.events.push({ type: "sound", name: "movil", tono: m.tono, modelo: m.modelo, id: p.id, x: p.x, y: p.y, area: p.area || STREET }); }
  if (k === "silencio") m.silencio = !m.silencio;
  if (k === "avion") m.avion = !m.avion;
  if (k === "fondo") m.fondo = ((m.fondo || 0) + 1) % FONDOS.length;
  if (k === "funda") { const list = [null, ...m.fundas]; m.funda = list[(list.indexOf(m.funda) + 1) % list.length]; }
  ajustes(world, p);
}

/* ---------- GPS ---------- */
function gpsApp(world, p) {
  gastar(p);
  const o = [];
  const mine = (p.homes || [])[0] || p.rentHome, L = mine && listingById(mine);
  const casa = L && (world.homePoints || []).find(s => s.use === "sign" && s.id === L.portal);
  if (casa) o.push(opt("Tu casa", "movilGpsSet", { id: casa.id, name: "Tu casa" }));
  o.push(opt("Iaia Reme", "movilGpsSet", { id: "reme" }));
  const near = Object.keys(p.known || {}).map(id => npcById(world, id)).filter(n => n && n.id !== "reme").sort((a, b) => dist(streetPos(a), p) - dist(streetPos(b), p)).slice(0, 4);
  for (const n of near) o.push(opt(n.name, "movilGpsSet", { id: n.id }));
  if (p.gps) o.push(opt("Quitar el GPS", "movilGpsSet", { off: true }));
  o.push(back());
  openDialog(p, PHONE(p, "GPS", "#7fe08a"), `${p.gps ? `Ahora: ${p.gps.name}.` : "Sin destino."} La flecha te lleva (y en el mapa, M, lo ves marcado). El GPS gasta batería.`, o);
}
function gpsSet(world, p, { id, off, name }) {
  if (off) { p.gps = null; return gpsApp(world, p); }
  const e = npcById(world, id) || entityById(world, id);
  if (!e) return home(world, p);
  p.gps = { id, name: name || e.name || "Destino" };
  setWaypoint(p, e, p.gps.name);   // y marcado en el mapa grande con su ruta (render/mapa/index.js)
  addFloat(world, p, -30, `GPS: ${p.gps.name}`, "#7fe08a");
}

/* ---------- Escáner de la Local ---------- */
const rumbo = (dx, dy) => ["al este", "al sureste", "al sur", "al suroeste", "al oeste", "al noroeste", "al norte", "al noreste"][((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
function escaner(world, p) {
  const m = movilOf(p);
  if (!m.escaner) return home(world, p);
  gastar(p, 0.5);
  const sp = streetPos(p);
  const L = [];
  for (const c of world.cars) if (c.police && !(c.hidden > 0)) { const d = dist(c, sp); if (d < ESCANER.radio) L.push([d, `Patrulla a ${Math.round(d / T * 3)} m ${rumbo(c.x - sp.x, c.y - sp.y)}${c.mode === "chase" ? " ¡EN PERSECUCIÓN!" : ""}`]); }
  for (const k of world.cops || []) { const d = dist(k, sp); if (d < ESCANER.radio && (k.area || STREET) === STREET) L.push([d, `Agente a pie a ${Math.round(d / T * 3)} m ${rumbo(k.x - sp.x, k.y - sp.y)}`]); }
  L.sort((a, b) => a[0] - b[0]);
  openDialog(p, PHONE(p, "Escáner · banda 9", "#ff6b6b"), `«…central a unidad 12, sin novedad en el sector…»\n` + (L.length ? L.slice(0, 5).map(x => x[1]).join("\n") : "Nada cerca. Silencio en la radio."),
    [opt("Actualizar", "movilEscaner"), back()]);
}

/* ---------- Borrar ---------- */
function borrarSucios(world, p) { const m = movilOf(p); m.msgs = m.msgs.filter(x => !x.sucio || x.via === "prepago"); addFloat(world, p, -30, "Mensajes borrados", "#7fe08a"); msgsApp(world, p); }
function borrarConv(world, p, { k }) { const m = movilOf(p); m.msgs = m.msgs.filter(x => (x.grupo || x.de) !== k); msgsApp(world, p); }
function bloq(world, p, { k }) { const m = movilOf(p); if (m.bloq[k]) delete m.bloq[k]; else m.bloq[k] = true; conv(world, p, { k }); }

/* ---------- El locutorio: Edu y Hassan venden y arreglan ---------- */
export const isLocutorio = n => n && LOCUTORIOS.has(n.id);
export function talkLocutorio(world, p, n) {
  const m = movilOf(p), sp = speakerOf(n);
  const o = [opt("Ver móviles…", "movilTienda", { npc: n.id }), opt("Fundas…", "movilFundas", { npc: n.id })];
  if (m.modelo && m.roto) o.push(opt(`Cambiar la pantalla (${PERCANCES.reparar} €)`, "movilArreglo", { npc: n.id, q: "roto" }));
  if (m.modelo && m.mojado) o.push(opt(`Secarlo ya (${PERCANCES.secar} €)`, "movilArreglo", { npc: n.id, q: "mojado" }));
  if (m.modelo && m.bat < 95 && !m.mojado) o.push(opt(`Cargarlo del tirón (${BATERIA.cargaLocutorio} €)`, "movilArreglo", { npc: n.id, q: "carga" }));
  if (n.id === OSCURO) o.push(opt("«Lo otro…» (en voz baja)", "movilOscuro", { npc: n.id }));
  if (isTrader(n.id)) o.push(opt("Hablar de negocios", "movilTrato", { npc: n.id }));
  o.push(opt("Nada"));
  const intro = n.id === OSCURO ? "Huele a cuscús y a cargador recalentado. Hassan te mira por encima de las gafas: \"¿Recargas, fundas, o… otra cosa?\""
    : "Cabinas, una tele con la Champions y una vitrina de móviles con más rayas que un tigre. Edu sonríe: \"¿Qué te hace falta, jefe?\"";
  openDialog(p, sp, intro, o, { npc: n.id });
}
function tienda(world, p, { npc }) {
  const n = npcById(world, npc), m = movilOf(p);
  if (!n) return;
  const cur = MODELOS[m.modelo], part = cur ? Math.round(cur.price * VENDE_MOVIL) : 0;
  const o = MODELO_ORDER.filter(k => k !== m.modelo).map(k => { const M = MODELOS[k], price = Math.max(0, M.price - part); return opt(`${M.name}: ${price} €${part ? ` (con el tuyo)` : ""}`, "movilComprar", { npc, k }); });
  o.push(opt("Atrás", "movilLocutorio", { npc }));
  openDialog(p, speakerOf(n), (cur ? `Por tu ${cur.name} te da ${part} €. ` : "") + MODELO_ORDER.map(k => `${MODELOS[k].name}: ${MODELOS[k].desc}`).join(" "), o, { npc });
}
function comprar(world, p, { npc, k }) {
  const n = npcById(world, npc), m = movilOf(p), M = MODELOS[k];
  if (!n || !M || k === m.modelo) return;
  const cur = MODELOS[m.modelo], part = cur ? Math.round(cur.price * VENDE_MOVIL) : 0, price = Math.max(0, M.price - part);
  if (p.money < price) return openDialog(p, speakerOf(n), `"Son ${price} €. Te falta pasta, jefe. Hay financiación… a un interés que mejor no te digo."`, [opt("Atrás", "movilLocutorio", { npc })]);
  p.money -= price;
  const first = !m.modelo;
  m.modelo = k; m.bat = 100; m.roto = false; m.mojado = false;
  if (M.rep && !p.movilRep) { p.movilRep = true; p.rep += M.rep; addFloat(world, p, -44, `+${M.rep} reputación (postureo)`, "#c3a9ff"); }
  addFloat(world, p, -28, `📱 ${M.name}`, "#4fe0d0");
  openDialog(p, speakerOf(n), `"${first ? "Ya puedes volver a dar señales de vida." : "Hecho. El viejo me lo quedo yo, que tiene arreglo."} Te lo dejo cargado. Q para sacarlo, ¿eh?"`, [opt("Atrás", "movilLocutorio", { npc })]);
}
function fundas(world, p, { npc, f }) {
  const n = npcById(world, npc), m = movilOf(p);
  if (!n) return;
  if (f) {
    const F = FUNDAS[f];
    if (!F || m.fundas.includes(f)) return;
    if (p.money < F.price) return openDialog(p, speakerOf(n), "\"No te llega.\"", [opt("Atrás", "movilLocutorio", { npc })]);
    p.money -= F.price; m.fundas.push(f); m.funda = f;
  }
  const o = Object.keys(FUNDAS).filter(k => !m.fundas.includes(k)).map(k => opt(`${FUNDAS[k].name} (${FUNDAS[k].price} €)`, "movilFundas", { npc, f: k }));
  o.push(opt("Atrás", "movilLocutorio", { npc }));
  openDialog(p, speakerOf(n), f ? `"Puesta. Ahora ya se te puede caer tranquilamente." (${FUNDAS[f].name})` : "\"Fundas: para que cuando se te caiga, no llores.\"", o, { npc });
}
function arreglo(world, p, { npc, q }) {
  const n = npcById(world, npc), m = movilOf(p);
  if (!n || !m.modelo) return;
  const price = q === "roto" ? PERCANCES.reparar : q === "mojado" ? PERCANCES.secar : BATERIA.cargaLocutorio;
  if (p.money < price) return openDialog(p, speakerOf(n), "\"Sin pasta no hay arreglo, jefe.\"", [opt("Atrás", "movilLocutorio", { npc })]);
  p.money -= price;
  if (q === "roto") m.roto = false;
  if (q === "mojado") m.mojado = false;
  if (q === "carga") m.bat = 100;
  openDialog(p, speakerOf(n), q === "roto" ? "\"Pantalla nueva. Como recién salido de la caja (de una caja de segunda mano).\"" : q === "mojado" ? "\"Secador, alcohol isopropílico y fe. Ya enciende.\"" : "\"Al cien. Y no lo uses para ver vídeos, que se come la batería.\"", [opt("Atrás", "movilLocutorio", { npc })]);
}
function oscuro(world, p, { npc, q }) {
  const n = npcById(world, npc), m = movilOf(p);
  if (!n || npc !== OSCURO) return;
  if (q === "prepago") {
    if (p.money < PREPAGO.price) return openDialog(p, speakerOf(n), "\"Sin dinero no hay tarjeta.\"", [opt("Atrás", "movilLocutorio", { npc })]);
    p.money -= PREPAGO.price; m.prepago = PREPAGO.usos;
    return openDialog(p, speakerOf(n), `"Tarjeta sin nombre. Para ${PREPAGO.usos} tratos y luego al contenedor, ¿eh? Los mensajes de clientes te llegan ahí y no al tuyo."`, [opt("Atrás", "movilLocutorio", { npc })]);
  }
  if (q === "escaner") {
    if (p.rep < ESCANER.rep) return openDialog(p, speakerOf(n), "\"¿Escáner? ¿Qué escáner? Yo no sé de qué me hablas.\" (Te falta reputación para que se fíe.)", [opt("Atrás", "movilLocutorio", { npc })]);
    if (p.money < ESCANER.price) return openDialog(p, speakerOf(n), `"${ESCANER.price} €, y es un precio de amigo. Vuelve cuando los tengas."`, [opt("Atrás", "movilLocutorio", { npc })]);
    p.money -= ESCANER.price; m.escaner = true;
    return openDialog(p, speakerOf(n), "\"Una app que no está en ninguna tienda. Oyes la radio de la Local y ves por dónde van. Si te pillan con esto, tú no me conoces.\"", [opt("Atrás", "movilLocutorio", { npc })]);
  }
  const o = [opt(`Tarjeta de prepago para los tratos (${PREPAGO.price} €)`, "movilOscuro", { npc, q: "prepago" })];
  if (!m.escaner) o.push(opt(`Escáner de la Local (${ESCANER.price} €)`, "movilOscuro", { npc, q: "escaner" }));
  o.push(opt("Atrás", "movilLocutorio", { npc }));
  openDialog(p, speakerOf(n), "Baja la persiana a medias. \"Prepago sin nombre, para que tus clientes no te escriban al tuyo. Y una cosita que escucha a la Local… pero esa es cara, e ilegal.\"", o, { npc });
}

/* ---------- Avance en el tiempo (lo llama update.js) ---------- */
export function tickMovil(world, dt) {
  for (const p of Object.values(world.players)) {
    if (p.status !== "playing" && p.status !== undefined) continue;
    const m = movilOf(p);
    if (!m.modelo) continue;
    if (m.mojado) { if ((m.secoAt || 0) <= world.time) { m.mojado = false; addFloat(world, p, -40, "El arroz ha obrado el milagro: ¡el móvil enciende!", "#7fe08a"); } continue; }
    const M = MODELOS[m.modelo];
    // Batería: se gasta sola (y más con el GPS) y se carga enchufado en casa, en un bar o en un locutorio
    const bat0 = m.bat;
    const cargando = enchufe(p);
    p.movilAcc = (p.movilAcc || 0) + (cargando ? cargando * dt : -((100 / M.bat) * dt + (p.gps ? BATERIA.gpsGasto * dt : 0)));
    if (Math.abs(p.movilAcc) >= 1) { const k = Math.trunc(p.movilAcc); p.movilAcc -= k; m.bat = Math.max(0, Math.min(100, Math.round(m.bat + k))); }
    if (bat0 > BATERIA.aviso && m.bat <= BATERIA.aviso) { addFloat(world, p, -40, "🔋 Batería baja", "#ffb347"); world.events.push({ type: "sound", name: "vibra", id: p.id, x: p.x, y: p.y, area: p.area || STREET }); }
    if (bat0 > 0 && m.bat <= 0) addFloat(world, p, -40, "📱 Se ha apagado el móvil", "#ff6b6b");
    // GPS: al llegar, se quita solo
    if (p.gps) { const t = gpsTarget(world, p); if (!t) p.gps = null; else if (areaOfEntity(t) === areaOfEntity(p) && dist(t, p) < 2 * T) { addFloat(world, p, -30, "GPS: has llegado", "#7fe08a"); p.gps = null; } }
    // Muy borracho en un bar: al cubata
    if (M.rompe && isInside(p) && p.efx && p.efx.alc >= 70 && random(world) < PERCANCES.cubata * dt) {
      m.mojado = true; m.secoAt = world.time + PERCANCES.mojado;
      addFloat(world, p, -46, "¡Plof! El móvil, dentro del cubata", "#ff6b6b");
      p.notices.push({ speaker: NARRATOR, text: "Gesticulas para contar no sé qué historia y el móvil acaba dentro del cubata. Lo sacas chorreando. A casa, a meterlo en arroz (o al locutorio, que te lo secan)." });
      continue;
    }
    // Mensajes que llegan con retraso (matches de Lligar...)
    if (m.cola && m.cola.length) {
      const ready = m.cola.filter(x => x.at <= world.time);
      if (ready.length) { m.cola = m.cola.filter(x => x.at > world.time); for (const x of ready) movilMsg(world, p, { de: x.de, nombre: x.nombre, color: "#ff6b9a", text: x.text, grupo: x.de }); }
    }
    // El Rastro: alguien compra lo que tienes anunciado
    for (const a of [...m.anuncios]) {
      if (random(world) >= RASTRO.venta(a.ratio || a.price / Math.max(1, precioBase(world, a.item))) * dt) continue;
      m.anuncios = m.anuncios.filter(x => x !== a);
      p.banco = banco(p) + a.price;
      mov(p, `+${a.price} € Rastro`);
      movilMsg(world, p, { de: "rastro", nombre: "Rastro", color: "#9fd65a", text: `¡Vendido! ${ITEMS[a.item].name} por ${a.price} €. Ya lo tienes en el banco.` });
      if (random(world) < RASTRO.timo) (m.cola ||= []).push({ at: world.time + 6, de: "rastro-timo", nombre: "Comprador interesado", text: pick(world, TIMOS) });
    }
    // Mensajes de ambiente: amigos, la banda, la Reme, la compañía...
    if (m.ambAt == null) m.ambAt = world.time + rand(world, ...MSG_CADA);
    if (m.ambAt <= world.time) { m.ambAt = world.time + rand(world, ...MSG_CADA); ambiente(world, p); }
  }
}
function enchufe(p) {
  if (!isInside(p)) return 0;
  const H = homeOfArea(p.area);
  if (H && (ownsHome(p, H.id) || p.rentHome === H.id)) return BATERIA.cargaCasa;
  const bid = bidOf(p.area);
  if (isVenueBid(bid)) return BATERIA.cargaBar;
  return 0;
}
function ambiente(world, p) {
  const opts = [];
  const amigos = Object.keys(p.known || {}).filter(id => loyalty(p, id) >= AMIGO_LEALTAD && npcById(world, id));
  if (amigos.length) opts.push(() => { const n = npcById(world, pick(world, amigos)); movilMsg(world, p, { de: n.id, nombre: n.name, color: n.color, text: pick(world, AMIGO_LINES) }); });
  if (p.gang && GANGS[p.gang]) opts.push(() => { const G = GANGS[p.gang]; movilMsg(world, p, { de: "banda", nombre: G.leader.name, color: G.leader.color, text: pick(world, BANDA_LINES) }); });
  opts.push(() => movilMsg(world, p, { de: "reme", nombre: "Iaia Reme", color: "#e0a0c0", text: pick(world, REME_LINES) }));
  opts.push(() => movilMsg(world, p, { de: "compania", nombre: "Tu compañía", color: "#9aa0a8", text: pick(world, SPAM_LINES) }));
  pick(world, opts)();
}

/* ---------- Opciones de los diálogos ---------- */
export const MOVIL_OPTIONS = {
  movilHome: (w, p) => { if (usable(p)) home(w, p); },
  movilMsgs: (w, p, a) => usable(p) && msgsApp(w, p, a),
  movilConv: (w, p, a) => usable(p) && typeof a.k === "string" && conv(w, p, a),
  movilWrite: (w, p, a) => recibe(p) && typeof a.to === "string" && write(w, p, a),
  movilBorrarSucios: (w, p) => usable(p) && borrarSucios(w, p),
  movilBorrarConv: (w, p, a) => usable(p) && borrarConv(w, p, a),
  movilBloq: (w, p, a) => usable(p) && typeof a.k === "string" && bloq(w, p, a),
  movilContactos: (w, p, a) => usable(p) && contactos(w, p, a),
  movilContacto: (w, p, a) => usable(p) && contacto(w, p, a),
  movilCall: (w, p, a) => recibe(p) && call(w, p, a),
  movilPedir: (w, p, a) => recibe(p) && pedir(w, p, a),
  movilGenero: (w, p, a) => recibe(p) && genero(w, p, a),
  movilCharla: (w, p, a) => recibe(p) && charla(w, p, a),
  movilAbogada: (w, p, a) => recibe(p) && abogada(w, p, a),
  movilGrupoNew: (w, p, a) => recibe(p) && grupoNew(w, p, a),
  movilGrupoAdd: (w, p, a) => recibe(p) && grupoAdd(w, p, a),
  movilBanco: (w, p) => recibe(p) && tieneApps(p) && bancoApp(w, p),
  movilIngresar: (w, p, a) => recibe(p) && tieneApps(p) && ingresar(w, p, a),
  movilSacar: (w, p, a) => recibe(p) && tieneApps(p) && sacar(w, p, a),
  movilTransfer: (w, p, a) => recibe(p) && tieneApps(p) && transfer(w, p, a),
  movilMovs: (w, p) => usable(p) && movs(w, p),
  movilCamara: (w, p) => usable(p) && tieneApps(p) && camara(w, p),
  movilFoto: (w, p, a) => usable(p) && tieneApps(p) && foto(w, p, a),
  movilGaleria: (w, p) => usable(p) && tieneApps(p) && galeria(w, p),
  movilVenderFoto: (w, p, a) => recibe(p) && tieneApps(p) && venderFoto(w, p, a),
  movilBorrarFotos: (w, p) => { if (usable(p)) { movilOf(p).fotos = []; galeria(w, p); } },
  movilNoticias: (w, p, a) => recibe(p) && tieneApps(p) && noticias(w, p, a),
  movilRastro: (w, p) => recibe(p) && tieneApps(p) && rastro(w, p),
  movilAnunciar: (w, p, a) => recibe(p) && tieneApps(p) && anunciar(w, p, a),
  movilQuitarAnuncio: (w, p, a) => usable(p) && quitarAnuncio(w, p, a),
  movilRastroOtros: (w, p, a) => recibe(p) && tieneApps(p) && rastroOtros(w, p, a),
  movilLligar: (w, p, a) => recibe(p) && tieneApps(p) && lligar(w, p, a),
  movilMatches: (w, p) => usable(p) && matches(w, p),
  movilQuedar: (w, p, a) => recibe(p) && quedar(w, p, a),
  movilCalendario: (w, p) => usable(p) && calendario(w, p),
  movilAjustes: (w, p) => usable(p) && ajustes(w, p),
  movilAjuste: (w, p, a) => usable(p) && ajuste(w, p, a),
  movilGps: (w, p) => recibe(p) && tieneApps(p) && gpsApp(w, p),
  movilGpsSet: (w, p, a) => usable(p) && tieneApps(p) && gpsSet(w, p, a),
  movilEscaner: (w, p) => recibe(p) && escaner(w, p),
  // locutorio
  movilLocutorio: (w, p, { npc }) => { const n = npcById(w, npc); if (n && isLocutorio(n)) talkLocutorio(w, p, n); },
  movilTienda: (w, p, a) => tienda(w, p, a),
  movilComprar: (w, p, a) => comprar(w, p, a),
  movilFundas: (w, p, a) => fundas(w, p, a),
  movilArreglo: (w, p, a) => arreglo(w, p, a),
  movilOscuro: (w, p, a) => oscuro(w, p, a),
  movilTrato: (w, p, { npc }) => { const n = npcById(w, npc); if (n && isTrader(n.id)) talkTrader(w, p, n); },
};
