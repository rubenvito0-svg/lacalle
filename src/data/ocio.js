/* =====================================================================
   OCIO NOCTURNO — bares, pubs, coctelerías y discotecas (solo datos).

   - Locales: algunos bares (y una nave del Port) del mapa se convierten en
     pub, coctelería o discoteca, cada uno con su nombre, su rótulo, su
     horario, su interior y su música (src/audio/locales.js). Se eligen
     siempre igual a partir del mapa, sin azar: assignVenues() lo hace en
     data/map.js justo después de generar el barrio.
   - Carta: lo que se puede pedir en la barra y llevarse en la bolsa
     (CONSUMIBLES, CARTA). Lógica en sim/ocio.js y sim/consumo.js.
   - Efectos de lo que te tomas (alcohol, café, sustancias de la mochila):
     EFECTOS y ALCOHOL. Todo con su lado malo: el juego no premia pasarse.
   ===================================================================== */
import { ROLES } from "./names.js";
import { STREET_DEMAND } from "./economy.js";

/* ---------- Locales ---------- */
// type: tipo de interior; music: estilo de la música (audio/locales.js); open: [abre, cierra] en horas
export const VENUE_TYPES = {
  pub:        { label: "Pub",         open: [19, 3.5],  entry: 0,  price: 1.2, vis: "baja" },
  cocteleria: { label: "Coctelería",  open: [18, 3],    entry: 0,  price: 1.5, vis: "media" },
  disco:      { label: "Discoteca",   open: [23.5, 6.5], entry: 12, price: 1.6, vis: "baja" },
};

// Qué edificio pasa a ser qué (el más alejado del centro de su barrio que encaje:
// así no pisa los bares que usan los contactos y curros, que van por el centro).
const PLAN = [
  { district: "vella",    from: ["bar"],     type: "pub",        name: "Pub La Gramola",   music: "rock",    sign: "#7a1a2a", neon: "#ff5a3a" },
  { district: "eixample", from: ["bar"],     type: "cocteleria", name: "Cocteleria Blau",  music: "lounge",  sign: "#1a3a6a", neon: "#4fc3ff" },
  { district: "sequia",   from: ["bar"],     type: "pub",        name: "Pub El Rogle",     music: "rumba",   sign: "#2f5a2a", neon: "#ffd34d" },
  { district: "vicent",   from: ["bar"],     type: "disco",      name: "Sala Sabrosura",   music: "latino",  sign: "#a0206a", neon: "#ff4fa0" },
  { district: "teatre",   from: ["bar"],     type: "disco",      name: "Sala Neó",         music: "techno",  sign: "#3a1a7a", neon: "#b06bff" },
  { district: "teatre",   from: ["bar"],     type: "pub",        name: "Pub El Camerino",  music: "rock",    sign: "#5a1a1a", neon: "#ff7a2a" },
  { district: "port",     from: ["almacen"], type: "disco",      name: "La Nau",           music: "bakalao", sign: "#161616", neon: "#2ee6d0" },
];

// Marca los locales en la lista de edificios (la cambia en sitio). Devuelve los elegidos.
export function assignVenues(buildings, districts) {
  const out = [];
  for (const P of PLAN) {
    const D = districts.find(d => d.id === P.district);
    if (!D) continue;
    const cx = D.x + D.w / 2, cy = D.y + D.h / 2;
    const list = buildings.map((b, i) => ({ b, i }))
      .filter(({ b }) => b.district === P.district && P.from.includes(b.kind) && !b.core && !b.venue && b.w * b.h >= 9)
      .sort((a, z) => ((z.b.x - cx) ** 2 + (z.b.y - cy) ** 2) - ((a.b.x - cx) ** 2 + (a.b.y - cy) ** 2) || a.i - z.i);
    const hit = list[0];
    if (!hit) continue;
    const b = hit.b;
    b.venue = { type: P.type, music: P.music, neon: P.neon, was: b.kind };
    b.kind = P.type;
    b.name = P.name;
    b.sign = P.sign;
    b.bar = false;
    out.push(hit.i);
  }
  return out;
}

// Horario: ¿está abierto a la hora h (0-24)? Los bares de siempre no cierran nunca en el juego.
export function venueOpen(kind, h) {
  const V = VENUE_TYPES[kind];
  if (!V) return true;
  const [a, c] = V.open;
  return a < c ? h >= a && h < c : h >= a || h < c;
}
export const hourLabel = h => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/* ---------- Interiores ---------- */
// Tamaño, suelo, pared y visibilidad (como SIZES en data/interiors.js)
export const OCIO_SIZES = {
  pub:        [12, 9,  "madera",   "#3a2a22", "baja"],
  cocteleria: [11, 9,  "marmol",   "#1f2e3a", "media"],
  disco:      [15, 12, "discoteca", "#1a1424", "baja"],
};
export const OCIO_FLOORS = {
  discoteca: { base: "#1c1824", alt: "#262033", check: true },
};
export const OCIO_LIGHT = { pub: "#ffb070", cocteleria: "#ffc890", disco: "#c070ff" };

