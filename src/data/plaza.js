/* =====================================================================
   LA PLAÇA DE LA LLUM, donde empiezas — solo datos.
   Para que la zona de inicio tenga vida y algo que hacer nada más llegar:
     - un campito pintado con tiza en la plaza, con porterías de mochilas,
       donde dos críos juegan a la pelota (y tú puedes chutar: sim/plaza.js),
     - el carro de la orxatera (horchata con fartons, para tomar o llevar),
     - jubilados jugando al dominó en la terraza de Casa Pepe, un músico,
       alguien paseando al perro y una bandada de palomas (render).
   Coordenadas: casillas del núcleo (como CORE_LAYOUT), pasadas a píxeles.
   ===================================================================== */
import { T } from "../config.js";
import { coreAt } from "./map.js";

const px = (rx, ry) => { const [x, y] = coreAt(rx, ry); return { x: x * T, y: y * T }; };

// El campito: la mitad este de la plaza, entre la fuente y la acera
const a = px(24.6, 2.05), b = px(29, 6);
export const CAMPO = { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
// Portería (dos mochilas en el suelo) en el lado este; la otra, en el oeste, es la de los críos
const g0 = px(29, 3.25), g1 = px(29, 4.85);
export const PORTERIA = { x: g0.x, y0: g0.y, y1: g1.y };
export const PORTERIA_CRIOS = { x: a.x, y0: g0.y, y1: g1.y };
export const SAQUE = px(26.6, 4.05);
export const BALL_R = 5;

export const FUTBOL = {
  kick: 240,          // velocidad de tu chut (px/s)
  dribble: 120,       // si vas andando encima de ella, la llevas pegada
  friction: 1.5,      // frenado de la pelota (por segundo)
  bounce: 0.55,       // rebote en paredes, árboles y mochilas
  kidSpeed: 62,
  keeperSpeed: 55,
  goalsForRep: 3,     // cada 3 goles (una vez al día) +1 de reputación
};

export const GOAL_LINES = [
  "¡GOOOOOL!", "¡Qué golazo, nano!", "¡Por la escuadra!", "¡Eso es un gol de Kempes!", "¡Toma, toma y toma!",
];
export const SAVE_LINES = ["¡Paradón!", "¡No pasa ni el aire!", "¡Aquí no se marca!"];
export const PASS_LINES = ["¡Toma!", "¡Pásala!", "¡A ti!", "¡Tira, tira!"];

// La orxatera: lo que vende (data/ocio.js CONSUMIBLES)
export const ORXATA_CARTA = ["horchata", "agua", "refresco"];
export const ORXATA_LINES = [
  "¡Orxata fresqueta! ¡De Alboraia, de la bona!",
  "Fartons recién hechos, nano. Mojaditos en orxata, gloria bendita.",
  "Con este calor, o te tomas una orxata o te derrites. Tú mismo.",
  "Mi abuela ya vendía orxata en esta plaza. Y la tuya se la compraba, seguro.",
];

// Las palomas de la plaza (solo dibujo): alrededor de la fuente
export const PALOMAS = { center: px(22.5, 5.6), n: 9, spread: 1.6 * T };
