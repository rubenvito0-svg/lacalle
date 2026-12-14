/* =====================================================================
   BANDAS DE BARRIO (versión mínima provisional: el hilo de bandas la
   sustituye por la completa con la misma API).
   ===================================================================== */

// Suma reputación con la banda del barrio "district" ("vella", "eixample", "vicent",
// "teatre", "sequia" o "port"). n puede ser negativo.
export function gainGangRep(world, p, district, n = 1) {
  if (!p || !district || !n) return;
  p.gangRep = p.gangRep || {};
  p.gangRep[district] = Math.max(-50, Math.min(100, (p.gangRep[district] || 0) + n));
}

// Ventaja de banda (1 = sin efecto en multiplicadores, 0 en sumas)
export function gangPerk(p, key) { return key === "theft" ? 0 : 1; }
