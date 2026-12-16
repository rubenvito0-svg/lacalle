/* =====================================================================
   SEMÁFOROS de los cruces con avenida (los marca mapgen.js: signal, phase).
   Van por el reloj del mundo, así que en online todos ven lo mismo sin
   mandar nada. Los cruces vecinos van a contratiempo (phase 0/1) para que
   no se pare todo el barrio a la vez.
   Ciclo de 18 s: las horizontales tienen verde, ámbar y rojo; luego las
   verticales. Medio segundo de todo en rojo entre medias.
   ===================================================================== */
export const CYCLE = 18;
const H = [[7, "green"], [8.5, "amber"], [CYCLE, "red"]];
const V = [[9, "red"], [16, "green"], [17.5, "amber"], [CYCLE, "red"]];

// Color del semáforo que ven los coches de ese eje ("h" o "v") en un cruce
export function lightAt(time, X, axis) {
  const t = ((time + (X.phase ? CYCLE / 2 : 0)) % CYCLE + CYCLE) % CYCLE;
  for (const [end, c] of axis === "h" ? H : V) if (t < end) return c;
  return "red";
}

// Distancia (px) del morro del coche a la raya de detener de un cruce que tiene delante (o null)
export function toStopLine(c, X, halfLen = 23) {
  const d = c.axis === "h"
    ? (c.dir > 0 ? X.x - (c.x + halfLen) : (c.x - halfLen) - (X.x + X.w))
    : (c.dir > 0 ? X.y - (c.y + halfLen) : (c.y - halfLen) - (X.y + X.h));
  return d >= -2 ? d : null;
}
