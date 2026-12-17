/* =====================================================================
   RENDER 2D (Canvas) — vista plana desde arriba; la cámara sigue al
   jugador y solo se pinta lo que cabe en pantalla.
   Solo LEE el mundo. Las etiquetas, el HUD y los diálogos los pinta la
   capa de interfaz (overlay.js), compartida con el render 3D.
   Interfaz común de los renders: draw(world, playerId, dt), pickAt(sx, sy, world), reset().
   ===================================================================== */
import { visionCones, paintCone } from "./vision.js";
import { T, W, H } from "../config.js";
import { dist, clamp } from "../util.js";
import { VIS, WINDOW_SPARKLES, LAMPS } from "../data/map.js";
import { daylight } from "../sim/clock.js";
import { activeCars, interactables } from "../sim/world.js";
import { playerZone } from "../sim/player.js";
import { getStash, stashTotal } from "../sim/stashes.js";
import { drawHomeSign2D } from "./homeSigns.js";
import { STREET, interiorOf, areaOfEntity } from "../sim/areas.js";
import { createChunkCache, CHUNK } from "./groundChunks.js";
import { shade, roundRect } from "./util.js";
import { drawInterior2D } from "./interior2d.js";
import { HUD_H, jobGuide } from "./overlay.js";
import { GANGS } from "../data/gangs.js";
import { PORTERIA, PORTERIA_CRIOS, BALL_R } from "../data/plaza.js";