// Muebles nuevos (mismo formato que ITEM_LOOK de data/interiors.js)
export const OCIO_LOOKS = {
  pool:     { h: 0.85, color: "#4a2e1a", top: "#1f7a3a" },                                   // billar
  darts:    { h: 0.6,  color: "#1a1a1a", top: "#2a2a2a", front: "#d43a3a", wall: 1.4 },       // diana
  jukebox:  { h: 1.5,  color: "#8a3a2a", top: "#d4a52a", front: "#ff9f2a", glow: true },       // gramola
  djbooth:  { h: 1.15, color: "#1a1a22", top: "#2a2a36", front: "#2ee6d0", glow: true },       // cabina del DJ
  speaker:  { h: 1.8,  color: "#141414", top: "#222222", front: "#3a3a3a" },                   // altavoz
  pista:    { h: 0.02, color: "#2a1a3a", top: "#ff4fa0", shape: "flat", solid: false, glow: true },   // pista de baile
  neon:     { h: 0.5,  color: "#111111", top: "#111111", front: "#ff4fa0", glow: true, wall: 1.7 },
  grifo:    { h: 0.4,  color: "#c9c9c9", top: "#e0e0e0", solid: false, size: 0.3, onTop: 1.0 },   // grifo de cerveza
  piano:    { h: 1.0,  color: "#111111", top: "#1a1a1a" },
  lowtable: { h: 0.45, color: "#3a2a22", top: "#c9a46a", shape: "cyl" },
  backbar:  { h: 1.9,  color: "#2a1a12", top: "#3a2a1a", goods: true, front: "#ffb070", glow: true },  // botellero iluminado
  barrel:   { h: 0.9,  color: "#6b4a2e", top: "#8a6a4a", shape: "cyl" },                       // barril de mesa alta
};

// Gente nueva de los locales (se suma a ROLES de data/names.js)
export const OCIO_ROLES = {
  pubero:  { names: ["Parroquiano", "Rockero", "Grupo de amigos", "Habitual de la barra"], colors: ["#2a2a2a", "#5a2a2a", "#3a4a5a", "#6a5a3a"],
             lines: ["Esta canción la ponía mi hermano en el coche. Qué tiempos.", "La última y me voy. Llevo diciendo eso desde las diez.",
                     "Aquí el billar está torcido, pero el mío más.", "Si pones Extremoduro en la gramola, te invito. Bueno, no.",
                     "Mañana curro. Ya lo sé. No me lo recuerdes."] },
  bailon:  { names: ["Bailando", "Fiestera", "Fiestero", "En la pista"], colors: ["#ff4fa0", "#2ee6d0", "#ffd34d", "#b06bff", "#f2f2f2"],
             lines: ["¡¿QUÉ?! ¡NO TE OIGO!", "¡Esta es mi canción! Bueno, todas lo son.", "Llevo tres horas bailando y no me pienso parar.",
                     "¿Tú también has perdido a tus amigos? Ya aparecerán a las siete.", "El DJ es mi primo. O eso me ha dicho él."] },
  portero: { names: ["Portero", "Seguridad"], colors: ["#111111"],
             lines: ["Hoy no.", "Con esas pintas, ni de broma.", "Lista cerrada. Bueno, para ti, cerradísima."] },
  dj:      { names: ["DJ"], colors: ["#2ee6d0", "#1a1a1a"],
             lines: ["Peticiones no, que esto es arte.", "Ahora viene el subidón. Agárrate.", "Sí, sí, ya pongo la del verano. Luego."] },
  coctelero: { names: ["Coctelero", "Coctelera"], colors: ["#1a1a1a", "#f0f0f0"],
             lines: ["¿Algo con ginebra? Aquí la ginebra la tratamos con respeto.", "Agitado, no removido. Eso es de las pelis, pero queda bien."] },
};

// Qué compra la gente de los locales si les ofreces género (se suma a STREET_DEMAND de data/economy.js)
export const OCIO_DEMAND = {
  pubero:    { wants: { maria: 1.05, hachis: 1.05, tabaco: 0.95, coca: 1.0 },  accept: 0.5,  snitch: 0.05 },
  bailon:    { wants: { pastillas: 1.3, coca: 1.15, maria: 0.9, tabaco: 0.9 }, accept: 0.6,  snitch: 0.03 },
  dj:        { wants: { coca: 1.2, pastillas: 1.1 },                           accept: 0.45, snitch: 0.02 },
  coctelero: { wants: { coca: 1.1, perfume: 0.85, tabaco: 0.85 },              accept: 0.35, snitch: 0.10 },
};

