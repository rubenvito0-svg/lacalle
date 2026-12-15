/* =====================================================================
   LO QUE TE HAS TOMADO, EN PANTALLA (solo dibujo; lee p.bolsa y p.efx)
   - Panel "BOLSA" al lado de la mochila: lo que llevas para tomar y los
     efectos activos (contentillo, espabilado, subidón, bajón...) con su
     barrita de tiempo. Recuerda la tecla C.
   - Efectos de pantalla: con alcohol la vista 3D se emborrona y se balancea;
     fumado, todo más apagado y verdoso; con subidón, colores que respiran;
     con el bajón, gris. Se aplican como filtro CSS al canvas del 3D y como
     velo de color encima (para la vista 2D también).
   Ver sim/consumo.js (lógica) y data/ocio.js (datos).
   ===================================================================== */
import { CONSUMIBLES, BOLSA_CAP, EFECTOS, ALCOHOL } from "../data/ocio.js";
import { DISPLAY, UI, NEON } from "./hud.js";

const gl = () => document.getElementById("gl");
let lastFilter = "", lastTransform = "", time = 0;
const shown = {};   // efecto → máximo visto (para la barrita)

function tramo(alc) {
  let t = null;
  for (const tr of ALCOHOL.tramos) if (alc >= tr.min) t = tr;
  return t;
}

export function drawColocon(ctx, canvas, p, dt, { dialogUp = false } = {}) {
  time += dt;
  const e = p && p.efx, alc = e ? e.alc || 0 : 0, fx = (e && e.t) || {};
  const on = k => fx[k] > 0;

  /* ---- filtro del 3D ---- */
  let filter = "", transform = "";
  if (alc >= 30) {
    const k = Math.min(1, (alc - 30) / 70);
    filter += ` blur(${(k * 1.6).toFixed(2)}px)`;
    const a = Math.sin(time * 0.9) * 1.4 * k, s = 1 + 0.025 * k, dx = Math.sin(time * 0.6) * 10 * k;
    transform = `rotate(${a.toFixed(2)}deg) scale(${s.toFixed(3)}) translateX(${dx.toFixed(1)}px)`;
  }
  if (on("maria")) filter += " saturate(0.75) sepia(0.25) hue-rotate(35deg)";
  if (on("pastillas")) filter += ` saturate(1.6) hue-rotate(${Math.round(Math.sin(time * 0.8) * 25)}deg)`;
  if (on("coca")) filter += " contrast(1.15) brightness(1.05)";
  if (on("bajon")) filter += " saturate(0.45) brightness(0.88)";
  const G = gl();
  if (G) {
    if (filter !== lastFilter) { G.style.filter = filter.trim(); lastFilter = filter; }
    if (transform !== lastTransform) { G.style.transform = transform; lastTransform = transform; }
  }

  /* ---- velos de color (2D y 3D) ---- */
  const W = canvas.width, H = canvas.height;
  if (alc >= 55) {
    const k = Math.min(1, (alc - 55) / 50);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(40,10,20,${0.35 * k + 0.1 * Math.sin(time * 1.3) * k})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (on("pastillas")) {
    const hue = (time * 40) % 360;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `hsla(${hue},100%,60%,${0.16 + 0.06 * Math.sin(time * 3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (on("maria")) { ctx.fillStyle = "rgba(60,90,40,.08)"; ctx.fillRect(0, 0, W, H); }
  if (on("bajon")) { ctx.fillStyle = "rgba(30,35,50,.14)"; ctx.fillRect(0, 0, W, H); }

  /* ---- panel de la bolsa y los efectos ---- */
  if (!p || dialogUp) return;
  const b = p.bolsa || {};
  const items = Object.keys(b).filter(k => b[k] > 0 && CONSUMIBLES[k]);
  const chips = [];
  const tr = tramo(alc);
  if (tr) chips.push({ icon: tr.icon, label: tr.label, color: tr.color, frac: Math.min(1, alc / ALCOHOL.limite) });
  for (const k in fx) {
    const F = EFECTOS[k];
    if (!F || !(fx[k] > 0)) continue;
    shown[k] = Math.max(shown[k] || 0, fx[k]);
    chips.push({ icon: F.icon, label: F.label, color: F.color, frac: fx[k] / shown[k] });
  }
  for (const k in shown) if (!(fx[k] > 0)) delete shown[k];
  if (!items.length && !chips.length) return;

  const x = 16 + 313 + 12, h = 96, y = H - h - 16, w = 270;
  ctx.save();
  ctx.fillStyle = NEON.panel;
  ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 10, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,79,160,.45)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.textBaseline = "middle"; ctx.textAlign = "left";
  ctx.font = `12px ${DISPLAY}`; ctx.fillStyle = NEON.ink;
  ctx.fillText("BOLSA", x + 16, y + 15);
  const used = items.reduce((s, k) => s + b[k] * (CONSUMIBLES[k].size || 0), 0);
  ctx.textAlign = "right"; ctx.fillStyle = "#ff4fa0";
  ctx.fillText(`${used}/${BOLSA_CAP}  ·  C TOMAR`, x + w - 16, y + 15);
  ctx.textAlign = "left"; ctx.font = `11px ${UI}`; ctx.fillStyle = items.length ? NEON.ink : NEON.dim;
  const list = items.map(k => `${CONSUMIBLES[k].llevar || CONSUMIBLES[k].name} ×${b[k]}`).join("  ·  ");
  ctx.fillText(list || "vacía: pide algo para llevar en un bar", x + 14, y + 34, w - 28);
  // efectos
  let cx = x + 12;
  const cy = y + 52;
  for (const c of chips.slice(0, 3)) {
    ctx.font = `bold 11px ${UI}`;
    const tw = ctx.measureText(c.label).width + 30;
    ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.roundRect(cx, cy, tw, 32, 6); ctx.fill();
    ctx.strokeStyle = c.color; ctx.lineWidth = 1; ctx.stroke();
    ctx.font = `14px ${UI}`; ctx.fillText(c.icon, cx + 5, cy + 13);
    ctx.font = `bold 11px ${UI}`; ctx.fillStyle = c.color; ctx.fillText(c.label, cx + 24, cy + 13);
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(cx + 5, cy + 25, tw - 10, 3);
    ctx.fillStyle = c.color; ctx.fillRect(cx + 5, cy + 25, (tw - 10) * Math.max(0, Math.min(1, c.frac)), 3);
    ctx.fillStyle = NEON.ink;
    cx += tw + 6;
    if (cx > x + w - 40) break;
  }
  ctx.restore();
}
