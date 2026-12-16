/* =====================================================================
   PERSONAJES, TEXTOS Y TRÁFICO — solo datos.
   ===================================================================== */
import { CORE, coreAt, ox, oy, oRect, CAR_SPAWNS, WALKER_ROUTES, BUILDINGS, ZONES, DISTRICTS, GRID, WALK, PLAZA, DIRT, GRASS } from "./map.js";
import { doorFront } from "./interiorgen.js";

// Edificio del núcleo con ese nombre (índice en BUILDINGS)
const coreBuilding = name => BUILDINGS.findIndex(b => b.core && b.name === name);

// NPCs fijos del núcleo (coordenadas relativas a CORE). "place" se usa al describir encargos.
// home: el local donde trabajan. always = siempre dentro; si no, entran y salen a la puerta.
const CORE_NPCS = [
  { id: "lola",   name: "Lola",           place: "el kiosco de la plaza",     tx: 20, ty: 2,  color: "#f0a33a" },
  { id: "ramon",  name: "Don Ramón",      place: "la esquina del cruce",      tx: 16, ty: 11, color: "#7a5cff" },
  { id: "pepe",   name: "Pepe",           place: "Casa Pepe (barra o puerta)", tx: 10, ty: 4,  color: "#3fa7d6", home: { bid: coreBuilding("Bar Casa Pepe") } },
  { id: "carmen", name: "Tía Carmen",     place: "el banco de la plaza",      tx: 24, ty: 5,  color: "#e86f9a" },
  { id: "kiko",   name: "Kiko",           place: "la esquina de la plaza",    tx: 28, ty: 8,  color: "#9bd14a" },
  { id: "marta",  name: "Marta",          place: "el portal de la finca 12",  tx: 2,  ty: 7,  color: "#ff7b5c" },
  { id: "gomez",  name: "Sr. Gómez",      place: "su portal, junto al Compro Oro", tx: 22, ty: 14, color: "#c9c9c9" },
  { id: "nacho",  name: "Nacho",          place: "el Taller Moto",            tx: 4,  ty: 16, color: "#8d6e63" },
  // Calle
  { id: "rata",   name: "El Rata",        place: "el solar",                  tx: 1,  ty: 17, color: "#6c7a3a" },
  { id: "rafa",   name: "Rafa (Compro Oro)", place: "dentro del Compro Oro",  tx: 19, ty: 11, color: "#d9b13a", home: { bid: coreBuilding("Compro Oro"), always: true } },
  { id: "toni",   name: "Toni",           place: "el banco de la plaza",      tx: 20, ty: 6,  color: "#5aa0a0" },
  { id: "sento",  name: "Sento",          place: "el carreró",                tx: 7,  ty: 17, color: "#9a7ab8" },
  // La mentora de las misiones de introducción (data/missions.js), en su silla junto a donde empiezas
  { id: "reme",   name: "Iaia Reme",      place: "su silla de la plaza",      tx: 9,  ty: 7,  color: "#e8b4d8" },
  // Misión secreta (data/secretas.js): no sale en el mapa hasta que hablas con él
  { id: "joseenrique", name: "José Enrique", place: "la plaza, con las palomas", tx: 26, ty: 6, color: "#b8a27a" },
  { id: "amparo", name: "Amparo",         place: "la joyería",                tx: 19, ty: 15, color: "#b04a6a", home: { bid: coreBuilding("Joyería Amparo") } },
].map(d => { const [tx, ty] = coreAt(d.tx, d.ty); return { ...d, tx, ty }; });

/* ---------- Contactos repartidos por el barrio grande (coordenadas absolutas) ---------- */
const coreCenter = [CORE.x + CORE.w / 2, CORE.y + CORE.h / 2];
const nearCore = list => list.reduce((best, x) => !best || x.d < best.d ? x : best, null);
const d2 = (x, y) => (x - coreCenter[0]) ** 2 + (y - coreCenter[1]) ** 2;

