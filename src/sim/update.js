/* =====================================================================
   AVANCE DEL MUNDO: tick(world, dt) mueve todo dt segundos.
   No dibuja nada ni lee el teclado: solo cambia datos de "world".
   ===================================================================== */
import { W, H, PLAYER_SPEED, PH, NPC_HALF, INTERACT_R, HEAT_DECAY, CACHEO_HEAT, MARKET_PERIOD, PAUSE_ON_DIALOG } from "../config.js";
import { box, overlap, dist, clamp, tc } from "../util.js";
import { LANES } from "../data/map.js";
import { BUYERS } from "../data/economy.js";
import { hitsArea, isInside, sameArea, reachDist, STREET } from "./areas.js";
import { npcById, activeCars, interactables, addFloat } from "./world.js";
import { policeSees, startCacheo } from "./police.js";
import { tickPolice, updatePoliceCar } from "./persecucion.js";
import { tickJail, tickArrest, JAIL_AREA } from "./jail.js";
import { rand, random, randInt, pick } from "./random.js";

// Solo se comparan entidades cercanas (el mapa es grande): margen en píxeles
const NEAR = 90;
const near = (a, b, r = NEAR) => Math.abs(a.x - b.x) < r && Math.abs(a.y - b.y) < r;
// Un coche "parado" (velocidad en px/s) y el medio cuerpo de un peatón
const CAR_STOPPED = 8, WALKER_HALF = 6;
// Paciencia: si un coche lleva este rato parado por un peatón o en un cruce, pasa con cuidado
// durante PUSH_T segundos (nunca se salta al coche de delante de su carril)
const PATIENCE = 6, PUSH_T = 2;
import { tickStashes } from "./stashes.js";
import { tickHustle } from "./hustle.js";
import { tickGigs } from "./gigs.js";
import { tickDeals } from "./deals.js";
import { tickHomes } from "./properties.js";
import { openDialog } from "./dialog.js";
import { tickBrawl, isDown, fightOf } from "./brawl.js";
import { tickMissions } from "./missions.js";
import { tickGangs, gangHeatMult } from "./gangs.js";
import { tickSocial } from "./social.js";
import { tickCharla } from "./charla.js";
import { tickNocturnas } from "./nocturnas.js";
import { tickOcio } from "./ocio.js";
import { tickConsumo, moveMods, wobbleMove, heatDecayMult } from "./consumo.js";
import { tickSecretas } from "./secretas.js";
import { busStep, tickBus } from "./bus.js";
import { tickTransporte, vehBump } from "./transporte.js";
import { tickMovil } from "./movil.js";
import { tickPlaza } from "./plaza.js";
import { lightAt, toStopLine } from "./semaforos.js";
import { isInaki, inakiWrap, inakiStops, RIDER_REACH } from "./inaki.js";
import { INAKI_HONK } from "../data/inaki.js";

export const carRect = c => c.axis === "h"
  ? { x: c.x - 23, y: c.y - 11, w: 46, h: 22 }
  : { x: c.x - 11, y: c.y - 23, w: 22, h: 46 };

// Zona que el coche "mira" delante para frenar
function lookRect(c) {
  const L = 34;
  if (c.axis === "h") return c.dir > 0 ? { x: c.x + 23, y: c.y - 11, w: L, h: 22 } : { x: c.x - 23 - L, y: c.y - 11, w: L, h: 22 };
  return c.dir > 0 ? { x: c.x - 11, y: c.y + 23, w: 22, h: L } : { x: c.x - 11, y: c.y - 23 - L, w: 22, h: L };
}

const activePlayers = world => Object.values(world.players).filter(p => p.status === "playing");
// Peatones y coches solo "ven" a los jugadores que están en la calle
const anyPlayerIn = (world, rect) => activePlayers(world).some(p => !isInside(p) && overlap(rect, box(p.x, p.y, PH)));

// Bloqueo del jugador: mapa de su zona, NPCs de su zona y coches (en la calle).
// Con NPCs/coches solo bloquea si "entra" en ellos (así nunca se queda atascado).
function blocked(world, cars, p, nx, ny, ox, oy) {
  if (hitsArea(p.area, nx, ny, PH)) return true;
  const nr = box(nx, ny, PH), or = box(ox, oy, PH);
  for (const n of world.npcs) {
    if (!n.present || !sameArea(n, p)) continue;
    const r = box(n.x, n.y, NPC_HALF);
    if (overlap(nr, r) && !overlap(or, r)) return true;
  }
  if (isInside(p)) return false;
  for (const c of cars) {
    if (!near(c, { x: nx, y: ny })) continue;
    const r = carRect(c);
    if (overlap(nr, r) && !overlap(or, r)) { if (p.veh) vehBump(world, p, c); return true; }   // en bici o moto: ¡pum! (sim/transporte.js)
  }
  return false;
}

