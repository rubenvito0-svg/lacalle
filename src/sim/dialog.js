/* =====================================================================
   DIÁLOGOS
   Un diálogo es un dato serializable que vive en el jugador:
     { speaker: {name, color}, text, options: [{label, act, args?}] | null, ctx }
   "act" es el nombre de una acción permitida (ver OPTIONS en actions.js) y
   "ctx" guarda los datos que necesita (precio pactado, objetivo...). El
   cliente solo dice "elijo la opción 2"; nunca manda código ni precios.
   ===================================================================== */

export const speakerOf = n => ({ name: n.name, color: n.color });
// args: datos propios de esta opción (p. ej. qué mercancía y a qué precio); se suman a ctx
export const opt = (label, act = "none", args = null) => (args ? { label, act, args } : { label, act });

export function openDialog(p, speaker, text, options = null, ctx = null) {
  p.dialog = { speaker, text, options, ctx };
}

export const say = (p, n, text) => openDialog(p, speakerOf(n), text);

// Enganche tras cerrar un diálogo (antes abría la pantalla de victoria; el juego ahora es abierto)
export function afterDialog(p) {}

export function closeDialog(p) { p.dialog = null; afterDialog(p); }
