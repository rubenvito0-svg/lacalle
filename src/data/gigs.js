/* =====================================================================
   CURROS DE LA CALLE — solo datos (siempre igual en servidor y clientes).
   Formas de ganarse unos euros repartidas por todos los barrios. Cada
   sitio (GIG_SPOTS) es de un tipo (GIG_TYPES); la lógica está en sim/gigs.js.

   Modos:
     stand  → te quedas en el sitio y vas ganando poco a poco (como la manta)
     timba  → apuestas a los dados (con opción de hacer trampa)
     fight  → peleas clandestinas: pelear tú o apostar por alguien (de noche)
     race   → carreras ilegales de motos (de noche)
     scrap  → recoger chatarra (y de noche arrancar cobre)
     deliver→ repartos: llevas un pedido a una puerta del barrio a tiempo
   ===================================================================== */
import { PLACE } from "./characters.js";
import { ox, oy } from "./ensanche.js";

export const GIG_TYPES = {
  aparcacoches: { mode: "stand", name: "Aparcacoches", verb: "Ponerte a aparcar coches",
    every: [5, 9], pay: [1, 4], bad: 0.12, badText: "¡Que no te doy nada, gorrilla!", illegal: false, dayOnly: false,
    intro: "Coches buscando sitio todo el rato. Un gesto con la mano, \"¡venga, venga, que cabe!\", y la voluntad." },
  musico: { mode: "stand", name: "Músico callejero", verb: "Tocar la guitarra",
    every: [6, 10], pay: [1, 5], bad: 0.08, badText: "¡Para ya, que tengo la siesta!", illegal: false, visBonus: true,
    intro: "Buen eco y gente de paso. Una guitarra prestada, la funda abierta en el suelo y a ver qué cae." },
  parabrisas: { mode: "stand", name: "Limpiar parabrisas", verb: "Limpiar parabrisas en el semáforo",
    every: [4, 7], pay: [1, 2], bad: 0.18, badText: "¡Quita de mi coche!", illegal: false,
    intro: "Semáforo largo y coches parados. Esponja, rasqueta y mucha cara." },
  limosna: { mode: "stand", name: "Pedir en la puerta", verb: "Sentarte a pedir",
    every: [8, 14], pay: [1, 3], bad: 0.05, badText: "Ponte a trabajar, anda.", illegal: false,
    intro: "Las señoras salen de misa con el monedero abierto. Un vaso de cartón y paciencia." },
  trile: { mode: "stand", name: "Trile", verb: "Montar el trile",
    every: [8, 14], pay: [8, 25], bad: 0.15, badText: "¡Tramposo! ¡Me has timado!", illegal: true,
    intro: "Una caja de cartón, tres cubiletes y una bolita. Tu gancho ya está entre la gente." },
  timba: { mode: "timba", name: "Timba de dados",
    bets: [10, 25, 50], win: 0.45, cheat: { rep: 5, win: 0.7, caught: 0.2 },
    intro: "En la trastienda, humo, una mesa con tapete verde y tres tíos que no quieren perder." },
  peleas: { mode: "fight", name: "Peleas clandestinas", nightOnly: true,
    entry: 20, prize: [60, 120], base: 0.4, perWin: 0.06, max: 0.78, bet: 20,
    intro: "Un corro de gente, billetes en alto y dos tíos sin camiseta. Aquí se pelea por dinero." },
  carreras: { mode: "race", name: "Carreras ilegales", nightOnly: true,
    entry: 30, prize: [100, 160], base: 0.3, perWin: 0.05, max: 0.6, crash: 0.1, bet: 20,
    intro: "Motos trucadas en la avenida, alguien con una linterna da la salida. Aquí se apuesta fuerte." },
  chatarra: { mode: "scrap", name: "Montón de chatarra",
    qty: [1, 2], cd: [90, 140], copper: { qty: [1, 1], base: 0.6 },
    intro: "Hierros, somieres, una lavadora destripada. Para alguien esto es basura; para el Chimo, dinero." },
  reparto: { mode: "deliver", name: "Repartos",
    pay: [8, 14], perTile: 0.35, tip: [0, 6], time: [30, 1.3],
    intro: "Bolsas de comida esperando en la barra y ningún repartidor. \"¿Te sacas unos euros?\"" },
};

