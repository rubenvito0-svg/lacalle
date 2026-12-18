/* =====================================================================
   PROPIEDADES — viviendas que se compran, se alquilan y se venden (solo datos).
   Cada finca (portal) del mapa tiene VARIAS viviendas: un bajo, unos pisos y,
   si el edificio da para ello, un ático. Se eligen SIEMPRE IGUAL a partir del
   mapa, así que el servidor y todos los clientes tienen la misma lista sin
   guardarla. En el centro está la súper vivienda: "La casa de el boss".

   Cada vivienda tiene:
     - un buzón/cartel en la acera del portal (uno por portal, con la lista
       de sus viviendas y de quién es cada una)
     - un interior propio: zona "b<HOME_BID_BASE + n>" (ver interiorgen.js)
     - un escondite propio (access "owner"): lo usa quien VIVE en ella
     - una cama para descansar (quita el calor y guarda la partida)
   Quién es dueño de qué, quién vive de alquiler y qué está en venta vive en
   world.homes (ver sim/properties.js).
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { BUILDINGS, GRID, WALK, CORE } from "./map.js";

// Los interiores de las casas usan índices de edificio "virtuales" a partir de aquí
export const HOME_BID_BASE = 100000;

// Cada cuánto se cobra el alquiler de los inquilinos (s) y qué parte del precio (por día de juego)
export const RENT_PERIOD = 150;        // un cuarto de día (el día dura 600 s)
export const RENT_YIELD_DAY = 0.03;    // 3 % del precio por día de juego
export const SELL_BACK = 0.8;          // al vender te dan el 80 % de lo que pagaste
export const WAKE_HOUR = 8;            // dormir en local: te despiertas a esta hora

/* ---------- Categorías ----------
   price: precio base (se multiplica por el barrio)
   rep:   reputación mínima para que te la vendan
   size:  [ancho, alto] del interior en casillas (con paredes)
   cap:   espacio del escondite · risk: multiplica la sospecha
   grow:  se puede cultivar · growMult: multiplica la cosecha
   safe:  caja fuerte (en un registro no se llevan el dinero)
   repGain: reputación al comprarla · heat: calor por pagar tanto en billetes */
