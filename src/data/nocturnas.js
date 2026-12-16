/* =====================================================================
   TRABAJADORAS DE LA NOCHE — solo datos (siempre igual en servidor y clientes).
   Mujeres adultas (todas pasan de los 25) que hacen la calle por la noche en
   unas esquinas concretas del Barri del Teatre y del Port. Cada una tiene su
   carácter, su vida y sus frases: no son un mueble, son gente del barrio.
   El "rato" se resuelve siempre fuera de cámara (fundido a negro y un texto
   con guasa); aquí no hay nada explícito. Lógica en sim/nocturnas.js.
   ===================================================================== */
import { PLACE } from "./characters.js";
import { ox, oy } from "./ensanche.js";

// A qué horas están en la calle (de 21:30 a 5:30)
export const NOCHE_HORAS = { from: 21.5, to: 5.5 };

export const NOCHE = {
  price: 60,            // lo que cuesta pasar un rato (cada una puede subirlo o bajarlo con "mult")
  heatMult: 0.4,        // un rato quitado de en medio: el calor se queda en un 40 %
  fine: 100,            // multa al cliente si la Local te ve contratar (ordenanza municipal)
  fineHeat: 1.5,        // y el calor que te llevas
  friendLike: 6,        // a partir de aquí te considera de confianza (descuento y chivatazos)
  friendDiscount: 0.75, // precio para los de confianza
  likeMax: 12,
  chatLikeCd: 45,       // s entre charlas que suben la confianza (no vale darle a la E en bucle)
  tabacoPay: 1.6,       // te paga el tabaco a este multiplicador del precio de venta
  // El chulo: aparece algunas noches dando la lata a una de ellas
  chulo: { chance: 0.65, bribe: 60, scareRep: 10, sayEvery: [7, 12], koRep: 1, likeSaved: 4, likeOthers: 1 },
};

// Dónde se ponen (casilla libre más cercana a la indicada; aceras de avenida, lejos de las bandas)
// chulo: dónde se planta el chulo respecto a ella, en casillas (sobre la misma acera)
const at = (x, y) => PLACE.freeNear(ox(x), oy(y));   // casillas del trazado de antes (ver ensanche.js)