function updatePlayer(world, cars, p, dt) {
  if (isDown(world, p) || p.arrest) return;         // tirado en el suelo (paliza o detención)
  if (p.bus && p.bus.phase === "dentro") return;     // montado en el autobús (sim/bus.js)
  let { dx, dy } = p.move;
  if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
  if (dx || dy) { p.fx = dx; p.fy = dy; }
  // Lo que te has tomado (sim/consumo.js): más rápido, más lento o haciendo eses
  const mods = moveMods(world, p);
  [dx, dy] = wobbleMove(world, p, dx, dy, mods.wobble);

  const sp = PLAYER_SPEED * mods.speed * dt;
  const nx = p.x + dx * sp;
  if (!blocked(world, cars, p, nx, p.y, p.x, p.y)) p.x = nx;
  const ny = p.y + dy * sp;
  if (!blocked(world, cars, p, p.x, ny, p.x, p.y)) p.y = ny;
}

function updateWalker(world, cars, w, dt) {
  if (w.robbedCd > 0) w.robbedCd -= dt;
  if (w.backTo) return;                              // volviendo a su sitio tras una pelea (sim/brawl.js)
  const act = w.act && w.act.until > world.time ? w.act.type : null;
  if (act && act !== "flee") return;                 // saludando, discutiendo, peleando o en el suelo
  if (w.wait > 0 && !act) { w.wait -= dt; return; }
  const [tx, ty] = w.path[w.idx];
  const gx = tc(tx), gy = tc(ty);
  const dx = gx - w.x, dy = gy - w.y, d = Math.hypot(dx, dy);

  if (d < 1) {
    w.x = gx; w.y = gy;
    if (w.loop) w.idx = (w.idx + 1) % w.path.length;
    else {
      w.idx += w.step;
      if (w.idx >= w.path.length || w.idx < 0) { w.step *= -1; w.idx += 2 * w.step; }
    }
    if (random(world) < 0.3) w.wait = rand(world, 0.8, 2.2);
    return;
  }

  const vx = dx / d, vy = dy / d;
  const ahead = { x: w.x + vx * 14 - 9, y: w.y + vy * 14 - 9, w: 18, h: 18 };

  if (anyPlayerIn(world, ahead)) {
    w.blockedT += dt;
    if (w.blockedT > 1.5 && !w.saidSorry) { addFloat(world, w, -20, "Con permiso...", "#eee"); w.saidSorry = true; }
    return;
  }
  const speed = act === "flee" ? w.speed * 2.4 : w.robbedCd > 50 ? w.speed * 2 : w.speed; // tras un intento de robo, se aleja rápido
  const step = Math.min(d, speed * dt);
  // Se espera a los coches que vienen; si el coche está parado (esperándole a él), cruza,
  // salvo que el paso le meta dentro del coche. Si no, peatón y coche se esperan para siempre
  // y detrás se queda atascada toda la calle (patrullas incluidas).
  const body = box(w.x + vx * step, w.y + vy * step, WALKER_HALF);
  for (const c of cars) {
    if (!near(c, w) || !overlap(ahead, carRect(c))) continue;
    if (c.v > CAR_STOPPED || overlap(body, carRect(c))) return;
  }
  w.blockedT = 0; w.saidSorry = false;

  w.x += vx * step; w.y += vy * step;
}

// La patrulla vuelve a entrar por el principio de un carril cualquiera
function respawnPolice(world, c) {
  c.lane = randInt(world, 0, LANES.length - 1);
  const L = LANES[c.lane];
  c.axis = L.axis; c.dir = L.dir;
  if (c.axis === "h") { c.y = L.c; c.x = c.dir > 0 ? -40 : W + 40; }
  else { c.x = L.c; c.y = c.dir > 0 ? -40 : H + 40; }
  c.v = c.speed;
}