export const TIERS = {
  habitacion: {
    name: "Habitación", price: 350, rep: 0, size: [5, 5], floor: "terrazo", wall: "#d8ccb4", light: "#ffd9a0",
    cap: 6, risk: 0.55, grow: false, growMult: 1, safe: false, repGain: 1, heat: 0,
    stashName: "Bajo la cama", riskLabel: "medio",
    blurb: "Una habitación en piso compartido. El baño es de todos y el yogur de la nevera, de nadie.",
  },
  pisucho: {
    name: "Pisucho", price: 600, rep: 0, size: [6, 6], floor: "cemento", wall: "#b8ad96", light: "#ffd9a0",
    cap: 10, risk: 0.5, grow: false, growMult: 1, safe: false, repGain: 1, heat: 0,
    stashName: "Debajo del colchón", riskLabel: "medio",
    blurb: "Un bajo interior con olor a humedad. La cisterna gotea, pero es tuyo.",
  },
  estudio: {
    name: "Estudio", price: 1500, rep: 2, size: [8, 7], floor: "terrazo", wall: "#e0d4bc", light: "#ffe6b8",
    cap: 16, risk: 0.4, grow: true, growMult: 1, safe: false, repGain: 2, heat: 0,
    stashName: "Doble fondo del armario", riskLabel: "medio",
    blurb: "Estudio con cocina americana (o sea, la cocina está en el salón).",
  },
  bajopatio: {
    name: "Bajo con patio", price: 2600, rep: 3, size: [10, 9], floor: "hidraulic", wall: "#e4d6b8", light: "#ffe6b8",
    cap: 20, risk: 0.35, grow: true, growMult: 2, safe: false, repGain: 2, heat: 0,
    stashName: "Arqueta del patio", riskLabel: "bajo",
    blurb: "Bajo con patio interior lleno de macetas. La vecina de arriba tiende encima, pero aquí crece de todo.",
  },
  piso: {
    name: "Piso", price: 4000, rep: 5, size: [10, 8], floor: "hidraulic", wall: "#e8dcc0", light: "#ffe6b8",
    cap: 24, risk: 0.3, grow: true, growMult: 1.5, safe: true, repGain: 3, heat: 5,
    stashName: "Caja fuerte", riskLabel: "bajo",
    blurb: "Piso de toda la vida, con suelo hidráulico y una caja fuerte detrás del cuadro.",
  },
  loft: {
    name: "Loft", price: 6500, rep: 6, size: [12, 9], floor: "cemento", wall: "#cfc8bc", light: "#fff0d8",
    cap: 28, risk: 0.3, grow: true, growMult: 1.8, safe: true, repGain: 3, heat: 10,
    stashName: "Falso techo", riskLabel: "bajo",
    blurb: "Antigua nave convertida en loft: ladrillo visto, tuberías a la vista y un alquiler que antes era una fábrica.",
  },
  reformado: {
    name: "Piso reformado", price: 9000, rep: 8, size: [11, 9], floor: "madera", wall: "#eeeae2", light: "#fff2dc",
    cap: 32, risk: 0.25, grow: true, growMult: 2, safe: true, repGain: 4, heat: 15,
    stashName: "Caja fuerte empotrada", riskLabel: "bajo",
    blurb: "Reformado, con parqué y cocina de isla. El de la inmobiliaria dice que es \"muy luminoso\".",
  },
  duplex: {
    name: "Dúplex", price: 14000, rep: 10, size: [14, 10], floor: "madera", wall: "#f0ebe0", light: "#fff2dc",
    cap: 38, risk: 0.2, grow: true, growMult: 2.2, safe: true, repGain: 5, heat: 20,
    stashName: "Hueco de la escalera", riskLabel: "muy bajo",
    blurb: "Dos plantas con escalera de caracol. Arriba duermes, abajo montas fiestas que oye media calle.",
  },
  atico: {
    name: "Ático", price: 20000, rep: 12, size: [13, 10], floor: "marmol", wall: "#f2efe8", light: "#fff4e0",
    cap: 45, risk: 0.15, grow: true, growMult: 2.5, safe: true, repGain: 6, heat: 30,
    stashName: "Cámara acorazada", riskLabel: "muy bajo",
    blurb: "Ático con vistas a los tejados del barri. Desde aquí arriba la Local parece de juguete.",
  },
  granapartamento: {
    name: "Gran apartamento", price: 45000, rep: 15, size: [15, 11], floor: "marmol", wall: "#f4f1ea", light: "#fff6e8",
    cap: 60, risk: 0.1, grow: true, growMult: 3, safe: true, repGain: 10, heat: 45,
    stashName: "Cámara acorazada", riskLabel: "muy bajo",
    blurb: "Dúplex de lujo con jacuzzi y mesa de billar. Aquí ya no eres del barrio: el barrio es tuyo.",
  },
  superatico: {
    name: "Súper ático", price: 1000000, rep: 0, size: [19, 13], floor: "marmol", wall: "#1c1a17", light: "#ffd77a",
    cap: 120, risk: 0.05, grow: true, growMult: 4, safe: true, repGain: 25, heat: 60,
    stashName: "Cámara del boss", riskLabel: "nulo",
    blurb: "La casa de el boss. Súper ático en pleno centro con jacuzzi, billar, barra propia y vistas a todo el barrio. Aquí no se llama al timbre: se pide audiencia.",
  },
};
export const TIER_ORDER = ["habitacion", "pisucho", "estudio", "bajopatio", "piso", "loft", "reformado", "duplex", "atico", "granapartamento", "superatico"];