// La tienda con ese nombre más cercana al núcleo: [casilla delante de la puerta, índice del edificio]
function nearestShop(shopName) {
  const i = nearCore(BUILDINGS.map((b, i) => ({ b, i })).filter(({ b }) => b.name === shopName && !b.core)
    .map(({ b, i }) => ({ i, d: d2(b.x, b.y) })))?.i;
  if (i == null) return [coreAt(2, -1), -1];
  return [doorFront(BUILDINGS[i]), i];
}
// El carreró generado más cercano al núcleo
function alleySpot() {
  const outsideCore = z => z.x < CORE.x || z.x >= CORE.x + CORE.w || z.y < CORE.y || z.y >= CORE.y + CORE.h;
  const z = nearCore(ZONES.filter(z => z.name.startsWith("Carreró") && z.w === 1 && z.h > 3 && outsideCore(z))
    .map(z => ({ z, d: d2(z.x, z.y + z.h / 2) })))?.z;
  return z ? [z.x, z.y + Math.floor(z.h / 2)] : coreAt(7, 14);
}

const [[mariX, mariY], mariBid] = nearestShop("Bazar"), [[eduX, eduY], eduBid] = nearestShop("Locutorio"), [piliX, piliY] = alleySpot();
const EXTRA_NPCS = [
  { id: "dani",   name: "Dani",     place: "detrás del Mercat",            tx: ox(33),    ty: oy(46),    color: "#5ad48a" },
  { id: "nano",   name: "El Nano",  place: "el Solar de les Fonts",        tx: ox(140),   ty: oy(93),    color: "#4a4a5a" },
  { id: "mari",   name: "Mari (Bazar)", place: "dentro del bazar",         tx: mariX, ty: mariY, color: "#c9764a", home: mariBid >= 0 ? { bid: mariBid, always: true } : undefined },
  { id: "edu",    name: "Edu (Locutorio)", place: "dentro del locutorio",  tx: eduX, ty: eduY, color: "#4a8ac9", home: eduBid >= 0 ? { bid: eduBid, always: true } : undefined },
  { id: "alba",   name: "Alba",     place: "la Plaça Redona",              tx: ox(55),    ty: oy(95),    color: "#e0c04a" },
  { id: "quique", name: "Quique",   place: "la esquina de la Avinguda dels Tarongers", tx: ox(103), ty: oy(90), color: "#d45a5a" },
  { id: "vicent", name: "Vicent",   place: "la Plaça de l'Església",       tx: ox(101),   ty: oy(80),    color: "#8a6a4a" },
  { id: "pili",   name: "Pili",     place: "el carreró",                   tx: piliX, ty: piliY, color: "#a0a05a" },
];

/* ---------- Contactos de cada barrio (uno o varios por zona del mapa) ----------
   Se colocan con ayudas deterministas: la puerta de un local de cierto tipo en
   un barrio, el centro de una plaza o de un carreró... siempre en una casilla
   libre por la que se pueda andar. "scene" ambienta el sitio (ver data/scenes.js). */
