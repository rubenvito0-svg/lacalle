/* =====================================================================
   MAPA DEL BARRIO — punto de acceso único a los datos del mapa.
   El trazado está en district.js y lo construye mapgen.js; aquí se
   exponen los resultados con nombres estables para el resto del juego
   (simulación, render 2D y 3D, y en el futuro el servidor).
   ===================================================================== */
import { T } from "../config.js";
import { MAP } from "./mapgen.js";
import { CORE as CORE_OLD } from "./district.js";
import { ox, oy, oRect } from "./ensanche.js";
import { assignVenues } from "./ocio.js";

export { ROAD, WALK, BUILD, PLAZA, TREE, WATER, PROP, DIRT, GRASS, MEDIAN, SOLID } from "./mapgen.js";
export { ox, oy, oxy, oRect, oPx, MAP_VERSION } from "./ensanche.js";

// El núcleo en casillas de ahora (con las calles ensanchadas), y una casilla del núcleo
// escrita como en CORE_LAYOUT (relativa a su esquina, con el trazado de antes) → casilla de ahora
export const CORE = oRect(CORE_OLD);
export const coreAt = (rx, ry) => [ox(CORE_OLD.x + rx), oy(CORE_OLD.y + ry)];

export const GRID = MAP.grid;
export const BUILDINGS = MAP.buildings;
export const TREES = MAP.trees;
export const BENCHES = MAP.benches;
export const FOUNTAINS = MAP.fountains;
export const PROPS = MAP.props;
export const LABELS = MAP.labels;
export const STREETS = MAP.streets;
export const BLOCKS = MAP.blocks;
export const INTERSECTIONS = MAP.intersections;
export const LANES = MAP.lanes;
export const CAR_SPAWNS = MAP.cars;
export const WALKER_ROUTES = MAP.walkers;
export const LAMPS = MAP.lamps;              // farolas [{x, y, double?}] en casillas (con decimales)
export const STOPS = MAP.stops;              // paradas de autobús
export const LOCAL_DEFS = MAP.locals;        // gente "parada" en la calle (bancos, terrazas, puertas...)
export const ZONES = MAP.zones;
export const ZONE_GRID = MAP.zoneGrid;
export const DISTRICTS = MAP.districts;
// Pubs, coctelerías y discotecas (data/ocio.js): algunos bares y una nave cambian de tipo y de rótulo
export const VENUE_BIDS = assignVenues(MAP.buildings, MAP.districts);
export const DISTRICT_GRID = MAP.districtGrid;
export const DEFAULT_ZONE = { name: "El barri", vis: "media", district: "" };

// Barrio (Ciutat Vella, Eixample...) de una casilla
export const districtAt = (i, j) =>
  DISTRICTS[DISTRICT_GRID[Math.max(0, Math.min(DISTRICT_GRID.length - 1, j | 0))][Math.max(0, Math.min(DISTRICT_GRID[0].length - 1, i | 0))]];

// Efecto de cada nivel de visibilidad
export const VIS = {
  alta:  { label: "alta",  color: "#ff8a6b", policeR: 170, theft: -0.20, heat: 22, undercover: 0.08 },
  media: { label: "media", color: "#ffd34d", policeR: 120, theft:  0.00, heat: 14, undercover: 0.04 },
  baja:  { label: "baja",  color: "#7fb8ff", policeR: 60,  theft: +0.12, heat: 7,  undercover: 0.00 },
};

// Oportunidades de hurto fijas del núcleo (cd = enfriamiento inicial en segundos)
export const SPOT_DEFS = [
  { id: "mesa1", type: "table",  name: "Mesa de la terraza",       tx: 8,  ty: 5,  cd: 0 },
  { id: "mesa2", type: "table",  name: "Mesa de la terraza",       tx: 11, ty: 6,  cd: 8 },
  { id: "escap", type: "window", name: "Escaparate de la joyería", tx: 21, ty: 15, cd: 0 },
].map(d => { const [tx, ty] = coreAt(d.tx, d.ty); return { ...d, tx, ty }; });

// Posición del escaparate de la joyería (destellos), relativa a su punto de hurto
export const WINDOW_SPARKLES = [[-28, 18], [-6, 18]];

// Punto de aparición del jugador (en el núcleo, junto a la terraza)
export const SPAWN = { x: coreAt(7, 7)[0] * T + T / 2, y: coreAt(7, 7)[1] * T + T / 2 };