// La súper vivienda del centro: siempre la misma, con dueño de serie
export const BOSS_ID = "casa-boss";
export const BOSS_NAME = "La casa de el boss";
export const BOSS_OWNER = { key: "ruxen", name: "Ruxen" };      // online: la cuenta "Ruxen" (id "u:ruxen")
export const BOSS_PRICE = 1000000;

// Precio según el barrio
const DISTRICT_MULT = { sequia: 0.85, teatre: 0.9, vicent: 1.0, vella: 1.1, eixample: 1.25, port: 0.8 };
// Nivel del barrio: 0 humilde, 1 normal, 2 pijo
const DISTRICT_CLASS = { sequia: 0, teatre: 0, port: 0, vicent: 1, vella: 2, eixample: 2 };

// Qué puede tocar en cada planta según el nivel del barrio (se elige una, siempre igual)
const SLOT_TIERS = {
  bajo:  [["habitacion", "pisucho", "pisucho", "bajopatio"], ["pisucho", "bajopatio", "estudio"], ["bajopatio", "estudio", "loft"]],
  piso:  [["habitacion", "estudio", "estudio", "piso"], ["estudio", "piso", "piso", "loft", "reformado"], ["piso", "reformado", "reformado", "loft", "duplex"]],
  atico: [["piso", "atico", "duplex"], ["atico", "duplex", "atico"], ["atico", "duplex", "granapartamento", "granapartamento"]],
};

const PLANTA = ["bajo", "1º", "2º", "3º", "4º", "5º", "6º", "7º", "8º"];
const LETRA = ["A", "B", "C", "D"];

// Sitio del cartel: en la acera, una casilla al lado de la puerta del portal
function signSpot(b) {
  const [dx, dy, s] = b.door;
  const front = s === "N" ? [dx, dy - 1] : s === "S" ? [dx, dy + 1] : s === "W" ? [dx - 1, dy] : [dx + 1, dy];
  const along = s === "N" || s === "S" ? [1, 0] : [0, 1];
  const walk = (i, j) => GRID[j] && GRID[j][i] === WALK;
  for (const k of [1, -1, 2, -2]) {
    const i = front[0] + along[0] * k, j = front[1] + along[1] * k;
    if (!walk(i, j)) continue;
    // pegado a la fachada (un poco hacia el edificio)
    const toB = s === "N" ? [0, 1] : s === "S" ? [0, -1] : s === "W" ? [1, 0] : [-1, 0];
    return { x: (i + 0.5 + toB[0] * 0.3) * T, y: (j + 0.5 + toB[1] * 0.3) * T, side: s };   // side: hacia dónde mira la fachada
  }
  return null;
}

const coreCenter = () => [CORE.x + CORE.w / 2, CORE.y + CORE.h / 2];
const inCore = b => b.x >= CORE.x && b.x < CORE.x + CORE.w && b.y >= CORE.y && b.y < CORE.y + CORE.h;

// La finca del centro más cercana al corazón del barrio: ahí está la casa de el boss
function bossBid() {
  const [cx, cy] = coreCenter();
  let best = -1, bd = Infinity;
  BUILDINGS.forEach((b, bid) => {
    if (b.kind !== "finca" || !inCore(b) || !signSpot(b)) return;
    const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy);
    if (d < bd) { bd = d; best = bid; }
  });
  return best;
}

