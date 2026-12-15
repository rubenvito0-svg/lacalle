/* =====================================================================
   INTERIORES — plantillas por tipo de local (solo datos).
   Cada plantilla recibe un "constructor de habitación" (ver interiorgen.js)
   y coloca muebles y gente. Las coordenadas son casillas DENTRO del local:
   la fila 0 y la última, y las columnas de los extremos, son paredes;
   la puerta de salida está siempre en el centro de la pared sur.
   ===================================================================== */
import { OCIO_LOOKS, OCIO_FLOORS, OCIO_SIZES, OCIO_TEMPLATES } from "./ocio.js";

// Aspecto de cada mueble: alto en metros, color base y color de "encima" (2D y 3D).
// shape: box (por defecto), cyl (redondo), wall (pegado a la pared, fino), flat (en el suelo)
export const ITEM_LOOK = {
  counter:   { h: 1.0,  color: "#6b4a2e", top: "#c9b8a0" },          // barra / mostrador
  glass:     { h: 1.0,  color: "#8a8f96", top: "#bfe0ea" },          // vitrina de cristal
  shelf:     { h: 1.9,  color: "#7a6a58", top: "#9a8a76", goods: true },
  fridge:    { h: 1.9,  color: "#d8dde0", top: "#e8eef0", front: "#9ec9d6" },
  table:     { h: 0.75, color: "#8a6a4a", top: "#d9c9a8", shape: "cyl" },
  stool:     { h: 0.7,  color: "#3a3a3a", top: "#8a2e2e", shape: "cyl", solid: false, size: 0.35 },
  chair:     { h: 0.5,  color: "#6b4a2e", top: "#8a6a4a", solid: false, size: 0.4 },
  slot:      { h: 1.6,  color: "#2a2a3a", top: "#d4a52a", front: "#ff4fa0", glow: true },
  tv:        { h: 0.6,  color: "#1a1a1a", top: "#2a2a2a", front: "#5a9fd6", glow: true, wall: 1.6 },
  bottles:   { h: 0.8,  color: "#5a4a3a", top: "#6a5a4a", goods: true, wall: 1.1 },
  oven:      { h: 1.6,  color: "#8a8a8a", top: "#6a6a6a", front: "#d46a2a", glow: true },
  crate:     { h: 0.55, color: "#a07a4a", top: "#d45a3a", goods: true },
  booth:     { h: 2.0,  color: "#c9c9c9", top: "#9a9a9a", front: "#9ec9d6" },
  washer:    { h: 0.9,  color: "#e8e8e8", top: "#f4f4f4", front: "#5a6a7a" },
  screen:    { h: 0.7,  color: "#1a1a1a", top: "#2a2a2a", front: "#3fc16a", glow: true, wall: 1.5 },
  terminal:  { h: 1.3,  color: "#2a3a5a", top: "#3a4a6a", front: "#ffd34d", glow: true },
  barber:    { h: 0.9,  color: "#2a2a2a", top: "#c9c9c9", solid: false, size: 0.6 },
  mirror:    { h: 1.0,  color: "#9aa7b0", top: "#cfe0ea", wall: 1.2 },
  desk:      { h: 0.75, color: "#c9b8a0", top: "#e0d4bc" },
  computer:  { h: 0.35, color: "#2a2a2a", top: "#3a3a3a", front: "#7ab0e0", glow: true, solid: false, size: 0.4, onTop: 0.75 },
  stall:     { h: 0.95, color: "#7a5a3a", top: "#e0c890", goods: true, awning: true },
  pew:       { h: 0.85, color: "#5a3a22", top: "#6b4a2e" },
  altar:     { h: 1.1,  color: "#e8e0d0", top: "#f4efe4" },
  candles:   { h: 1.2,  color: "#c9a45a", top: "#ffe9a0", glow: true, solid: false, size: 0.4 },
  stairs:    { h: 1.2,  color: "#a8a095", top: "#c9c1b4", steps: true },
  lift:      { h: 2.1,  color: "#8a8f96", top: "#6a6f76", front: "#b0b5bc", wall: 0 },
  mailbox:   { h: 0.8,  color: "#a08a5a", top: "#c9b07a", wall: 1.0 },
  flatdoor:  { h: 2.0,  color: "#5a3a22", top: "#3a2618", wall: 0 },
  plant:     { h: 1.0,  color: "#8a5a3a", top: "#3e7a35", shape: "cyl", size: 0.5 },
  moto:      { h: 0.8,  color: "#b52a2a", top: "#2a2a2a" },
  workbench: { h: 0.95, color: "#5a4a3a", top: "#8a7a5a", goods: true },
  tools:     { h: 1.0,  color: "#4a4a4a", top: "#6a6a6a", goods: true, wall: 1.0 },
  tires:     { h: 0.9,  color: "#1d1d1d", top: "#2a2a2a", shape: "cyl" },
  pallet:    { h: 1.2,  color: "#a07a4a", top: "#c9a46a", goods: true },
  forklift:  { h: 1.4,  color: "#e0a82a", top: "#2a2a2a" },
  safe:      { h: 1.2,  color: "#3a3f46", top: "#4a4f56", front: "#c9a45a" },
  boxes:     { h: 0.8,  color: "#b08a5a", top: "#c9a46a" },
  sofa:      { h: 0.7,  color: "#7a4a4a", top: "#8a5a5a" },
  rug:       { h: 0.01, color: "#7a3a2a", top: "#8a4a3a", shape: "flat", solid: false },
  sacks:     { h: 0.6,  color: "#c9b080", top: "#d9c090", goods: true },
  // Detalles (no estorban al andar): van encima de mostradores o en rincones
  register:  { h: 0.22, color: "#2a2a2e", top: "#3a3a40", front: "#6fe08a", glow: true, solid: false, onTop: 1.0 },  // caja registradora
  coffee:    { h: 0.42, color: "#b8bcc0", top: "#2a2a2a", front: "#d4a52a", solid: false, onTop: 1.0 },              // cafetera de bar
  taps:      { h: 0.4,  color: "#c9ccd0", top: "#d4a52a", solid: false, onTop: 1.0 },                                 // grifos de cerveza
  scale:     { h: 0.18, color: "#e8e8e8", top: "#c9ccd0", front: "#9ed6a0", glow: true, solid: false, onTop: 1.0 },  // báscula
  bin:       { h: 0.55, color: "#4a5a4a", top: "#2a2a2a", shape: "cyl", solid: false, size: 0.6 },                  // papelera
  freezer:   { h: 0.9,  color: "#eef0f2", top: "#bfe6f2", front: "#3a8fd6" },                                       // arcón de helados
  cooler:    { h: 1.3,  color: "#e8ecef", top: "#5fb0e0", shape: "cyl", size: 0.55 },                                // fuente de agua
  coatrack:  { h: 1.7,  color: "#5a3a22", top: "#3a2618", shape: "cyl", solid: false, size: 0.3 },                  // perchero
  dryer:     { h: 1.0,  color: "#c9ccd0", top: "#e0e2e4", front: "#3a4048" },                                       // secadora de pie (peluquería)
};