const usedBids = new Set([mariBid, eduBid]);
const taken = new Set([...CORE_NPCS, ...EXTRA_NPCS].map(d => `${d.tx},${d.ty}`));
const walkable = (i, j) => GRID[j] && [WALK, PLAZA, DIRT, GRASS].includes(GRID[j][i]);
// La casilla libre más cercana (en espiral) a (i, j)
function freeNear(i, j) {
  for (let r = 0; r < 6; r++)
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const x = i + di, y = j + dj;
      if (walkable(x, y) && !taken.has(`${x},${y}`)) { taken.add(`${x},${y}`); return [x, y]; }
    }
  return [i, j];
}
// El local n-ésimo de esos tipos (o con ese rótulo) en un barrio, del centro del barrio hacia fuera:
// [casilla delante de la puerta, edificio, rótulo]
function shopIn(district, kinds, nth = 0, names = null, shared = false) {
  const D = DISTRICTS.find(d => d.id === district);
  const cx = D.x + D.w / 2, cy = D.y + D.h / 2;
  const list = BUILDINGS.map((b, i) => ({ b, i }))
    .filter(({ b, i }) => b.district === district && kinds.includes(b.kind) && (!names || names.includes(b.name)) && !b.core && (shared || !usedBids.has(i)))
    .sort((a, b) => ((a.b.x - cx) ** 2 + (a.b.y - cy) ** 2) - ((b.b.x - cx) ** 2 + (b.b.y - cy) ** 2) || a.i - b.i);
  const hit = list[Math.min(nth, list.length - 1)];
  if (!hit) return [freeNear(...coreAt(2, -1)), -1];
  if (!shared) usedBids.add(hit.i);
  const [fi, fj] = doorFront(hit.b);
  return [freeNear(fi, fj), hit.i, hit.b.name];
}
// Un punto de una zona con nombre (plaza, jardín, solar), desplazado (fx, fy) en fracción de su tamaño
function zoneSpot(name, fx = 0.5, fy = 0.5) {
  const z = ZONES.find(z => z.name === name);
  if (!z) return freeNear(CORE.x, CORE.y);
  return freeNear(z.x + Math.floor(z.w * fx), z.y + Math.floor(z.h * fy));
}
// El carreró n-ésimo de un rectángulo de barrio
function alleyIn(x0, y0, w, h, nth = 0) {
  const list = ZONES.filter(z => z.name.startsWith("Carreró") && z.x >= x0 && z.x < x0 + w && z.y >= y0 && z.y < y0 + h)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const z = list[Math.min(nth, list.length - 1)];
  return z ? [freeNear(z.x + Math.floor(z.w / 2), z.y + Math.floor(z.h / 2)), z.name] : [freeNear(x0 + 2, y0 + 2), "un carreró"];
}
const at = ([x, y]) => ({ tx: x, ty: y });
const inside = (bid, name) => bid >= 0 ? { home: { bid, always: true }, place: `dentro de ${name}` } : {};

const brunoAt = shopIn("eixample", ["bar"], 0), carlaAt = shopIn("eixample", ["oficina"], 0, ["Immobiliària", "Autoescola", "Gestoria"]);
const ferranAt = shopIn("eixample", ["oficina"], 0, ["Gestoria"]);
const oscarAt = shopIn("eixample", ["finca"], 3);
const yerayAt = (r => alleyIn(r.x, r.y, r.w, r.h, 0))(oRect({ x: 0, y: 38, w: 41, h: 46 })), hassanAt = shopIn("vicent", ["locutorio"], 0);
const mobyAt = shopIn("teatre", ["apuestas"], 0), roberAt = shopIn("teatre", ["bar"], 0);
const mamenAt = shopIn("sequia", ["bugaderia"], 0), gallegoAt = shopIn("port", ["almacen"], 3), pacoAt = shopIn("port", ["taller"], 2);
const juanmaAt = shopIn("port", ["almacen"], 10);

