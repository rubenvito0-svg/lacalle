/* =====================================================================
   EL MÓVIL — solo datos (fase 14 de la hoja de ruta).
   Modelos, fundas, fondos, tonos, apps y frases. La lógica está en
   sim/movil.js y la pantalla en render/movil.js.
   Los precios están pensados para que el ladrillo valga para empezar y el
   último modelo sea un capricho (y un imán para los chorizos).
   ===================================================================== */

/* ---------- Modelos ----------
   bat: segundos reales que dura la batería entera sin usarla (un día del juego son 600 s).
   apps: false = solo llamadas y mensajes (el ladrillo). cam: calidad de la cámara (0-3).
   robo: lo apetecible que es para un chorizo (multiplica la probabilidad de que te lo quiten).
   rompe: false = no se rompe ni aunque lo tires desde un quinto. */
export const MODELOS = {
  ladrillo: { name: "Ladrillo", desc: "Un teléfono de los de antes: teclas, pantalla verde y batería para una semana.", price: 15, bat: 2400, apps: false, cam: 0, robo: 0.1, rompe: false, color: "#3a4a3a" },
  bazar:    { name: "Bazar Pro", desc: "De segunda mano y sin marca conocida. Hace fotos, que no es poco.", price: 90, bat: 700, apps: true, cam: 1, robo: 0.6, rompe: true, color: "#2a2a30" },
  taronja:  { name: "Taronja 12", desc: "El de la manzana… digo, de la naranja. Buena cámara y queda bien encima de la mesa.", price: 350, bat: 900, apps: true, cam: 2, robo: 1, rompe: true, color: "#e8e8ec" },
  promax:   { name: "Taronja 15 Pro Max", desc: "El último. Pesa como un bocadillo de calamares y cuesta como tres meses de alquiler.", price: 1200, bat: 1200, apps: true, cam: 3, robo: 1.8, rompe: true, color: "#c98a3a", rep: 2 },
};
export const MODELO_ORDER = ["ladrillo", "bazar", "taronja", "promax"];
export const VENDE_MOVIL = 0.4;      // lo que te da Edu por tu móvil viejo al cambiarlo (sobre lo que costó)

/* ---------- Fundas ----------
   prot: probabilidad de que la pantalla aguante el golpe si se te cae. */
export const FUNDAS = {
  silicona:   { name: "Funda de silicona", price: 6, prot: 0.5, color: "#5ad0c0" },
  murcielago: { name: "Funda del murciélago", price: 14, prot: 0.65, color: "#141414" },
  fallera:    { name: "Funda fallera con puntilla", price: 18, prot: 0.55, color: "#e8c4d8" },
  antichoque: { name: "Funda antichoque militar", price: 30, prot: 0.92, color: "#4a5a3a" },
};

/* ---------- Fondos de pantalla (degradados) ---------- */
export const FONDOS = [
  { name: "Naranjos", c: ["#1f6b3a", "#f29a2e"] },
  { name: "Atardecer en la Malva-rosa", c: ["#3a2a6a", "#ff7a4a"] },
  { name: "Neón de barrio", c: ["#1b0f24", "#e8336b"] },
  { name: "Cremà", c: ["#2a0a00", "#ff5a00"] },
  { name: "Azulejo", c: ["#1f4fa8", "#e8f0ff"] },
  { name: "El gato de la vecina", c: ["#4a3a2a", "#d8b48a"] },
];

/* ---------- Tonos de llamada (los toca audio/efectos.js: movilTono) ---------- */
export const TONOS = ["Clásico", "Dolçaina", "Reguetón", "Traca"];

/* ---------- Batería ---------- */
export const BATERIA = {
  appGasto: 0.25,     // % extra por cada vez que abres una app
  gpsGasto: 0.02,     // % por segundo con el GPS puesto
  cargaCasa: 1.6,     // % por segundo enchufado en tu casa
  cargaBar: 0.7,      // % por segundo en un bar o un locutorio ("¿me lo cargas un rato?")
  cargaLocutorio: 1, // € por cargarlo del tirón en el locutorio
  aviso: 15,          // a partir de aquí avisa (y vibra)
};

/* ---------- Mensajes ---------- */
export const MSG_MAX = 40;           // los más viejos se borran solos
export const FOTOS_MAX = 12;
export const AMIGO_LEALTAD = 3;      // lealtad (sim/deals.js) a partir de la que un contacto te escribe de vez en cuando
export const MSG_CADA = [70, 140];   // segundos entre mensajes de ambiente (amigos, banda, la Reme...)

