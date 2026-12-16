/* =====================================================================
   TRAZADO DEL BARRIO (escrito a mano) — solo datos.
   El mapa completo mide COLS × ROWS casillas. Aquí se define lo que tiene
   sentido decidir a mano: calles y avenidas, manzanas especiales (plazas,
   mercado, jardín, solares) y el NÚCLEO: el barrio original, que se coloca
   tal cual dentro del mapa grande.
   El resto de manzanas las rellena mapgen.js de forma determinista.
   ===================================================================== */

// El barrio original (30×20) dentro del mapa grande. Todo lo de CORE_LAYOUT
// y los personajes del núcleo usan coordenadas relativas a esta esquina.
export const CORE = { x: 60, y: 50, w: 30, h: 20 };

// Calles horizontales ("at" = fila superior) y verticales ("at" = columna izquierda).
// calle = 2 casillas (un carril por sentido); avenida = 5 (2 carriles, mediana, 2 carriles).
// "vis" fuerza la visibilidad de la zona; si no, avenida = alta y calle = media.
export const H_STREETS = [
  { name: "Carrer de la Seda",      at: 8,   kind: "calle" },
  { name: "Avinguda del Regne",     at: 22,  kind: "avenida" },
  { name: "Carrer dels Tintorers",  at: 36,  kind: "calle" },
  { name: "Carrer de l'Horta",      at: 48,  kind: "calle" },
  { name: "Carrer Gran",            at: 59,  kind: "calle", vis: "alta" },   // la del núcleo
  { name: "Carrer de la Mar",       at: 70,  kind: "calle" },
  { name: "Avinguda del Port",      at: 84,  kind: "avenida" },
  { name: "Carrer del Teatre",      at: 98,  kind: "calle" },
  { name: "Carrer de la Palla",     at: 110, kind: "calle" },
];
export const V_STREETS = [
  { name: "Carrer de les Barques",   at: 8,   kind: "calle" },
  { name: "Carrer del Músic",        at: 22,  kind: "calle" },
  { name: "Avinguda del Túria",      at: 36,  kind: "avenida" },
  { name: "Carrer de la Puríssima",  at: 47,  kind: "calle" },
  { name: "Carrer del Pou",          at: 58,  kind: "calle" },
  { name: "Carrer del Forn",         at: 74,  kind: "calle" },               // la del núcleo
  { name: "Carrer de la Sèquia",     at: 90,  kind: "calle" },
  { name: "Avinguda dels Tarongers", at: 104, kind: "avenida" },
  { name: "Carrer del Bon Orde",     at: 118, kind: "calle" },
  { name: "Carrer de les Fonts",     at: 132, kind: "calle" },
  { name: "Carrer de l'Albufera",    at: 146, kind: "calle" },
];

// Barrios dentro del barrio: cada uno con su estilo de edificios, aceras y gente
// (ver STYLES en names.js). El primero que contiene una casilla gana.
// streetVis: visibilidad de sus calles normales (las avenidas siguen siendo "alta").
export const DISTRICTS = [
  { id: "vella",    name: "Ciutat Vella",        style: "antic",       x: 41,  y: 38, w: 63,  h: 46 },
  { id: "eixample", name: "L'Eixample",          style: "eixample",    x: 0,   y: 0,  w: 104, h: 38 },
  { id: "sequia",   name: "La Sèquia",           style: "residencial", x: 104, y: 0,  w: 56,  h: 84 },
  { id: "vicent",   name: "Sant Vicent",         style: "obrer",       x: 0,   y: 38, w: 41,  h: 46 },
  { id: "port",     name: "El Port",             style: "industrial",  x: 90,  y: 84, w: 70,  h: 36, streetVis: "baja" },
  { id: "teatre",   name: "Barri del Teatre",    style: "obrer",       x: 0,   y: 84, w: 90,  h: 36 },
];

