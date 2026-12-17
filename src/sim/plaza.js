/* =====================================================================
   LA PLAZA DE INICIO: la pelota de los críos y la orxatera (datos en data/plaza.js)
   - La pelota vive en world.pilota = { x, y, vx, vy, goals, last, cd, day }.
     Si pasas por encima, la chutas hacia donde vas. Rebota en árboles, en la
     fuente y en las rayas de tiza del campito. Dos críos (locales con futbol)
     juegan: el portero tapa la portería de mochilas y el otro va a por la
     pelota y te la pasa. Gol: la pelota cruza entre las mochilas.
   - La orxatera vende horchata con fartons para tomar o llevar.
   ===================================================================== */
import { T } from "../config.js";
import { CAMPO, PORTERIA, PORTERIA_CRIOS, SAQUE, BALL_R, FUTBOL, GOAL_LINES, SAVE_LINES, PASS_LINES, ORXATA_CARTA, ORXATA_LINES } from "../data/plaza.js";
import { CONSUMIBLES } from "../data/ocio.js";
import { hitsMap } from "./map.js";
import { addFloat } from "./world.js";
import { openDialog, opt, speakerOf } from "./dialog.js";
import { addBolsa, bolsaFree, applyConsumible } from "./consumo.js";
import { pick, random } from "./random.js";
import { dayOf } from "./clock.js";
import { nightNow } from "./player.js";
import { DOORS } from "../data/interiorgen.js";

const HOME_LINES = ["¡Me llama mi madre, que es tardísimo!", "¡Mañana la revancha!", "¡Que mañana hay cole!", "¡Me piro, que me la cargo!"];
/* De noche los críos no juegan: recogen y se van andando hasta el portal más cercano.
   Por la mañana vuelven a su sitio y la pelota, al centro. Devuelve true si es de noche. */
function kidsBedtime(world, dt) {
  const night = nightNow(world);
  for (const k of kids(world)) {
    if (k.hx == null) { k.hx = k.x; k.hy = k.y; }
    if (!night) {
      if (k.off || k.goHome) { Object.assign(k, { off: false, goHome: null, x: k.hx, y: k.hy }); world.pilota && Object.assign(world.pilota, { x: SAQUE.x, y: SAQUE.y, vx: 0, vy: 0, last: null }); }
      continue;
    }
    if (k.off) continue;
    if (!k.goHome) {
      let best = null, bd = Infinity;
      for (const d of DOORS) { const dd = (d.x - k.x) ** 2 + (d.y - k.y) ** 2; if (dd < bd) { bd = dd; best = d; } }
      k.goHome = best ? { x: best.x, y: best.y } : { x: k.x, y: k.y };
      addFloat(world, k, -26, pick(world, HOME_LINES), "#fff");
    }
    const dx = k.goHome.x - k.x, dy = k.goHome.y - k.y, d = len(dx, dy);
    const step = Math.min(d, FUTBOL.kidSpeed * dt);
    k.x += dx / d * step; k.y += dy / d * step;
    if (d > 2) k.face = [Math.round(dx / d), Math.round(dy / d)];
    if (d < 4) k.off = true;      // ya en casa
  }
  return night;
}

const kids = world => world.locals.filter(l => l.futbol);
const len = (x, y) => Math.hypot(x, y) || 1;

export function ensurePlaza(world) {
  if (!world.pilota) world.pilota = { x: SAQUE.x, y: SAQUE.y, vx: 0, vy: 0, goals: 0, last: null, cd: 0, t: 0 };
}

function kick(b, dx, dy, speed) {
  const n = len(dx, dy);
  b.vx = dx / n * speed; b.vy = dy / n * speed;
  b.cd = 0.25;
}

