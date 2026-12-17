/* =====================================================================
   LA PANTALLA DEL MÓVIL (fase 14)
   Los diálogos con speaker.phone = true (sim/movil.js) no salen abajo como
   una conversación: salen en un teléfono a la derecha de la pantalla.
     - El Ladrillo: pantalla verde de las de antes, teclas y letra de píxel.
     - Los demás: pantalla entera con el fondo elegido y la funda alrededor.
   La pantalla de inicio (ctx.home) va en rejilla de apps; lo demás, en lista.
   Las fotos de la galería son capturas que guarda el navegador
   (guardarFoto, desde main.js): no viajan al servidor.
   ===================================================================== */
import { FONDOS, FUNDAS, MODELOS } from "../data/movil.js";
import { wrapText } from "./util.js";

const UI = `system-ui, "Segoe UI", sans-serif`;
const PIXEL = `"Courier New", ui-monospace, monospace`;
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/* ---------- Fotos (solo en este navegador) ---------- */
const KEY = "lacalle.fotos";
const fotos = new Map();     // id → Image
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  for (const id in saved) { const im = new Image(); im.src = saved[id]; fotos.set(id, im); }
} catch { /* sin fotos guardadas */ }
export function guardarFoto(id, url) {
  const im = new Image(); im.src = url; fotos.set(id, im);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    saved[id] = url;
    const ids = Object.keys(saved);
    while (ids.length > 24) delete saved[ids.shift()];
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch { /* sin sitio: se queda solo en memoria */ }
}

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

