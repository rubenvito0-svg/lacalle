/* =====================================================================
   FUNDIDO A NEGRO (solo dibujo, encima del 2D o del 3D)
   Cuando un diálogo trae fx: "fundido" (p. ej. pasar un rato con una de las
   trabajadoras de la noche, sim/nocturnas.js), la pantalla se va a negro,
   sale un rótulo de cine "Un rato después..." con un reloj que da vueltas,
   y encima el cuadro de diálogo normal con el texto. Todo fuera de cámara.
   Lee solo el diálogo del jugador: funciona igual en local y en online.
   ===================================================================== */
import { DISPLAY, TAG, NEON } from "./hud.js";

const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = t => 1 - Math.pow(1 - clamp01(t), 3);

let cur = null;   // { key, t }

// Dibuja el fundido si el diálogo lo pide. Devuelve true si lo ha dibujado.
export function drawFundido(ctx, W, H, p, dt) {
  const d = p && p.dialog;
  if (!d || d.fx !== "fundido") { cur = null; return false; }
  const key = d.text;
  if (!cur || cur.key !== key) cur = { key, t: 0 };
  cur.t += dt;
  const t = cur.t;

  ctx.save();
  // negro que entra en medio segundo
  ctx.fillStyle = `rgba(4,2,8,${0.97 * ease(t / 0.6)})`;
  ctx.fillRect(0, 0, W, H);
  // un neón rosa que respira, como el letrero de un hostal
  const glow = 0.25 + 0.15 * Math.sin(t * 2.2);
  const g = ctx.createRadialGradient(W / 2, H * 0.32, 10, W / 2, H * 0.32, W * 0.45);
  g.addColorStop(0, `rgba(232,51,107,${glow * ease((t - 0.3) / 0.8)})`);
  g.addColorStop(1, "rgba(232,51,107,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const a = ease((t - 0.5) / 0.7);
  ctx.globalAlpha = a;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  // reloj que da vueltas
  const cx = W / 2, cy = H * 0.2, r = 26;
  ctx.strokeStyle = NEON.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const ang = t * 5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ang) * r * 0.75, cy - Math.cos(ang) * r * 0.75); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ang / 12) * r * 0.5, cy - Math.cos(ang / 12) * r * 0.5); ctx.stroke();
  // rótulo
  ctx.font = `46px ${DISPLAY}`;
  const grad = ctx.createLinearGradient(cx - 260, 0, cx + 260, 0);
  grad.addColorStop(0, NEON.amber); grad.addColorStop(1, NEON.pink);
  ctx.shadowColor = NEON.pink; ctx.shadowBlur = 18;
  ctx.fillStyle = grad;
  ctx.fillText("UN RATO DESPUÉS...", cx, H * 0.33);
  ctx.shadowBlur = 0;
  ctx.font = `20px ${TAG}`; ctx.fillStyle = NEON.cyan;
  ctx.fillText("lo que pasa en la noche, se queda en la noche", cx, H * 0.33 + 44);
  ctx.restore();
  return true;
}