function goal(world, b, scorer) {
  addFloat(world, { x: b.x, y: b.y, area: "street" }, -20, pick(world, GOAL_LINES), "#ffe08a");
  const p = scorer && world.players[scorer];
  if (p) {
    p.goles = (p.goles || 0) + 1;
    const day = dayOf(world);
    if (p.goles % FUTBOL.goalsForRep === 0 && p.golesDay !== day) {
      p.golesDay = day; p.rep += 1;
      addFloat(world, p, -34, "Los críos del barri te respetan (+1 rep)", "#9bd14a");
    }
  }
  for (const k of kids(world)) addFloat(world, k, -26, random(world) < 0.5 ? "¡Noooo!" : "¡Otra, otra!", "#fff");
  Object.assign(b, { x: SAQUE.x, y: SAQUE.y, vx: 0, vy: 0, last: null, cd: 1 });
}

export function tickPlaza(world, dt) {
  ensurePlaza(world);
  const b = world.pilota;
  if (b.cd > 0) b.cd -= dt;
  b.t += dt;

  // Jugadores que pasan por encima: chut (si vas lanzado) o conducción
  if (b.cd <= 0) for (const p of Object.values(world.players)) {
    if (p.status !== "playing" || p.off || (p.area || "street") !== "street") continue;
    const dx = b.x - p.x, dy = b.y - p.y;
    if (Math.abs(dx) > 16 || Math.abs(dy) > 16 || dx * dx + dy * dy > 15 * 15) continue;
    const moving = p.move && (p.move.dx || p.move.dy);
    const fx = moving ? p.move.dx : dx, fy = moving ? p.move.dy : dy;
    kick(b, fx * 0.8 + dx / len(dx, dy) * 0.4, fy * 0.8 + dy / len(dx, dy) * 0.4, moving ? FUTBOL.kick : FUTBOL.dribble);
    b.last = p.id;
    break;
  }

  // Los dos críos: el portero se mueve delante de su portería; el otro persigue la pelota
  // (de noche se van a casa: kidsBedtime)
  const [keeper, runner] = kidsBedtime(world, dt) ? [] : kids(world);
  if (keeper) {
    const ty = Math.max(PORTERIA.y0 + 4, Math.min(PORTERIA.y1 - 4, b.y));
    const tx = PORTERIA.x - 16;
    keeper.x += Math.sign(tx - keeper.x) * Math.min(Math.abs(tx - keeper.x), FUTBOL.keeperSpeed * dt);
    keeper.y += Math.sign(ty - keeper.y) * Math.min(Math.abs(ty - keeper.y), FUTBOL.keeperSpeed * dt);
    keeper.face = [-1, 0];
    if (b.cd <= 0 && Math.hypot(b.x - keeper.x, b.y - keeper.y) < 13) {
      kick(b, -1, (random(world) - 0.5) * 1.2, 190);
      if (b.last) addFloat(world, keeper, -26, pick(world, SAVE_LINES), "#fff");
      b.last = null;
    }
  }
  if (runner) {
    const players = Object.values(world.players).filter(p => p.status === "playing" && !p.off && (p.area || "street") === "street" && Math.abs(p.x - b.x) < 8 * T && Math.abs(p.y - b.y) < 8 * T);
    const speed = Math.hypot(b.vx, b.vy);
    const near = players.some(p => Math.hypot(p.x - b.x, p.y - b.y) < 22);
    // si la pelota anda parada y nadie la toca, va a por ella
    let tx = runner.x, ty = runner.y;
    if (!near && speed < 90) { tx = b.x; ty = b.y; }
    else { tx = (CAMPO.x0 + CAMPO.x1) / 2 - 10; ty = b.y; }
    const dx = tx - runner.x, dy = ty - runner.y, d = len(dx, dy);
    const step = Math.min(d, FUTBOL.kidSpeed * dt);
    const nx = runner.x + dx / d * step, ny = runner.y + dy / d * step;
    if (!hitsMap(nx, ny, 6)) { runner.x = nx; runner.y = ny; }
    if (d > 2) runner.face = [Math.round(dx / d), Math.round(dy / d)];
    if (b.cd <= 0 && Math.hypot(b.x - runner.x, b.y - runner.y) < 12) {
      const target = players.length ? players[0] : { x: PORTERIA_CRIOS.x + 20, y: (PORTERIA.y0 + PORTERIA.y1) / 2 };
      kick(b, target.x - b.x, target.y - b.y, players.length ? 150 : 110);
      if (players.length && random(world) < 0.5) addFloat(world, runner, -26, pick(world, PASS_LINES), "#fff");
      b.last = null;
    }
  }

  // Física de la pelota, en dos pasos por fotograma para que no atraviese nada
  const steps = 2, h = dt / steps;
  for (let s = 0; s < steps; s++) {
    let nx = b.x + b.vx * h;
    if (nx + BALL_R > CAMPO.x1) {
      if (b.y > PORTERIA.y0 && b.y < PORTERIA.y1) { goal(world, b, b.last); return; }
      nx = CAMPO.x1 - BALL_R; b.vx = -Math.abs(b.vx) * FUTBOL.bounce;
    } else if (nx - BALL_R < CAMPO.x0) { nx = CAMPO.x0 + BALL_R; b.vx = Math.abs(b.vx) * FUTBOL.bounce; }
    else if (hitsMap(nx, b.y, BALL_R)) { nx = b.x; b.vx = -b.vx * FUTBOL.bounce; }
    b.x = nx;
    let ny = b.y + b.vy * h;
    if (ny - BALL_R < CAMPO.y0) { ny = CAMPO.y0 + BALL_R; b.vy = Math.abs(b.vy) * FUTBOL.bounce; }
    else if (ny + BALL_R > CAMPO.y1) { ny = CAMPO.y1 - BALL_R; b.vy = -Math.abs(b.vy) * FUTBOL.bounce; }
    else if (hitsMap(b.x, ny, BALL_R)) { ny = b.y; b.vy = -b.vy * FUTBOL.bounce; }
    b.y = ny;
  }
  const f = Math.exp(-FUTBOL.friction * dt);
  b.vx *= f; b.vy *= f;
  if (Math.abs(b.vx) < 2 && Math.abs(b.vy) < 2) b.vx = b.vy = 0;
}