function updateCar(world, cars, c, dt) {
  if (c.police && updatePoliceCar(world, c, dt)) return;   // registro o persecución (sim/persecucion.js)
  if (c.hidden > 0) { c.hidden -= dt; if (c.hidden <= 0) respawnPolice(world, c); return; }
  if (c.hold > 0) { c.hold -= dt; c.v = 0; return; }   // patrulla parada tras un control

  // Autobuses: paran en las marquesinas y abren puertas (sim/bus.js)
  let maxV = Infinity;
  if (c.model === "bus" && !c.police) {
    const r = busStep(world, c, dt);
    if (r.handled) return;
    if (r.maxV) maxV = r.maxV;
  }

  const ahead = lookRect(c);
  let reason = null;

  if (anyPlayerIn(world, ahead)) reason = "player";
  if (!reason && isInaki(c) && inakiStops(world, c, dt)) reason = "greet";   // Iñaki se para a tu lado
  const pushing = c.pushT > 0;   // se le ha acabado la paciencia: no espera a peatones ni en el cruce
  if (pushing) c.pushT -= dt;
  if (!reason && !pushing) for (const w of world.walkers) if (near(w, c) && overlap(ahead, box(w.x, w.y, 8))) { reason = "ped"; break; }
  if (!reason) for (const o of cars) {
    if (o !== c && o.lane === c.lane && near(o, c) && overlap(ahead, carRect(o))) { reason = "car"; break; }
  }
  // Cruces: no entrar si hay un coche del otro eje dentro (los verticales además ceden el paso)
  if (!reason && !pushing) {
    const mine = carRect(c);
    for (const X of LANES[c.lane].inters) {
      if (overlap(mine, X) || !overlap(ahead, X)) continue;
      for (const o of cars) {
        if (o.axis === c.axis || !near(o, c, 160)) continue;
        if (overlap(carRect(o), X)) { reason = "cross"; break; }
        if (c.axis === "v" && o.v > 5 && overlap(lookRect(o), X)) { reason = "cross"; break; }
      }
      if (reason) break;
    }
  }

  // Semáforos (sim/semaforos.js): en rojo se para antes del paso de cebra; en ámbar, solo si le da tiempo
  if (!reason) for (const X of LANES[c.lane].inters) {
    if (!X.signal) continue;
    const d = toStopLine(c, X);
    if (d == null || d > 140) continue;
    const light = lightAt(world.time, X, c.axis);
    if (light === "green" || (light === "amber" && d < 30)) continue;
    const room = Math.max(0, d - 36);          // la raya, antes del paso de cebra
    if (room < 3) { reason = "light"; break; }
    maxV = Math.min(maxV, Math.sqrt(2 * 220 * room));
  }

  if (reason) c.v = Math.max(0, c.v - 320 * dt);
  else c.v = Math.min(c.speed, maxV, c.v + 120 * dt);

  // Esperando a un peatón o en un cruce demasiado rato: algo está trabado, así que pasa
  c.waitT = (reason === "ped" || reason === "cross") && c.v < CAR_STOPPED ? (c.waitT || 0) + dt : 0;
  if (c.waitT > PATIENCE) { c.waitT = 0; c.pushT = PUSH_T; }

  c.honkCd -= dt;
  c.stopT = reason === "player" ? c.stopT + dt : 0;
  if (c.stopT > 0.9 && c.honkCd <= 0 && !c.police) { addFloat(world, c, -22, isInaki(c) ? pick(world, INAKI_HONK) : "¡Piii!", "#ffef9a"); c.honkCd = 3; }

  if (c.axis === "h") {
    c.x += c.v * c.dir * dt;
    const out = (c.dir > 0 && c.x > W + 40) || (c.dir < 0 && c.x < -40);
    if (out) { if (c.police) c.hidden = rand(world, 5, 12); else if (isInaki(c)) inakiWrap(world, c); else c.x = c.dir > 0 ? -40 : W + 40; }
  } else {
    c.y += c.v * c.dir * dt;
    const out = (c.dir > 0 && c.y > H + 40) || (c.dir < 0 && c.y < -40);
    if (out) { if (c.police) c.hidden = rand(world, 5, 12); else if (isInaki(c)) inakiWrap(world, c); else c.y = c.dir > 0 ? -40 : H + 40; }
  }
}

