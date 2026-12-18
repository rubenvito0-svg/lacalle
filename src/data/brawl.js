/* =====================================================================
   ROCES DE LA CALLE: lo que se dice la gente al cruzarse y quién se pega
   SOLO datos. La lógica está en sim/brawl.js.
   ===================================================================== */

// Saludos al cruzarse (el primero lo dice uno y el otro contesta)
export const GREETS = [
  "¡Bon dia!", "¿Qué pasa, nano?", "¡Hombre! ¿Cómo va?", "¡Ei, xiquet!", "Buenas...", "¡Adéu, guapa!",
  "¿Y tu madre, bien?", "¡Cuánto tiempo!", "¿Vas al mercado?", "¡Bona vesprada!",
];
export const GREET_REPLIES = [
  "¡Bon dia!", "Aquí, tirando.", "¡Ei! Recuerdos a casa.", "¡Hasta luego!", "Bien, bien, ¿y tú?",
  "¡Ves en compte!", "¡Muy buenas!", "Ahí vamos...",
];

// Roces: un empujón, una mirada... (lo de "cap de suro" es cabeza de corcho, en valenciano)
export const INSULTS = [
  "¡Mira por dónde vas!", "¡Cap de suro!", "¿Tú qué miras?", "¡Que me has pisado, melón!",
  "¡Espabila, pasmao!", "¡Gamberro!", "¡Vaya tela contigo!", "¡Ve a pastar!", "¡Bocachancla!",
  "¡Atontao!", "¡Me cago en la mar!",
];
export const INSULT_REPLIES = [
  "¿Perdona? ¡El que mira eres tú!", "¡Tu padre, por si acaso!", "¡Calla, merluzo!", "¡Bocazas!",
  "¡A que te meto!", "¡Ves-te'n a la merda!", "¿Qué pasa, quieres algo?", "¡Sigue andando, anda!",
];

// Cuando la cosa se calienta del todo
export const FIGHT_STARTS = ["¡Ahora vas a ver!", "¡Ven aquí si tienes huevos!", "¡Te voy a dar una...!", "¡Ya está bien!"];
export const PUNCH_SFX = ["¡Pum!", "¡Zas!", "¡Plaf!", "¡Toma!", "¡Paf!"];
export const WIN_LINES = ["¡Y no vuelvas!", "¡Para que aprendas!", "¡Esto es mi barrio!", "¿Quién manda ahora?"];
export const QUIT_LINES = ["¡Bah, no vales la pena!", "¡Ya nos veremos!", "¡Vale, vale, tranqui!"];
export const CROWD_LINES = ["¡Pelea, pelea!", "¡Separadlos!", "¡Que llamo a la Policía!", "¡Ay, mare meua!", "¡Dejadlo ya!", "¡Dale, dale!"];

// Al pegarles el jugador
export const VICTIM_SCARED = ["¡Socorro!", "¿Pero qué haces, loco?", "¡Ay! ¡Que alguien llame a la Policía!", "¡Déjame en paz!", "¡Mare meua!"];
export const VICTIM_ANGRY = ["¿A mí? ¡Ahora verás!", "¡Te has equivocado de persona!", "¡Te vas a enterar!", "¿Me pegas? ¡Ven aquí!"];

// El que te perseguía se rinde (te has escapado o te has metido en un local)
export const GIVE_UP_LINES = ["¡Corre, corre, cobarde!", "¡Ya te pillaré!", "¡Eso, vete a casa con tu madre!", "¡Como te vuelva a ver...!", "¡Gallina!"];
// Los de una banda saliendo a defender a su colega
export const BACKUP_LINES = ["¡Eh! ¡Que es de los nuestros!", "¿A mi colega? ¡Ahora verás!", "¡A por él!", "¡Nadie toca a la banda!", "¡Te has equivocado de barrio!"];

// Quién se pega si hace falta (probabilidad de devolverla) según el tipo de peatón o de gente parada.
// Lo que no está aquí: 0.1. Con 0 no se pega nunca (huye o se queda quejándose).
export const TEMPER = {
  "Chaval": 0.85, "Obrero": 0.6, "Camionero": 0.75, "Mecánico": 0.6, "Repartidor": 0.45, "Estudiante": 0.25,
  "Vecino": 0.2, "Paseante": 0.15, "Oficinista": 0.1,
  "Jubilado": 0, "Vecina": 0, "Señora con carro": 0, "Madre con carrito": 0, "Turista": 0, "Señora bien": 0,
  "Paseante con perro": 0.05, "Barrendero": 0.3, "Vecina con carro": 0, "Señora": 0, "Vecino del 3º": 0.15,
  // gente parada (por rol)
  chavales: 0.8, banda: 0.9, aguador: 0.6, colgado: 0.35, fumador: 0.3, terraza: 0.15, parada: 0.1,
  banco: 0, crio: 0, perro: 0.05, mecanico: 0.5, mecanicoIn: 0.5, operario: 0.45, barrendero: 0.3, camarero: 0.3,
  musico: 0.05, feligres: 0, mossen: 0, dependiente: 0.15, cliente: 0.15, jugador: 0.4, vendedor: 0.25, vecino: 0.15,
  nocturna: 0.35, chulo: 0.95,   // trabajadoras de la noche y el chulo (data/nocturnas.js)
};

// Ajustes
export const BRAWL = {
  scanPeriod: 0.3,     // cada cuánto se buscan cruces entre la gente (s)
  meetR: 30,           // distancia a la que dos personas "se cruzan" (px)
  nearPlayerR: 900,    // solo hay roces cerca de algún jugador (lo que no ve nadie da igual)
  meetCd: [35, 70],    // tras un cruce, cuánto tarda en volver a pararse con alguien (s)
  greet: 0.32,         // probabilidad de saludo al cruzarse
  insult: 0.2,         // probabilidad de roce (si no hay saludo)
  escalate: 0.25,      // si los dos son de pegarse, probabilidad de que el roce acabe a golpes
  fightMax: 9,         // una pelea entre NPC no dura más de esto (s)
  punchGap: [0.55, 0.95],
  dmg: [12, 24],       // daño de un golpe (cada uno tiene 100)
  playerDmg: [20, 32], // los golpes del jugador
  playerCd: 0.42,      // entre golpe y golpe del jugador (s)
  playerReach: 40,     // alcance del puñetazo (px)
  downT: 4,            // tiempo en el suelo tras perder (s)
  fleeT: 7,            // huyendo después (s)
  chaseSpeed: 120,     // corriendo detrás del jugador (el jugador va a 150: si corres sin pararte, te escapas)
  chaseR: 320,         // a esta distancia se rinden y vuelven a su sitio (px)
  backupR: 320,        // los de una banda que estén así de cerca salen a defender a su colega (px)
  backupMax: 3,        // como mucho, cuántos se meten
  maxOnPlayer: 4,
  backupSlow: 2.2,     // los que vienen a ayudar pegan así de menos seguido      // peleas a la vez contra el mismo jugador
  hpRegen: 5,          // vida que se recupera por segundo cuando no hay pelea
  heatPunch: 18,       // calor por pegar a alguien (más por cada testigo)
  heatWitness: 6,
};