/* ---------- Plantillas de los interiores ----------
   Mismas reglas que TEMPLATES de data/interiors.js (R.put, R.person, R.keeper, R.back, R.r).
   Los "spots" (billar, diana, gramola, pista) se crean en sim/ocio.js a partir de los muebles. */
export const OCIO_TEMPLATES = {
  pub(R, w, h) {
    R.put("bottles", 1, 0.6, 5, 0.4);
    R.put("counter", 1, 2, 5, 1);
    R.put("grifo", 2.2, 2.3, 0.3, 0.3); R.put("grifo", 2.8, 2.3, 0.3, 0.3); R.put("grifo", 3.4, 2.3, 0.3, 0.3);
    R.keeper(3.5, 1.5);
    for (const x of [1.3, 2.5, 3.7, 4.9]) R.put("stool", x, 3.1, 0.4, 0.4);
    R.put("neon", 7, 0.6, 3, 0.4);
    R.put("darts", 6, 0.6, 1, 0.4);
    R.put("jukebox", w - 2, 1);
    R.put("pool", 7, 3, 3, 2);
    R.put("barrel", w - 2, h - 3);
    R.put("stool", w - 2.9, h - 2.6, 0.4, 0.4);
    R.put("table", 2, 5); R.put("chair", 1.55, 5.3, 0.4, 0.4); R.put("chair", 3.05, 5.3, 0.4, 0.4);
    R.put("sofa", 1, h - 2, 3, 1);
    R.put("lowtable", 1.6, h - 3, 1, 1);
    // parroquianos: en la barra, jugando al billar y en la mesa
    if (R.r(1) < 0.8) R.person("pubero", 1.5, 3.4, { exact: true, sit: true, face: [0, -1] });
    if (R.r(2) < 0.6) R.person("pubero", 3.9, 3.4, { exact: true, sit: true, face: [0, -1] });
    if (R.r(3) < 0.85) R.person("pubero", 8.5, 5.6, { exact: true, face: [0, -1] });
    if (R.r(4) < 0.5) R.person("pubero", 10.6, 4.0, { exact: true, face: [-1, 0] });
    if (R.r(5) < 0.6) R.person("pubero", 1.75, 5.6, { exact: true, sit: true, face: [1, 0] });
    if (R.r(6) < 0.5) R.person("pubero", 2.3, h - 1.6, { exact: true, sit: true, face: [0, -1] });
    R.back(w - 2, h - 2);
  },

  cocteleria(R, w, h) {
    R.put("backbar", 1, 0.6, 6, 0.4);
    R.put("counter", 1, 2, 6, 1);
    R.keeper(3.5, 1.5);
    for (const x of [1.4, 2.6, 3.8, 5.0, 6.2]) R.put("stool", x, 3.1, 0.4, 0.4);
    R.put("neon", 7, 0.6, 3, 0.4);
    R.put("plant", w - 2, 1);
    R.put("piano", w - 3, 3, 2, 1);
    R.put("sofa", w - 4, h - 2, 3, 1);
    R.put("lowtable", w - 3.2, h - 3, 1, 1);
    R.put("table", 2, 5); R.put("chair", 1.55, 5.3, 0.4, 0.4); R.put("chair", 3.05, 5.3, 0.4, 0.4);
    R.put("plant", 1, h - 2);
    if (R.r(1) < 0.7) R.person("cliente", 2.0, 3.4, { exact: true, sit: true, face: [0, -1] });
    if (R.r(2) < 0.6) R.person("cliente", 5.2, 3.4, { exact: true, sit: true, face: [0, -1] });
    if (R.r(3) < 0.6) R.person("cliente", 1.75, 5.6, { exact: true, sit: true, face: [1, 0] });
    if (R.r(4) < 0.6) R.person("cliente", w - 3, h - 1.6, { exact: true, sit: true, face: [0, -1] });
    R.back(w - 2, 5);
  },

  disco(R, w, h) {
    // cabina del DJ al norte, entre dos torres de altavoces y neones
    R.put("djbooth", 6, 2, 3, 1);
    R.person("dj", 7.5, 1.6, { exact: true, face: [0, 1] });
    R.put("speaker", 4, 1, 1, 2); R.put("speaker", 10, 1, 1, 2);
    R.put("neon", 1, 0.6, 3, 0.4); R.put("neon", 11, 0.6, 3, 0.4);
    // pista
    R.put("pista", 4, 4, 7, 4);
    // barra al este
    R.put("counter", 12, 3, 1, 5);
    R.put("fridge", 13, 3); R.put("fridge", 13, 7);
    R.keeper(13.5, 5.5);
    // reservado al oeste
    R.put("sofa", 1, 3, 2, 1); R.put("lowtable", 1.2, 4.2, 1, 1); R.put("sofa", 1, 6, 2, 1);
    // gente bailando y en la barra
    const spots = [[5, 4.6], [6.6, 5.2], [8.2, 4.5], [9.6, 5.4], [5.4, 6.7], [7.4, 7.2], [9.0, 6.8], [6.2, 4.3]];
    spots.forEach(([x, y], k) => { if (R.r(10 + k) < 0.75) R.person("bailon", x, y, { exact: true, face: [0, -1] }); });
    if (R.r(30) < 0.8) R.person("bailon", 11.5, 4.4, { exact: true, face: [1, 0] });
    if (R.r(31) < 0.6) R.person("pubero", 11.5, 6.4, { exact: true, face: [1, 0] });
    if (R.r(32) < 0.6) R.person("bailon", 1.8, 3.3, { exact: true, sit: true, face: [0, 1] });
    R.back(1, h - 3);
  },
};

