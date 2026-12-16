/* =====================================================================
   NOMBRES, ESTILOS Y GENTE para generar el barrio (solo datos).
   Nombres genéricos o inventados, con mezcla de castellano y valenciano.
   ===================================================================== */

// Comercios: nombre del rótulo → tipo de local (decide su interior)
const SHOPS_COMMON = [
  ["Forn de Pa", "forn"], ["Farmàcia", "farmacia"], ["Bar Paco", "bar"], ["Bar La Esquina", "bar"],
  ["Cafeteria Sol", "bar"], ["Locutorio", "locutorio"], ["Fruites i Verdures", "fruteria"], ["Estanc", "estanc"],
  ["Ferreteria", "tienda"], ["Perruqueria Loli", "perruqueria"], ["Kebab", "bar"], ["Bazar", "bazar"],
  ["Papereria", "tienda"], ["Carnisseria", "carnisseria"], ["Tenda 24h", "super"], ["Bar El Cruce", "bar"],
  ["Ultramarins", "super"], ["Pastisseria", "forn"], ["Mercería", "tienda"], ["Bar Manolo", "bar"],
];
export const STYLES = {
  // Casco viejo: fincas bajas y gastadas, ocres y terracotas, balcones con macetas
  antic: {
    floors: [3, 5], shop: 0.5, graffiti: 0.25, lot: [3, 5],
    colors: ["#c9944f", "#b8644a", "#d6a66e", "#e3c9a0", "#c98a7a", "#d9b56a", "#b99c7a"],
    shops: [...SHOPS_COMMON, ["Bodega", "bar"], ["Orxateria", "bar"], ["Tasca", "bar"], ["Llibreria", "tienda"], ["Herbolari", "tienda"]],
    walkers: ["Vecina", "Jubilado", "Turista", "Señora con carro", "Repartidor", "Chaval"],
  },
  // Ensanche: fincas altas y señoriales, piedra clara, tiendas con escaparate
  eixample: {
    floors: [5, 8], shop: 0.55, graffiti: 0.05, lot: [4, 6],
    colors: ["#e6d8c3", "#d8cfc0", "#cfc3ae", "#e3d3b8", "#c7bba6", "#d9c9b0"],
    shops: [["Farmàcia", "farmacia"], ["Cafeteria Sol", "bar"], ["Òptica", "tienda"], ["Banc", "oficina"],
            ["Immobiliària", "oficina"], ["Gestoria", "oficina"], ["Floristeria", "tienda"], ["Boutique Clara", "tienda"],
            ["Pastisseria", "forn"], ["Autoescola", "oficina"], ["Supermercat", "super"], ["Forn de Pa", "forn"]],
    walkers: ["Señora bien", "Oficinista", "Estudiante", "Madre con carrito", "Paseante", "Repartidor"],
  },
  // Residencial: bloques de los 80-90, colores pastel, poca tienda
  residencial: {
    floors: [4, 7], shop: 0.3, graffiti: 0.1, lot: [4, 6],
    colors: ["#9fb3c2", "#d4a5a5", "#a8b59a", "#e0cfa0", "#c2b4d0", "#e6c9b0"],
    shops: [["Supermercat", "super"], ["Farmàcia", "farmacia"], ["Forn de Pa", "forn"], ["Clínica Dental", "oficina"],
            ["Bar La Plaça", "bar"], ["Perruqueria", "perruqueria"], ["Bugaderia", "bugaderia"], ["Fruteria", "fruteria"]],
    walkers: ["Vecina", "Madre con carrito", "Jubilado", "Chaval", "Paseante con perro", "Estudiante"],
  },
  // Barrio obrero: ladrillo de los 60-70, aluminio, ropa tendida, bares y apuestas
  obrer: {
    floors: [5, 8], shop: 0.48, graffiti: 0.35, lot: [3, 5],
    colors: ["#a8644a", "#b5735a", "#9c5a44", "#c2876a", "#b0806a", "#c9a080"],
    shops: [...SHOPS_COMMON, ["Bar Los Amigos", "bar"], ["Apuestas", "apuestas"], ["Bugaderia", "bugaderia"], ["Bar Toni", "bar"]],
    walkers: ["Vecino", "Vecina", "Obrero", "Chaval", "Jubilado", "Señora con carro"],
  },
  // Zona del puerto: naves, talleres y almacenes, poca gente y poca vigilancia
  industrial: {
    floors: [1, 2], shop: 0.75, graffiti: 0.6, lot: [5, 9],
    colors: ["#8a8780", "#9a948a", "#7d8a8f", "#a09a8a", "#8f8070"],
    shops: [["Talleres Ribes", "taller"], ["Desguace Hnos. Peris", "almacen"], ["Nau en lloguer", "almacen"],
            ["Magatzem de Fruita", "almacen"], ["Serralleria", "taller"], ["Recanvis Auto", "tienda"],
            ["Bar El Port", "bar"], ["Ferralla", "almacen"], ["Fusteria Metàl·lica", "taller"], ["Transports Mari", "almacen"]],
    walkers: ["Obrero", "Camionero", "Mecánico", "Repartidor"],
  },
};