const DISTRICT_NPCS = [
  // L'Eixample: dinero, oficinas y gente que quiere fiesta discreta
  { id: "bruno",  name: "Bruno",  place: `la puerta de «${brunoAt[2] || "un bar"}» (L'Eixample)`, ...at(brunoAt[0]), color: "#2a6f8a",
    scene: { props: ["scooter"], locals: ["aguador"] } },
  { id: "carla",  name: "Carla",  place: `la puerta de «${carlaAt[2] || "una oficina"}» (L'Eixample)`, ...at(carlaAt[0]), color: "#d07ab0" },
  { id: "ferran", name: "Sr. Ferran", ...at(ferranAt[0]), color: "#6a6a7a", ...inside(ferranAt[1], `${ferranAt[2] || "la oficina"} (L'Eixample)`),
    place: `dentro de «${ferranAt[2] || "una oficina"}» (L'Eixample)` },
  { id: "oscar",  name: "Óscar (portero)", place: "su portal en L'Eixample", ...at(oscarAt[0]), color: "#3a4a6a" },
  // Sant Vicent: el mercado y sus carrerons
  { id: "paqui",  name: "Paqui",  place: "la Plaça del Mercat", ...at(zoneSpot("Plaça del Mercat", 0.15, 0.8)), color: "#c96a4a",
    scene: { props: ["blanket", "crates", "cart"], locals: [] } },
  { id: "yeray",  name: "Yeray",  place: `${yerayAt[1]} (Sant Vicent)`, ...at(yerayAt[0]), color: "#7a9a3a",
    scene: { props: ["mattress", "barrel"], locals: ["aguador"] } },
  { id: "hassan", name: "Hassan (Locutorio)", ...at(hassanAt[0]), color: "#3a8a7a", ...inside(hassanAt[1], "el locutorio de Sant Vicent"),
    place: "dentro del locutorio de Sant Vicent" },
  // Barri del Teatre: solar, bares y apuestas
  { id: "lucas",  name: "Lucas",  place: "el Solar del Teatre", ...at(zoneSpot("Solar del Teatre", 0.3, 0.5)), color: "#8a5a9a",
    scene: { props: ["sofa", "barrel", "mattress", "cart"], locals: ["aguador", "colgado"] } },
  { id: "chimo",  name: "Chimo (chatarrero)", place: "el fondo del Solar del Teatre", ...at(zoneSpot("Solar del Teatre", 0.8, 0.8)), color: "#7a6a4a",
    scene: { props: ["cart", "crates", "crates"], locals: [] } },
  { id: "moncho", name: "Moncho", place: `la puerta de «${mobyAt[2] || "las apuestas"}» (Barri del Teatre)`, ...at(mobyAt[0]), color: "#b0902a",
    scene: { props: [], locals: ["colgado"] } },
  { id: "rober",  name: "Rober",  place: `la puerta de «${roberAt[2] || "un bar"}» (Barri del Teatre)`, ...at(roberAt[0]), color: "#9a3a3a" },
  // La Sèquia: jardín y bloques de pisos
  { id: "tomas",  name: "Tomàs",  place: "el Jardí de la Sèquia", ...at(zoneSpot("Jardí de la Sèquia", 0.2, 0.3)), color: "#5a8a3a",
    scene: { props: ["blanket"], locals: [] } },
  { id: "sergi",  name: "Sergi",  place: "el otro lado del Jardí de la Sèquia", ...at(zoneSpot("Jardí de la Sèquia", 0.85, 0.75)), color: "#3a7ac9",
    scene: { props: ["scooter"], locals: ["chavales"] } },
  { id: "mamen",  name: "Mamen",  place: `la puerta de «${mamenAt[2] || "la bugaderia"}» (La Sèquia)`, ...at(mamenAt[0]), color: "#c9a0c0" },
  // El Port: naves, camiones y contrabando
  { id: "gallego", name: "El Gallego", ...at(gallegoAt[0]), color: "#5a6a7a", ...inside(gallegoAt[1], "una nave del Port"),
    place: "dentro de una nave del Port", scene: { props: ["crates", "crates", "barrel"], locals: [] } },
  { id: "paco",   name: "Paco (camionero)", place: `la puerta de «${pacoAt[2] || "un taller"}» (El Port)`, ...at(pacoAt[0]), color: "#c97a2a",
    scene: { props: ["barrel"], locals: [] } },
  { id: "juanma", name: "Juanma (estibador)", place: "la puerta de una nave del Port", ...at(juanmaAt[0]), color: "#4a7a9a",
    scene: { props: ["crates"], locals: [] } },
];
// Escena del núcleo y de los contactos de antes (solo ambientación)
const SCENES_OLD = {
  rata: { props: ["sofa", "barrel"], locals: [] }, nano: { props: ["barrel", "sofa", "scooter"], locals: ["aguador", "aguador"] },
  dani: { props: ["crates", "cart"], locals: ["aguador"] }, pili: { props: ["mattress"], locals: [] },
  sento: { props: ["barrel"], locals: [] }, quique: { props: ["scooter"], locals: [] }, alba: { props: [], locals: ["chavales"] },
};
for (const d of EXTRA_NPCS.concat(CORE_NPCS)) if (SCENES_OLD[d.id]) d.scene = SCENES_OLD[d.id];

