/* =====================================================================
   CHARLA CON LA GENTE DEL BARRIO: SOLO datos (textos y ajustes).
   La lógica está en sim/charla.js. Grupos de gente:
     mayores · vecinos · curritos · jovenes · pijos · turistas · calle · crios
   ===================================================================== */

// Qué grupo es cada peatón (por nombre) y cada persona parada (por rol)
export const GROUP_OF = {
  "Jubilado": "mayores", "Jubilada": "mayores", "Señora con carro": "mayores", "Vecina con carro": "mayores", "Señora": "mayores",
  banco: "mayores", feligres: "mayores", mossen: "mayores",
  "Vecina": "vecinos", "Vecino": "vecinos", "Paseante": "vecinos", "Madre con carrito": "vecinos", "Paseante con perro": "vecinos",
  "Vecino del 3º": "vecinos", terraza: "vecinos", fumador: "vecinos", parada: "vecinos", cliente: "vecinos", perro: "vecinos", vecino: "vecinos",
  "Obrero": "curritos", "Camionero": "curritos", "Mecánico": "curritos", "Repartidor": "curritos", "Barrendero": "curritos",
  mecanico: "curritos", mecanicoIn: "curritos", operario: "curritos", barrendero: "curritos", camarero: "curritos", dependiente: "curritos",
  "Chaval": "jovenes", "Estudiante": "jovenes", chavales: "jovenes",
  "Señora bien": "pijos", "Oficinista": "pijos",
  "Turista": "turistas",
  aguador: "calle", colgado: "calle", banda: "calle", jugador: "calle", musico: "calle", vendedor: "calle",
  crio: "crios",
};

// Palique: frases de cada grupo (se van rotando por persona)
export const TALK = {
  mayores: [
    "Cuando yo era joven, aquí había una vaquería. Te lo juro por mi difunto.",
    "¿Tú sabes lo que vale ahora un kilo de tomates? ¡Un atraco!",
    "Mi nieto dice que va a ser «influencer». ¿Eso es como un ministro?",
    "En las Fallas del 82 se nos quemó el toldo. Todavía huele a pólvora.",
    "La paella de verdad no lleva chorizo. Que no te engañen, nano.",
    "Yo en este banco me entero de todo. De todo, ¿eh?",
    "Antes nos conocíamos todos. Ahora hay cada pinta por aquí...",
    "Que no se te olvide merendar. Estás muy delgado.",
  ],
  vecinos: [
    "El del cuarto ha vuelto a tender la ropa chorreando. Un día lo denuncio.",
    "¿Has visto el precio de los alquileres? Me voy a vivir a una caja.",
    "Este domingo, paella en casa de mi suegra. Socorro.",
    "Dicen que van a poner un carril bici aquí. Ya veremos.",
    "El bar de la esquina ha cambiado de dueño. La tortilla ya no es lo que era.",
    "¿Tú también has oído la traca de anoche? ¡A las tres de la mañana!",
    "Mi perro se ha comido un calcetín. Otra vez.",
    "Llevo veinte años en este barrio y cada día pasa algo nuevo.",
  ],
  curritos: [
    "Aquí, partiéndome el lomo. Lo de siempre.",
    "El jefe dice que hay crisis. Su coche nuevo no opina lo mismo.",
    "Me quedan tres horas de turno y ya no siento los pies.",
    "¿Sabes de algún curro mejor? Pregunto por un amigo. El amigo soy yo.",
    "El Valencia otra vez de bajón. No sé ni para qué me hago el abono.",
    "Un cortado y un carajillo, eso es lo que me mantiene vivo.",
    "A mi edad, lo único que pido es una siesta como Dios manda.",
  ],
  jovenes: [
    "¿Has visto el vídeo del pavo que se tiró a la fuente de la plaza? Viral, tío.",
    "Mañana tengo examen y no he abierto el libro. Fluyendo.",
    "Este barrio por la noche está brutal. Por el día, un muermo.",
    "Me han dicho que en el solar hay una movida guapa los viernes.",
    "Mi madre dice que si sigo así acabo como tú. ¿Eso es malo?",
    "¿Vas al Mercat? Dicen que la Paqui tiene colonias a precio de risa.",
    "Bro, ese andar tuyo es de película.",
  ],
  pijos: [
    "Perdona, es que tengo una call en cinco minutos.",
    "Este barrio tiene mucho encanto... auténtico, ya sabes.",
    "Me he comprado un ático en L'Eixample. Bueno, mis padres.",
    "¿Conoces algún sitio de brunch decente por aquí? Lo dudo.",
    "Mi coach dice que tengo que hablar con más gente de la calle. Hola.",
    "El pádel me está destrozando la rodilla, pero hay que estar.",
  ],
  turistas: [
    "Sorry... ¿la Ciudad de las Artes? ¿Far? ¿Muy far?",
    "Paella! Sangría! Olé! ...¿Eso se dice aquí?",
    "My friend, ¿dónde está la playa? I see only street.",
    "Very nice barrio. Very... authentic.",
    "Me han robado el móvil ayer. ¿Tú conoces a alguien que...? No, nada.",
    "¡Horchata! I love horchata. Y los fartons.",
  ],
  calle: [
    "Aquí se gana poco, pero se ve mucho.",
    "Yo no he visto nada. Nunca veo nada. Es mi superpoder.",
    "Si te preguntan, no me conoces.",
    "La calle te enseña más que el colegio. Y te cobra más caro.",
    "¿Sabes cuál es el secreto? No correr nunca si no te persiguen.",
    "Esta noche va a haber movida. Lo huelo.",
    "Ayer pasó la Local tres veces por aquí. Algo buscan.",
  ],
  crios: [
    "¿Tú eres policía? ¿Y ladrón? ¿Y por qué no?",
    "Mi primo tiene una moto que vuela. De verdad.",
    "¿Me das un euro? Es para... cosas.",
    "¡Pilla, pilla! ...Vale, no juegas.",
  ],
};
// Toques según la hora, la situación o quién eres
export const TALK_NIGHT = [
  "A estas horas solo quedamos los raros. Y tú.", "Qué fresquito se queda por la noche, ¿eh?",
  "Ten cuidado de noche, que por aquí pasa de todo.", "¿No tienes casa o qué? ¡Que son horas!",
];
export const TALK_HOT = [
  "Oye, ¿a ti no te estaba buscando la Local? Tienes cara de eso.",
  "Te veo nervioso. Yo de ti me quitaba de en medio un rato.",
];
export const TALK_FAMOUS = [
  "¡Anda, si eres tú! En el barrio no se habla de otra cosa.",
  "Tú eres el que se mueve tanto por aquí, ¿no? Se oyen cosas.",
];
export const TALK_GANG = "Esos colores... tú eres de {gang}, ¿no? Mejor no me meto.";

