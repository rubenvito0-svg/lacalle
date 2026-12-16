/* =====================================================================
   IÑAKI: el de la moto azul
   Se pasa el día dando vueltas por el barrio en su moto, sin rumbo, con
   el tubo de escape trucado (se le oye venir desde dos calles más allá).
   Pelo negro, chaqueta negra y cero prisa. Si te pones delante, frena;
   si le hablas, se para un momento a charlar (sim/inaki.js).
   ===================================================================== */

export const INAKI = {
  id: "inaki",
  name: "Iñaki",
  color: "#3d8bff",          // su nombre y sus bocadillos, en el azul de la moto
  moto: "#1f5fd6",           // azul de la carrocería
  speed: 95,                 // un poco más rápido que los coches (70-105)
  talkHold: 6,               // segundos que se queda parado si le hablas
  // Aspecto (render/three3d.js): pelo negro, chaqueta negra
  look: {
    skin: "#e0b08a", hair: "#0d0d0d", hairStyle: "short", eye: "#3a2a1a",
    top: "jacket", jacket: "#141414", pants: "#2a3346", shoes: "#1d1d1d",
    build: "normal", height: 1.02, beard: "none",
  },
};

// Lo que te suelta cuando le hablas (va rotando)
export const INAKI_LINES = [
  "¡Eeeh! ¿Qué pasa, nano? Aquí, dando una vueltecita.",
  "¿Te gusta? Azul eléctrico. El tubo es de los buenos, por eso suena así.",
  "Gasolina a dos euros y yo dando vueltas sin ir a ningún sitio. Es mi terapia.",
  "Si ves a la Local, ni me has visto. Llevo la ITV caducada desde 2019.",
  "Me conozco cada bache del barrio. Hay uno en el Carmen que es de nivel olímpico.",
  "Los vecinos se quejan del ruido. Yo digo que es música.",
  "No, no te llevo. La última vez que llevé a alguien acabamos en un contenedor.",
  "¿Pelo negro y chaqueta negra? Es un estilo, nano. Se llama 'elegancia'.",
];

// Cuando le cortas el paso
export const INAKI_HONK = ["¡Eh, que paso!", "¡Apártate, nano!", "¡Mec, mec!", "¡Que me calo!"];