export function createRenderer2D(canvas, overlay) {
  const ctx = canvas.getContext("2d");
  const chunks = createChunkCache({ scale: 1, flat: true, max: 24 });
  let time = 0, lastPlayerId = null;

  // Cómo se pasa de coordenadas del mundo a la pantalla en esta vista
  const sx = x => x - Math.round(cam.x), sy = y => y - Math.round(cam.y) + HUD_H;
  const view = {
    head: e => ({ x: sx(e.x), y: sy(e.y) - 24 }),
    foot: e => ({ x: sx(e.x), y: sy(e.y) + 13 }),
    point: (x, y) => ({ x: sx(x), y: sy(y) }),
  };

  function drawPerson(x, y, color, r = 9, outline = "#1b1b1b") {
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath(); ctx.ellipse(x + 2, y + 5, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.strokeStyle = outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#3a2a20";
    ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, Math.PI * 2); ctx.fill();
  }

  function drawCar(c) {
    if (c.model === "moto") return drawMoto(c);
    ctx.save();
    ctx.translate(c.x, c.y);
    if (c.axis === "h") { if (c.dir < 0) ctx.rotate(Math.PI); }
    else ctx.rotate(c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,.3)"; roundRect(ctx, -21, -8, 46, 22, 5); ctx.fill();
    ctx.fillStyle = c.color; roundRect(ctx, -23, -11, 46, 22, 5); ctx.fill();
    if (c.police) {
      // franja azul y puente de luces
      ctx.fillStyle = "#2a5bd7"; ctx.fillRect(-23, -2, 46, 4);
      const blink = Math.floor(time * 4) % 2;
      ctx.fillStyle = blink ? "#4d8dff" : "#ffffff"; ctx.fillRect(-3, -8, 5, 7);
      ctx.fillStyle = blink ? "#ffffff" : "#4d8dff"; ctx.fillRect(-3, 1, 5, 7);
    } else {
      ctx.fillStyle = shade(c.color, -0.25); ctx.fillRect(-10, -9, 16, 18);
    }
    ctx.fillStyle = "#2b3a4a"; ctx.fillRect(6, -8, 7, 16); ctx.fillRect(-16, -8, 5, 16);
    ctx.fillStyle = "#fff6b0"; ctx.fillRect(20, -9, 3, 4); ctx.fillRect(20, 5, 3, 4);
    ctx.fillStyle = "#b52a2a"; ctx.fillRect(-23, -9, 2, 4); ctx.fillRect(-23, 5, 2, 4);
    ctx.restore();
  }

  // La moto de Iñaki (sim/inaki.js), vista desde arriba: azul, con él encima (chaqueta y pelo negros)
  function drawMoto(c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    if (c.axis === "h") { if (c.dir < 0) ctx.rotate(Math.PI); }
    else ctx.rotate(c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,.3)"; roundRect(ctx, -12, -4, 26, 10, 4); ctx.fill();
    ctx.fillStyle = "#1d1d1d"; ctx.fillRect(-14, -2, 5, 4); ctx.fillRect(10, -2, 5, 4);
    ctx.fillStyle = c.color; roundRect(ctx, -11, -5, 23, 10, 4); ctx.fill();
    ctx.fillStyle = "#9a9a9a"; ctx.fillRect(7, -8, 2, 16);
    ctx.fillStyle = "#141414"; ctx.beginPath(); ctx.ellipse(-2, 0, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0d0d0d"; ctx.beginPath(); ctx.arc(-1, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff6b0"; ctx.fillRect(13, -1.5, 3, 3);
    ctx.restore();
  }

  // Bici, patinete o ciclomotor visto desde arriba (sim/transporte.js), mirando hacia (fx, fy)
  function drawRide(x, y, fx, fy, t, color, locked = false) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.atan2(fy || 0, fx || (fy ? 0 : 1)));
    if (t === "ciclo") {
      ctx.fillStyle = "rgba(0,0,0,.3)"; roundRect(ctx, -12, -4, 26, 10, 4); ctx.fill();
      ctx.fillStyle = "#1d1d1d"; ctx.fillRect(-14, -2, 5, 4); ctx.fillRect(10, -2, 5, 4);
      ctx.fillStyle = color; roundRect(ctx, -11, -5, 23, 10, 4); ctx.fill();
      ctx.fillStyle = "#9a9a9a"; ctx.fillRect(7, -8, 2, 16);
    } else if (t === "patin") {
      ctx.fillStyle = "#1d1d1d"; ctx.fillRect(-11, -2, 22, 4);
      ctx.fillStyle = color; ctx.fillRect(-9, -3, 16, 6);
      ctx.fillStyle = "#9a9a9a"; ctx.fillRect(9, -7, 2, 14);
    } else {
      ctx.strokeStyle = "#1d1d1d"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-8, 0); ctx.moveTo(8, 0); ctx.lineTo(14, 0); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.strokeStyle = "#3a3a3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, -6); ctx.lineTo(8, 6); ctx.stroke();
      if (t === "valenbisi") { ctx.fillStyle = "#9a9da2"; ctx.fillRect(10, -3, 5, 6); }
    }
    if (locked) { ctx.strokeStyle = "#e0c030"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-4, 0, 3, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }

  // Cámara: esquina superior izquierda de lo visible, en píxeles del mundo
  let VW = canvas.width, VH = canvas.height - HUD_H;   // cambian con resize()
  const cam = { x: 0, y: 0, ready: false };
  const inView = (e, m = 60) => e.x > cam.x - m && e.x < cam.x + VW + m && e.y > cam.y - m && e.y < cam.y + VH + m;

  function updateCamera(p, dt) {
    const tx = clamp(p.x - VW / 2, 0, W - VW), ty = clamp(p.y - VH / 2, 0, H - VH);
    if (!cam.ready) { cam.x = tx; cam.y = ty; cam.ready = true; return; }
    const k = 1 - Math.exp(-dt * 8);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  }

  // Escondite: caja discreta; si es tuyo, su color indica la sospecha
  function drawStashBox(world, p, pt) {
    const s = getStash(world, pt.id, p.id);
    const has = s && (s.money > 0 || stashTotal(s) > 0);
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(pt.x - 5, pt.y - 4, 11, 9);
    ctx.fillStyle = !s ? "#6b6359" : s.suspicion >= 50 ? "#ff6b6b" : s.suspicion >= 20 ? "#ffb04d" : "#8fbf6a";
    ctx.fillRect(pt.x - 6, pt.y - 5, 11, 9);
    ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1; ctx.strokeRect(pt.x - 5.5, pt.y - 4.5, 10, 8);
    if (has) { ctx.fillStyle = "#1a1a1a"; ctx.fillRect(pt.x - 3, pt.y - 2, 5, 3); }
  }

  function drawWorld(world, p) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, HUD_H, VW, VH); ctx.clip();
    const ox = Math.round(cam.x), oy = Math.round(cam.y);
    ctx.translate(-ox, HUD_H - oy);

    // Suelo, edificios y mobiliario: solo los trozos que se ven
    for (const c of chunks.visible(ox / T, oy / T, (ox + VW) / T, (oy + VH) / T, 6)) {
      ctx.drawImage(c.canvas, c.ci * CHUNK * T, c.cj * CHUNK * T);
    }

    // Botín visible en las oportunidades de hurto
    for (const s of world.spots) {
      if (s.cd > 0 || !inView(s)) continue;
      if (s.type === "table") {
        ctx.fillStyle = "#1d1d1d"; ctx.fillRect(s.x + 1, s.y - 1, 7, 10);
        ctx.fillStyle = "#6fb4ff"; ctx.fillRect(s.x + 2, s.y, 5, 7);
      } else {
        const k = (Math.sin(time * 4) + 1) / 2;
        ctx.fillStyle = `rgba(255,240,170,${0.4 + k * 0.5})`;
        WINDOW_SPARKLES.forEach(([dx, dy], i) => {
          ctx.beginPath(); ctx.arc(s.x + dx, s.y + dy, 2 + (i ? 1 - k : k), 0, Math.PI * 2); ctx.fill();
        });
      }
    }

    // Escondites de la calle
    for (const pt of world.stashPoints) if (pt.area === STREET && inView(pt)) drawStashBox(world, p, pt);
    // Carteles de "SE VENDE" / "TU CASA" (ver sim/properties.js)
    for (const pt of world.homePoints || []) if (pt.use === "sign" && inView(pt)) drawHomeSign2D(ctx, pt, p);

    // Alcance de la patrulla (según la visibilidad de la zona en la que está el jugador)
    const R = VIS[playerZone(p).vis].policeR;
    const cars = activeCars(world).filter(c => inView(c, R + 30));
    // Conos de visión de la Local: color según la alerta (render/vision.js)
    for (const v of visionCones(world, p, time, (e, r) => inView(e, r + 30))) {
      ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.ang);
      paintCone(ctx, v.R, v.color, { full: v.full, near: v.near, time, line: v.cop ? 1.5 : 2 });
      ctx.restore();
    }

    // Marcador pulsante sobre el objetivo del encargo (o la puerta por la que se llega a él)
    const target = jobGuide(world, p);
    if (target) drawTargetRing(target);

    for (const c of cars) drawCar(c);
    for (const v of world.vehs || []) if (inView(v)) drawRide(v.x, v.y, v.fx, v.fy, v.vtype, v.color, v.locked);   // aparcados

    drawPelota(world);
    drawPeople(world, p, STREET);
    if (target) drawTargetArrow(target, p);
    ctx.restore();
  }

  function drawTargetRing(target) {
    const k = (Math.sin(time * 5) + 1) / 2;
    ctx.strokeStyle = `rgba(255,211,77,${0.5 + k * 0.5})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(target.x, target.y, 16 + k * 6, 0, Math.PI * 2); ctx.stroke();
  }

  // Las mochilas que hacen de portería y la pelota de los críos (sim/plaza.js)
  function drawPelota(world) {
    const posts = [[PORTERIA.x - 4, PORTERIA.y0], [PORTERIA.x - 4, PORTERIA.y1], [PORTERIA_CRIOS.x + 4, PORTERIA.y0], [PORTERIA_CRIOS.x + 4, PORTERIA.y1]];
    posts.forEach(([x, y], k) => { ctx.fillStyle = ["#c43b3b", "#2f6fb0", "#3a8a4a", "#d4a020"][k]; ctx.fillRect(x - 4, y - 5, 8, 10); });
    const b = world.pilota;
    if (!b || !inView(b)) return;
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 3, BALL_R, BALL_R * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fafafa"; ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(b.x + 1, b.y - 1, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  // Personajes de una zona ordenados por Y (los de abajo tapan a los de arriba)
  function drawPeople(world, p, area) {
    const here = e => (e.area || STREET) === area && !e.off && inView(e);   // off: sim/nocturnas.js
    const people = [
      ...world.npcs.filter(n => n.present && here(n)),
      ...world.locals.filter(here),
      ...(area === STREET ? world.walkers.filter(here) : []),
      ...(area === STREET ? (world.cops || []).filter(here) : []),     // agentes de la Local a pie
      ...Object.values(world.players).filter(here).map(q => ({ player: q, x: q.x, y: q.y })),
    ].sort((a, b) => a.y - b.y);
    for (const e of people) {
      if (e.player) {
        const q = e.player, me = q === p;
        if (q.montado) drawRide(q.x, q.y, q.fx, q.fy, q.montado.t, q.montado.color);   // montado (sim/transporte.js)
        const gang = q.gang && !q.gangHide && GANGS[q.gang];   // colores de su banda (sim/gangs.js)
        drawPerson(q.x, q.y, gang ? gang.colors.shirt : (q.look && q.look.shirt) || (me ? "#1fd6c4" : "#d6a21f"), 11, me ? "#1fd6c4" : "#ffffff");
        if (q.bling > 0) {   // joyas puestas: cadena de oro (sim/consumo.js)
          ctx.strokeStyle = "#ffcf3a"; ctx.lineWidth = 1 + q.bling * 0.6;
          ctx.beginPath(); ctx.arc(q.x, q.y, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        }
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(q.x + q.fx * 8, q.y + q.fy * 8, 3, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      if (e.kind === "cop") {   // uniforme azul marino, gorra y la franja reflectante
        drawPerson(e.x, e.y, "#1b2b55", 9, "#4d8dff");
        ctx.fillStyle = "#d8f03a"; ctx.fillRect(e.x - 7, e.y + 1, 14, 2.5);
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(e.x + (e.fx || 0) * 7, e.y + (e.fy || 0) * 7, 2, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      if (e.dog) {   // el perro va un poco por detrás
        ctx.fillStyle = "#7a5a3a"; ctx.beginPath(); ctx.ellipse(e.x - 10, e.y + 6, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (e.cart) { ctx.fillStyle = "#3a3a5a"; ctx.fillRect(e.x + 7, e.y - 4, 8, 9); }
      const bob = e.kind === "walker" ? 0 : Math.sin(time * 2 + e.x) * 0.8;
      drawPerson(e.x, e.y + bob, e.color, e.sit ? 8 : 9);
    }
  }

  // Flecha hacia el objetivo del encargo
  function drawTargetArrow(target, p) {
    if (dist(target, p) > 70) {
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      ctx.save();
      ctx.translate(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26);
      ctx.rotate(a);
      ctx.fillStyle = "#ffd34d"; ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // Dentro de un local: la estancia centrada en pantalla (o siguiendo al jugador si es grande)
  function drawInside(world, p, I) {
    ctx.fillStyle = "#14120f"; ctx.fillRect(0, HUD_H, VW, VH);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, HUD_H, VW, VH); ctx.clip();
    ctx.translate(-Math.round(cam.x), HUD_H - Math.round(cam.y));
    drawInterior2D(ctx, I, time);
    // escondites del interior
    for (const pt of world.stashPoints) if (pt.area === I.id) drawStashBox(world, p, pt);
    const target = jobGuide(world, p);
    if (target) drawTargetRing(target);
    drawPeople(world, p, I.id);
    if (target) drawTargetArrow(target, p);
    ctx.restore();
  }

  function insideCamera(p, I) {
    const iw = I.w * T, ih = I.h * T;
    cam.x = iw <= VW ? -(VW - iw) / 2 : clamp(p.x - VW / 2, 0, iw - VW);
    cam.y = ih <= VH ? -(VH - ih) / 2 : clamp(p.y - VH / 2, 0, ih - VH);
    cam.ready = false;   // al salir, la cámara vuelve de golpe a la calle
  }

  // Noche: velo azul oscuro sobre la calle y halos cálidos de las farolas
  function drawNight(world) {
    const dark = 1 - daylight(world);
    if (dark < 0.02) return;
    ctx.save();
    ctx.fillStyle = `rgba(8,14,38,${0.6 * dark})`;
    ctx.fillRect(0, HUD_H, canvas.width, canvas.height - HUD_H);
    ctx.globalCompositeOperation = "lighter";
    const R = 56;
    for (const l of LAMPS) {
      const e = { x: l.x * T, y: l.y * T };
      if (!inView(e, R)) continue;
      const x = sx(e.x), y = sy(e.y);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(255,190,110,${0.16 * dark})`);
      g.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    ctx.restore();
  }

  return {
    name: "2D",
    resize() { VW = canvas.width; VH = canvas.height - HUD_H; cam.ready = false; },
    reset() { cam.ready = false; },

    draw(world, playerId, dt) {
      time += dt;
      lastPlayerId = playerId;
      const p = world.players[playerId];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const I = interiorOf(p);
      if (I) { insideCamera(p, I); drawInside(world, p, I); }
      else { updateCamera(p, dt); drawWorld(world, p); drawNight(world); }
      overlay.drawLabels(world, p, view);
      overlay.drawUI(world, p);
    },

    // Entidad bajo el cursor (coordenadas del canvas) o null
    pickAt(sx, sy, world) {
      const p = world.players[lastPlayerId];
      const wp = { x: sx + Math.round(cam.x), y: sy - HUD_H + Math.round(cam.y) };
      const t = interactables(world, areaOfEntity(p)).find(n => dist(n, wp) < 16);
      if (t) return t.id;
      // Otro jugador (online): clic encima = menú entre jugadores (sim/social.js)
      const q = Object.values(world.players).find(q => q !== p && q.x != null && (q.area || "street") === ((p && p.area) || "street") && dist(q, wp) < 18);
      return q ? q.id : null;
    },
  };
}