/* ---------- Fuego y cigarros ---------- */
export const SMOKERS = new Set(["fumador", "terraza", "chavales", "colgado", "aguador", "banda", "jugador", "operario", "mecanico", "camarero",
  "Obrero", "Camionero", "Mecánico", "Chaval", "Estudiante", "Repartidor", "Barrendero", "barrendero"]);
export const FIRE_YES = ["Toma, fuego. Y no me lo devuelvas encendido.", "Ahí tienes. Clic, clic... ¡ya!", "Venga, fuego. Que hoy estoy generoso."];
export const SMOKE_YES = ["Toma, uno. Pero que sea el último, ¿eh?", "Anda, coge. Que me das pena.", "Te lo doy si me prometes que lo dejas. Mentira, toma."];
export const SMOKE_NO = ["No fumo. Y tú tampoco deberías.", "¿Tengo cara de estanco?", "Lo dejé hace tres años, cuarenta días y seis horas.", "Ni fuego ni nada. Circula."];
export const SMOKE_KID = "¡Que tengo diez años, flipado!";
export const SMOKE_THANKS = ["¡Hombre, gracias! Eres un sol.", "Uf, me salvas la tarde.", "Esto no se olvida, ¿eh?"];
export const SMOKE = { calmHeat: 4, cd: 40, likeGive: 2 };

/* ---------- Preguntar por un sitio ---------- */
export const ASK = [
  { key: "seller", label: "¿Dónde se puede pillar algo?" },
  { key: "buyer",  label: "¿Quién compra cosas sin preguntar?" },
  { key: "home",   label: "¿Hay algún piso en venta por aquí?" },
  { key: "gang",   label: "¿Quién manda en este barrio?" },
  { key: "gig",    label: "¿Dónde se saca un dinerillo?" },
];
export const ASK_DONT_KNOW = ["Ni idea, yo solo vengo a pasear.", "Uf, no sabría decirte. Pregunta a otro.", "¿Y yo qué sé? ¿Tengo cara de guía turística?"];
export const ASK_TOURIST = "Sorry, I am tourist. No sé ni dónde está mi hotel.";
export const ASK_SHY = "¿Y eso para qué lo quieres saber tú? Mejor no me meto.";   // gente honrada si preguntas por trapicheo

/* ---------- Ligar ---------- */
export const FLIRT_LINES = ["¿Vienes mucho por aquí?", "Perdona, se te ha caído... la sonrisa.", "Oye, ¿tú y yo no nos conocemos de algo?",
  "Tienes pinta de saber dónde se come la mejor paella.", "No soy de pedir números, pero el tuyo me lo apuntaba."];
export const FLIRT_YES = ["Jajaja, vaya morro tienes. Venga, apunta mi número.", "Mira, me has hecho gracia. Toma, escríbeme.",
  "Eres un caso... Vale, pero invitas tú a la horchata."];
export const FLIRT_NO = ["Ni en tus mejores sueños, chato.", "Tengo pareja. Y un hermano que boxea.", "¿Eso te funciona con alguien?",
  "Jajaja, no. Pero gracias por las risas.", "Lo siento, hoy no. Ni mañana."];
