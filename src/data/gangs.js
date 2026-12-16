/* =====================================================================
   BANDAS DE BARRIO — solo datos. La lógica está en sim/gangs.js.
   Una banda por barrio, indexada por el id del barrio (DISTRICTS):
   "vella", "eixample", "vicent", "teatre", "sequia" y "port".
   Todas son inventadas: nombres, líderes y estética de ficción.
   ===================================================================== */
import { GRID, WALK, PLAZA, DIRT, GRASS, DISTRICTS, oxy } from "./map.js";
import { NPC_DEFS } from "./characters.js";

// Reputación con cada banda: de REP_MIN a REP_MAX
export const GANG_REP = {
  min: -50, max: 100,
  hostile: -15,     // por debajo, sus miembros van a por ti aunque no lleves colores
  known: 10,        // te dan encargos de banda
  trusted: 20,      // encargos mejores
  invite: 35,       // te ofrecen entrar (además hace falta reputación general >= inviteRep)
  inviteRep: 6,
};

// Rangos dentro de la banda (según la reputación con ella)
export const GANG_RANKS = [
  { min: 0,  name: "Novato",       pay: 1 },
  { min: 55, name: "Soldado",      pay: 1.6 },
  { min: 80, name: "Mano derecha", pay: 2.4 },
];

// La parte del día: lo que cobra un miembro al empezar cada día de juego (× rango × banda)
export const GANG_DAILY = 25;
// Al dejar una banda, la reputación con ella cae a esto (y se mosquea)
export const GANG_LEAVE_REP = -20;
// Un miembro con colores que se acerca a gente de una banda rival
export const GANG_TERRITORY = {
  warnR: 110,        // a esta distancia (px) te insultan
  attackR: 60,       // a esta, si ya te han avisado, van a por ti
  warnCd: 25,        // entre un aviso y otro (s)
  tollEvery: 90,     // cada cuánto te reclaman peaje si te paseas por su barrio (s)
  toll: 0.1,         // el peaje: parte de lo que llevas (mín. 10 €)
  tradeRep: -1,      // trapichear en barrio rival siendo de otra banda
};

/* ---------- Las bandas ----------
   colors.shirt/jacket/cap/pants: su ropa (3D y 2D). top: "hoodie", "jacket" o "tee".
   perk: ventaja propia para sus miembros (ver gangPerk en sim/gangs.js).
   rivals: con quién se llevan a muerte; ally: con quién se respetan. */