export const NPC_DEFS = [...CORE_NPCS, ...EXTRA_NPCS, ...DISTRICT_NPCS];
// Las mismas ayudas de colocación, para otros datos que se reparten por el mapa (data/gigs.js)
export const PLACE = { freeNear, shopIn, zoneSpot, alleyIn };

// Frases de ambiente (se van rotando)
export const LINES = {
  lola:   ["Aquí se entera una de todo, entre el periódico y la lotería."],
  reme:   ["Xe, nano, ¿qué te cuentas?"],   // la Reme habla por sim/missions.js
  joseenrique: ["¿¿EHHH??"],                 // José Enrique habla por sim/secretas.js
  ramon:  ["En esta esquina llevo cuarenta años. He visto pasar de todo."],
  pepe:   ["Cortado y una barreja, ¿no? Ah, que no tomas nada. Pues no ocupes mesa.",
           "Si ves a Kiko dile que me debe dos cañas y un bocata."],
  carmen: ["Antes aquí nos conocíamos todos. Ahora ni los buenos días, hijo.",
           "Cuidado con el bolso en la terraza, que el otro día le quitaron el móvil a una."],
  kiko:   ["¿Un partidillo luego en la plaza? Cuando estés menos liado.",
           "La Local pasa más ahora. Alguien se ha chivado, digo yo."],
  marta:  ["Otra vez el ascensor roto. Y con la compra, ¿eh?",
           "Por el carreró de noche no paso ni loca."],
  gomez:  ["El barrio cambia, pero los de siempre seguimos aquí, aguantando.",
           "Desde el balcón lo veo todo. Que lo sepas."],
  nacho:  ["Si la moto suena raro, es que está viva.",
           "Don Ramón me deja paquetes. Yo no pregunto, tú tampoco."],
  rata:   ["Aquí no ha pasado nadie, ¿vale?"],
  rafa:   ["Compro oro, plata y relojes. De dónde sale no es asunto mío."],
  toni:   ["Habla bajito, que en la plaza hay mucha oreja."],
  sento:  ["Rápido, que aquí huele a meado y a problemas."],
  amparo: ["Buenos días. Mire sin tocar, por favor."],
  dani:   ["Aquí atrás no viene nadie hasta que cierran los puestos."],
  nano:   ["Yo no estoy aquí. Y tú tampoco."],
  mari:   ["Tengo de todo: pilas, cargadores, chanclas... y lo que no se ve."],
  edu:    ["Liberamos móviles, recargas, envíos de dinero. Lo que haga falta."],
  alba:   ["Mañana tengo examen y aquí estoy. Ya ves."],
  quique: ["La noche es joven, tío. Y yo también."],
  vicent: ["Un carajillo y a currar. Bueno, a currar luego."],
  pili:   ["Con lo que cuesta el tabaco en el estanco, ¿quién lo compra ahí?"],
  bruno:  ["Aquí arriba la gente paga bien y no hace preguntas. Ni yo tampoco."],
  carla:  ["Tengo una cena de empresa el viernes. Y no pienso aguantarla sobria."],
  ferran: ["Gestiones, papeles... y algún portátil que se ha quedado sin dueño."],
  oscar:  ["Veinte años de portero. Sé quién entra, quién sale y qué fuma cada uno."],
  paqui:  ["¡Tabaco, colonias, mecheros! Barato, barato, que me lo quitan de las manos."],
  yeray:  ["Este carreró es mío. Bueno, mío y de las ratas."],
  hassan: ["Recargas, envíos, móviles. Y compro lo que traigas, si funciona."],
  lucas:  ["En el solar del Teatre mando yo. El Rata que se quede en el suyo."],
  chimo:  ["Hierro, cobre, móviles, lo que sea. Todo tiene un precio, aunque sea poco."],
  moncho: ["Hoy he palmado otra vez. Necesito algo que me levante el ánimo."],
  rober:  ["El bar cierra a las dos. Lo mío empieza a las dos y cinco."],
  tomas:  ["Esto lo cultivo yo en el balcón. Ecológico, nada de química."],
  sergi:  ["Con el skate y un porro, el jardín es el paraíso."],
  mamen:  ["Mientras centrifuga, una se fuma un cigarrito. O tres."],
  gallego:["Del puerto sale de todo. Y lo que se cae del camión, lo recojo yo."],
  paco:   ["Valencia–Hamburgo sin dormir. ¿Sabes lo que cuesta eso?"],
  juanma: ["Descargando contenedores todo el día. Al acabar, me merezco algo."],
};