export function tick(world, dt) {
  const all = Object.values(world.players);
  // Un jugador: el mundo se pausa durante los diálogos y en la pantalla final
  if (PAUSE_ON_DIALOG && !world.online && all.some(p => p.dialog || p.status !== "playing")) return;
  const players = activePlayers(world);

  world.time += dt;
  for (const p of players) {
    p.playTime += dt;
    if (p.job) p.job.time += dt;
    p.heat = Math.max(0, p.heat - HEAT_DECAY * gangHeatMult(p) * heatDecayMult(p) * dt);
    tickConsumo(world, p, dt);   // alcohol, subidones y bajones (sim/consumo.js)
    if (p.cacheoCd > 0) p.cacheoCd -= dt;
    if (p.arrest) tickArrest(world, p, dt); // escena de la detención (sim/jail.js)
    else if (p.jail || p.area === JAIL_AREA) tickJail(world, p, dt);   // cumpliendo condena en el calabozo
  }

  // El mercado se mueve un poco cada cierto tiempo
  world.marketT -= dt;
  if (world.marketT <= 0) {
    world.marketT = MARKET_PERIOD;
    for (const k in world.market) world.market[k] = clamp(world.market[k] + rand(world, -0.1, 0.1), 0.75, 1.3);
  }

  // Los que tienen local (Pepe, Amparo...) alternan entre atender dentro y salir a la puerta
  for (const n of world.npcs) {
    if (!n.home || n.home.always || n.backTo || fightOf(world, n.id)) continue;   // no desaparece en mitad de una pelea
    n.timer -= dt;
    if (n.timer > 0) continue;
    const goOut = isInside(n);
    const to = goOut ? { area: STREET, ...n.street } : n.home;
    n.area = to.area; n.x = to.x; n.y = to.y;
    n.timer = goOut ? rand(world, 5, 10) : rand(world, 8, 16);
  }
  // Los clientes vuelven a tener ganas pasado un rato; las oportunidades se reponen
  for (const id in BUYERS) {
    if (BUYERS[id].fence) continue;
    const c = npcById(world, id);
    if (c.restock > 0) { c.restock -= dt; if (c.restock <= 0) c.stock = BUYERS[id].stock; }
  }
  for (const s of world.spots) if (s.cd > 0) s.cd -= dt;
  tickStashes(world, dt);
  tickHustle(world, dt);
  tickGigs(world, dt);
  tickHomes(world, dt);
  for (const p of players) { tickDeals(world, p, dt); tickMissions(world, p); }
  tickBrawl(world, dt);
  tickGangs(world, dt);
  tickSocial(world, dt);    // ofertas entre jugadores (sim/social.js)
  tickCharla(world, dt);    // mensajes de ligues y cacheos sin contestar (sim/charla.js)
  tickNocturnas(world, dt); // trabajadoras de la noche y el chulo (sim/nocturnas.js)
  tickOcio(world, dt);      // pubs y discotecas: horario, portero y gente bailando (sim/ocio.js)
  tickSecretas(world, dt);  // misiones secretas: audífonos de José Enrique (sim/secretas.js)

  tickBus(world, dt);       // autobuses que vienen a por ti y viajes (sim/bus.js)
  tickTransporte(world, dt);   // bicis, patinetes, ciclomotores, multas, grúa y carreras (sim/transporte.js)
  tickMovil(world, dt);        // batería, mensajes, Rastro y percances del móvil (sim/movil.js)
  tickPlaza(world, dt);     // la pelota de los críos en la plaza de inicio (sim/plaza.js)
  const cars = activeCars(world);
  for (const p of players) if (!p.dialog) updatePlayer(world, cars, p, dt);
  for (const w of world.walkers) updateWalker(world, cars, w, dt);
  for (const c of world.cars) updateCar(world, cars, c, dt);
  tickPolice(world, dt);     // agentes a pie, registros y persecuciones

  for (const p of players) {
    // Si vas caliente (o te tienen fichado) y la patrulla te ve, se para y baja un agente
    if (!p.dialog && !p.off && !p.wanted && !p.arrest && !p.jail && ((p.heat >= CACHEO_HEAT && p.cacheoCd <= 0) || p.fichado > 0)) {
      const cop = policeSees(world, p);
      if (cop) startCacheo(world, p, cop);
    }
    // Lo más cercano con lo que se puede interactuar (en su zona). Las puertas
    // cuentan como un poco más lejos: en la acera hay una cada pocos pasos y
    // si no, taparían a la gente.
    p.nearId = null;
    let best = INTERACT_R;
    for (const n of interactables(world, p.area || STREET)) {
      let d = reachDist(p, n) + (n.kind === "door" ? 14 : 0) - (n.kind === "rider" ? RIDER_REACH : 0);
      if (n.kind === "rider" && n.waitT > 0 && d < INTERACT_R) d = 0;   // Iñaki parado esperándote: él primero
      if (d < best) { best = d; p.nearId = n.id; }
    }
    // Avisos pendientes (alijo descubierto, alquiler vencido...)
    if (!p.dialog && !p.wanted && !p.arrest && p.notices.length) {     // en plena persecución, luego
      const n = p.notices.shift();
      openDialog(p, n.speaker, n.text);
    }
  }
}
