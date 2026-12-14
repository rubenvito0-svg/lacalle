/* =====================================================================
   PROPIEDADES — casas que se pueden comprar (solo datos).
   Seis categorías, del pisucho al gran apartamento. Las casas en venta se
   eligen SIEMPRE IGUAL entre los portales (fincas) del mapa, así que el
   servidor y todos los clientes tienen la misma lista sin guardarla.

   Cada casa tiene:
     - un cartel en la acera, junto al portal ("SE VENDE" / "Tu casa")
     - un interior propio: zona "b<HOME_BID_BASE + n>" (ver interiorgen.js)
     - un escondite propio (access "owner"), más grande y seguro según la categoría
     - una cama para descansar (quita el calor y guarda la partida)
   Quién es dueño de qué vive en world.homes (ver sim/properties.js).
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
  piso: {
    name: "Piso", price: 4000, rep: 5, size: [10, 8], floor: "hidraulic", wall: "#e8dcc0", light: "#ffe6b8",
    cap: 24, risk: 0.3, grow: true, growMult: 1.5, safe: true, repGain: 3, heat: 5,
    stashName: "Caja fuerte", riskLabel: "bajo",
    blurb: "Piso de toda la vida, con suelo hidráulico y una caja fuerte detrás del cuadro.",
  },
  reformado: {
    name: "Piso reformado", price: 9000, rep: 8, size: [11, 9], floor: "madera", wall: "#eeeae2", light: "#fff2dc",
    cap: 32, risk: 0.25, grow: true, growMult: 2, safe: true, repGain: 4, heat: 15,
    stashName: "Caja fuerte empotrada", riskLabel: "bajo",
    blurb: "Reformado, con parqué y cocina de isla. El de la inmobiliaria dice que es \"muy luminoso\".",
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
};
export const TIER_ORDER = ["pisucho", "estudio", "piso", "reformado", "atico", "granapartamento"];

// Precio según el barrio
const DISTRICT_MULT = { sequia: 0.85, teatre: 0.9, vicent: 1.0, vella: 1.1, eixample: 1.25, port: 0.8 };

// Cuántas casas de cada categoría y en qué barrios se buscan (por orden de preferencia)
const PLAN = [
  ["pisucho", 4, ["sequia", "teatre"]],
  ["estudio", 4, ["sequia", "teatre", "vicent"]],
  ["piso", 3, ["vicent", "vella", "teatre"]],
  ["reformado", 3, ["vella", "eixample"]],
  ["atico", 2, ["eixample", "vella"]],
  ["granapartamento", 2, ["eixample", "vella"]],
];

const PLANTA = ["bajo", "1º", "2º", "3º", "4º", "5º", "6º", "7º"];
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

const inCore = b => b.x >= CORE.x && b.x < CORE.x + (CORE.w || 22) && b.y >= CORE.y && b.y < CORE.y + (CORE.h || 18);

function buildListings() {
  const used = new Set();
  const out = [];
  const fincas = BUILDINGS.map((b, bid) => ({ b, bid })).filter(({ b }) => b.kind === "finca" && !inCore(b));
  const fits = (b, bid) => {
    const sign = signSpot(b);
    // que no queden dos casas en venta pegadas
    return sign && !out.some(o => Math.abs(o.sign.x - sign.x) + Math.abs(o.sign.y - sign.y) < 6 * T) ? sign : null;
  };
  for (const [tier, count, districts] of PLAN) {
    // Se reparten por turnos entre los barrios de la lista (uno de cada, y vuelta a empezar)
    const pools = districts.map(dist => fincas
      .filter(({ b }) => b.district === dist)
      // primero los portales que no dan al norte: en 3D la cámara mira desde el sur y así el cartel se ve
      .sort((a, c) => (a.b.door[2] === "N") - (c.b.door[2] === "N") || hash(a.bid, 3131) - hash(c.bid, 3131)));
    let left = count, k = 0, miss = 0;
    while (left > 0 && miss < pools.length) {
      const pool = pools[k++ % pools.length];
      let got = null;
      while (pool.length && !got) {
        const { b, bid } = pool.shift();
        if (used.has(bid)) continue;
        const sign = fits(b, bid);
        if (sign) got = { b, bid, sign };
      }
      if (!got) { miss++; continue; }
      miss = 0;
      const { b, bid, sign } = got;
      used.add(bid);
      const n = out.length;
      const t = TIERS[tier];
      const price = Math.round(t.price * (DISTRICT_MULT[b.district] || 1) * (0.92 + hash(bid, 77) * 0.16) / 50) * 50;
      const floor = tier === "atico" || tier === "granapartamento" ? "ático"
        : tier === "pisucho" ? "bajo" : PLANTA[1 + Math.floor(hash(bid, 5) * Math.min(5, (b.floors || 4) - 1))];
      const label = floor === "ático" || floor === "bajo" ? floor : `${floor} ${LETRA[Math.floor(hash(bid, 6) * 4)]}`;
      out.push({ id: `casa-${n}`, n, tier, bid, district: b.district, price, label, homeBid: HOME_BID_BASE + n, sign });
      left--;
    }
  }
  return out;
}

export const LISTINGS = buildListings();
export const listingById = id => LISTINGS.find(l => l.id === id) || null;
export const listingByHomeBid = bid => LISTINGS[bid - HOME_BID_BASE] || null;
export const isHomeBid = bid => bid >= HOME_BID_BASE && bid < 200000;   // 200000: el calabozo (data/jail.js)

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
export const homeStashDef = id => HOME_STASH_DEFS.find(d => d.id === id) || null;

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