function buildListings() {
  const out = [], portals = [];
  const add = (L) => { L.n = out.length; L.homeBid = HOME_BID_BASE + L.n; out.push(L); return L; };
  const roundPrice = v => Math.round(v / 50) * 50;

  // 1) La casa de el boss, la primera
  const boss = bossBid();
  if (boss >= 0) {
    const b = BUILDINGS[boss], sign = signSpot(b);
    b.floors = Math.max(b.floors || 5, 9);   // el edificio del boss sobresale
    b.boss = true;
    const portal = `portal-${boss}`;
    portals.push({ id: portal, bid: boss, sign, homes: [BOSS_ID], boss: true });
    add({ id: BOSS_ID, tier: "superatico", bid: boss, portal, district: b.district, price: BOSS_PRICE,
      label: "ático", name: BOSS_NAME, boss: true, sign });
  }

  // 2) Todas las demás fincas: un portal con varias viviendas cada una
  BUILDINGS.forEach((b, bid) => {
    if (b.kind !== "finca" || bid === boss) return;
    const sign = signSpot(b);
    if (!sign) return;
    // dos buzones casi encima el uno del otro confunden: el segundo se salta
    if (portals.some(o => Math.abs(o.sign.x - sign.x) + Math.abs(o.sign.y - sign.y) < 1.6 * T)) return;
    const cls = DISTRICT_CLASS[b.district] ?? 1;
    const floors = Math.max(2, b.floors || 4);
    let count = 2 + (floors >= 5 ? 1 : 0) + (hash(bid, 4711) < 0.35 ? 1 : 0);
    count = Math.min(count, floors + 1);
    // plantas: siempre un bajo; si hay 3 o más, la de arriba es el ático; el resto, pisos sin repetir
    const levels = ["bajo"];
    const pisos = [];
    for (let f = 1; f < floors; f++) pisos.push(f);
    pisos.sort((a, c) => hash(bid * 31 + a, 99) - hash(bid * 31 + c, 99));
    const needPisos = count - 1 - (count >= 3 ? 1 : 0);
    for (let k = 0; k < needPisos && k < pisos.length; k++) levels.push(pisos[k]);
    if (count >= 3) levels.push("atico");
    const portal = `portal-${bid}`;
    const ids = [];
    levels.forEach((lv, k) => {
      const slot = lv === "bajo" ? "bajo" : lv === "atico" ? "atico" : "piso";
      const choices = SLOT_TIERS[slot][cls];
      const tier = choices[Math.floor(hash(bid * 7 + k, 2024) * choices.length)];
      const t = TIERS[tier];
      const price = roundPrice(t.price * (DISTRICT_MULT[b.district] || 1) * (0.92 + hash(bid * 5 + k, 77) * 0.16));
      const label = lv === "bajo" ? "bajo" : lv === "atico" ? "ático" : `${PLANTA[lv]} ${LETRA[Math.floor(hash(bid * 3 + k, 6) * 4)]}`;
      const L = add({ id: `viv-${bid}-${k}`, tier, bid, portal, district: b.district, price, label, sign });
      ids.push(L.id);
    });
    portals.push({ id: portal, bid, sign, homes: ids, core: inCore(b) });
  });
  return { out, portals };
}

const BUILT = buildListings();
export const LISTINGS = BUILT.out;
export const PORTALS = BUILT.portals;
const BY_ID = new Map(LISTINGS.map(L => [L.id, L]));
const PORTAL_BY_ID = new Map(PORTALS.map(P => [P.id, P]));
export const listingById = id => BY_ID.get(id) || null;
export const portalById = id => PORTAL_BY_ID.get(id) || null;
export const listingByHomeBid = bid => LISTINGS[bid - HOME_BID_BASE] || null;
export const isHomeBid = bid => bid >= HOME_BID_BASE && bid < 200000;   // 200000: el calabozo (data/jail.js)
// "2º B" / "ático" / "La casa de el boss"
export const homeTitle = L => L.name || `${TIERS[L.tier].name}, ${L.label}`;

// Escondite de cada casa (mismo formato que STASH_DEFS de data/stashes.js)
export const HOME_STASH_DEFS = LISTINGS.map(l => {
  const t = TIERS[l.tier];
  return {
    id: `hogar-${l.n}`, home: l.id, name: t.stashName, color: "#4fc3f7",
    access: { type: "owner", home: l.id }, owner: null,
    cap: t.cap, risk: t.risk, leak: 0, riskLabel: t.riskLabel,
    grow: t.grow, growMult: t.growMult, safe: t.safe,
    lockedText: "Esto no es tuyo. ¿Qué haces en casa ajena?",
  };
});
const STASH_BY_ID = new Map(HOME_STASH_DEFS.map(d => [d.id, d]));
export const homeStashDef = id => STASH_BY_ID.get(id) || null;