export const NOCTURNAS = [
  { id: "noche-yoli", name: "La Yoli", color: "#d4336b", where: at(20, 83), chulo: [1.4, 0], place: "la Avinguda del Port, a la altura del Teatre", mult: 1,
    look: { skin: "#e8bf9a", hair: "#c43b5a", hairStyle: "bun", top: "jacket", jacket: "#1d1d1d", skirt: true, tights: "#2a2a2a", pants: "#1d1d1d", shoes: "#c43b3b", build: "normal", height: 1.02 },
    intro: "Cuarenta y tantos, moño rojo y una chupa de cuero que ha visto más amaneceres que el campanario de Sant Roc. Fue peluquera en Benimaclet hasta que cerró la pelu. Aquí es la veterana: si alguna nueva tiene un problema, primero habla con la Yoli.",
    lines: [
      "¿Tú eres nuevo en el barri? Se te nota en la cara de pasmao, cariño.",
      "Yo antes cortaba el pelo. Ahora corto el rollo a los pesaos, que es casi lo mismo.",
      "Mi hijo estudia Ingeniería en la Politècnica. Ingeniería, ¿eh? Que no se te olvide.",
      "La Local pasa a las doce y a las tres. A las tres vienen con sueño y no miran.",
      "Aquí se viene a lo que se viene, pero con educación. La educación no cuesta nada, rey.",
      "¿Que si tengo frío? Llevo treinta inviernos en esta esquina. El frío me tiene miedo a mí.",
    ],
    rato: [
      "Un rato después sales del portal peinado. Peinado de verdad: raya al lado y un poco de laca. «Deformación profesional», dice la Yoli.",
      "Al rato estás de vuelta en la acera con la sensación de haber ido al psicólogo, al peluquero y a algo más, todo por el mismo precio.",
      "La Yoli te devuelve a la calle con una palmadita en la espalda y un consejo: «Y llama a tu madre, que no te cuesta nada».",
    ] },
  { id: "noche-desi", name: "Desirée", color: "#2ef2dc", where: at(35, 107), chulo: [0, 1.4], place: "la Avinguda del Túria, en el Barri del Teatre", mult: 1.1,
    look: { skin: "#a8724a", hair: "#1a1a1a", hairStyle: "curly", top: "tee", skirt: true, tights: "#a8724a", pants: "#2a2a2a", shoes: "#f0f0f0", build: "delgado", height: 1.04 },
    intro: "Treinta y dos años, canaria de Telde y con una risa que se oye desde la Plaça Redona. Ahorra cada euro para abrir una academia de baile. Ya tiene el nombre: «Desi Dance». El local todavía no.",
    lines: [
      "¡Mi niño! ¿Tú bailas? No me mientas, que lo veo en cómo andas. Tú no bailas.",
      "Cuando abra la academia te hago precio. Bachata los martes, salsa los jueves.",
      "Aquí hace frío, mi amor. En Telde ahora mismo estamos a veinte grados y yo aquí con medias.",
      "Ese coche gris ya ha pasado tres veces. O es un cliente con vergüenza o es un secreta. Ojito.",
      "¿Sabes cuánto cuesta alquilar un bajo en Russafa? Pues eso, por eso estoy aquí.",
    ],
    rato: [
      "Un rato después sales sabiendo dar tres pasos de bachata. Desirée dice que tienes «el ritmo de una lavadora centrifugando». Te lo tomas como un cumplido.",
      "Fundido, risas al otro lado de la pared y, al rato, tú en la acera tarareando una de Juan Luis Guerra sin saber muy bien por qué.",
      "Sales a la calle con la cartera más ligera y la cabeza en Canarias. «Pa la academia», dice Desirée guardando los billetes.",
    ] },
  { id: "noche-vale", name: "Valentina", color: "#b07fe0", where: at(117, 97), chulo: [1.4, 0], place: "la Avinguda dels Tarongers, entrando en El Port", mult: 1.2,
    look: { skin: "#c68e62", hair: "#3a2a20", hairStyle: "long", top: "jacket", jacket: "#6a2a6a", skirt: false, pants: "#2a2a2a", shoes: "#1d1d1d", build: "normal", height: 1.0 },
    intro: "Veintinueve años, de Medellín. Por las mañanas estudia Enfermería y por las noches está aquí, con los apuntes en el bolso. Habla poco, mira mucho y lo apunta todo. Si alguien sabe por dónde se mueve la Local, es ella.",
    lines: [
      "Tengo examen de Farmacología el jueves. Si me vas a hacer perder el tiempo, pregúntame algo de Farmacología.",
      "No me llames «mami». Me llamo Valentina.",
      "Desde aquí veo toda la avenida. La patrulla, los de la Salnitre, los que van y vienen... Todo.",
      "El día que acabe la carrera me vas a ver en La Fe con bata blanca. Y no te voy a cobrar el ibuprofeno.",
      "Aquí hay que tener la cabeza fría. El que se calienta, se quema.",
    ],
    rato: [
      "Un rato después sales con la tensión tomada (12/8, perfecta) y una charla de diez minutos sobre el colesterol. Valentina es muy profesional. En todo.",
      "Fundido a negro. Cuando vuelves a la avenida, Valentina ya está otra vez con los apuntes. «Vete, que tengo que repasar los antibióticos».",
      "Sales más tranquilo de lo que has estado en semanas. Valentina te dice que eso es la oxitocina. Tú asientes como si supieras qué es.",
    ] },
  { id: "noche-nadia", name: "Nadia", color: "#ffb347", where: at(143, 89), chulo: [1.4, 0], place: "la Avinguda del Port, junto al Solar de les Fonts", mult: 0.9,
    look: { skin: "#f0c9a8", hair: "#d9b56a", hairStyle: "ponytail", top: "hoodie", skirt: true, tights: "#2a2a2a", pants: "#3a3a3a", shoes: "#e9e9e9", build: "normal", height: 0.98 },
    intro: "Treinta y cinco años, rumana de Brașov y más valencianista que la estatua de Kempes. Lleva la bufanda del Valencia hasta en agosto. Si hay partido, el barrio entero se entera de cómo va por ella.",
    lines: [
      "¡Amunt Valencia! ¿Tú del Valencia o del otro? Piensa bien lo que contestas.",
      "En Brașov hace más frío que aquí. Esto para mí es primavera.",
      "Mi madre cree que trabajo en un hotel. Y bueno... de noche, con gente que va y viene... Casi.",
      "El año que viene volvemos a Champions. Lo sé. Me lo ha dicho una gitana en el Mercat.",
      "Si viene un pesado, grito «¡Yoli!» y aparece. Esa mujer es mejor que la Local.",
    ],
    rato: [
      "Un rato después sales a la avenida con la bufanda del Valencia al cuello. No sabes cómo ha llegado ahí. Nadia dice que te queda bien.",
      "Fundido a negro. De fondo, la radio con el Carrusel y Nadia gritando un gol. Ha sido un rato intenso. Sobre todo el gol.",
      "Al rato vuelves a la calle sabiendo la alineación del Valencia del 2004 de memoria. Y algo más, pero eso se queda entre Nadia y tú.",
    ] },
  { id: "noche-brenda", name: "Lady Brenda", color: "#ffe08a", where: at(69, 109), chulo: [1.4, 0], place: "el Carrer de la Palla, en el Barri del Teatre", mult: 1.3,
    look: { skin: "#d9a77f", hair: "#d9b56a", hairStyle: "long", top: "jacket", jacket: "#e8336b", skirt: true, tights: "#1d1d1d", pants: "#1d1d1d", shoes: "#ffe08a", build: "fuerte", height: 1.1 },
    intro: "Cincuenta años bien llevados, gaditana y artista: cantó coplas en los cabarés del Carrer de les Barques cuando aquello tenía vida. Tiene más arte en una ceja que medio Benidorm. Las chicas la llaman «la Madrina».",
    lines: [
      "Ay, mi alma, acércate a la luz que te vea... No. Mejor quédate en la sombra.",
      "Yo canté con la Piquer. Bueno, en el mismo pueblo. Bueno, en la misma provincia.",
      "En este barrio, cariño, la que no tiene historia es porque no ha vivido.",
      "A la Yoli no le digas que tiene canas. A mí no me digas que tengo cincuenta. Y todos tan amigos.",
      "Si quieres saber algo del barrio, pregunta. Si quieres que te lo cuente, invita a un cigarrito.",
    ],
    rato: [
      "Un rato después sales del portal con una copla metida en la cabeza que no se va a ir en tres días. Lady Brenda te despide con una reverencia.",
      "Fundido a negro, un abanico que se abre y un «olé» de fondo. Cuando vuelves a la calle, te das cuenta de que te ha contado su vida entera. Y qué vida.",
      "Lady Brenda te devuelve a la acera colocándote el cuello de la chaqueta: «Ea. Ahora ya puedes ir por el mundo».",
    ] },
];