/* ---------- Ambientación de cada tipo de local ----------
   Solo afecta al dibujo (no a por dónde se anda). Para cada tipo:
     low:   cómo es la parte baja de la pared del fondo
            azulejo (de los de València, con dibujo), blanco (azulejo de metro), madera,
            ladrillo y piedra (toda la pared), pintura (zócalo pintado), marmol
     lowH:  alto de ese zócalo en metros
     tiles: colores del dibujo del azulejo / del zócalo
     walls: tonos posibles de la pintura (cada local elige uno, siempre el mismo)
     floors: suelos posibles (ver FLOORS); si no, el de SIZES
     deco:  lo que cuelga de la pared del fondo, en orden de preferencia
     lamp:  tipo de lámpara (colgante, fluor, bombilla, aplique, araña, neon) y su color */
export const DECOR = {
  finca:      { low: "azulejo", lowH: 1.1, tiles: ["#2f5f9a", "#e8c84a", "#f2ece0"], walls: ["#e0d4bc", "#e8dcc4", "#d9cdb4", "#e6d8c8"], floors: ["terrazo", "hidraulic", "marmol"], deco: ["retablo", "buzonera", "extintor", "ventana"], lamp: "aplique", lampC: "#ffd9a0" },
  bar:        { low: "azulejo", lowH: 1.2, tiles: ["#1f6f6a", "#e0a83a", "#f4ecd8"], walls: ["#e8dcc0", "#efe0c0", "#e4d2b0"], floors: ["hidraulic", "terrazo"], deco: ["pizarra", "senyera", "cuadro", "reloj", "cartel"], lamp: "colgante", lampC: "#ffc98a" },
  forn:       { low: "blanco",  lowH: 1.4, tiles: ["#f4f2ec", "#d9a06a"], walls: ["#f0e4cc", "#f4e8d4"], deco: ["precios", "cartel", "reloj"], lamp: "colgante", lampC: "#ffdcae" },
  farmacia:   { low: "pintura", lowH: 0.9, tiles: ["#3f9a5a"], walls: ["#eef0ea", "#f2f4f0"], deco: ["cruz", "titulo", "cartel"], lamp: "fluor", lampC: "#f2fff6" },
  estanc:     { low: "madera",  lowH: 1.0, tiles: ["#6b4a2e"], walls: ["#d9c9a8", "#e0cfa8"], deco: ["cartel", "calendario", "reloj"], lamp: "colgante", lampC: "#ffe0b0" },
  fruteria:   { low: "blanco",  lowH: 1.3, tiles: ["#eef2e4", "#6a9a4a"], walls: ["#d9e0c9", "#e0e6cf"], deco: ["precios", "pizarra", "calendario"], lamp: "bombilla", lampC: "#ffe6b8" },
  carnisseria:{ low: "blanco",  lowH: 1.6, tiles: ["#f4f6f6", "#b5452f"], walls: ["#eef0ee"], deco: ["precios", "cartel", "reloj"], lamp: "fluor", lampC: "#f4f8ff" },
  bazar:      { low: "pintura", lowH: 0.9, tiles: ["#c9523a"], walls: ["#e0d0b0", "#e8d8a8", "#d8c8b0"], deco: ["cartel", "calendario", "cartel"], lamp: "fluor", lampC: "#f8f8ff" },
  locutorio:  { low: "pintura", lowH: 0.9, tiles: ["#3a5a9a"], walls: ["#d9d0e0", "#d0d8e4"], deco: ["mapamundi", "cartel", "reloj"], lamp: "fluor", lampC: "#f0f4ff" },
  super:      { low: "pintura", lowH: 0.6, tiles: ["#c9302c"], walls: ["#eeeeea"], deco: ["ofertas", "cartel"], lamp: "fluor", lampC: "#f4f8ff" },
  tienda:     { low: "madera",  lowH: 0.9, tiles: ["#8a6a4a"], walls: ["#e8dcc8", "#e4e0d4", "#ead2c4", "#dfe4d4"], floors: ["madera", "terrazo", "hidraulic"], deco: ["cuadro", "cartel", "reloj"], lamp: "colgante", lampC: "#ffe2b4" },
  perruqueria:{ low: "pintura", lowH: 0.9, tiles: ["#2a2a2e"], walls: ["#f0e0e8", "#e8e0f0", "#e0ecec"], deco: ["fotos", "cartel"], lamp: "aplique", lampC: "#fff0e8" },
  bugaderia:  { low: "blanco",  lowH: 1.2, tiles: ["#e8f2f4", "#3a8fb0"], walls: ["#e0eef0"], deco: ["cartel", "reloj"], lamp: "fluor", lampC: "#eef6ff" },
  apuestas:   { low: "pintura", lowH: 0.9, tiles: ["#1a1d24"], walls: ["#3a3f4a", "#33303f"], deco: ["neon", "cartel"], lamp: "neon", lampC: "#c77dff" },
  oficina:    { low: "madera",  lowH: 0.9, tiles: ["#9a7a5a"], walls: ["#eceae4", "#e4e6e8"], deco: ["titulo", "cuadro", "reloj", "calendario"], lamp: "fluor", lampC: "#f4f6ff" },
  compro:     { low: "marmol",  lowH: 0.9, tiles: ["#c9b07a"], walls: ["#e8dcc0"], deco: ["cartel", "reloj"], lamp: "aplique", lampC: "#ffe2a8" },
  joyeria:    { low: "marmol",  lowH: 0.9, tiles: ["#d9c9c0"], walls: ["#f0e4e0"], deco: ["cuadro", "reloj"], lamp: "araña", lampC: "#fff0d0" },
  taller:     { low: "ladrillo",lowH: 2.6, tiles: ["#9a5a42", "#7a4434"], walls: ["#a8a49c"], deco: ["herramientas", "peligro", "calendario", "grafiti"], lamp: "bombilla", lampC: "#ffe6b8" },
  almacen:    { low: "ladrillo",lowH: 2.6, tiles: ["#8a8478", "#6e6a62"], walls: ["#9a968e"], deco: ["peligro", "grafiti", "ventana"], lamp: "bombilla", lampC: "#ffeacc" },
  mercat:     { low: "azulejo", lowH: 1.4, tiles: ["#2f7d4f", "#e8c84a", "#f4ecd8"], walls: ["#e0d4b4"], deco: ["precios", "senyera", "reloj", "precios"], lamp: "colgante", lampC: "#ffe6b8" },
  esglesia:   { low: "piedra",  lowH: 2.6, tiles: ["#d6ccb4", "#c2b89e"], walls: ["#efe6d2"], deco: ["estampa", "vidriera", "estampa"], lamp: "araña", lampC: "#ffd9a0" },
  hogar:      { low: "pintura", lowH: 0.9, tiles: ["#8a7a6a"], walls: ["#e8e0d0"], deco: ["cuadro", "reloj", "cuadro"], lamp: "colgante", lampC: "#ffe0b0" },
  calabozo:   { low: "pintura", lowH: 1.2, tiles: ["#6a7a6a"], walls: ["#c9c4b8"], deco: ["grafiti", "peligro"], lamp: "fluor", lampC: "#e8f0ff" },
};
const DECOR_DEFAULT = { low: "pintura", lowH: 0.9, tiles: ["#7a6a5a"], deco: ["cuadro", "cartel", "reloj"], lamp: "colgante", lampC: "#ffe2b4" };
export const decorFor = kind => DECOR[kind] || DECOR_DEFAULT;