// Dónde está cada curro. Se colocan con las ayudas de characters.js (casilla libre más cercana).
// scene: decoración y gente alrededor (la pinta data/scenes.js).
const at = (id, type, district, where, place, scene = null) => ({ id, type, district, where, place, scene });
const DEFS = [
  // Ciutat Vella
  at("musico-llum", "musico", "vella", () => PLACE.zoneSpot("Plaça de la Llum", 0.15, 0.4), "la Plaça de la Llum", { props: ["hat"], locals: [] }),
  at("trile-esglesia", "trile", "vella", () => PLACE.zoneSpot("Plaça de l'Església", 0.2, 0.2), "la Plaça de l'Església", { props: ["crates"], locals: ["cliente", "cliente"] }),
  at("limosna-esglesia", "limosna", "vella", () => PLACE.zoneSpot("Plaça de l'Església", 0.5, 0.95), "la puerta de la Parròquia", { props: ["hat"], locals: [] }),
  at("aparca-gran", "aparcacoches", "vella", () => PLACE.shopIn("vella", ["bar"], 0, ["Bar La Esquina", "Bar Manolo"], true)[0], "el Carrer Gran"),
  at("timba-bodega", "timba", "vella", () => PLACE.shopIn("vella", ["bar"], 0, ["Bodega"], true)[0], "la trastienda de la Bodega", { props: ["crates"], locals: ["jugador"] }),
  at("reparto-kebab-vella", "reparto", "vella", () => PLACE.shopIn("vella", ["bar"], 0, ["Orxateria", "Cafeteria Sol"], true)[0], "la Orxateria"),
  // L'Eixample
  at("aparca-banc", "aparcacoches", "eixample", () => PLACE.shopIn("eixample", ["oficina"], 0, ["Banc"], true)[0], "la puerta del Banc"),
  at("parabrisas-regne", "parabrisas", "eixample", () => PLACE.freeNear(ox(47), oy(21)), "el semáforo de l'Avinguda del Regne"),
  at("musico-boutique", "musico", "eixample", () => PLACE.shopIn("eixample", ["tienda"], 0, ["Boutique Clara", "Floristeria"], true)[0], "la calle de las tiendas de L'Eixample", { props: ["hat"], locals: [] }),
  at("reparto-eixample", "reparto", "eixample", () => PLACE.shopIn("eixample", ["bar"], 0, ["Cafeteria Sol"], true)[0], "la Cafeteria Sol de L'Eixample"),
  // Sant Vicent
  at("trile-mercat", "trile", "vicent", () => PLACE.zoneSpot("Plaça del Mercat", 0.6, 0.7), "la Plaça del Mercat", { props: ["crates"], locals: ["cliente"] }),
  at("reparto-mercat", "reparto", "vicent", () => PLACE.zoneSpot("Plaça del Mercat", 0.9, 0.5), "los puestos del Mercat", { props: ["cart"], locals: [] }),
  at("parabrisas-turia", "parabrisas", "vicent", () => PLACE.freeNear(ox(35), oy(47)), "el semáforo de l'Avinguda del Túria"),
  at("timba-vicent", "timba", "vicent", () => PLACE.shopIn("vicent", ["bar"], 0, ["Bar Los Amigos", "Bar Toni"], true)[0], "la trastienda del bar de Sant Vicent", { props: ["crates"], locals: ["jugador"] }),
  // Barri del Teatre
  at("musico-redona", "musico", "teatre", () => PLACE.zoneSpot("Plaça Redona", 0.8, 0.2), "la Plaça Redona", { props: ["hat"], locals: [] }),
  at("peleas-teatre", "peleas", "teatre", () => PLACE.zoneSpot("Solar del Teatre", 0.6, 0.15), "el Solar del Teatre", { props: ["barrel", "barrel"], locals: ["chavales", "jugador"] }),
  at("reparto-kebab", "reparto", "teatre", () => PLACE.shopIn("teatre", ["bar"], 0, ["Kebab"], true)[0], "el Kebab del Teatre"),
  at("timba-apuestas", "timba", "teatre", () => PLACE.shopIn("teatre", ["apuestas"], 0, null, true)[0], "el fondo de las Apuestas", { props: [], locals: ["jugador"] }),
  at("chatarra-teatre", "chatarra", "teatre", () => PLACE.zoneSpot("Solar del Teatre", 0.95, 0.2), "la esquina del Solar del Teatre", { props: ["scrap"], locals: [] }),
  // La Sèquia
  at("musico-jardi", "musico", "sequia", () => PLACE.zoneSpot("Jardí de la Sèquia", 0.5, 0.1), "el Jardí de la Sèquia", { props: ["hat"], locals: [] }),
  at("aparca-clinica", "aparcacoches", "sequia", () => PLACE.shopIn("sequia", ["oficina"], 0, ["Clínica Dental"], true)[0], "la Clínica Dental"),
  at("reparto-sequia", "reparto", "sequia", () => PLACE.shopIn("sequia", ["super"], 0, null, true)[0], "el Supermercat de La Sèquia"),
  at("parabrisas-tarongers", "parabrisas", "sequia", () => PLACE.freeNear(ox(103), oy(40)), "el semáforo de l'Avinguda dels Tarongers"),
  // El Port
  at("peleas-nau", "peleas", "port", () => PLACE.shopIn("port", ["almacen"], 0, ["Nau en lloguer"], true)[0], "la Nau en lloguer del Port", { props: ["barrel", "crates"], locals: ["operario", "jugador"] }),
  at("carreras-port", "carreras", "port", () => PLACE.freeNear(ox(100), oy(89)), "l'Avinguda del Port", { props: ["scooter", "scooter"], locals: ["chavales"] }),
  at("chatarra-desguace", "chatarra", "port", () => PLACE.shopIn("port", ["almacen"], 0, ["Desguace Hnos. Peris"], true)[0], "el Desguace Hnos. Peris", { props: ["scrap", "scrap"], locals: [] }),
  at("chatarra-ferralla", "chatarra", "port", () => PLACE.shopIn("port", ["almacen"], 0, ["Ferralla"], true)[0], "la Ferralla del Port", { props: ["scrap"], locals: [] }),
  at("chatarra-fonts", "chatarra", "port", () => PLACE.zoneSpot("Solar de les Fonts", 0.2, 0.8), "el Solar de les Fonts", { props: ["scrap"], locals: [] }),
  at("timba-port", "timba", "port", () => PLACE.shopIn("port", ["almacen"], 0, ["Transports Mari", "Magatzem de Fruita"], true)[0], "la nave de los estibadores", { props: ["crates"], locals: ["operario"] }),
];

export const GIG_SPOTS = DEFS.map(d => {
  const [tx, ty] = d.where();
  const T = GIG_TYPES[d.type];
  return { id: `gig-${d.id}`, type: d.type, district: d.district, tx, ty, place: d.place, scene: d.scene,
    name: `${T.name} (${d.place})` };
});

// Timo de la estampita a los peatones (ver sim/street.js): más fácil con jubilados y señoras
export const TIMO = { base: 0.35, easy: ["Jubilado", "Jubilada", "Señora", "Señora con carro", "Vecina con carro", "Señora bien", "Turista"],
  easyBonus: 0.25, pay: [20, 60], cd: 90 };