/* ---------- Carta ----------
   alc: alcohol que sube (negativo: lo baja); hp: golpes que cura; fx: efecto (EFECTOS) y segundos.
   size: sitio en la bolsa (la de las cosas de comer y beber, aparte de la mochila). */
export const CONSUMIBLES = {
  cana:     { name: "Caña",              llevar: "Lata de cerveza",   price: 2,   alc: 9,   size: 1, tipo: "bebida" },
  vino:     { name: "Vino de la casa",   llevar: "Botellín de vino",  price: 2,   alc: 10,  size: 1, tipo: "bebida" },
  chupito:  { name: "Chupito",           llevar: null,                price: 3,   alc: 13,  size: 1, tipo: "bebida" },
  cubata:   { name: "Cubata",            llevar: null,                price: 7,   alc: 20,  size: 1, tipo: "bebida" },
  coctel:   { name: "Cóctel de la casa", llevar: null,                price: 9,   alc: 16,  size: 1, tipo: "bebida" },
  agua:     { name: "Agua",              llevar: "Botella de agua",   price: 1.5, alc: -9,  size: 1, tipo: "bebida" },
  refresco: { name: "Refresco",          llevar: "Lata de refresco",  price: 2,   alc: -4,  size: 1, tipo: "bebida" },
  cafe:     { name: "Café con leche",    llevar: null,                price: 1.5, alc: -5,  size: 1, tipo: "bebida", fx: ["cafe", 45] },
  energetica:{ name: "Bebida energética", llevar: "Lata energética",  price: 3,   alc: -2,  size: 1, tipo: "bebida", fx: ["cafe", 60] },
  horchata: { name: "Horchata con fartons", llevar: "Horchata",       price: 3,   alc: -6,  hp: 15, size: 1, tipo: "comida" },
  tapa:     { name: "Tapa de bravas",    llevar: null,                price: 3,   alc: -8,  hp: 15, size: 1, tipo: "comida" },
  bocata:   { name: "Bocata de calamares", llevar: "Bocata",          price: 5,   alc: -15, hp: 35, size: 1, tipo: "comida" },
  esmorzar: { name: "Esmorzaret (bocata, cacaus i café)", llevar: null, price: 7, alc: -18, hp: 45, size: 1, tipo: "comida", fx: ["cafe", 30] },
  durum:    { name: "Dürüm mixto",       llevar: "Dürüm",             price: 5,   alc: -18, hp: 35, size: 1, tipo: "comida" },
  cigarro:  { name: "Cigarro",           llevar: "Cigarro",           price: 0,   alc: 0,   size: 0, tipo: "tabaco" },
};
export const BOLSA_CAP = 8;          // cosas de comer y beber que caben en la bolsa
export const CIGS_PER_CARTON = 10;   // al abrir un cartón de tabaco de la mochila