// Manzanas especiales, identificadas por su esquina superior izquierda "x,y"
export const SPECIAL_BLOCKS = {
  "24,38":  { type: "market", name: "Plaça del Mercat" },
  "92,72":  { type: "church", name: "Plaça de l'Església" },
  "120,27": { type: "park",   name: "Jardí de la Sèquia" },
  "49,89":  { type: "plaza",  name: "Plaça Redona" },
  "10,100": { type: "solar",  name: "Solar del Teatre" },
  "134,89": { type: "solar",  name: "Solar de les Fonts" },
};

// El núcleo original, en coordenadas relativas a CORE (las calles Gran y del Forn
// ya están en las listas de arriba y lo cruzan como antes).
export const CORE_LAYOUT = {
  fills: [
    ["PLAZA", 17, 1, 12, 7],    // Plaça de la Llum
    ["PLAZA", 7, 4, 6, 4],      // terraza del bar
    ["DIRT", 1, 16, 6, 3],      // solar
  ],
  fountain: { x: 22, y: 3, w: 2, h: 2 },
  trees: [[18, 6], [27, 2], [27, 6], [25, 1]],
  benches: [[24, 6], [20, 6]],
  buildings: [
    { name: null,             x: 1,  y: 1,  w: 5, h: 6, floors: 5, color: "#c9944f", door: [3, 6, "S"],  finca: true },
    { name: "Bar Casa Pepe",  x: 7,  y: 1,  w: 6, h: 3, floors: 2, color: "#d8cfc0", door: [10, 3, "S"], bar: true, sign: "#2f7d4f" },
    { name: "Taller Moto",    x: 1,  y: 12, w: 6, h: 4, floors: 2, color: "#8a8780", door: [4, 15, "S"], sign: "#444" },
    { name: null,             x: 8,  y: 12, w: 5, h: 7, floors: 5, color: "#b8644a", door: [8, 15, "W"], finca: true },
    { name: "Compro Oro",     x: 17, y: 12, w: 5, h: 3, floors: 3, color: "#d9b56a", door: [19, 12, "N"], sign: "#1d1d1d" },
    { name: "Joyería Amparo", x: 17, y: 16, w: 5, h: 3, floors: 3, color: "#c98a7a", door: [19, 16, "N"], sign: "#6a2c3a" },
    { name: null,             x: 23, y: 12, w: 6, h: 7, floors: 6, color: "#d6a66e", door: [23, 13, "W"], finca: true },
  ],
  props: [
    { type: "kiosk",    x: 18, y: 2,  w: 2, h: 1 },
    { type: "table",    x: 8,  y: 5,  w: 1, h: 1 },
    { type: "table",    x: 11, y: 6,  w: 1, h: 1 },
    { type: "bin",      x: 12, y: 7,  w: 1, h: 1 },
    { type: "dumpster", x: 5,  y: 18, w: 2, h: 1 },
    { type: "orxata",   x: 18, y: 4,  w: 2, h: 1 },   // carro de la orxatera (data/plaza.js)
  ],
  // Zonas del núcleo (la primera que contiene una casilla gana)
  zones: [
    { name: "Portal",            vis: "baja",  x: 3,  y: 7,  w: 1,  h: 1 },
    { name: "Portal",            vis: "baja",  x: 22, y: 13, w: 1,  h: 1 },
    { name: "Carreró dels Gats", vis: "baja",  x: 7,  y: 12, w: 1,  h: 7 },
    { name: "Passatge",          vis: "baja",  x: 6,  y: 1,  w: 1,  h: 7 },
    { name: "Solar",             vis: "baja",  x: 1,  y: 16, w: 6,  h: 3 },
    { name: "Terraza Casa Pepe", vis: "alta",  x: 7,  y: 4,  w: 6,  h: 4 },
    { name: "Plaça de la Llum",  vis: "alta",  x: 16, y: 0,  w: 14, h: 8 },
  ],
  labels: [
    { text: "Plaça de la Llum", x: 23,  y: 1.6,  color: "rgba(60,45,30,.55)" },
    { text: "Solar",            x: 3,   y: 16.5, color: "rgba(255,240,220,.45)" },
    { text: "Carreró",          x: 7.5, y: 13.5, color: "rgba(255,240,220,.45)", rot: -Math.PI / 2 },
  ],
};
