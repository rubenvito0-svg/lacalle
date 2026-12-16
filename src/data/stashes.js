/* =====================================================================
   ESCONDITES — solo datos.
   Cada punto del mapa es compartido, pero cada jugador tiene SU alijo en
   él (world.stashes["contenedor:jugador"]). En online, otro jugador podrá
   llegar a encontrarlo.

   access:
     free → cualquiera
     rent → hay que pagar "price" cada "period" s; al vencer hay "grace" s
            para pagar o el dueño se queda con el contenido
     rep  → hace falta reputación >= "rep"
   cap:   unidades de mercancía (el dinero no ocupa)
   risk:  multiplica la sospecha que genera cada uso
   leak:  probabilidad fija de pérdida en cada revisión (basura, yonquis...)
   ===================================================================== */
import { T } from "../config.js";
import { CORE } from "./district.js";
import { ox, oy } from "./ensanche.js";

export const STASH_CHECK_PERIOD = 10;   // cada cuántos segundos se revisa si alguien encuentra un alijo
export const SUSPICION_DECAY = 0.25;    // sospecha que se olvida por segundo

export const STASH_DEFS = [
  {
    id: "contenedor", name: "Contenedor del solar", color: "#8fa86a",
    x: 6 * T, y: 18 * T + 2,
    access: { type: "free" }, owner: null,
    cap: 3, risk: 1.6, leak: 0.03, riskLabel: "alto",
  },
  {
    id: "trastero", name: "Trastero de Nacho", color: "#8d6e63",
    x: 7 * T + 3, y: 13 * T + 16,
    inside: [1, 12],                       // al fondo del Taller Moto (edificio en esa casilla del núcleo)
    access: { type: "rent", price: 20, period: 150, grace: 60 }, owner: "nacho",
    cap: 8, risk: 0.7, leak: 0, riskLabel: "medio", grow: true,
    offerText: "Te dejo el trastero de atrás. 20 € cada dos minutos y medio, y no quiero saber qué metes.",
  },
  {
    id: "piso", name: "Piso de Marta", color: "#ff7b5c",
    x: 3 * T + 16, y: 7 * T + 2,
    inside: [1, 1],                        // la puerta de su piso, subiendo por el portal de su finca
    access: { type: "rep", rep: 10 }, owner: "marta",
    cap: 15, risk: 0.3, leak: 0, riskLabel: "bajo", grow: true,
    lockedText: "¿Guardarte cosas en mi casa? A ti no te conozco de nada, nene.",
  },
].map(d => ({
  ...d, x: ox(d.x / T + CORE.x) * T, y: oy(d.y / T + CORE.y) * T,   // posiciones dentro del núcleo (calles ensanchadas)
  inside: d.inside ? [ox(d.inside[0] + CORE.x), oy(d.inside[1] + CORE.y)] : null,
}));
// Los que están "inside" se colocan en el rincón del fondo del interior de ese edificio (ver sim/world.js)