export const FLIRT_ANGRY = ["¡Que me dejes en paz, pesado!", "¡Como no te vayas llamo a alguien!"];
export const FLIRT_TAKEN = "Ya tienes mi número, ¿eh? Escríbeme, no me ligues otra vez.";
// Mensajes de un ligue un rato después (a veces con chivatazo: {rumor})
export const LIGUE_MSGS = [
  "Oye, me lo pasé bien hablando contigo. Por cierto: {rumor}",
  "¿Qué haces? Yo aburrida/o. Ah, me han contado una cosa: {rumor}",
  "Te debo una horchata. Y un aviso: {rumor}",
];
export const FLIRT = { base: 0.28, perLike: 0.05, perRep: 0.012, night: 0.08, max: 0.8, cd: 90, repFirst: 3 };

/* ---------- Amenazar ---------- */
export const THREAT_LINES = ["Suelta la pasta y aquí no ha pasado nada.", "O me das algo o te arreglo la cara.", "¿Ves este puño? Pues imagínate."];
export const THREAT_PAY = ["¡Vale, vale! Toma, pero no me hagas nada...", "¡Llévatelo todo! ¡Por favor!", "Toma, toma... ¡Qué barrio, Dios mío!"];
export const THREAT_FIGHT = ["¿Amenazarme a mí? ¡Ahora verás!", "¡Tú no sabes con quién te metes!", "¡Venga, a ver si tienes huevos!"];
export const THREAT_CALL = "Huye gritando y se pone a llamar por el móvil. Eso va a ser la Local...";
export const THREAT_RICH = new Set(["Señora bien", "Oficinista", "Turista"]);
export const THREAT = { heat: 22, money: [3, 18], richMoney: [12, 40], fightTemper: 0.5, callPolice: 0.3 };

/* ---------- Rumores y chivatazos ---------- */
export const RUMOR_PRICE = 5;      // si aún no te conoce, la información se paga
export const RUMOR_GOOD = new Set(["mayores", "calle"]);   // los que más se enteran (y los primeros que se lo cuentan a la Local)
export const RUMOR_ASK = ["Algo he oído, sí... pero la información vale dinero.", "Uy, si yo te contara... ¿Qué me das?"];

/* ---------- Favores pequeños ---------- */
export const FAVORS = {
  mayores:  [["Ayudarle con las bolsas", "¡Ay, qué majo! Ya no quedan jóvenes como tú."], ["Acompañarle a cruzar", "Gracias, hijo. Con estos coches una ya no sabe."]],
  vecinos:  [["Sujetarle el perro un momento", "¡Gracias! Si se te escapa, no le digas que he sido yo."], ["Echarle una carta al buzón", "¡Me salvas! Es la de Hacienda, no la pierdas."]],
  curritos: [["Echarle una mano a descargar", "Eso es currar, sí señor. Te debo una caña."], ["Vigilarle la furgoneta", "Gracias, tío. Aquí te la vacían en un minuto."]],
  jovenes:  [["Prestarle 1 € para el bus", "¡Crack! Mañana te lo devuelvo. O pasado.", 1], ["Enseñarle a hacer un caballito", "¡Brutal! Se lo voy a enseñar a todo el insti."]],
  pijos:    [["Ayudarle a aparcar", "Ah, gracias. El sensor ese no se calla nunca."], ["Recomendarle un bar", "¡Qué auténtico! Lo subo a stories."]],
  turistas: [["Hacerle una foto", "Thank you, friend! ¡Muy bien foto!"], ["Explicarle el metro", "Ahhh, ¡ahora sí! Muchas gracias."]],
  calle:    [["Vigilarle la esquina", "Vale, ahora te debo una. Y eso aquí vale mucho."], ["Pasarle un recado", "Bien hecho. Discreto. Me gusta."]],
  crios:    [["Devolverles el balón", "¡Gracias! ¿Juegas? ...Vale, no."]],
};
export const FAVOR_GIFTS = ["Toma, un caramelo. No me mires así, es lo que tengo.", "Toma unas monedillas para un café.", "Toma, para que te tomes algo."];
export const FAVOR = { cd: 45, npcCd: 300, like: 2, repEvery: 3, tip: [2, 8], tipChance: 0.35 };

/* ---------- Sobornar en un cacheo ---------- */
export const BRIBE = {
  amounts: [20, 50, 120],
  chance: [0.25, 0.45, 0.65],   // según cuánto ofreces
  perRep: 0.01, night: 0.08, fichado: -0.2,
  failFineMult: 2, failRep: 2,
};
export const BRIBE_YES = ["El agente mira a los lados, se guarda los billetes y te da una palmadita. «Circula. No te he visto.»",
  "«Hoy es tu día de suerte.» Los billetes desaparecen en el bolsillo del uniforme."];
export const BRIBE_NO = ["«¿Me estás intentando sobornar? A comisaría no, pero esto te va a salir caro.»",
  "«Muy mal. Muy, muy mal.» Te requisan todo y la multa sube."];

// Ajustes generales
export const CHARLA = { like: { max: 10, talk: 1, talkCd: 25 }, stopWalker: 8, reach: 90 };