// Tipo de local de los edificios con nombre propio del núcleo y especiales
export const NAMED_KIND = {
  "Bar Casa Pepe": "bar", "Taller Moto": "taller", "Compro Oro": "compro", "Joyería Amparo": "joyeria",
  "Mercat Municipal": "mercat", "Parròquia de Sant Roc": "esglesia",
};

export const SIGN_COLORS = ["#2f7d4f", "#6a2c3a", "#1d1d1d", "#2a4f8a", "#8a5a1f", "#444444", "#7a2e2e", "#3d6b6b"];

// Colores sueltos (edificios especiales o sin estilo)
export const FACADE_COLORS = [
  "#c9944f", "#d8cfc0", "#b8644a", "#d6a66e", "#e3c9a0", "#c98a7a",
  "#a8b59a", "#d9b56a", "#e6d8c3", "#b99c7a", "#9fb3c2", "#d4a5a5",
];

export const ALLEY_NAMES = [
  "Carreró de la Lluna", "Carreró del Fum", "Carreró Fosc", "Carreró de les Rates",
  "Carreró del Silenci", "Carreró Estret", "Carreró dels Morts", "Carreró de l'Oli",
  "Carreró del Gat Negre", "Carreró de la Bassa",
];

// Colores de ropa de los peatones según su tipo
export const WALKER_COLORS = {
  "Vecina": "#d4c15a", "Vecino": "#a58ad4", "Jubilado": "#8a8a8a", "Estudiante": "#5a8ad4",
  "Repartidor": "#5ad4b0", "Turista": "#e3e3e3", "Señora con carro": "#c27a9a", "Chaval": "#d47a5a",
  "Madre con carrito": "#7ab0a0", "Obrero": "#d49a3a", "Paseante": "#9a7a5a", "Paseante con perro": "#7a9a5a",
  "Señora bien": "#b05a7a", "Oficinista": "#4a5a7a", "Camionero": "#6a7a4a", "Mecánico": "#3a4a6a",
};

export const CAR_COLORS = [
  "#c43b3b", "#d9d6cf", "#3d5f8f", "#9a9a9a", "#5d7d4a", "#2b2b2b",
  "#e0c050", "#7a3b6b", "#b0b8c0", "#8a5a3a", "#3a7a8a", "#f2f2f2",
];