/* ---------- La orxatera ---------- */
const fmt = v => (Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")) + " €";
export function talkOrxatera(world, p, l) {
  const opts = [];
  for (const k of ORXATA_CARTA) {
    const C = CONSUMIBLES[k];
    opts.push(opt(`${C.name} (${fmt(C.price)})`, "orxataTomar", { targetId: l.id, item: k }));
  }
  opts.push(opt("Una para llevar (a la bolsa)", "orxataLlevar", { targetId: l.id, item: "horchata" }));
  opts.push(opt("Nada, gracias"));
  openDialog(p, speakerOf(l), pick(world, ORXATA_LINES), opts.slice(0, 6), { targetId: l.id });
}

function orxataTomar(world, p, { item }) {
  const C = CONSUMIBLES[item];
  if (!C || !ORXATA_CARTA.includes(item)) return;
  if (p.money < C.price) return openDialog(p, { name: "Orxatera", color: "#f2e6c8" }, "Sin dinero no hay orxata, rei. Ni fartons.");
  p.money -= C.price;
  const extra = applyConsumible(world, p, item);
  addFloat(world, p, -26, item === "horchata" ? "Mmm... orxata fresqueta" : "¡Qué bien entra!", "#f2e6c8");
  openDialog(p, { name: "Orxatera", color: "#f2e6c8" }, `${item === "horchata" ? "Te sirve un vaso helado y tres fartons. Mojas uno y se te cae la mitad dentro. Así se toma." : "Aquí tienes, fresquito."} ${extra || ""}`.trim());
}
function orxataLlevar(world, p, { item }) {
  const C = CONSUMIBLES[item];
  if (!C) return;
  if (p.money < C.price) return openDialog(p, { name: "Orxatera", color: "#f2e6c8" }, "Sin dinero no hay orxata, rei.");
  if (bolsaFree(p) < 1) return openDialog(p, { name: "Orxatera", color: "#f2e6c8" }, "No te cabe en la bolsa. ¿Qué llevas ahí, el mercado entero?");
  p.money -= C.price;
  addBolsa(p, item);
  addFloat(world, p, -26, "Horchata a la bolsa", "#f2e6c8");
}

export const PLAZA_OPTIONS = { orxataTomar, orxataLlevar };