/* Lámparas de una estancia, en metros (x, z) dentro del local. Las usan el 2D (charcos de
   luz) y el 3D (lámpara, charco y hasta 4 luces de verdad). Las de pared (aplique, neon)
   van pegadas a la pared del fondo; el resto cuelgan repartidas por el techo. */
export function roomLamps(I) {
  const D = decorFor(I.kind);
  const inW = I.w - 2, inH = I.h - 2, lamps = [];
  const type = D.lamp, color = D.lampC || I.light;
  if (type === "aplique" || type === "neon") {
    const n = Math.max(1, Math.round(inW / 3));
    for (let k = 0; k < n; k++) lamps.push({ type, color, x: 1 + inW * (k + 0.5) / n, z: 1.12, y: 1.9 });
    if (inH > 5) lamps.push({ type: type === "neon" ? "neon" : "colgante", color, x: I.w / 2, z: 1 + inH * 0.62, y: 2.25, hang: type !== "neon" });
    return lamps;
  }
  const nx = Math.max(1, Math.round(inW / (type === "araña" ? 4.5 : 3.2))), nz = inH > 9 ? 3 : inH > 5 ? 2 : 1;
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++)
    lamps.push({ type, color, x: 1 + inW * (k + 0.5) / nx, z: 1 + inH * (j + 0.5) / nz - 0.2, y: type === "araña" ? 2.5 : 2.3, hang: true });
  return lamps;
}