export const GANGS = {
  vella: {
    name: "Els Gats del Carreró", short: "Els Gats", tag: "GATS", district: "vella",
    colors: { shirt: "#1d1d1d", jacket: "#1d1d1d", cap: "#f2c418", pants: "#2a2a2a", top: "jacket", accent: "#f2c418" },
    leader: { id: "gang-vella", name: "Quimet «el Gat»", color: "#f2c418" },
    members: ["Gat Negre", "Gateta", "El Bigotis", "Mixu", "Sardina"],
    perk: { key: "theft", value: 0.12, text: "Dedos de seda: +12 % en hurtos y al mangar en tiendas" },
    rivals: ["eixample"], ally: "vicent",
    lines: [
      "En Ciutat Vella no se mueve una cartera sin que lo sepamos los Gats.",
      "Siete vidas tiene el gato, y en este carreró las hemos gastado todas.",
      "Miau. Y tú, ¿qué buscas por aquí?",
    ],
    intro: "Quimet, chupa de cuero y gorra amarilla, te mira las manos antes que la cara. «Las manos dicen más que los ojos, xiquet. Las tuyas, de momento, no dicen nada.»",
  },
  eixample: {
    name: "Club Quadrat", short: "el Quadrat", tag: "QUADRAT", district: "eixample",
    colors: { shirt: "#f2f2f2", jacket: "#1e2a4a", cap: "#1e2a4a", pants: "#c9b58a", top: "jacket", accent: "#9fc4ff" },
    leader: { id: "gang-eixample", name: "Borja «el Notari»", color: "#9fc4ff" },
    members: ["Pelayo", "Cuca", "Íñigo", "Tachi", "Jacobo"],
    perk: { key: "pay", value: 2.5, text: "Dividendos: la parte del día es 2,5 veces más gorda" },
    rivals: ["vicent", "vella"], ally: "port",
    lines: [
      "Aquí todo se firma. Bueno, se firma de palabra, que deja menos rastro.",
      "Mi padre tiene tres pisos en esta calle. Yo tengo el resto del negocio.",
      "Los del Mercat huelen a pescado. Nosotros, a dinero.",
    ],
    intro: "Borja se ajusta el jersey sobre los hombros sin dejar de mirar el móvil. «Esto es un club, ¿vale? Sin carnet no se entra. Y el carnet se paga con trabajo.»",
  },
  vicent: {
    name: "Els Rajolers", short: "els Rajolers", tag: "RAJOLERS", district: "vicent",
    colors: { shirt: "#2f8a4a", jacket: "#2f8a4a", cap: "#f28a1e", pants: "#1f5a32", top: "hoodie", accent: "#f28a1e" },
    leader: { id: "gang-vicent", name: "La Nena Puri", color: "#f28a1e" },
    members: ["Rulo", "Toñi", "Chumi", "El Cuqui", "Vane"],
    perk: { key: "buy", value: 0.85, text: "Precio de amigo: los proveedores te cobran un 15 % menos" },
    rivals: ["eixample"], ally: "vella",
    lines: [
      "Nuestros abuelos levantaron este barrio ladrillo a ladrillo. Nosotros lo defendemos igual.",
      "En el Mercat se compra, se vende y se escucha. Sobre todo se escucha.",
      "¿Que si soy de Sant Vicent? Desde la cuna, nene.",
    ],
    intro: "La Nena Puri, chándal verde y uñas naranjas, reparte órdenes entre los puestos del Mercat. «Aquí curramos todos. Si quieres ser de los nuestros, empieza por arremangarte.»",
  },
  teatre: {
    name: "La Butaca Roja", short: "la Butaca", tag: "BUTACA", district: "teatre",
    colors: { shirt: "#b3202a", jacket: "#141414", cap: "#b3202a", pants: "#141414", top: "jacket", accent: "#ff4a55" },
    leader: { id: "gang-teatre", name: "Tino «Teló»", color: "#ff4a55" },
    members: ["Apuntador", "La Diva", "Tramoya", "Bis", "Palco"],
    perk: { key: "punch", value: 1.35, text: "Golpe de efecto: tus puñetazos pegan un 35 % más" },
    rivals: ["sequia"], ally: null,
    lines: [
      "La vida es teatro, colega. Y en este barrio la función la dirijo yo.",
      "¡Silencio en la sala! Que empieza lo bueno.",
      "Aquí todo el mundo apuesta. Los listos apuestan por nosotros.",
    ],
    intro: "Tino hace una reverencia exagerada con el sombrero en la mano. «¡Bienvenido al mejor espectáculo del barrio! Las entradas no se compran: se ganan.»",
  },
  sequia: {
    name: "Les Granotes", short: "les Granotes", tag: "GRANOTES", district: "sequia",
    colors: { shirt: "#8fd14a", jacket: "#3a5a2a", cap: "#8fd14a", pants: "#3a3a3a", top: "hoodie", accent: "#b6ff5a" },
    leader: { id: "gang-sequia", name: "Neus «Granota»", color: "#b6ff5a" },
    members: ["Saltamarges", "Llimac", "Rossa", "Skate", "Pipa"],
    perk: { key: "grow", value: 2, text: "Mà verda: tus plantas crecen el doble de rápido" },
    rivals: ["teatre"], ally: null,
    lines: [
      "Por la acequia corre agua desde los moros. Y por el jardín corre lo nuestro.",
      "Croac. Es la contraseña. Bueno, no lo es, pero queda bien.",
      "Los del Teatre hacen mucho ruido. Nosotras crecemos en silencio.",
    ],
    intro: "Neus baja del skate de un salto sin soltar el porro. «Aquí todo crece si lo cuidas. Las plantas, los colegas... y la confianza. Despacito.»",
  },
  port: {
    name: "Salnitre", short: "Salnitre", tag: "SALNITRE", district: "port",
    colors: { shirt: "#1e3550", jacket: "#e9ff3a", cap: "#1e3550", pants: "#1e3550", top: "vest", accent: "#e9ff3a" },
    leader: { id: "gang-port", name: "Ximo «Àncora»", color: "#e9ff3a" },
    members: ["Garfi", "Boia", "Estiba", "El Mero", "Rem"],
    perk: { key: "fine", value: 0.6, text: "Abogado del muelle: las multas te salen un 40 % más baratas" },
    rivals: ["vella"], ally: "eixample",
    lines: [
      "Del mar llega todo. Y lo que llega, pasa primero por nuestras manos.",
      "Aquí el salitre se te mete en los huesos. Y la lealtad también.",
      "Si se cae algo de un contenedor, no ha sido nadie. ¿Entendido?",
    ],
    intro: "Ximo, brazos como amarras y un ancla tatuada en el cuello, ni se levanta de la caja en la que está sentado. «En el puerto no se pregunta ni se cuenta. Si sabes callar, quizá tengamos trabajo.»",
  },
};
export const GANG_IDS = Object.keys(GANGS);

/* ---------- Dónde paran (siempre igual, sin azar) ----------
   Cada banda tiene dos sitios: donde está el líder con dos de los suyos y un
   carreró con tres más. Coordenadas en casillas; se ajustan a una casilla
   libre por la que se pueda andar. */