// Pila de batería
function battery(c, x, y, pct, color) {
  c.strokeStyle = color; c.lineWidth = 1.2; rr(c, x, y, 20, 10, 2); c.stroke();
  c.fillStyle = color; c.fillRect(x + 20, y + 3, 2, 4);
  c.fillStyle = pct <= 15 ? "#ff5a5a" : color; c.fillRect(x + 2, y + 2, 16 * Math.max(0, Math.min(1, pct / 100)), 6);
}
function grietas(c, x, y, w, h) {
  c.save(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1;
  const ox = x + w * 0.68, oy = y + h * 0.32;
  for (const [a, l] of [[0.3, 0.5], [1.4, 0.35], [2.3, 0.6], [3.6, 0.4], [4.4, 0.55], [5.5, 0.3]]) {
    c.beginPath(); c.moveTo(ox, oy);
    let px = ox, py = oy;
    for (let k = 1; k <= 4; k++) { px += Math.cos(a + (k % 2 ? 0.25 : -0.2)) * l * h / 4; py += Math.sin(a + (k % 2 ? 0.25 : -0.2)) * l * h / 4; c.lineTo(px, py); }
    c.stroke();
  }
  c.beginPath(); c.arc(ox, oy, 6, 0, Math.PI * 2); c.stroke();
  c.restore();
}

/* ---------- El teléfono ----------
   cur: el diálogo; p: el jugador; a: 0-1 (aparece); mouse; optRects (se rellena). */
export function drawPhone(c, W, H, cur, p, { a = 1, mouse, optRects, time = 0, clock = "" }) {
  const m = p.movil || {};
  const modelo = cur.speaker.modelo || m.modelo || "bazar";
  const brick = modelo === "ladrillo";
  const opts = cur.options || [];
  const ctx = cur.ctx || {};
  const ph = Math.min(H - 40, brick ? 600 : 640), pw = Math.round(ph * (brick ? 0.5 : 0.5));
  const px = W - pw - Math.max(40, W * 0.06) + (1 - a) * 80, py = (H - ph) / 2 + (1 - a) * 30;
  c.save();
  c.globalAlpha = Math.max(0, a);
  // sombra y cuerpo (o funda)
  const funda = m.funda && FUNDAS[m.funda];
  c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = 30; c.shadowOffsetY = 10;
  c.fillStyle = funda && !brick ? funda.color : (MODELOS[modelo] || MODELOS.bazar).color;
  rr(c, px, py, pw, ph, brick ? 26 : 38); c.fill();
  c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
  if (funda && !brick) { c.fillStyle = (MODELOS[modelo] || MODELOS.bazar).color; rr(c, px + 7, py + 7, pw - 14, ph - 14, 32); c.fill(); }

  if (brick) drawBrick(c, px, py, pw, ph, cur, opts, ctx, { mouse, optRects, time, clock, m });
  else drawSmart(c, px, py, pw, ph, cur, opts, ctx, { mouse, optRects, time, clock, m, inset: funda ? 7 : 0 });
  c.restore();
  c.globalAlpha = 1;
}

/* ---------- El Ladrillo ---------- */
function drawBrick(c, px, py, pw, ph, cur, opts, ctx, { mouse, optRects, time, clock, m }) {
  // pantalla LCD
  const sx = px + 22, sy = py + 46, sw = pw - 44, sh = ph * 0.52;
  c.fillStyle = "#1b2a1b"; rr(c, sx - 6, sy - 6, sw + 12, sh + 12, 10); c.fill();
  const g = c.createLinearGradient(0, sy, 0, sy + sh);
  g.addColorStop(0, "#a8c66c"); g.addColorStop(1, "#8bac4f");
  c.fillStyle = g; c.fillRect(sx, sy, sw, sh);
  const ink = "#1f3a12";
  c.fillStyle = ink; c.font = `bold 11px ${PIXEL}`; c.textBaseline = "top"; c.textAlign = "left";
  c.fillText(clock, sx + 6, sy + 4);
  // barras de batería a la antigua
  const bars = Math.ceil((m.bat || 0) / 25);
  for (let k = 0; k < 4; k++) { c.fillStyle = k < bars ? ink : "rgba(31,58,18,.2)"; c.fillRect(sx + sw - 8 - k * 6, sy + 14 - k * 2.5, 4, 3 + k * 2.5); }
  c.fillStyle = ink; c.font = `bold 13px ${PIXEL}`;
  c.fillText(cur.speaker.name.toUpperCase().slice(0, 20), sx + 6, sy + 20);
  c.fillRect(sx + 4, sy + 36, sw - 8, 1.5);
  c.font = `12px ${PIXEL}`;
  let y = sy + 42;
  const lines = String(cur.text || "").split("\n").flatMap(l => wrapText(c, l, sw - 12));
  const maxText = Math.max(2, Math.floor((sh - 60 - opts.length * 16) / 14));
  for (const l of lines.slice(0, maxText)) { c.fillText(l, sx + 6, y); y += 14; }
  y += 4;
  opts.forEach((o, i) => {
    const r = { x: sx + 2, y, w: sw - 4, h: 16 };
    optRects.push(r);
    const hover = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
    if (hover) { c.fillStyle = ink; c.fillRect(r.x, r.y, r.w, r.h); }
    c.fillStyle = hover ? "#a8c66c" : ink;
    c.fillText(`${(i + 1) % 10} ${o.label}`.slice(0, 30), sx + 6, y + 2);
    y += 16;
  });
  // teclado
  const ky = sy + sh + 24, kw = (pw - 60) / 3, kh = (py + ph - ky - 24) / 4.6;
  c.fillStyle = "#2a3a2a"; rr(c, px + 30, ky, pw - 60, kh * 0.8, 12); c.fill();
  c.fillStyle = "#8a9a8a"; c.font = `bold 11px ${UI}`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText("OK", px + pw / 2, ky + kh * 0.4);
  for (let k = 0; k < 12; k++) {
    const kx = px + 30 + (k % 3) * kw, kyy = ky + kh * 0.95 + Math.floor(k / 3) * kh;
    c.fillStyle = "#3a4a3a"; rr(c, kx + 3, kyy + 2, kw - 6, kh - 5, 8); c.fill();
    c.fillStyle = "#c8d8c8"; c.fillText(["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"][k], kx + kw / 2, kyy + kh / 2);
  }
  c.fillStyle = "#9ab09a"; c.font = `bold 10px ${UI}`; c.fillText("LADRILLO", px + pw / 2, py + 24);
  void time;
}

/* ---------- Los de pantalla táctil ---------- */
function drawSmart(c, px, py, pw, ph, cur, opts, ctx, { mouse, optRects, time, clock, m, inset }) {
  const sx = px + 10 + inset, sy = py + 10 + inset, sw = pw - 20 - inset * 2, sh = ph - 20 - inset * 2;
  c.save();
  rr(c, sx, sy, sw, sh, 30); c.clip();
  const F = FONDOS[m.fondo || 0] || FONDOS[0];
  const g = c.createLinearGradient(0, sy, 0, sy + sh);
  g.addColorStop(0, F.c[0]); g.addColorStop(1, F.c[1]);
  c.fillStyle = g; c.fillRect(sx, sy, sw, sh);
  // en las apps, un velo para que se lea
  if (!ctx.home) { c.fillStyle = "rgba(10,8,14,.78)"; c.fillRect(sx, sy, sw, sh); }
  // barra de estado y muesca
  c.fillStyle = "#000"; rr(c, sx + sw / 2 - 42, sy + 8, 84, 22, 11); c.fill();
  c.fillStyle = "#fff"; c.font = `bold 12px ${UI}`; c.textAlign = "left"; c.textBaseline = "middle";
  c.fillText(clock, sx + 22, sy + 19);
  battery(c, sx + sw - 44, sy + 14, m.bat || 0, "#fff");
  c.font = `11px ${UI}`;
  const icons = (m.silencio ? "🔕" : "") + (m.avion ? "✈" : "") + (m.prepago > 0 ? "▣" : "");
  if (icons) { c.textAlign = "right"; c.fillText(icons, sx + sw - 50, sy + 19); }

  const cx = sx + 16, cw = sw - 32;
  let y = sy + 44;
  if (cur.speaker.call) {
    // Llamada: avatar y nombre
    c.fillStyle = cur.speaker.color || "#4fe0d0";
    c.beginPath(); c.arc(sx + sw / 2, y + 40, 32, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#111"; c.font = `bold 28px ${UI}`; c.textAlign = "center"; c.fillText((cur.speaker.name || "?")[0], sx + sw / 2, y + 41);
    c.fillStyle = "#fff"; c.font = `bold 16px ${UI}`; c.fillText(cur.speaker.name, sx + sw / 2, y + 92, cw);
    c.fillStyle = "rgba(255,255,255,.6)"; c.font = `12px ${UI}`; c.fillText("en llamada · " + String(Math.floor(time % 60)).padStart(2, "0") + " s", sx + sw / 2, y + 112);
    y += 130;
  } else if (!ctx.home) {
    c.fillStyle = cur.speaker.color || "#4fe0d0"; c.font = `bold 18px ${UI}`; c.textAlign = "left"; c.textBaseline = "top";
    c.fillText(cur.speaker.name, cx, y, cw);
    y += 28;
    c.fillStyle = "rgba(255,255,255,.15)"; c.fillRect(cx, y - 4, cw, 1);
  } else {
    // pantalla de inicio: la hora en grande
    c.fillStyle = "#fff"; c.font = `bold 46px ${UI}`; c.textAlign = "center"; c.textBaseline = "top";
    c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 8;
    c.fillText(clock, sx + sw / 2, y + 4);
    c.shadowBlur = 0;
    y += 64;
  }

  // texto (en la pantalla de inicio, solo la segunda línea: el GPS)
  c.textAlign = "left"; c.textBaseline = "top";
  const raw = String(cur.text || "").split("\n");
  const textLines = ctx.home ? raw.slice(1) : raw;
  const isConv = !!ctx.conv;
  c.font = `13px ${UI}`;
  const lines = [];
  for (const l of textLines) for (const w of wrapText(c, l, cw - (isConv ? 20 : 0))) lines.push({ w, me: isConv && l.startsWith("Tú:"), first: true });
  const rowH = 30, gridRows = ctx.home ? Math.ceil(opts.length / 3) : 0;
  const optsH = ctx.home ? gridRows * 74 : opts.length * (rowH + 4);
  const thumbs = (ctx.fotos || []).filter(id => fotos.has(id));
  const thumbsH = thumbs.length ? Math.ceil(thumbs.length / 3) * ((cw - 8) / 3 * 0.75 + 4) + 6 : 0;
  const room = Math.max(2, Math.floor((sy + sh - 20 - y - optsH - thumbsH) / 17));
  const shown = lines.length > room ? lines.slice(lines.length - room) : lines;   // en las conversaciones, lo último
  for (const L of shown) {
    if (isConv) {
      c.fillStyle = L.me ? "rgba(46,242,220,.85)" : "rgba(255,255,255,.12)";
      const tw = Math.min(cw - 20, c.measureText(L.w).width + 14);
      rr(c, L.me ? cx + cw - tw : cx, y - 1, tw, 16, 6); c.fill();
      c.fillStyle = L.me ? "#062a26" : "#f4f4f4"; c.fillText(L.w, (L.me ? cx + cw - tw : cx) + 7, y + 1);
    } else { c.fillStyle = "rgba(255,255,255,.9)"; c.fillText(L.w, cx, y); }
    y += 17;
  }
  // miniaturas de la galería
  if (thumbs.length) {
    y += 4;
    const tw = (cw - 8) / 3, th = tw * 0.75;
    thumbs.forEach((id, i) => {
      const im = fotos.get(id), tx = cx + (i % 3) * (tw + 4), ty = y + Math.floor(i / 3) * (th + 4);
      c.save(); rr(c, tx, ty, tw, th, 6); c.clip();
      try { c.drawImage(im, tx, ty, tw, th); } catch { c.fillStyle = "#333"; c.fillRect(tx, ty, tw, th); }
      c.restore();
    });
    y += Math.ceil(thumbs.length / 3) * (th + 4) + 2;
  }
  y += 8;

  // opciones
  if (ctx.home) {
    const gw = cw / 3;
    const y0 = Math.max(y, sy + sh - 24 - gridRows * 74);
    opts.forEach((o, i) => {
      const gx = cx + (i % 3) * gw, gy = y0 + Math.floor(i / 3) * 74;
      const r = { x: gx + 6, y: gy, w: gw - 12, h: 68 };
      optRects.push(r);
      const hover = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
      const s = 44, ix = gx + gw / 2 - s / 2, iy = gy + (hover ? -3 : 0);
      c.fillStyle = hover ? "#fff" : APP_BG[o.act] || "rgba(255,255,255,.2)";
      rr(c, ix, iy, s, s, 12); c.fill();
      c.fillStyle = hover ? "#111" : "#fff"; c.font = `bold 22px ${UI}`; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(o.ic || "•", ix + s / 2, iy + s / 2 + 1);
      const badge = /\((\d+)\)/.exec(o.label);
      if (badge) {
        c.fillStyle = "#ff3b30"; c.beginPath(); c.arc(ix + s - 2, iy + 2, 9, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fff"; c.font = `bold 11px ${UI}`; c.fillText(badge[1], ix + s - 2, iy + 3);
      }
      c.fillStyle = "#fff"; c.font = `11px ${UI}`; c.textBaseline = "top";
      c.shadowColor = "rgba(0,0,0,.7)"; c.shadowBlur = 4;
      c.fillText(o.label.replace(/\s*\(\d+\)/, ""), gx + gw / 2, iy + s + 4, gw - 4);
      c.shadowBlur = 0;
      if (i < 10) { c.font = `bold 9px ${UI}`; c.fillStyle = "rgba(255,255,255,.55)"; c.textAlign = "left"; c.fillText(String((i + 1) % 10), ix - 8, iy - 2); }
    });
  } else {
    const y0 = Math.max(y, sy + sh - 18 - opts.length * (rowH + 4));
    opts.forEach((o, i) => {
      const r = { x: cx, y: y0 + i * (rowH + 4), w: cw, h: rowH };
      optRects.push(r);
      const hover = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
      const last = i === opts.length - 1;
      c.fillStyle = hover ? "#fff" : last ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.14)";
      rr(c, r.x, r.y, r.w, r.h, 10); c.fill();
      c.fillStyle = hover ? "#111" : (cur.speaker.color || "#4fe0d0");
      c.font = `bold 11px ${UI}`; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(String((i + 1) % 10), r.x + 14, r.y + r.h / 2 + 1);
      c.fillStyle = hover ? "#111" : "#fff"; c.font = `${last ? "" : "bold "}13px ${UI}`; c.textAlign = "left";
      c.fillText(o.label, r.x + 28, r.y + r.h / 2 + 1, r.w - 36);
    });
  }
  // escribiendo un mensaje: aviso (la caja la pone render/social.js)
  if (ctx.smsTo) {
    c.fillStyle = "rgba(46,242,220,.9)"; c.font = `bold 12px ${UI}`; c.textAlign = "center";
    c.fillText("✎ escribe abajo y pulsa Enter", sx + sw / 2, sy + sh - 70 - (time * 2 % 2 < 1 ? 0 : 1));
  }
  if (m.roto) grietas(c, sx, sy, sw, sh);
  // barra de abajo
  c.fillStyle = "rgba(255,255,255,.7)"; rr(c, sx + sw / 2 - 50, sy + sh - 10, 100, 4, 2); c.fill();
  c.restore();
}
const APP_BG = {
  movilMsgs: "#34c759", movilContactos: "#5ac8fa", movilGps: "#2e9e5a", movilBanco: "#d4a017", movilCamara: "#6e6e78",
  movilGaleria: "#ff6b9a", movilNoticias: "#c0392b", movilRastro: "#7fb33a", movilLligar: "#ff375f", movilCalendario: "#ff9500",
  movilAjustes: "#8e8e93", movilEscaner: "#b00020", none: "rgba(0,0,0,.35)",
};
export const phoneEase = ease;