// Respuesta de cada destinatario al recibir su encargo de Lola
export const THANKS = {
  pepe:   "¡Mi décimo! Este año toca, ya verás.",
  carmen: "Ay, gracias, hijo. Lo leo luego en el balcón.",
  kiko:   "Grande. Es para mi madre, te lo agradece.",
  marta:  "Gracias, déjalo ahí, que voy liadísima.",
  gomez:  "Muy amable. Ya no quedan jóvenes así.",
};
export const RECIPIENTS = Object.keys(THANKS);

// Peatones con rutas fijas (loop = circuito; si no, van y vuelven).
// Los del núcleo están escritos a mano; el resto los genera el mapa (vueltas a manzanas).
const CORE_WALKERS = [
  { name: "Vecina con carro", color: "#d4c15a", loop: true,  path: [[0, 0], [13, 0], [13, 8], [0, 8]] },
  { name: "Repartidor",       color: "#5ad4b0", loop: false, path: [[29, 11], [29, 19], [16, 19], [16, 12]] },
  { name: "Chaval",           color: "#d47a5a", loop: false, path: [[11, 8], [25, 8]] },
  { name: "Vecino del 3º",    color: "#a58ad4", loop: true,  path: [[13, 11], [13, 19], [0, 19], [0, 11]] },
  { name: "Señora",           color: "#5a8ad4", loop: false, path: [[13, 5], [13, 14]] },
  { name: "Turista",          color: "#e3e3e3", loop: false, path: [[21, 1], [21, 7]] },
  { name: "Paseante con perro", color: "#9a7a5a", loop: true, dog: true, path: [[16, 0], [29, 0], [29, 8], [16, 8]] },   // vuelta a la plaza
  { name: "Señora con carro", color: "#c45a7a", loop: false, cart: true, path: [[13, 1], [13, 8], [16, 8], [16, 13]] },
].map(d => ({ ...d, path: d.path.map(([x, y]) => coreAt(x, y)) }));
export const WALKER_DEFS = [...CORE_WALKERS, ...WALKER_ROUTES];
export const WALKER_LINES = [
  "Bon dia.", "¡Qué bochorno hace hoy!", "¿Has visto la cola que hay en el kiosco de Lola?",
  "Voy con prisa, perdona.", "Este barrio es un pañuelo: aquí se sabe todo.",
  "Dicen que Don Ramón paga bien... si te ganas su confianza.",
];

// Coches (uno o dos por carril) y patrullas (police: true), generados con el mapa.
// Cada coche va por su carril ("lane"); al salir del mapa reaparece por el otro lado,
// y las patrullas desaparecen un rato y vuelven por un carril cualquiera.
export const CAR_DEFS = CAR_SPAWNS;

export const NARRATOR = { name: "El barri", color: "#ffd34d" };
export const POLICE = { name: "Policía Local", color: "#4d8dff" };
// gente que mira hacia otro lado (los que también están en el ajo)
export const NO_WITNESS = new Set(["rata", "toni", "sento", "dani", "nano", "alba", "quique", "pili", "edu",
  "bruno", "carla", "yeray", "hassan", "lucas", "chimo", "moncho", "rober", "tomas", "sergi", "gallego", "paco", "juanma"]);