/* ---------- Muebles nuevos (se suman a ITEM_LOOK de interiors.js) ---------- */
export const HOME_LOOKS = {
  bed:       { h: 0.55, color: "#5a4a6a", top: "#e8e0f0" },
  mattress:  { h: 0.22, color: "#8a8070", top: "#c9bfa8" },
  wardrobe:  { h: 2.0,  color: "#6b4a2e", top: "#7a5a3e", front: "#8a6a4a" },
  kitchen:   { h: 0.95, color: "#d8d4cc", top: "#9a9a9a", front: "#5a5a5a" },
  bath:      { h: 0.6,  color: "#f4f4f4", top: "#bfe0ea" },
  growtent:  { h: 1.8,  color: "#2a2a2a", top: "#3a3a3a", front: "#c77dff", glow: true },
  jacuzzi:   { h: 0.6,  color: "#e8e8e8", top: "#6fd6e8", glow: true },
  bookshelf: { h: 1.9,  color: "#6b4a2e", top: "#7a5a3e", goods: true },
  billiard:  { h: 0.85, color: "#5a3a22", top: "#2e7d3a" },
  lamp:      { h: 1.5,  color: "#c9b8a0", top: "#ffe9a0", glow: true, shape: "cyl", solid: false, size: 0.3 },
};

/* ---------- Interiores por categoría ----------
   Mismo constructor R que las plantillas de interiors.js. La puerta está en
   el centro de la pared sur. R.back marca el escondite; la cama se busca
   después (mueble "bed" o "mattress") para poner el punto de "Dormir". */
