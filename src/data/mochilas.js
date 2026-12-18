/* =====================================================================
   MOCHILAS — cuántos huecos llevas encima (sim/player.js invCap).
   Se compran en el bazar a la Mari (sim/mochilas.js). Empiezas con la
   del cole. Al cambiarla, la vieja se la queda la Mari (te descuenta algo).
     cap:   huecos (1 unidad = 1 hueco; tabaco y portátiles, 2)
     price: lo que cuesta
     rep:   reputación mínima para que te la venda (las grandes cantan)
   Una idea del buzón: «que se puedan comprar mochilas mejores».
   ===================================================================== */
export const MOCHILAS = {
  cole:      { name: "Mochila del cole",       cap: 6,  price: 0,   rep: 0, desc: "La de toda la vida, con un llavero de Naranjito." },
  deporte:   { name: "Mochila del Decathlon",  cap: 8,  price: 60,  rep: 0, desc: "Deportiva, con bolsillo para las zapatillas. Dos huecos más." },
  montana:   { name: "Mochila de montaña 40 L", cap: 10, price: 180, rep: 3, desc: "Para subir al Garbí… o para bajar género. Cuatro huecos más." },
  reparto:   { name: "Mochila de repartidor",  cap: 12, price: 420, rep: 8, desc: "La cúbica de los riders. Nadie mira dos veces a un repartidor. El doble que la del cole." },
};
export const MOCHILA_ORDER = ["cole", "deporte", "montana", "reparto"];
export const MOCHILA_DEFAULT = "cole";
export const MOCHILA_VENDE = 0.3;   // lo que te descuenta la Mari por tu mochila vieja (sobre lo que costó)
export const MOCHILA_SHOP = new Set(["mari"]);   // quién las vende (el bazar)