/* ---------- Gente del barrio que no es contacto: para dar vida ---------- */
// name: cómo se les ve; colors: ropa; lines: lo que dicen si les hablas
export const ROLES = {
  terraza:   { names: ["Cliente de la terraza", "Parroquiano", "Pareja en la terraza"], colors: ["#7a6a9a", "#5a8a7a", "#9a6a5a", "#4a6a8a"],
               lines: ["Aquí se está de lujo con este solecito.", "Otra caña y me voy, que me esperan.", "¿Has visto el partido? Qué desastre.", "No te sientes, que viene mi cuñado."] },
  fumador:   { names: ["Fumando en la puerta", "Dependiente"], colors: ["#3a3a3a", "#6a5a4a", "#e0e0e0"],
               lines: ["Cinco minutos y para dentro, que el jefe me mata.", "¿Tienes fuego? Da igual, ya tengo.", "Hoy no entra nadie. Ni a la de tres."] },
  banco:     { names: ["Jubilado", "Jubilada", "Vecina del banco"], colors: ["#8a8a8a", "#7a6a8a", "#a08a7a"],
               lines: ["En mis tiempos esto eran huertas, chaval.", "Aquí sentado me entero de más que con la tele.", "Ten cuidado, que te veo venir.", "Mi nieto estudia, no como otros."] },
  parada:    { names: ["Esperando el bus"], colors: ["#5a6a8a", "#8a5a6a", "#6a8a5a"],
               lines: ["El 19 tarda una eternidad.", "Si no viene en cinco minutos, me voy andando.", "Llego tarde otra vez, verás."] },
  orxater:   { names: ["Orxatera"], colors: ["#f2e6c8"],
               lines: ["¡Orxata fresqueta! ¡De Alboraia, de la bona!"] },
  domino:    { names: ["Jubilado del dominó", "Jubilada del dominó"], colors: ["#8a8a8a", "#6a5a4a", "#7a6a8a"],
               lines: ["¡Cierro! ...Ay no, que no cierro.", "Shhh, que estoy contando fichas.", "Cuarenta años jugando aquí y el Paco sigue haciendo trampas.",
                       "¿Sabes jugar? Pues mira y aprende, que esto no se enseña en la universidad.", "¡Doble seis! ¡Toma ya, Vicenta!"] },
  crio:      { names: ["Críos jugando", "Chiquillo"], colors: ["#d45a5a", "#5ad46a", "#5a8ad4", "#d4c15a"],
               lines: ["¡Pásala, pásala!", "Mi madre dice que no hable con desconocidos.", "¿Juegas? Te toca de portero."] },
  perro:     { names: ["Paseando al perro"], colors: ["#7a9a5a", "#9a7a5a"],
               lines: ["No muerde, solo es un poco pesado.", "Cada mañana la misma vuelta. Él manda."] },
  musico:    { names: ["Músico callejero"], colors: ["#b05ad4"],
               lines: ["Una moneda para el arte, jefe.", "Me sé todas las de Nino Bravo. Todas."] },
  chavales:  { names: ["Chavales del solar"], colors: ["#3a3a3a", "#6a3a3a", "#3a5a6a"],
               lines: ["¿Qué miras?", "Aquí no hay nada que ver, tira.", "Si buscas algo, pregunta en el carreró."] },
  mecanico:  { names: ["Mecánico", "Operario"], colors: ["#3a4a6a", "#4a4a4a"],
               lines: ["Si traes la moto, te la miro. Si no, no me distraigas.", "Esto antes daba trabajo a medio barrio."] },
  barrendero:{ names: ["Barrendero"], colors: ["#e07a2a"],
               lines: ["Si la gente no tirara tanta mierda al suelo...", "Turno de mañana, turno de tarde. Siempre igual."] },
  aguador:   { names: ["Aguador", "Vigía"], colors: ["#2a2a2a", "#4a3a5a", "#3a4a3a"],
               lines: ["¡Agua, agua! ...Ah, no, falsa alarma.", "Yo aquí miro. Si viene la Local, silbo.", "No te pares aquí mucho rato, que cantas."] },
  // miembros de las bandas de barrio (nombre, color y frases salen de data/gangs.js)
  banda:     { names: ["Miembro de la banda"], colors: ["#3a3a3a"],
               lines: ["Este barrio tiene dueño.", "¿Buscas algo? Pregunta al jefe."] },
  colgado:   { names: ["Colgado", "Tipo con chándal"], colors: ["#6a6a4a", "#5a4a4a", "#4a5a6a"],
               lines: ["Eh, tú, ¿tienes algo? Lo que sea.", "Tengo un móvil que me he encontrado. Te lo dejo baratito.", "No he dormido desde el jueves, tío."] },
  // dentro de los locales
  dependiente:{ names: ["Dependiente", "Dependienta"], colors: ["#3d6b6b", "#6a2c3a", "#2a4f8a", "#5a5a5a"],
               lines: ["¿Qué le pongo?", "Buenas. Mire lo que quiera.", "Hoy está la cosa floja."] },
  camarero:  { names: ["Camarero", "Camarera"], colors: ["#f0f0f0", "#1d1d1d"],
               lines: ["¿Qué va a ser? ¿Una caña?", "Aquí se paga al pedir, que ya me han hecho más de un sinpa.", "El almuerzo hasta las once y media."] },
  cliente:   { names: ["Cliente", "Parroquiano", "Vecina comprando"], colors: ["#7a6a9a", "#5a8a7a", "#9a6a5a", "#a08a7a"],
               lines: ["Estoy esperando turno.", "Aquí lo tienen todo más barato que en el súper.", "¿Usted también viene a por lo de siempre?"] },
  jugador:   { names: ["Jugador"], colors: ["#4a4a4a", "#6a5a4a"],
               lines: ["Hoy me sale la combinada, lo noto.", "Tres euros al Valencia. Ganador. Seguro."] },
  feligres:  { names: ["Feligresa", "Feligrés"], colors: ["#3a3a3a", "#5a4a6a"],
               lines: ["Shhh. Respeta, que esto es la casa del Señor.", "Vengo a rezar por mi nieto. Que falta le hace."] },
  mossen:    { names: ["Mossén Vicent"], colors: ["#1a1a1a"],
               lines: ["Aquí la puerta está abierta para todos, hijo. Para todos.", "Si necesitas hablar, ya sabes dónde estoy."] },
  vendedor:  { names: ["Vendedora del mercado", "Vendedor del mercado"], colors: ["#e0e0e0", "#c27a5a"],
               lines: ["¡Mira qué tomates! ¡Del terreno!", "Bien de precio, bien de todo.", "¿Qué te pongo, guapo?"] },
  vecino:    { names: ["Vecino", "Vecina"], colors: ["#a58ad4", "#d4c15a"],
               lines: ["El ascensor lleva roto desde marzo.", "No me suena tu cara. ¿Vienes a ver a alguien?", "Buenas. Cierra la puerta al salir, que entra el gato."] },
  mecanicoIn:{ names: ["Mecánico"], colors: ["#3a4a6a"],
               lines: ["Pásame la llave del diez. ¿No? Pues apártate.", "Esto lleva aquí desde el verano. El dueño no aparece."] },
  // el calabozo (data/jail.js, sim/jail.js)
  preso:     { names: ["El Chepa", "Toni «Cuchara»", "Rulo", "El Moñas", "Paco «Ruedas»", "Josete", "Kevin", "Vicentet"],
               colors: ["#6a6a6a", "#8a4a3a", "#3a5a7a", "#7a7a4a", "#5a3a5a", "#2a2a2a"],
               lines: ["Yo aquí estoy por error, ¿eh? Como todos.", "Tres días por un patinete. ¡Un patinete!",
                       "Si te pregunta el de guardia, tú no has visto nada.", "El café de aquí sabe a calcetín.",
                       "La primera vez cuesta. Luego ya conoces a todo el mundo.", "¿Tú qué has hecho? No, no me lo digas."] },
  guardia:   { names: ["Agente de guardia"], colors: ["#9fc3e8"],
               lines: ["Siéntate y no des guerra.", "Aquí se está tranquilito o se está más tiempo.", "Ni me mires, que estoy con el papeleo."] },
  operario:  { names: ["Operario"], colors: ["#d49a3a", "#4a4a4a"],
               lines: ["Aquí se carga y se descarga. Nada más.", "No se puede estar aquí sin chaleco."] },
};