export const HOME_TEMPLATES = {
  habitacion(R, w, h) {         // 5×5: cama, armario y una silla con ropa encima
    R.put("mattress", 1, 1, 2, 1);
    R.put("wardrobe", 3, 1, 1, 1);
    R.put("chair", 1.3, 2.4, 0.4, 0.4);
    R.back(3, 2);
  },
  bajopatio(R, w, h) {          // 10×9: casa a un lado, patio con macetas al otro
    R.put("bed", 1, 1, 2, 2);
    R.put("wardrobe", 3, 1, 1, 1);
    R.put("kitchen", 1, 4, 1, 2);
    R.put("table", 2.5, 5);
    R.put("chair", 3.3, 5.1, 0.4, 0.4);
    R.put("sofa", 1, 7, 2, 1);
    for (const [x, y] of [[6, 1], [8, 1], [6, 3], [8, 3], [8, 5]]) R.put("plant", x, y);
    R.put("growtent", 7, 1, 1, 1); R.put("growtent", 7, 3, 1, 1);
    R.put("rug", 6, 5, 2, 2, { solid: false });
    R.back(8, 6);
  },
  loft(R, w, h) {               // 12×9: todo diáfano
    R.put("bed", 1, 1, 3, 2);
    R.put("lamp", 4.2, 1.2, 0.5, 0.5);
    R.put("kitchen", 7, 1, 3, 1);
    R.put("fridge", 10, 1, 1, 1);
    R.put("counter", 7, 3, 3, 1);
    for (const x of [7.3, 8.3, 9.3]) R.put("stool", x, 4.1, 0.4, 0.4);
    R.put("desk", 1, 4, 2, 1);
    R.put("computer", 1.6, 4.3, 0.4, 0.4);
    R.put("rug", 1, 6, 3, 2);
    R.put("sofa", 1, 7, 3, 1);
    R.put("tv", 2, 0.6, 1, 0.4);
    R.put("growtent", 10, 5, 1, 1);
    R.put("safe", 10, 7, 1, 1);
    R.put("plant", 8, 7); R.put("plant", 4, 4);
    R.back(10, 6);
  },
  duplex(R, w, h) {             // 14×10: escalera, salón grande y dormitorio
    R.put("bed", 1, 1, 3, 2);
    R.put("wardrobe", 4, 1, 2, 1);
    R.put("lamp", 1, 3.2, 0.5, 0.5);
    R.put("stairs", 6, 1, 2, 2);
    R.put("kitchen", 9, 1, 3, 1);
    R.put("fridge", 12, 1, 1, 1);
    R.put("counter", 9, 3, 3, 1);
    for (const x of [9.3, 10.3, 11.3]) R.put("stool", x, 4.1, 0.4, 0.4);
    R.put("bookshelf", 1, 5, 1, 2);
    R.put("rug", 2, 6, 3, 2);
    R.put("sofa", 2, 7, 3, 1);
    R.put("tv", 3, 4.6, 1, 0.4);
    R.put("growtent", 12, 5, 1, 1); R.put("growtent", 11, 5, 1, 1);
    R.put("bath", 12, 7, 1, 1);
    R.put("safe", 12, 8, 1, 1);
    R.put("plant", 9, 8); R.put("plant", 5, 4);
    R.back(11, 7);
  },
  superatico(R, w, h) {         // 19×13: la casa de el boss
    // dormitorio
    R.put("bed", 1, 1, 3, 2);
    R.put("wardrobe", 4, 1, 3, 1);
    R.put("lamp", 1, 3.2, 0.5, 0.5); R.put("lamp", 3.5, 3.2, 0.5, 0.5);
    R.put("rug", 1, 4, 3, 2);
    // zona de agua
    R.put("jacuzzi", 14, 1, 4, 3);
    R.put("bath", 17, 4, 1, 1);
    R.put("plant", 13, 1); R.put("plant", 13, 3);
    // cocina y barra
    R.put("kitchen", 8, 1, 4, 1);
    R.put("fridge", 12, 1, 1, 1);
    R.put("counter", 8, 3, 4, 1);
    for (const x of [8.3, 9.3, 10.3, 11.3]) R.put("stool", x, 4.1, 0.4, 0.4);
    R.put("bottles", 8, 0.6, 2, 0.4);
    // salón
    R.put("billiard", 2, 7, 3, 2);
    R.put("bookshelf", 1, 10, 3, 1);
    R.put("rug", 12, 7, 4, 3);
    R.put("sofa", 12, 10, 4, 1);
    R.put("sofa", 16, 7, 1, 3);
    R.put("tv", 13, 6.6, 2, 0.4);
    R.put("slot", 6, 10, 1, 1);
    R.put("desk", 6, 6, 2, 1);
    R.put("computer", 6.6, 6.3, 0.4, 0.4);
    // invernadero y caja
    R.put("growtent", 1, 5, 1, 1); R.put("growtent", 5, 5, 1, 1); R.put("growtent", 17, 5, 1, 1);
    R.put("safe", 17, 11, 1, 1);
    R.put("plant", 11, 11); R.put("plant", 5, 11); R.put("plant", 17, 1);
    R.back(16, 11);
  },
  pisucho(R, w, h) {            // 6×6
    R.put("mattress", 1, 1, 2, 1);
    R.put("kitchen", 4, 1, 1, 1);
    R.put("boxes", 4, 3, 1, 1);
    R.put("chair", 1.3, 3.3, 0.4, 0.4);
    R.back(1, 4);
  },
  estudio(R, w, h) {            // 8×7
    R.put("bed", 1, 1, 2, 1.6);
    R.put("wardrobe", 3, 1, 1, 1);
    R.put("kitchen", 5, 1, 2, 1);
    R.put("table", 5, 3);
    R.put("chair", 5.3, 4.1, 0.4, 0.4);
    R.put("sofa", 1, 4, 2, 1);
    R.put("tv", 1, 0.6, 1, 0.4);
    R.put("growtent", 6, 4, 1, 1);
    R.back(3, 2);
  },
  piso(R, w, h) {               // 10×8
    R.put("bed", 1, 1, 2, 2);
    R.put("wardrobe", 3, 1, 1, 1);
    R.put("kitchen", 6, 1, 2, 1);
    R.put("fridge", 8, 1, 1, 1);
    R.put("table", 6, 3);
    R.put("chair", 5.45, 3.3, 0.4, 0.4); R.put("chair", 7.05, 3.3, 0.4, 0.4);
    R.put("rug", 1, 4, 3, 2);
    R.put("sofa", 1, 5, 3, 1);
    R.put("tv", 2, 0.6, 1, 0.4);
    R.put("growtent", 3, 4, 1, 1);
    R.put("safe", 8, 5, 1, 1);
    R.put("plant", 8, 6);
    R.back(8, 4);
  },
  reformado(R, w, h) {          // 11×9
    R.put("bed", 1, 1, 2, 2);
    R.put("wardrobe", 3, 1, 2, 1);
    R.put("lamp", 1, 3.2, 0.5, 0.5);
    R.put("kitchen", 7, 1, 2, 1);
    R.put("fridge", 9, 1, 1, 1);
    R.put("counter", 7, 3, 2, 1);
    R.put("stool", 7.3, 4.1, 0.4, 0.4); R.put("stool", 8.3, 4.1, 0.4, 0.4);
    R.put("rug", 1, 5, 3, 2);
    R.put("sofa", 1, 6, 3, 1);
    R.put("tv", 1.5, 0.6, 1, 0.4);
    R.put("growtent", 3, 4, 1, 1);
    R.put("bath", 9, 6, 1, 1);
    R.put("safe", 9, 4, 1, 1);
    R.put("plant", 7, 6);
    R.back(9, 5);
  },
  atico(R, w, h) {              // 13×10
    R.put("bed", 1, 1, 3, 2);
    R.put("wardrobe", 4, 1, 2, 1);
    R.put("lamp", 1, 3.2, 0.5, 0.5);
    R.put("bookshelf", 1, 4, 1, 2);
    R.put("desk", 2, 5, 2, 1);
    R.put("computer", 2.6, 5.3, 0.4, 0.4);
    R.put("kitchen", 8, 1, 3, 1);
    R.put("fridge", 11, 1, 1, 1);
    R.put("table", 9, 3); R.put("table", 10, 3);
    for (const x of [8.45, 11.05]) R.put("chair", x, 3.3, 0.4, 0.4);
    R.put("rug", 8, 5, 3, 2);
    R.put("sofa", 8, 6, 3, 1);
    R.put("tv", 9, 0.6, 1, 0.4);
    R.put("growtent", 4, 7, 1, 1); R.put("growtent", 1, 7, 1, 1);
    R.put("safe", 11, 7, 1, 1);
    R.put("plant", 11, 5); R.put("plant", 7, 7);
    R.back(11, 6);
  },
  granapartamento(R, w, h) {    // 15×11
    R.put("bed", 1, 1, 3, 2);
    R.put("wardrobe", 4, 1, 2, 1);
    R.put("lamp", 1, 3.2, 0.5, 0.5); R.put("lamp", 3.5, 3.2, 0.5, 0.5);
    R.put("jacuzzi", 11, 1, 3, 2);
    R.put("bath", 13, 3, 1, 1);
    R.put("plant", 10, 1);
    R.put("kitchen", 7, 1, 3, 1);
    R.put("counter", 7, 3, 3, 1);
    for (const x of [7.3, 8.3, 9.3]) R.put("stool", x, 4.1, 0.4, 0.4);
    R.put("billiard", 2, 5, 3, 2);
    R.put("bookshelf", 1, 8, 2, 1);
    R.put("rug", 10, 6, 3, 2);
    R.put("sofa", 10, 8, 3, 1);
    R.put("tv", 10.5, 0.6, 1, 0.4);
    R.put("growtent", 12, 5, 1, 1); R.put("growtent", 13, 5, 1, 1);
    R.put("safe", 13, 8, 1, 1);
    R.put("plant", 13, 9); R.put("plant", 1, 9);
    R.back(13, 7);
  },
};
