/* =====================================================================
   CONFIGURACIÓN GENERAL
   Unidades del mundo: píxeles 2D (1 casilla = T px). Cuando pasemos a 3D,
   el render convertirá estas unidades (p. ej. 1 casilla = 1 metro); la
   lógica del juego seguirá trabajando igual.
   ===================================================================== */
import { NEW_COLS, NEW_ROWS } from "./data/ensanche.js";

export const T = 32;                 // tamaño de casilla en unidades del mundo
// Tamaño del mapa en casillas: el trazado de district.js con las calles ensanchadas (ver data/ensanche.js)
export const COLS = NEW_COLS, ROWS = NEW_ROWS;
export const W = COLS * T, H = ROWS * T;

export const PLAYER_SPEED = 150;     // unidades/segundo
export const PH = 10;                // medio tamaño de la caja de colisión del jugador
export const NPC_HALF = 9;           // medio tamaño de la caja de colisión de un NPC
export const INTERACT_R = 44;        // distancia máxima para interactuar

export const START_MONEY = 20;
export const RAMON_REP = 6;          // reputación necesaria para trabajar con Don Ramón

export const INV_CAP = 6;            // huecos de la mochila (1 unidad = 1 hueco)
export const HEAT_DECAY = 1.2;       // "calor" que se enfría por segundo
export const CACHEO_HEAT = 50;       // a partir de aquí la patrulla te para si te ve

export const MARKET_PERIOD = 15;     // cada cuántos segundos se mueven los precios

// Con un solo jugador el mundo se para mientras hay un diálogo abierto.
// En online esto será false: el barrio sigue vivo mientras hablas.
export const PAUSE_ON_DIALOG = true;