const SPOTS = {
  vella:    { leader: oxy(98, 54),  crew: oxy(66, 43) },    // Carreró de les Rates (los dos)
  eixample: { leader: oxy(52, 20),  crew: oxy(64, 31) },    // centro del Eixample y Carreró del Silenci
  vicent:   { leader: oxy(33, 41),  crew: oxy(30, 65) },    // Plaça del Mercat y Carreró del Fum
  teatre:   { leader: oxy(51, 91),  crew: oxy(30, 93) },    // Plaça Redona y Carreró de la Lluna
  sequia:   { leader: oxy(128, 33), crew: oxy(141, 78) },   // Jardí de la Sèquia y Carreró Fosc
  port:     { leader: oxy(137, 95), crew: oxy(97, 116) },   // Solar de les Fonts y Carreró de la Lluna
};

const taken = new Set(NPC_DEFS.map(d => `${d.tx},${d.ty}`));
const walkable = (i, j) => GRID[j] && [WALK, PLAZA, DIRT, GRASS].includes(GRID[j][i]);
function freeNear(i, j) {
  for (let r = 0; r < 8; r++)
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const x = i + di, y = j + dj;
      if (walkable(x, y) && !taken.has(`${x},${y}`)) { taken.add(`${x},${y}`); return [x, y]; }
    }
  return [i, j];
}

// Líderes (se añaden a world.npcs) y miembros (gente parada, world.locals)
export const GANG_LEADERS = [];
export const GANG_MEMBERS = [];
for (const id of GANG_IDS) {
  const G = GANGS[id], S = SPOTS[id];
  const [lx, ly] = freeNear(...S.leader);
  const D = DISTRICTS.find(d => d.id === id);
  GANG_LEADERS.push({ id: G.leader.id, name: G.leader.name, color: G.colors.shirt, gang: id, leader: true,
    place: `su sitio en ${D ? D.name : "el barrio"}`, tx: lx, ty: ly });
  const spots = [freeNear(lx + 1, ly), freeNear(lx - 1, ly + 1)];
  for (let k = 0; k < 3; k++) spots.push(freeNear(S.crew[0], S.crew[1] + k * 2 - 2));
  spots.forEach(([x, y], k) => GANG_MEMBERS.push({
    id: `gm-${id}-${k}`, gang: id, name: `${G.members[k]} (${G.short})`, color: G.colors.shirt, x, y,
    face: k < 2 ? [lx - x || 0, ly - y || 1] : [0, 1],
  }));
}

// Encargos de banda: plantillas (textos con {target}, {place}, {rival})
export const GANG_JOBS = [
  { kind: "paquete", min: 0, reward: [40, 60], gangRep: 4, rep: 1, limit: 90,
    offer: "Hay que llevar un paquete a {target}, en {place}. No lo abras, no lo pierdas y no te pares a charlar.",
    step: "Lleva el paquete de {gang} a {target} ({place})", done: "Recibido. Dile a tu jefe que todo bien." },
  { kind: "cobro", min: 10, reward: [50, 80], gangRep: 5, rep: 1, limit: 120,
    offer: "{target}, en {place}, nos debe pasta y se hace el loco. Ve y que afloje. Si no paga por las buenas, ya sabes.",
    step: "Cobra la deuda de {gang} a {target} ({place})", done: "Vale, vale, ¡toma! Y decidle que ya estamos en paz." },
  { kind: "firma", min: 20, reward: [60, 90], gangRep: 7, rep: 2, limit: 150, rivalRep: -4,
    offer: "Quiero nuestra firma bien grande en territorio de {rival}. Coge el spray y que se enteren de quién manda. Ojo, que si te pillan sus chavales...",
    step: "Pinta la firma de {gang} en territorio de {rival}", done: "¡Firma pintada! Mañana todo el barrio lo comentará." },
  { kind: "vigilar", min: 20, reward: [45, 70], gangRep: 5, rep: 1, limit: 120,
    offer: "Hay movimiento raro en la frontera. Ve a la {place}, quédate un rato mirando y vuelve a contármelo.",
    step: "Vigila la {place} para {gang}", done: "Has visto lo que tenías que ver. Vuelve con la info." },
];

/* ---------- Paredes para la firma y esquinas para vigilar ----------
   En cada barrio, dos paredes (firma) y una esquina (vigilar), siempre las mismas. */
const SPOT_FRAC = { wall: [[0.3, 0.3], [0.72, 0.68]], watch: [[0.5, 0.15]] };
export const GANG_SPOT_DEFS = [];
for (const id of GANG_IDS) {
  const D = DISTRICTS.find(d => d.id === id);
  if (!D) continue;
  for (const type in SPOT_FRAC) SPOT_FRAC[type].forEach(([fx, fy], k) => {
    const [x, y] = freeNear(Math.floor(D.x + D.w * fx), Math.floor(D.y + D.h * fy));
    GANG_SPOT_DEFS.push({ id: `gs-${id}-${type}-${k}`, district: id, type, tx: x, ty: y,
      name: type === "wall" ? `pared de ${D.name}` : `esquina de ${D.name}` });
  });
}