/* ---------- Llamadas ---------- */
export const LLAMADA_CD = 90;        // no le puedes pedir a un cliente que te encargue algo cada minuto
export const ABOGADO = { name: "Abogada Amparo Climent", color: "#7aa0c8", ficha: 60, consulta: 25 };
export const RADIO_TAXI = { name: "Radio Taxi València", color: "#3fbf5f", recargo: 2 };

/* ---------- Banco (app) ---------- */
export const BANCO = {
  name: "Caixa del Barri",
  ingresoDia: 200,      // por la app solo te deja ingresar esto al día ("para más, pase usted por la oficina")
  montos: [10, 50, 100],
};

/* ---------- Segunda mano (app «Rastro») ----------
   Lo que se puede anunciar: lo que tiene sentido vender a un particular. */
export const RASTRO = {
  items: ["movil", "joyas", "perfume", "portatil", "tabaco"],
  // probabilidad por segundo de que alguien lo compre, según el precio respecto al del perista
  venta: (ratio) => ratio <= 0.9 ? 0.03 : ratio <= 1.1 ? 0.015 : ratio <= 1.3 ? 0.006 : ratio <= 1.6 ? 0.0015 : 0,
  precios: [0.9, 1.1, 1.3, 1.6],    // multiplicadores que puedes elegir al anunciar
  timo: 0.06,                        // al venderse, probabilidad de mensaje de timador (no pasa nada, solo risas)
  max: 4,
};
export const TIMOS = [
  "Hola amigo, soy príncipe de Nigeria. Te pago el doble con cheque. Mándame tu dirección y tu PIN para el envío.",
  "¿Me lo guardas hasta el mes que viene? Te pago con Bizum… de mi primo… que no tiene Bizum.",
  "Último precio? 3 €. Es para mi hijo que está enfermo. De la rodilla.",
  "Lo quiero. Pero me lo traes a Albacete, que no tengo coche.",
];

/* ---------- Cámara ---------- */
export const CAMARA = {
  exclusiva: [0, 15, 35, 70],   // lo que paga el periódico por una exclusiva según la cámara
  periodico: "Les Notícies del Barri",
};

/* ---------- Citas (app «Lligar»): el principio, la fase 15 trae quedar de verdad ---------- */
export const PERFILES = [
  ["Nerea", 27, "Fan del almuerzo de bocadillo y de las rutas en bici por el cauce."],
  ["Javi", 31, "Fallero de los de verdad. Si no te gusta la pólvora, pasa de largo."],
  ["Lucía", 25, "Busco a alguien que no diga «Valencia» con c de Cuenca."],
  ["Toni", 34, "Camarero. Sé hacer agua de València sin que te mate."],
  ["Marta", 29, "Si te gusta el reguetón, mejor no. Si te gusta el bakalao, hablamos."],
  ["Pau", 28, "Tengo una moto, un gato y ninguna prisa."],
  ["Rocío", 30, "Trabajo en el Mercat. Te puedo conseguir las mejores tomacas."],
  ["Héctor", 26, "Busco a alguien para ir a la playa en enero. Sí, en enero."],
  ["Amparo", 33, "Me llamo como mi abuela y cocino como ella. Paella los domingos."],
  ["Dani", 24, "Estudiante eterno. Mi plan perfecto: horchata y fartons."],
];
export const MATCH_MSG = ["Hola 👋 ¿tú también odias la paella con chorizo?", "Holaa. Tu foto me ha hecho gracia jajaja", "Eyy, ¿de qué barrio eres?",
  "Buenas. ¿Quedamos un día de estos para un café? (cuando tenga tiempo, que voy a tope)", "Hola! Me ha salido tu perfil y he dicho: este/a tiene pinta de liarla."];
export const LIGAR_MATCH = 0.35;

/* ---------- Lado oscuro ---------- */
export const PREPAGO = { price: 20, usos: 8 };          // tarjeta para los tratos: tantos pedidos y a la basura
export const ESCANER = { price: 650, rep: 6, multa: 150, sev: 3, radio: 900 };
export const PINCHAZO = {
  tras: 600,          // segundos que te tienen pinchado (un día del juego)
  calor: 8,           // calor por cada mensaje de trato que entra en el móvil pinchado
  secreta: 0.3,       // probabilidad de que en la entrega de un pedido pinchado te espere un secreta
  multaMsg: 12,       // por cada mensaje comprometedor que te leen en un cacheo
  sevMsg: 1,          // en una detención, cada 3 mensajes comprometedores suben la gravedad
};
export const RING_POLI = 170;      // si te suena el móvil (sin silencio) con un agente a esta distancia, te oye

