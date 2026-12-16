/* =====================================================================
   MISIONES SECRETAS — solo datos. La lógica está en sim/secretas.js.
   No salen en ningún sitio hasta que das con quien las tiene.

   «Los audífonos de José Enrique»: un señor mayor de la plaza ha perdido
   los audífonos y no se entera de nada. Están tirados por el barrio y,
   como pitan cuando no están en la oreja, se les oye de cerca ("piii").
   ===================================================================== */
import { T } from "../config.js";
import { CORE } from "./district.js";
import { ox, oy } from "./ensanche.js";

export const JOSE = "joseenrique";

// Dónde están los audífonos (casillas relativas al núcleo; dx/dy: ajuste fino en px)
export const AUDIFONOS = [
  { id: "izq", name: "el audífono izquierdo", tx: 21, ty: 4, dx: 10, dy: -6,
    found: "¡Anda! Un audífono en el borde de la fuente, todo mojado y pitando como una tetera. Uno menos." },
  { id: "der", name: "el audífono derecho",   tx: 4,  ty: 16, dx: -4, dy: 8,
    found: "Entre las piedras del solar, pitando como loco: ¡el otro audífono! Tiene un pelo de perro pegado. Mejor no preguntar." },
].map(a => ({ ...a, x: ox(a.tx + CORE.x) * T + T / 2 + a.dx, y: oy(a.ty + CORE.y) * T + T / 2 + a.dy }));

export const PICK_R = 22;          // a esta distancia (px) lo coges
export const BEEP_R = 6 * T;       // desde aquí ya se le oye pitar
export const REWARD = { money: 40, rep: 2 };
export const TITLE = "Los audífonos de José Enrique";

// Primera vez que le hablas
export const JOSE_HELLO =
  "¿¿EHHH?? ¿¿QUE SI QUIERO UN PLÁTANO?? ¡NO, GRACIAS, QUE ME DA ARDOR! " +
  "...Ah, que me has dicho «buenos días». ¡PUES NO SÉ QUÉ TIENEN DE BUENOS, NANO! " +
  "¡SOY JOSÉ ENRIQUE, Y NO OIGO NI UN PIMIENTO!";
export const JOSE_ASK =
  "¿¿QUE SI ME HE COMIDO LOS AUDÍFONOS?? ¡NO, HOMBRE, QUE NO SON TURRÓN! ¡LOS HE PERDIDO! " +
  "Esta mañana fui a la FUENTE a mojarme la nuca, y luego al SOLAR a buscar a mi perro Trufo... " +
  "¡que no tengo perro, pero yo qué sé lo que buscaba! Por ahí se me cayeron. " +
  "Cuando no están en la oreja PITAN, así que si oyes un «piii», ¡SON ELLOS! ¿Me los buscas?";
export const JOSE_YES = "¿¿QUE ME VAS A ROBAR LA CARTERA?? ...¡AH, QUE ME LOS BUSCAS! ¡ERES MÁS BUENO QUE EL PAN, NANO! Aquí te espero, dando de comer a las palomas.";
export const JOSE_NO = "¿¿QUE SE ME VE EL CALZONCILLO?? ¡Qué juventud más descarada! ¡En mis tiempos se iba al servicio militar!";

// Mientras los buscas (se van rotando)
export const JOSE_WAIT = [
  "¿¿QUE LA FUENTE ESTÁ EN CUENCA?? ¡No me líes, que la he visto esta mañana!",
  "¿¿CÓMO QUE MI MUJER SE HA IDO CON EL DEL BUTANO?? ...¡Ah, que «sigues buscando»! Vale, vale.",
  "¿¿QUE HAY UN SOLAR EN MARTE?? ¡El de aquí, el de aquí, que tampoco me voy a ir tan lejos con la cadera!",
  "¡Habla más alto, que parece que me cuentas un secreto! ¡¿QUÉ?! ¡¿QUE ES UN SECRETO?! ¡Pues no lo cuentes!",
  "Las palomas me entienden. Bueno, me ignoran igual que tú, pero me ignoran con cariño.",
];
// Con un audífono ya encontrado
export const JOSE_ONE =
  "¡TRAE, TRAE! (Se lo pone en la oreja izquierda) ...¡Coño, oigo los coches! ¡Y a la Tía Carmen criticando! " +
  "Pero por este lado nada, ¿eh? ¡Háblame por la IZQUIERDA! ...¡¡LA OTRA IZQUIERDA!! Venga, que falta el otro.";
// Los dos: misión cumplida
export const JOSE_DONE =
  "(Se pone los dos y se le ilumina la cara) ...¡OSTRAS! ¡Oigo a los pájaros! ¡Oigo la nevera del bar de Pepe! " +
  "¡Oigo al del tercero roncando y son las doce del mediodía! Nano, eres un ángel. " +
  "Toma, que esto lo tenía guardado para la lotería de Navidad, pero tú lo vales más.";
// Ya con sus audífonos (ahora lo oye TODO)
export const JOSE_AFTER = [
  "¡Te he oído llegar desde la otra punta de la plaza! Tienes la zapatilla izquierda que chirría, que lo sepas.",
  "Ahora me entero de todo el barrio. ¿Sabías que Kiko le debe dos cañas a Pepe? ¡Y un bocata!",
  "No grites, nano, que ya oigo. ¡Oigo hasta lo que piensas! ...Es broma. ¿O no?",
  "Las palomas dicen cosas horribles de ti. Yo no digo nada, solo te lo cuento.",
];