// Suelos (se pintan por casilla)
export const FLOORS = {
  terrazo:  { base: "#d6cdbd", alt: "#c9bfad", dots: "#a89e8c" },
  azulejo:  { base: "#e6e0d2", alt: "#b9c6c9", check: true },
  hidraulic:{ base: "#c9a88a", alt: "#8a5a4a", pattern: true },
  madera:   { base: "#9a6e46", alt: "#8a603c", planks: true },
  marmol:   { base: "#e8e2d6", alt: "#d6cfc2", veins: true },
  cemento:  { base: "#8f8c86", alt: "#7f7c76", stains: true },
  piedra:   { base: "#c9bfa8", alt: "#b8ad96", slabs: true },
};

// Tamaño (ancho × alto en casillas, contando las paredes), suelo, pared y visibilidad.
// vis: "baja" si no hay casi nadie mirando (portales, naves), "media" en comercios
const SIZES = {
  finca:      [7, 9,  "terrazo",   "#e0d4bc", "baja"],
  bar:        [10, 8, "hidraulic", "#e8dcc0", "media"],
  forn:       [8, 7,  "terrazo",   "#f0e4cc", "media"],
  farmacia:   [8, 7,  "marmol",    "#eef0ea", "media"],
  estanc:     [7, 6,  "terrazo",   "#d9c9a8", "media"],
  fruteria:   [8, 7,  "cemento",   "#d9e0c9", "media"],
  carnisseria:[8, 7,  "azulejo",   "#eef0ee", "media"],
  bazar:      [9, 8,  "terrazo",   "#e0d0b0", "media"],
  locutorio:  [9, 7,  "terrazo",   "#d9d0e0", "media"],
  super:      [10, 9, "terrazo",   "#eeeeea", "media"],
  tienda:     [8, 7,  "madera",    "#e8dcc8", "media"],
  perruqueria:[8, 7,  "azulejo",   "#f0e0e8", "media"],
  bugaderia:  [8, 7,  "azulejo",   "#e0eef0", "baja"],
  apuestas:   [9, 7,  "cemento",   "#3a3f4a", "baja"],
  oficina:    [9, 7,  "marmol",    "#eceae4", "media"],
  compro:     [7, 6,  "marmol",    "#e8dcc0", "baja"],
  joyeria:    [8, 6,  "marmol",    "#f0e4e0", "media"],
  taller:     [10, 8, "cemento",   "#a8a49c", "baja"],
  almacen:    [12, 9, "cemento",   "#9a968e", "baja"],
  mercat:     [16, 12,"piedra",    "#e0d4b4", "alta"],
  esglesia:   [11, 14,"marmol",    "#efe6d2", "media"],
};
Object.assign(SIZES, OCIO_SIZES);   // pubs, coctelerías y discotecas (data/ocio.js)
export const interiorSize = kind => SIZES[kind] || SIZES.tienda;

