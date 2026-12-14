/* =====================================================================
   ESCENA DE LA DETENCIÓN (solo dibujo, encima del 2D o del 3D)
   Mientras p.arrest existe (sim/jail.js), unos segundos de "película":
     0.0  fogonazo y bandas negras de cine, luces rojas y azules en los bordes
     0.3  sello "¡DETENIDO!" que cae de golpe y hace temblar la pantalla
     1.2  ficha policial: foto de frente con la regla de alturas detrás (dos
          fogonazos de cámara), número de detenido, delito, lo requisado,
          multa y condena, que se escriben solos
     4.9  fundido a negro: "Calabozo de la Policía Local" y el portazo
   La música (drill policiaco) la pone audio/persecucion.js con el evento "arrest".
   Lee solo el jugador: funciona igual en local y en online.
   ===================================================================== */
import { DISPLAY, TAG, UI, NEON } from "./hud.js";

const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = t => 1 - Math.pow(1 - clamp01(t), 3);
const gameTime = secs => {
  const min = Math.round(secs / 600 * 24 * 60), h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};

// Dibuja la escena. t = segundos desde que empezó, total = duración
export function drawDetencion(ctx, W, H, p, t, total) {
  const a = p.arrest;
  ctx.save();
  // sacudida al caer el sello
  const shake = t > 0.3 && t < 0.75 ? (1 - (t - 0.3) / 0.45) * 9 : 0;
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  // viñeta oscura y luces de sirena en los bordes
  ctx.fillStyle = `rgba(6,4,10,${0.35 * ease(t / 0.5)})`; ctx.fillRect(-20, -20, W + 40, H + 40);
  if (t < total - 1.4) {
    const side = Math.floor(t * 6) % 2;
    for (const [i, col] of [[0, "255,40,60"], [1, "40,110,255"]]) {
      const on = side === i ? 0.55 : 0.12;
      const g = i === 0 ? ctx.createLinearGradient(0, 0, W * 0.35, 0) : ctx.createLinearGradient(W, 0, W * 0.65, 0);
      g.addColorStop(0, `rgba(${col},${on})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.fillRect(i ? W * 0.65 : 0, 0, W * 0.35, H);
    }
  }
  // bandas de cine
  const bar = H * 0.11 * ease(t / 0.45);
  ctx.fillStyle = "#050307"; ctx.fillRect(-20, -20, W + 40, bar + 20); ctx.fillRect(-20, H - bar, W + 40, bar + 20);
  // fogonazo inicial
  if (t < 0.35) { ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - t / 0.35)})`; ctx.fillRect(0, 0, W, H); }

  // ¡DETENIDO!
  if (t > 0.3) {
    const k = clamp01((t - 0.3) / 0.22);
    const sc = 2.6 - 1.6 * ease(k);
    ctx.save();
    ctx.translate(W * 0.3, H * 0.27); ctx.rotate(-0.09); ctx.scale(sc, sc);
    ctx.globalAlpha = k;
    ctx.font = `64px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = "rgba(10,5,10,.95)"; ctx.strokeText("¡DETENIDO!", 0, 0);
    const g = ctx.createLinearGradient(-200, 0, 200, 0);
    g.addColorStop(0, NEON.gold); g.addColorStop(0.45, NEON.orange); g.addColorStop(1, NEON.pink);
    ctx.fillStyle = g; ctx.shadowColor = NEON.red; ctx.shadowBlur = 24; ctx.fillText("¡DETENIDO!", 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `24px ${TAG}`; ctx.fillStyle = NEON.cyan; ctx.rotate(0.05);
    ctx.fillText("te ha pillado la Local", 40, 52);
    ctx.restore();
  }

  // Ficha policial
  if (t > 1.2) {
    const k = ease((t - 1.2) / 0.5);
    const cw = 520, ch = 300, cx = W - cw - 60 + (1 - k) * (cw + 120), cy = H * 0.36;
    ctx.save();
    ctx.translate(cx + cw / 2, cy + ch / 2); ctx.rotate(0.025); ctx.translate(-cw / 2, -ch / 2);
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#e9e2d2"; ctx.fillRect(0, 0, cw, ch);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // cabecera
    ctx.fillStyle = "#1b2b55"; ctx.fillRect(0, 0, cw, 40);
    ctx.fillStyle = "#d8f03a"; ctx.fillRect(0, 40, cw, 4);
    ctx.font = `15px ${DISPLAY}`; ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("POLICIA LOCAL · VALÈNCIA", 16, 21);
    ctx.textAlign = "right"; ctx.font = `bold 12px ${UI}`;
    ctx.fillText(`ATESTADO Nº ${String(1000 + ((p.id || "x").length * 97 + a.n * 131) % 9000)}`, cw - 16, 21);
    // foto con regla de alturas
    const fx = 18, fy = 58, fw = 190, fh = 224;
    ctx.fillStyle = "#cfd3d8"; ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = "rgba(30,40,60,.45)"; ctx.lineWidth = 1; ctx.font = `bold 9px ${UI}`; ctx.fillStyle = "rgba(30,40,60,.6)"; ctx.textAlign = "left";
    for (let k2 = 0; k2 <= 6; k2++) {
      const yy = fy + 14 + k2 * 33;
      ctx.beginPath(); ctx.moveTo(fx, yy); ctx.lineTo(fx + fw, yy); ctx.stroke();
      ctx.fillText(`${190 - k2 * 10}`, fx + 4, yy - 5);
    }
    drawMugshot(ctx, fx + fw / 2, fy + fh, p.look || {});
    ctx.fillStyle = "#14120f"; ctx.fillRect(fx + 30, fy + fh - 40, fw - 60, 30);
    ctx.fillStyle = "#f4ead8"; ctx.font = `bold 11px ${UI}`; ctx.textAlign = "center";
    ctx.fillText((p.name || "SIN NOMBRE").toUpperCase(), fx + fw / 2, fy + fh - 31);
    ctx.font = `bold 10px ${UI}`; ctx.fillText(`DETENCIÓN Nº ${a.n}`, fx + fw / 2, fy + fh - 17);
    // datos, que se escriben solos
    const rows = [
      ["DELITO", a.crime],
      ["REQUISADO", a.lost || "nada"],
      ["MULTA", `${a.paid} €`],
      ["CONDENA", `${gameTime(a.secs)} de calabozo`],
    ];
    ctx.textAlign = "left";
    rows.forEach(([k3, v], i) => {
      const t0 = 1.6 + i * 0.55;
      if (t < t0) return;
      const y = 78 + i * 52, x = 230;
      ctx.font = `bold 10px ${UI}`; ctx.fillStyle = "#6a6a70"; ctx.fillText(k3, x, y);
      const n = Math.floor((t - t0) * 40);
      const txt = String(v);
      ctx.font = i === 3 ? `16px ${DISPLAY}` : `bold 16px ${UI}`;
      ctx.fillStyle = i === 3 ? "#b0182c" : "#1b1b22";
      wrapLine(ctx, txt.slice(0, n), x, y + 20, cw - x - 18, 18);
    });
    // sello de goma
    if (t > 3.9) {
      const k4 = clamp01((t - 3.9) / 0.18);
      ctx.save(); ctx.translate(150, ch - 52); ctx.rotate(-0.22);   // sobre la foto, sin tapar los datos ctx.scale(1.8 - 0.8 * k4, 1.8 - 0.8 * k4);
      ctx.globalAlpha = 0.85 * k4;
      ctx.strokeStyle = "#b0182c"; ctx.lineWidth = 3; ctx.strokeRect(-78, -20, 156, 40);
      ctx.font = `16px ${DISPLAY}`; ctx.fillStyle = "#b0182c"; ctx.textAlign = "center"; ctx.fillText("AL CALABOZO", 0, 1);
      ctx.restore();
    }
    ctx.restore();
    // fogonazos de la cámara de la foto
    for (const ft of [2.0, 2.9]) if (t > ft && t < ft + 0.22) {
      ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - (t - ft) / 0.22)})`; ctx.fillRect(0, 0, W, H);
    }
  }

  // Fundido a negro y rótulo
  const fade = clamp01((t - (total - 1.6)) / 0.6);
  if (fade > 0) {
    ctx.fillStyle = `rgba(5,3,7,${fade})`; ctx.fillRect(-20, -20, W + 40, H + 40);
    // barrotes que bajan (detrás del rótulo)
    const k5 = ease((t - (total - 0.7)) / 0.4);
    if (k5 > 0) {
      ctx.fillStyle = "#3f444b";
      for (let x = 20; x < W; x += 60) ctx.fillRect(x, -H + k5 * H, 10, H);
      ctx.fillRect(0, -H + k5 * H + H - 24, W, 10);
    }
    ctx.globalAlpha = clamp01((t - (total - 1.3)) / 0.4);
    ctx.fillStyle = "rgba(5,3,7,.88)"; ctx.fillRect(W / 2 - 300, H / 2 - 44, 600, 96);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `30px ${DISPLAY}`; ctx.fillStyle = NEON.ink; ctx.fillText("CALABOZO DE LA POLICÍA LOCAL", W / 2, H / 2 - 12);
    ctx.font = `22px ${TAG}`; ctx.fillStyle = NEON.cyan; ctx.fillText(`${gameTime(a.secs)} a la sombra`, W / 2, H / 2 + 28);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function wrapLine(ctx, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

// Foto de frente del jugador con sus colores (camiseta, piel, pelo)
function drawMugshot(ctx, cx, bottom, look) {
  const shirt = look.shirt || "#1fd6c4", skin = look.skin || "#e0b48f", hair = look.hair || "#2a1d14";
  ctx.save();
  // hombros
  ctx.fillStyle = shirt;
  ctx.beginPath(); ctx.moveTo(cx - 80, bottom); ctx.quadraticCurveTo(cx - 76, bottom - 70, cx - 30, bottom - 82);
  ctx.lineTo(cx + 30, bottom - 82); ctx.quadraticCurveTo(cx + 76, bottom - 70, cx + 80, bottom); ctx.closePath(); ctx.fill();
  // cuello y cabeza
  ctx.fillStyle = skin; ctx.fillRect(cx - 14, bottom - 102, 28, 24);
  ctx.beginPath(); ctx.ellipse(cx, bottom - 128, 36, 44, 0, 0, Math.PI * 2); ctx.fill();
  // pelo
  ctx.fillStyle = hair;
  if (look.hairStyle !== "bald") {
    ctx.beginPath(); ctx.ellipse(cx, bottom - 150, 38, look.hairStyle === "buzz" ? 18 : 26, 0, Math.PI, Math.PI * 2); ctx.fill();
    if (look.hairStyle === "long" || look.hairStyle === "curly") { ctx.fillRect(cx - 38, bottom - 152, 10, 50); ctx.fillRect(cx + 28, bottom - 152, 10, 50); }
  }
  if (look.hairStyle === "cap") { ctx.fillStyle = "#1d1d1d"; ctx.fillRect(cx - 40, bottom - 166, 80, 18); }
  // cara de pocos amigos
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(cx - 18, bottom - 134, 9, 4); ctx.fillRect(cx + 9, bottom - 134, 9, 4);
  ctx.fillRect(cx - 21, bottom - 142, 13, 3); ctx.fillRect(cx + 8, bottom - 143, 13, 3);
  ctx.fillRect(cx - 9, bottom - 108, 18, 3);
  if (look.beard === "mustache" || look.beard === "full") { ctx.fillStyle = hair; ctx.fillRect(cx - 14, bottom - 115, 28, 6); }
  if (look.beard === "full") { ctx.beginPath(); ctx.ellipse(cx, bottom - 98, 26, 14, 0, 0, Math.PI); ctx.fill(); }
  ctx.restore();
}