// Qué se pide en cada sitio (por tipo de local y, en los bares, por el nombre del rótulo)
export const CARTA = {
  bar:        ["cafe", "cana", "vino", "tapa", "bocata", "agua"],
  pub:        ["cana", "cubata", "chupito", "refresco", "agua"],
  cocteleria: ["coctel", "cubata", "chupito", "agua", "refresco"],
  disco:      ["cubata", "chupito", "cana", "energetica", "agua"],
};
export const CARTA_BY_NAME = {
  "Kebab": ["durum", "refresco", "cana", "agua"],
  "Orxateria": ["horchata", "cafe", "refresco", "agua"],
  "Cafeteria Sol": ["cafe", "esmorzar", "bocata", "cana", "agua"],
  "Bodega": ["vino", "cana", "tapa", "chupito", "agua"],
  "Tasca": ["vino", "tapa", "bocata", "cana", "agua"],
  "Bar El Port": ["esmorzar", "cafe", "cana", "bocata", "agua"],
};
// Lo que dice quien atiende al servirte (por tipo de local)
export const SERVE_LINES = {
  bar:        ["Marchando.", "Aquí tienes, rey.", "Oído cocina.", "Eso está hecho. ¿Algo más?"],
  pub:        ["Toma. Y no la tires, que se pega el suelo.", "Aquí tienes. La música está alta, ¡es lo que hay!", "Marchando. ¿Pongo otra ya o esperas?"],
  cocteleria: ["Con su rodajita y todo. Disfrútalo despacio.", "Receta de la casa. No preguntes qué lleva.", "Aquí tienes. Cuidado, que entra solo."],
  disco:      ["¡¿QUÉ?! Ah, vale. ¡TOMA!", "Aquí tienes. ¡Y aparta, que hay cola!", "¡Marchando! ¡Que no se te caiga en la pista!"],
};

/* ---------- Efectos ----------
   speed: multiplica la velocidad; heat: multiplica cómo se enfría el calor;
   then: efecto que viene después (el bajón) y cuánto dura. */
export const EFECTOS = {
  cafe:      { label: "Espabilado", icon: "☕", color: "#c9a06a", speed: 1.1 },
  maria:     { label: "Fumado",     icon: "🌿", color: "#8fcf6a", speed: 0.9, heat: 1.6, sees: 1.15 },
  coca:      { label: "Acelerado",  icon: "⚡", color: "#f2f2f2", speed: 1.18, then: ["bajon", 50] },
  pastillas: { label: "Subidón",    icon: "✨", color: "#e39ad6", speed: 1.08, dance: 2, then: ["bajon", 60] },
  bajon:     { label: "Bajón",      icon: "🌧", color: "#8a9ab0", speed: 0.85 },
  lleno:     { label: "Lleno",      icon: "🍽", color: "#e0a85a" },
  perfume:   { label: "Perfumado",  icon: "🌸", color: "#d6a8ff" },   // ligas más (sim/charla.js)
};
// Otras cosas de la mochila que puedes usar tú en vez de venderlas (tecla C, sim/consumo.js)
export const PERFUME = { secs: 150, flirt: 0.12 };
//   joyas puestas (p.bling): hasta max piezas; cada una, +flirt al ligar y +sell al vender a compradores.
//   Son robadas: si te detienen, también te las requisan.
export const JOYAS = { max: 3, flirt: 0.04, sell: 0.03 };
// Sustancias de la mochila (data/economy.js ITEMS) que se pueden tomar: efecto, segundos y lo que pasa
export const SUSTANCIAS = {
  maria:     { fx: "maria",     secs: 70, verb: "Liarse un porro",          text: "Te lías uno en una esquina. El barrio va más despacio... y tú también." },
  hachis:    { fx: "maria",     secs: 80, verb: "Liarse un porro de hachís", text: "Unas caladas y el mundo se vuelve blandito. Las prisas, para otro." },
  pastillas: { fx: "pastillas", secs: 90, verb: "Tomarse una pastilla",      text: "Te la tomas. Al rato, la música te parece lo mejor que ha pasado nunca. Luego vendrá la factura." },
  coca:      { fx: "coca",      secs: 60, verb: "Meterse una raya",          text: "Te metes una raya en el baño. Te ves capaz de todo; tu corazón no opina lo mismo." },
};
// Alcohol (0-120): tramos, y lo que baja por segundo
export const ALCOHOL = {
  decay: 0.32,
  tramos: [
    { min: 25,  label: "Contentillo", icon: "🍺", color: "#ffd34d" },
    { min: 55,  label: "Pedo",        icon: "🥴", color: "#ff9f2a", speed: 0.92, wobble: 0.35 },
    { min: 85,  label: "Ciego",       icon: "😵", color: "#ff6b6b", speed: 0.8,  wobble: 0.75 },
  ],
  limite: 110,     // a partir de aquí, te desmayas
};

// La gente nueva y lo que compra se suman a las listas de siempre
Object.assign(ROLES, OCIO_ROLES);
Object.assign(STREET_DEMAND, OCIO_DEMAND);