/* ---------- Plantillas ----------
   R es el constructor de la habitación (interiorgen.js):
     R.put(tipo, x, y, w=1, h=1, extra)  mueble (sólido salvo que su aspecto diga lo contrario)
     R.person(rol, x, y, extra)          gente (x, y en casillas; con decimales = posición exacta)
     R.keeper(x, y)                      sitio del dependiente (detrás del mostrador)
     R.back(x, y)                        rincón del fondo (escondites)
     R.r(k)                              número 0..1 fijo para este local
   w, h: tamaño total; las casillas libres van de 1 a w-2 y de 1 a h-2. */

// Comercio genérico: mostrador arriba a la izquierda, estanterías a la derecha
function shopBase(R, w, h, counterType = "counter") {
  R.put(counterType, 1, 2, 4, 1);
  R.keeper(2.5, 1.5);
  for (let y = 1; y <= h - 3; y++) R.put("shelf", w - 2, y);
  R.put("register", counterType === "glass" ? 3.6 : 3.4, 2.25, 0.5, 0.45);
  R.back(1, 1);
}
function clients(R, n, spots) {
  for (let k = 0; k < n && k < spots.length; k++) {
    if (R.r(40 + k) < 0.7) R.person("cliente", spots[k][0] + 0.5, spots[k][1] + 0.5, { exact: true, face: spots[k][2] || [0, -1] });
  }
}

