/* =====================================================================
   INDICADOR DE MISIÓN (arriba a la izquierda, bajo el HUD)
   Solo lee el estado: missionObjective() de sim/missions.js.
   Si el HUD se rediseña, basta con llamar a drawMissionPanel donde toque
   (o usar missionObjective para pintarlo con otro estilo).
   ===================================================================== */
import { missionObjective } from "../sim/missions.js";
import { roundRect, wrapText } from "./util.js";

// Pequeño destello al cambiar de objetivo (solo visual)
let lastKey = "", flashT = 0;

export function drawMissionPanel(ctx, world, p, x, y, maxW = 340, dt = 1 / 60) {
  const o = missionObjective(world, p);
  if (!o) return 0;
  const key = `${o.n}:${o.step}`;
  if (key !== lastKey) { lastKey = key; flashT = 1.2; }
  flashT = Math.max(0, flashT - dt);

  ctx.save();
  ctx.textBaseline = "top"; ctx.textAlign = "left";
  ctx.font = "bold 14px system-ui, sans-serif";
  const lines = wrapText(ctx, `▶ ${o.text}`, maxW - 24);
  const h = 30 + lines.length * 18 + 14;

  ctx.fillStyle = "rgba(20,17,14,.82)"; roundRect(ctx, x, y, maxW, h, 10); ctx.fill();
  ctx.strokeStyle = flashT > 0 ? `rgba(255,211,77,${0.4 + 0.6 * Math.abs(Math.sin(flashT * 8))})` : "rgba(255,211,77,.35)";
  ctx.lineWidth = flashT > 0 ? 2.5 : 1.5; roundRect(ctx, x, y, maxW, h, 10); ctx.stroke();

  ctx.font = "bold 11px system-ui, sans-serif"; ctx.fillStyle = "#ffd34d";
  ctx.fillText(`MISIÓN ${o.n}/${o.total} · ${o.title.toUpperCase()}`, x + 12, y + 10);

  ctx.font = "bold 14px system-ui, sans-serif"; ctx.fillStyle = "#f2ece2";
  lines.forEach((l, i) => ctx.fillText(l, x + 12, y + 28 + i * 18));

  // Pasos de la misión: puntos (hecho / actual / pendiente)
  if (o.steps > 1) {
    for (let i = 0; i < o.steps; i++) {
      ctx.fillStyle = i < o.step - 1 ? "#7fe08a" : i === o.step - 1 ? "#ffd34d" : "#4a4239";
      ctx.beginPath(); ctx.arc(x + maxW - 14 - (o.steps - 1 - i) * 12, y + 15, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  return h;
}
