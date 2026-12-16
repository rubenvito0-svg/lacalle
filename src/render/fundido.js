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
  if (!d || (d.fx !== "fundido" && d.fx !== "bus")) { cur = null; return false; }
  if (d.fx === "bus") return drawBus(ctx, W, H, d, dt);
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

/* ---------- Viaje en autobús (sim/bus.js) ----------
   Negro con la ventanilla: la ciudad pasa en franjas de luz, el bus da botes y
   arriba el letrero naranja de la línea con el destino, como en las marquesinas. */
function drawBus(ctx, W, H, d, dt) {
  const key = d.text;
  if (!cur || cur.key !== key) cur = { key, t: 0 };
  cur.t += dt;
  const t = cur.t;
  ctx.save();
  ctx.fillStyle = `rgba(6,8,14,${0.96 * ease(t / 0.5)})`;
  ctx.fillRect(0, 0, W, H);
  const a = ease((t - 0.3) / 0.6);
  ctx.globalAlpha = a;
  // ventanilla con farolas y edificios pasando
  const wx = W * 0.2, wy = H * 0.12, ww = W * 0.6, wh = H * 0.2, bump = Math.sin(t * 9) * 2 + Math.sin(t * 23) * 1;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(wx, wy + bump, ww, wh, 18); ctx.clip();
  ctx.fillStyle = "#10182a"; ctx.fillRect(wx, wy + bump, ww, wh);
  for (let k = 0; k < 9; k++) {             // bloques de edificios con ventanas
    const x = wx + ((k * 170 - t * 260) % (ww + 170) + ww + 170) % (ww + 170) - 120;
    const h = wh * (0.45 + 0.4 * ((k * 37) % 10) / 10);
    ctx.fillStyle = ["#2a3550", "#33405e", "#283049"][k % 3];
    ctx.fillRect(x, wy + bump + wh - h, 110, h);
    ctx.fillStyle = "rgba(255,210,120,.75)";
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) if ((k + r * 3 + q) % 3) ctx.fillRect(x + 10 + q * 25, wy + bump + wh - h + 10 + r * 18, 10, 8);
  }
  for (let k = 0; k < 6; k++) {             // farolas que pasan rápido
    const x = wx + ((k * 230 - t * 620) % (ww + 230) + ww + 230) % (ww + 230) - 60;
    ctx.fillStyle = "#3a3f4a"; ctx.fillRect(x, wy + bump + 10, 5, wh);
    ctx.fillStyle = "rgba(255,200,90,.9)"; ctx.beginPath(); ctx.arc(x + 2, wy + bump + 12, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "#5a6070"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(wx, wy + bump, ww, wh, 18); ctx.stroke();
  // letrero LED de la línea
  const cx = W / 2, sy = H * 0.39;
  ctx.fillStyle = "#14100a"; ctx.beginPath(); ctx.roundRect(cx - 280, sy - 34, 560, 68, 10); ctx.fill();
  ctx.fillStyle = d.lineColor || "#d94a3a";
  ctx.beginPath(); ctx.arc(cx - 236, sy, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = `bold 28px ${TAG}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(d.line || ""), cx - 236, sy + 1);
  ctx.font = `34px ${DISPLAY}`;
  ctx.shadowColor = "#ffa000"; ctx.shadowBlur = 14; ctx.fillStyle = "#ffb020";
  const blink = Math.floor(t * 2) % 2 && t < 2.5;
  ctx.fillText(blink ? "PRÓXIMA PARADA" : String(d.dest || "").toUpperCase(), cx + 24, sy + 2);
  ctx.shadowBlur = 0;
  ctx.font = `18px ${TAG}`; ctx.fillStyle = NEON.cyan;
  ctx.fillText("EMT València · pique el billete, por favor", cx, sy + 58);
  ctx.restore();
  return true;
}