/* ---------- Robos y accidentes ---------- */
export const PERCANCES = {
  paliza: 0.35,       // te dan una paliza y se llevan el móvil
  caida: 0.4,         // te la pegas con la bici/patinete o contra un coche y se te cae
  carrera: 0.08,      // en plena persecución, cada vez que se comprueba (cada 10 s)
  cubata: 0.004,      // por segundo, muy borracho dentro de un bar: al cubata
  mojado: 240,        // segundos que tarda en revivir metido en arroz
  reparar: 25,        // pantalla nueva en el locutorio
  secar: 15,          // secado exprés en el locutorio
};

/* ---------- Noticias del barrio (plantillas) ---------- */
export const TITULARES_FIJOS = [
  "El Ayuntamiento promete arreglar el bache de la Avinguda del Regne «antes de las próximas Fallas»",
  "Una vecina de Sant Vicent cumple 100 años y lo celebra con un almuerzo de cacau i tramús",
  "Polémica en El Port: las gaviotas se comen el bocadillo de un turista por tercera vez esta semana",
  "La orxatera de la Plaça de la Llum bate su récord: 300 vasos en una tarde",
  "Los vecinos del Barri del Teatre piden que la trompeta de las siete de la mañana ensaye a otra hora",
  "Alerta en L'Eixample: un patinete eléctrico circula por la acera a 40 km/h y nadie sabe de quién es",
  "La Sèquia recupera su acequia: los críos ya no tiran zapatillas al agua (de momento)",
  "Encuentran un ciclomotor de 1987 en perfecto estado dentro de un bajo de Ciutat Vella",
];
export const GALERIA_TXT = ["Selfie con cara de interesante", "La fuente con las palomas", "Un gato encima de un coche", "Atardecer entre las fincas",
  "Foto movida (otra vez)", "El cartel de la parada del bus", "Un graffiti que mola"];

/* ---------- Mensajes de ambiente ---------- */
export const AMIGO_LINES = [
  "¿Unas cañas luego en la plaza? Invito yo (mentira, invitas tú).",
  "Tío, ¿has visto lo del bache del Regne? Otra moto al suelo.",
  "Oye, que el del bar de abajo pregunta por ti. No sé si para bien.",
  "¿Te vienes el domingo al fútbol? Llevamos bocadillos.",
  "Me han dicho que la Local anda rondando por el Port. Cuidadito.",
  "Ayer te vi pasar con una prisa… ¿todo bien?",
  "Pásate un día y echamos un truc, que me debes la revancha.",
  "Me he comprado un perro. Se llama Coque. Te lo presento cuando quieras.",
];
export const REME_LINES = [
  "Nene, ¿has comido? Que te veo muy delgado.",
  "He hecho bunyols de más. Pásate antes de que se los coma el gato.",
  "Abrígate, que refresca. Y no te juntes con malas compañías (bueno, con las mías sí).",
  "¿Te acuerdas de lo que te enseñé del Port? Pues eso, que no se te olvide.",
  "Me ha dicho la Carmen que te vio corriendo. ¿De quién huías, criatura?",
  "Llámame alguna vez, que solo me escribes cuando quieres algo.",
];
export const BANDA_LINES = [
  "Esta noche hay movimiento. Pásate por la esquina y no hagas preguntas.",
  "Los del barrio de al lado han firmado en nuestra pared. Eso no se queda así.",
  "Buen trabajo el otro día. Se habla de ti, y bien.",
  "Si ves colores raros por aquí, avisa. Y no te metas solo.",
  "La familia es lo primero. La banda, lo segundo. La Local, nunca.",
];
export const SPAM_LINES = [
  "¡Recarga 10 € y te regalamos 5 € de saldo que caducan mañana!",
  "Has consumido el 80 % de tus datos. Para seguir viendo vídeos de gatos, contrata el Bono Infinito.",
  "Felicidades, has sido seleccionado para ganar un Taronja 15 Pro Max. Responde con tu PIN. (No lo hagas.)",
  "Tu factura de este mes: 9,99 €. Sí, otra vez.",
  "¿Sabías que puedes tener fibra en el campo? Nosotros tampoco.",
];