// El chulo: un fanfarrón que intenta cobrarles "protección". Algunas noches aparece junto a una de ellas.
export const CHULO = {
  id: "noche-chulo", name: "El Richi", color: "#c9c9c9",
  look: { skin: "#c68e62", hair: "#1a1a1a", hairStyle: "short", top: "tee", pants: "#2b3a55", shoes: "#f0f0f0", build: "fuerte", beard: "mustache", height: 1.06 },
  intro: "Camiseta de tirantes en diciembre, cadena dorada de bazar y colonia para tres. El Richi va de «protector», pero lo único que protege es su bolsillo.",
  nags: ["¡Venga, que esta noche no has hecho na!", "Aquí la esquina es mía, ¿estamos?", "Mi parte, guapa. Ya.", "¿Tú sabes con quién estás hablando?"],
  lines: ["¿Y tú qué miras, figura? Sigue andando.", "Esto es un negocio, ¿vale? No te metas.", "Aquí el que manda soy yo. Pregunta por ahí."],
  scared: ["Vale, vale... Ya me iba, ¿eh? Ya me iba.", "Esto no se queda así... Bueno, sí. Esta noche sí.", "¡Tranqui, tranqui! Que era broma, hombre."],
  bribed: ["Así me gusta, la gente con cabeza. Hasta mañana, princesas.", "Con esto me tomo algo en el Kebab. Ya no me veis el pelo."],
};

// Frases de ellas cuando el chulo anda cerca
export const CHULO_TENSE = [
  "Ahora no, cariño. Está ese ahí mirando y como me vea contigo, me monta un pollo.",
  "¿Ves al de la camiseta de tirantes? Es el Richi. Viene a cobrar lo que no es suyo.",
  "Mejor sigue andando... O no. Si tienes narices, igual podrías decirle algo.",
];
export const CHULO_THANKS = [
  "¿Has visto cómo ha salido corriendo? ¡Madre mía! Eres un sol. Esto no se me olvida.",
  "Te debo una, y grande. A partir de ahora aquí tienes una amiga.",
  "Ya era hora de que alguien le parase los pies a ese payaso. Gracias, de verdad.",
];

// Cuando intentas regatear (no se regatea con ellas)
export const NO_REGATEO = [
  "¿Regatear? ¿Esto qué es, el Rastro? Venga, circulando.",
  "Mira, cariño, el precio es el precio. Si no te llega, vuelve cuando cobres.",
  "Yo no te pido rebaja cuando compras el pan. Pues eso.",
];
export const NO_MONEY = [
  "Cariño, con eso no llegas ni al taxi. Vuelve cuando tengas.",
  "Sin dinero no hay fiesta. Es la ley del barri.",
];
// Si la Local te pilla contratando
export const POLICE_CATCH = [
  "¡Eh, eh! ¡Policía Local! Documentación, caballero. ¿No sabe que está prohibido? Multa por la ordenanza.",
];
// Pidiéndote un recado: tabaco
export const ASK_TABACO = "¿Llevas tabaco? Se me ha acabado y el estanco ya ha cerrado. Te lo pago bien.";