export const TEMPLATES = {
  finca(R, w, h) {
    R.put("lift", 1, 0.6, 2, 0.4);
    R.put("stairs", w - 3, 1, 2, 3);
    R.put("mailbox", 1, 3, 0.35, 2);
    R.put("flatdoor", 3, 0.6, 1, 0.4, { label: "1ª" });
    R.put("plant", w - 2, h - 3);
    R.put("rug", 2, h - 3, 3, 1);
    R.put("bin", 1.2, h - 2.6, 0.35, 0.35);
    R.back(3, 1);
    if (R.r(1) < 0.4) R.person("vecino", 3.5, 4.5, { exact: true, face: [0, 1] });
  },

  bar(R, w, h) {
    R.put("bottles", 1, 0.6, 6, 0.4);
    R.put("counter", 1, 2, 6, 1);
    R.put("coffee", 1.2, 2.2, 0.6, 0.5); R.put("taps", 3.2, 2.25, 0.6, 0.4); R.put("register", 5.6, 2.25, 0.5, 0.45);
    R.keeper(3.5, 1.5);
    for (const x of [1.5, 3.5, 5.5]) R.put("stool", x - 0.2, 3.1, 0.4, 0.4);
    R.put("slot", w - 2, 1);
    R.put("tv", w - 3, 0.6, 1, 0.4);
    const tables = [[2, 5], [5, 5], [w - 3, 3]];
    tables.forEach(([x, y], k) => {
      R.put("table", x, y);
      R.put("chair", x - 0.45, y + 0.3, 0.4, 0.4); R.put("chair", x + 1.05, y + 0.3, 0.4, 0.4);
      if (R.r(10 + k) < 0.6) R.person("cliente", x - 0.25, y + 0.5, { exact: true, sit: true, face: [1, 0] });
    });
    if (R.r(20) < 0.7) R.person("cliente", 2.5, 3.6, { exact: true, face: [0, -1] });
    if (R.r(21) < 0.5) R.person("jugador", w - 1.5, 2.3, { exact: true, face: [0, -1] });
    R.back(w - 2, h - 3);
  },

  forn(R, w, h) {
    shopBase(R, w, h, "glass");
    R.put("oven", 4, 0.6, 2, 0.6);
    R.put("sacks", 1, h - 3);
    clients(R, 2, [[2, 4], [4, 4]]);
  },
  farmacia(R, w, h) {
    shopBase(R, w, h);
    R.put("shelf", 1, 4, 1, 1); R.put("shelf", 1, 0.6, 3, 0.4);
    R.put("plant", 5, h - 3);
    clients(R, 1, [[3, 4]]);
  },
  estanc(R, w, h) {
    shopBase(R, w, h);
    R.put("shelf", 1, 0.6, 4, 0.4);
    R.put("terminal", 1, h - 3);
    clients(R, 1, [[3, 3]]);
  },
  fruteria(R, w, h) {
    R.put("counter", 1, 1, 2, 1);
    R.put("scale", 1.2, 1.25, 0.5, 0.45); R.put("register", 2.2, 1.25, 0.5, 0.45);
    R.keeper(1.5, 2.5);
    for (let x = 3; x <= w - 3; x += 2) R.put("crate", x, 1, 1, 1);
    R.put("crate", 3, 3, 2, 1); R.put("crate", 3, 4, 2, 1);
    for (let y = 2; y <= h - 3; y++) R.put("crate", w - 2, y);
    R.put("fridge", 1, h - 3);
    R.back(w - 2, 1);
    clients(R, 2, [[2, 4], [5, 3, [-1, 0]]]);
  },
  carnisseria(R, w, h) {
    shopBase(R, w, h, "glass");
    R.put("fridge", 4, 0.6, 2, 0.6);
    clients(R, 2, [[2, 4], [3, 4]]);
  },
  bazar(R, w, h) {
    shopBase(R, w, h);
    R.put("shelf", 3, 4, 3, 1);
    R.put("boxes", 1, h - 3);
    R.put("shelf", 4, 0.6, 3, 0.4);
    clients(R, 1, [[2, 4]]);
  },
  locutorio(R, w, h) {
    R.put("counter", 1, 2, 3, 1);
    R.keeper(2, 1.5);
    for (let y = 1; y <= h - 3; y += 1) R.put("booth", w - 2, y);
    R.put("desk", 1, 4, 1, 2); R.put("computer", 1.3, 4.3, 0.4, 0.4); R.put("computer", 1.3, 5.3, 0.4, 0.4);
    R.put("screen", 4, 0.6, 2, 0.4);
    R.back(1, 1);
    clients(R, 2, [[2, 4, [-1, 0]], [w - 3, 2, [1, 0]]]);
  },
  super(R, w, h) {
    R.put("fridge", 1, 0.6, w - 2, 0.6);
    R.put("shelf", 2, 3, 5, 1); R.put("shelf", 2, 5, 5, 1);
    R.put("counter", w - 3, h - 3, 2, 1);
    R.put("register", w - 2.6, h - 2.8, 0.5, 0.45);
    R.put("freezer", 1, h - 3, 1, 1);
    R.keeper(w - 2, h - 3.5);
    R.back(1, 2);
    clients(R, 2, [[3, 4], [5, 2]]);
  },
  tienda(R, w, h) {
    shopBase(R, w, h);
    R.put("shelf", 1, 4, 1, 1);
    R.put("rug", 2, 4, 3, 1);
    clients(R, 1, [[3, 4]]);
  },
  perruqueria(R, w, h) {
    R.put("mirror", 1, 0.6, w - 2, 0.4);
    for (let x = 1.5; x < w - 2; x += 2) R.put("barber", x - 0.3, 1.2, 0.6, 0.6);
    R.put("counter", w - 3, h - 3, 2, 1);
    R.put("register", w - 2.4, h - 2.8, 0.5, 0.45);
    R.keeper(2.5, 2.4);
    R.put("sofa", 1, h - 3, 2, 1);
    R.put("coatrack", w - 2.2, h - 4.4, 0.4, 0.4);
    R.back(w - 2, 2);
    if (R.r(3) < 0.7) R.person("cliente", 1.5, 1.5, { exact: true, sit: true, face: [0, -1] });
    if (R.r(4) < 0.5) R.person("cliente", 1.5, h - 2.6, { exact: true, sit: true, face: [0, -1] });
  },
  bugaderia(R, w, h) {
    for (let x = 1; x <= w - 2; x++) R.put("washer", x, 1);
    R.put("washer", w - 2, 2); R.put("washer", w - 2, 3);
    R.put("pew", 1, 4, 3, 1);
    R.put("bin", 4.3, 4.3, 0.4, 0.4);
    R.back(1, 2);
    if (R.r(3) < 0.6) R.person("cliente", 2.5, 4.45, { exact: true, sit: true, face: [0, -1] });
  },
  apuestas(R, w, h) {
    R.put("screen", 1, 0.6, w - 2, 0.4);
    for (const x of [1, 3, 5]) R.put("terminal", x, 2);
    R.put("slot", w - 2, 1); R.put("slot", w - 2, 2); R.put("slot", w - 2, 3);
    R.put("counter", 1, h - 3, 2, 1);
    R.keeper(1.5, h - 1.5);
    R.back(w - 2, h - 3);
    for (let k = 0; k < 3; k++) if (R.r(5 + k) < 0.6) R.person("jugador", 1.5 + k * 2, 3.1, { exact: true, face: [0, -1] });
  },
  oficina(R, w, h) {
    R.put("counter", 1, 2, 3, 1);
    R.keeper(2, 1.5);
    R.put("desk", w - 4, 2, 2, 1); R.put("computer", w - 3.5, 2.3, 0.4, 0.4);
    R.put("chair", w - 3.3, 3.1, 0.4, 0.4);
    R.put("plant", w - 2, 1); R.put("plant", 1, h - 3);
    R.put("sofa", w - 4, h - 3, 2, 1);
    R.put("cooler", w - 2, h - 3.6, 0.6, 0.6);
    R.put("coatrack", 1.2, 3.4, 0.4, 0.4);
    R.put("bin", w - 3.3, 3.5, 0.35, 0.35);
    R.put("rug", 3, 4, 3, 1);
    R.back(w - 2, 3);
    clients(R, 1, [[2, 4]]);
  },
  compro(R, w, h) {
    R.put("glass", 1, 2, 4, 1);
    R.put("register", 3.7, 2.25, 0.5, 0.45);
    R.keeper(2.5, 1.5);
    R.put("safe", w - 2, 1);
    R.put("shelf", 1, 0.6, 3, 0.4);
    R.back(w - 2, h - 3);
  },
  joyeria(R, w, h) {
    R.put("glass", 1, 2, 4, 1);
    R.keeper(2.5, 1.5);
    R.put("glass", w - 2, 1, 1, 3);
    R.put("mirror", 5, 0.6, 1, 0.4);
    R.put("rug", 2, 3, 3, 1);
    R.back(5, 1);
    clients(R, 1, [[2, 3]]);
  },
  taller(R, w, h) {
    R.put("workbench", 4, 1, 4, 1);
    R.put("tools", 4, 0.6, 4, 0.4);
    R.put("tires", 1, 1); R.put("tires", 2, 1);
    R.put("moto", 2, 4, 2, 1); R.put("moto", 5, 4, 2, 1);
    R.put("boxes", w - 2, h - 3);
    R.keeper(6, 2.5);
    R.back(w - 2, 2);
  },
  almacen(R, w, h) {
    for (const [x, y] of [[2, 2], [5, 2], [2, 5], [5, 5]]) R.put("pallet", x, y, 2, 2);
    R.put("forklift", w - 3, 4, 1, 2);
    R.put("boxes", w - 2, 1);
    R.keeper(w - 3.5, 2.5);
    R.back(1, 1);
  },
  mercat(R, w, h) {
    const cols = [2, 5, 9, 12], rows = [3, 7];
    let k = 0;
    for (const y of rows) for (const x of cols) {
      R.put("stall", x, y, 2, 1);
      if (R.r(30 + k) < 0.85) R.person("vendedor", x + 1, y - 0.45, { exact: true, face: [0, 1] });
      if (R.r(50 + k) < 0.45) R.person("cliente", x + 0.6 + R.r(60 + k) * 0.8, y + 1.55, { exact: true, face: [0, -1] });
      k++;
    }
    R.put("sacks", 1, 1); R.put("crate", w - 2, 1); R.put("crate", w - 2, h - 3);
    R.back(1, h - 3);
  },
  esglesia(R, w, h) {
    const mid = Math.floor(w / 2);
    R.put("altar", mid - 1, 1, 3, 1);
    R.put("candles", mid - 2, 1.3, 0.4, 0.4); R.put("candles", mid + 2.6, 1.3, 0.4, 0.4);
    R.person("mossen", mid + 0.5, 2.5, { exact: true, face: [0, 1] });
    let k = 0;
    for (let y = 4; y <= h - 4; y += 2) {
      R.put("pew", 1, y, mid - 2, 1); R.put("pew", mid + 2, y, w - mid - 3, 1);
      if (R.r(70 + k) < 0.45) R.person("feligres", 1.5 + R.r(80 + k) * (mid - 3), y + 0.45, { exact: true, sit: true, face: [0, -1] });
      if (R.r(90 + k) < 0.3) R.person("feligres", mid + 2.5 + R.r(95 + k) * (w - mid - 4), y + 0.45, { exact: true, sit: true, face: [0, -1] });
      k++;
    }
    R.put("plant", 1, 1); R.put("plant", w - 2, 1);
    R.back(w - 2, h - 3);
  },
};
Object.assign(TEMPLATES, OCIO_TEMPLATES);
Object.assign(ITEM_LOOK, OCIO_LOOKS);
Object.assign(FLOORS, OCIO_FLOORS);
// Los que no tienen plantilla propia usan la de tienda
export const templateFor = kind => TEMPLATES[kind] || TEMPLATES.tienda;
