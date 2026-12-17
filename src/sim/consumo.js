/* =====================================================================
   CONSUMIR: comer, beber y tomarse lo que lleves (datos en data/ocio.js)

   - La bolsa (p.bolsa): latas, bocatas, cigarros... lo que te llevas de la
     barra. Va aparte de la mochila del género (BOLSA_CAP huecos).
   - Tecla C (acción { type: "consume" }): "¿Qué te tomas?" con lo de la bolsa,
     las sustancias de la mochila y abrir un cartón de tabaco.
   - Efectos (p.efx = { alc, t: { efecto: segundos }, said }):
       alcohol (0-120): contentillo, pedo (andas haciendo eses), ciego (más
         eses, más lento y alguna vomitona) y, si te pasas, te desmayas.
       café/energética: andas más rápido un rato.
       maría/hachís: vas más lento pero tranquilo (el calor baja antes).
       coca/pastillas: subidón y, después, bajón. Mezclar con mucho alcohol
         puede acabar en un chungo (desmayo).
     Comer y beber agua bajan el alcohol; comer cura golpes.
   - La Local: tomarte algo de la mochila delante de la patrulla sube el
     calor; ir muy pedo por la calle a la vista, también.
   Solo datos en el jugador: viaja en online y se guarda con la partida.
   ===================================================================== */
import { vehSpeed } from "./transporte.js";
import { ITEMS } from "../data/economy.js";
import { NARRATOR } from "../data/characters.js";
import { CONSUMIBLES, BOLSA_CAP, CIGS_PER_CARTON, EFECTOS, SUSTANCIAS, ALCOHOL, PERFUME, JOYAS } from "../data/ocio.js";
import { invTotal } from "./player.js";
import { INV_CAP } from "../config.js";
import { SMOKE } from "../data/charla.js";
import { addFloat } from "./world.js";
import { openDialog, opt } from "./dialog.js";
import { policeSees } from "./police.js";
import { isInside, interiorOf, leaveBuilding } from "./areas.js";
import { random, pick } from "./random.js";

/* ---------- Estado ---------- */
export function efxOf(p) {
  if (!p.efx) p.efx = { alc: 0, t: {} };
  if (!p.efx.t) p.efx.t = {};
  return p.efx;
}
export function bolsaOf(p) {
  if (!p.bolsa) p.bolsa = {};
  return p.bolsa;
}
export const bolsaSpace = p => Object.entries(bolsaOf(p)).reduce((s, [k, n]) => s + n * ((CONSUMIBLES[k] || {}).size || 0), 0);
export const bolsaFree = p => BOLSA_CAP - bolsaSpace(p);
export function addBolsa(p, item, n = 1) {
  const b = bolsaOf(p);
  b[item] = (b[item] || 0) + n;
}
function takeBolsa(p, item) {
  const b = bolsaOf(p);
  if (!(b[item] > 0)) return false;
  if (--b[item] <= 0) delete b[item];
  return true;
}

// Tramo de alcohol actual (o null si estás sereno)
export function alcTramo(p) {
  const a = p.efx ? p.efx.alc : 0;
  let t = null;
  for (const tr of ALCOHOL.tramos) if (a >= tr.min) t = tr;
  return t;
}
export const hasFx = (p, k) => !!(p.efx && p.efx.t && p.efx.t[k] > 0);

/* ---------- Efecto en el juego ---------- */
// Velocidad y "eses" al andar (los usa sim/update.js)
export function moveMods(world, p) {
  let speed = 1, wobble = 0;
  const e = p.efx;
  if (!e) return { speed: speed * vehSpeed(p), wobble };
  for (const k in e.t) if (e.t[k] > 0 && EFECTOS[k] && EFECTOS[k].speed) speed *= EFECTOS[k].speed;
  const tr = alcTramo(p);
  if (tr) { if (tr.speed) speed *= tr.speed; wobble = tr.wobble || 0; }
  speed *= vehSpeed(p);   // en bici, patinete o ciclomotor (sim/transporte.js)
  return { speed, wobble };
}
// Lo rápido que se enfría el calor (los porros te dejan "tranquilo": no das el cante)
export function heatDecayMult(p) {
  let m = 1;
  const e = p.efx;
  if (e) for (const k in e.t) if (e.t[k] > 0 && EFECTOS[k] && EFECTOS[k].heat) m *= EFECTOS[k].heat;
  return m;
}
// Movimiento con eses: se suma a la dirección que pide el jugador (sin azar: sale del reloj)
export function wobbleMove(world, p, dx, dy, wobble) {
  if (!wobble || (!dx && !dy)) return [dx, dy];
  const t = world.time;
  const s = Math.sin(t * 2.3 + p.x * 0.01) * 0.6 + Math.sin(t * 5.1) * 0.4;
  // perpendicular a la marcha, sin ir más rápido de lo que pides
  const nx = dx - dy * s * wobble, ny = dy + dx * s * wobble;
  const k = Math.hypot(dx, dy) / (Math.hypot(nx, ny) || 1);
  return [nx * k, ny * k];
}

/* ---------- Tomar algo ---------- */
const act = (world, p, type, secs) => { p.act = { type, until: world.time + secs }; };
const sound = (world, p, name) => world.events.push({ type: "sound", name, x: p.x, y: p.y, area: p.area || "street" });

function startFx(p, k, secs) {
  const e = efxOf(p);
  e.t[k] = Math.max(e.t[k] || 0, secs);
  if (k !== "bajon" && e.t.bajon > 0 && (k === "cafe" || k === "lleno")) e.t.bajon = Math.max(0, e.t.bajon - secs * 0.5);
}

// Aplica una consumición de la carta (de la barra o de la bolsa). Devuelve el texto del efecto.
export function applyConsumible(world, p, key) {
  const C = CONSUMIBLES[key];
  if (!C) return "";
  const e = efxOf(p);
  e.alc = Math.max(0, Math.min(130, e.alc + (C.alc || 0)));
  if (C.hp && p.hp != null) { p.hp = Math.min(100, p.hp + C.hp); if (p.hp >= 100) delete p.hp; }
  if (C.fx) startFx(p, C.fx[0], C.fx[1]);
  if (C.tipo === "comida") { startFx(p, "lleno", 60); if (e.t.bajon > 0) e.t.bajon = Math.max(0, e.t.bajon - 25); }
  if (C.tipo === "tabaco") {
    p.heat = Math.max(0, p.heat - SMOKE.calmHeat * 1.5);
    act(world, p, "smoke", 2.4);
    sound(world, p, "mechero");
    return "Te enciendes un cigarro. Un par de caladas y te calmas un poco (baja el calor).";
  }
  act(world, p, C.tipo === "comida" ? "eat" : "drink", 1.8);
  sound(world, p, C.tipo === "comida" ? "comer" : "beber");
  const tr = alcTramo(p);
  if (C.alc < 0 && e.alc < 25) return C.tipo === "comida" ? "Con algo en el estómago se ve todo más claro." : "Hidratarse: ese gran olvidado.";
  if (C.alc < 0) return "Te asienta un poco el cuerpo. Un poco.";
  if (!tr) return "Entra fresquito.";
  return tr.label === "Contentillo" ? "Empiezas a estar contentillo. Todo el mundo te cae mejor."
    : tr.label === "Pedo" ? "Vas pedo. Andas haciendo eses y te ríes solo."
    : "Vas ciego. El suelo se mueve y tú no lo has pedido.";
}

// Una sustancia de la mochila
function takeSustancia(world, p, item) {
  const S = SUSTANCIAS[item];
  if (!S || !(p.inv[item] > 0)) return;
  p.inv[item]--;
  if (item === "coca" && p.cut > p.inv.coca) p.cut = p.inv.coca;    // los gramos cortados no pueden ser más que los que quedan
  const e = efxOf(p);
  // Mezclar mucho: puede acabar mal
  const loaded = (hasFx(p, "coca") || hasFx(p, "pastillas")) && (item === "coca" || item === "pastillas");
  if ((loaded && random(world) < 0.4) || (e.alc >= 70 && (item === "coca" || item === "pastillas") && random(world) < 0.3)) {
    desmayo(world, p, "mezcla");
    return;
  }
  startFx(p, S.fx, S.secs);
  act(world, p, item === "maria" || item === "hachis" ? "smoke" : "drink", 2);
  if (item === "maria" || item === "hachis") sound(world, p, "mechero");
  addFloat(world, p, -26, `${EFECTOS[S.fx].icon} ${EFECTOS[S.fx].label}`, EFECTOS[S.fx].color);
  // ¿Te ha visto la Local?
  let extra = "";
  if (!isInside(p) || (interiorOf(p) && interiorOf(p).vis !== "baja")) {
    const cop = policeSees(world, p);
    if (cop) {
      p.heat = Math.min(100, p.heat + 25);
      addFloat(world, p, -40, "¡Te han visto!", "#ff6b6b");
      extra = " (Y la patrulla te ha visto hacerlo: sube el calor.)";
    } else if (!isInside(p)) {
      p.heat = Math.min(100, p.heat + 4);
    }
  }
  openDialog(p, NARRATOR, S.text + extra);
}

/* ---------- Desmayarse ---------- */
export function desmayo(world, p, why = "alcohol") {
  const e = efxOf(p);
  const lost = Math.min(p.money, Math.round(p.money * (0.1 + random(world) * 0.2)));
  p.money -= lost;
  e.alc = Math.min(e.alc, 45);
  delete e.t.coca; delete e.t.pastillas; delete e.t.cafe;
  e.t.bajon = 70;
  if (p.hp != null) p.hp = Math.max(30, p.hp);
  if (isInside(p) && interiorOf(p) && interiorOf(p).venue) leaveBuilding(world, p);   // de los locales te sacan a la calle
  const text = why === "mezcla"
    ? "El corazón se te pone a mil, te falta el aire y todo se apaga. Te despiertas en la acera con alguien preguntándote si estás bien. Has tenido suerte."
    : "Todo da vueltas... y se apaga. Te despiertas tirado, con la boca como un estropajo y un dolor de cabeza de campeonato.";
  openDialog(p, NARRATOR, `${text}${lost > 0 ? ` Por el camino alguien te ha aligerado la cartera: −${lost} €.` : ""} (Te espera un buen bajón.)`);
  p.dialog.fx = "fundido";
  addFloat(world, p, -26, lost > 0 ? `-${lost} €` : "Uf...", "#ff6b6b");
}

/* ---------- Menú de la tecla C ---------- */
export function openConsumir(world, p, page = 0) {
  if (p.dialog || p.jail || p.arrest) return;
  const b = bolsaOf(p);
  const opts = [];
  for (const k of Object.keys(b)) {
    const C = CONSUMIBLES[k];
    if (!C || !(b[k] > 0)) continue;
    const label = k === "cigarro" ? `Fumarte un cigarro (te quedan ${b[k]})` : `${C.tipo === "comida" ? "Comer" : "Beber"}: ${C.llevar || C.name} (${b[k]})`;
    opts.push(opt(label, "consumir", { item: k, from: "bolsa" }));
  }
  // Tabaco: si no te quedan cigarros sueltos, te fumas uno del cartón (y el resto a la bolsa)
  if (p.inv.tabaco > 0 && !(b.cigarro > 0)) opts.push(opt(`Fumarte uno del cartón de tabaco (${p.inv.tabaco} cartón${p.inv.tabaco > 1 ? "es" : ""})`, "consumir", { item: "tabaco", from: "carton" }));
  for (const k of Object.keys(SUSTANCIAS)) if (p.inv[k] > 0) opts.push(opt(`${SUSTANCIAS[k].verb} (${p.inv[k]} ${ITEMS[k].name.toLowerCase()})`, "consumir", { item: k, from: "inv" }));
  if (p.inv.perfume > 0) opts.push(opt(`Echarte perfume (${p.inv.perfume} frasco${p.inv.perfume > 1 ? "s" : ""})`, "consumir", { item: "perfume", from: "perfume" }));
  const bling = p.bling || 0;
  if (p.inv.joyas > 0 && bling < JOYAS.max) opts.push(opt(`Ponerte una joya (${p.inv.joyas} en la mochila, llevas ${bling})`, "consumir", { item: "joyas", from: "ponerse" }));
  if (bling > 0) opts.push(opt(`Quitarte una joya (llevas ${bling})`, "consumir", { item: "joyas", from: "quitarse" }));
  if (!opts.length) {
    openDialog(p, NARRATOR, "No llevas nada que tomarte. En los bares, pubs y discotecas puedes pedir algo para llevar (C abre este menú).");
    return;
  }
  // Como mucho 5 opciones + "Nada" (teclas 1-6): si hay más, van por páginas con "Más…"
  const PER = 4, pages = opts.length > 5 ? Math.ceil(opts.length / PER) : 1;
  const pg = Math.max(0, Math.min(pages - 1, page | 0));
  const list = pages > 1 ? opts.slice(pg * PER, pg * PER + PER) : opts;
  if (pages > 1) list.push(opt(`Más… (${pg + 1}/${pages})`, "consumirMas", { page: (pg + 1) % pages }));
  list.push(opt("Nada"));
  const tr = alcTramo(p);
  openDialog(p, NARRATOR, `¿Qué te tomas?${tr ? ` (Vas ${tr.label.toLowerCase()}.)` : ""}`, list);
}

export const CONSUMO_OPTIONS = {
  consumirMas(world, p, { page }) { p.dialog = null; openConsumir(world, p, page); },
  consumir(world, p, { item, from }) {
    if (p.jail || p.arrest) return;
    if (from === "inv") return takeSustancia(world, p, item);
    if (from === "carton") {
      if (!(p.inv.tabaco > 0)) return;
      p.inv.tabaco--;
      addBolsa(p, "cigarro", CIGS_PER_CARTON - 1);
      const text = applyConsumible(world, p, "cigarro");
      addFloat(world, p, -26, "🚬", "#ffe9a0");
      openDialog(p, NARRATOR, `Abres un cartón. ${text} Los otros ${CIGS_PER_CARTON - 1} cigarros, a la bolsa (C para fumarte otro). Un cartón abierto ya no se puede vender.`);
      return;
    }
    if (from === "perfume") {
      if (!(p.inv.perfume > 0)) return;
      p.inv.perfume--;
      startFx(p, "perfume", PERFUME.secs);
      act(world, p, "drink", 1.2);
      addFloat(world, p, -26, `${EFECTOS.perfume.icon} ${EFECTOS.perfume.label}`, EFECTOS.perfume.color);
      openDialog(p, NARRATOR, "Pssst, pssst. Hueles a anuncio de Navidad. Un rato ligas con más facilidad (y te ahorras la ducha).");
      return;
    }
    if (from === "ponerse") {
      if (!(p.inv.joyas > 0) || (p.bling || 0) >= JOYAS.max) return;
      p.inv.joyas--;
      p.bling = (p.bling || 0) + 1;
      const piece = ["una cadena de oro", "un reloj que brilla más que el sol", "un anillo gordo"][p.bling - 1];
      addFloat(world, p, -26, "✨ ¡Qué pinta!", "#ffd34d");
      openDialog(p, NARRATOR, `Te pones ${piece}. Ahora llevas ${p.bling} joya${p.bling > 1 ? "s" : ""}: ligas más y los compradores te pagan un pelín mejor (+${Math.round(p.bling * JOYAS.sell * 100)}%). Ojo, que son robadas: si te detienen, adiós.`);
      return;
    }
    if (from === "quitarse") {
      if (!(p.bling > 0)) return;
      if (invTotal(p) + ITEMS.joyas.size > INV_CAP) { openDialog(p, NARRATOR, "No te cabe en la mochila. Haz sitio antes de quitártela."); return; }
      p.bling--;
      p.inv.joyas = (p.inv.joyas || 0) + 1;
      if (!p.bling) delete p.bling;
      openDialog(p, NARRATOR, "Te la quitas y la guardas en la mochila. Lista para vender.");
      return;
    }
    if (!takeBolsa(p, item)) return;
    const text = applyConsumible(world, p, item);
    addFloat(world, p, -26, text.length < 30 ? text : (CONSUMIBLES[item].llevar || CONSUMIBLES[item].name), "#ffe9a0");
    if (efxOf(p).alc >= ALCOHOL.limite) { desmayo(world, p); return; }
    openDialog(p, NARRATOR, text);
  },
};

/* ---------- Cada fotograma ---------- */
export function tickConsumo(world, p, dt) {
  const e = p.efx;
  if (!e) return;
  // alcohol: baja solo (más rápido con algo en el estómago)
  if (e.alc > 0) e.alc = Math.max(0, e.alc - ALCOHOL.decay * (hasFx(p, "lleno") ? 1.5 : 1) * dt);
  for (const k in e.t) {
    if (!(e.t[k] > 0)) { delete e.t[k]; continue; }
    e.t[k] -= dt;
    if (e.t[k] <= 0) {
      delete e.t[k];
      const F = EFECTOS[k];
      if (F && F.then) { e.t[F.then[0]] = F.then[1]; addFloat(world, p, -26, `${EFECTOS[F.then[0]].icon} ${EFECTOS[F.then[0]].label}`, EFECTOS[F.then[0]].color); }
    }
  }
  if (p.dialog || p.jail || p.arrest) return;
  if (e.alc >= ALCOHOL.limite) { desmayo(world, p); return; }
  const tr = alcTramo(p);
  // ciego: alguna vomitona (baja el alcohol, pero qué mal)
  if (tr && tr.label === "Ciego" && random(world) < dt / 25) {
    p.act = { type: "vomit", until: world.time + 2 };
    e.alc = Math.max(0, e.alc - 12);
    addFloat(world, p, -26, pick(world, ["¡Buaaargh!", "Ay, ay, ay...", "Esto no lo has visto, ¿eh?"]), "#b6d46a");
    sound(world, p, "vomito");
  }
  // muy pedo por la calle a la vista de la patrulla: das el cante
  if (tr && tr.min >= 55 && !isInside(p) && policeSees(world, p)) {
    p.heat = Math.min(100, p.heat + 5 * dt);
    if (!e.said || world.time - e.said > 20) { e.said = world.time; addFloat(world, p, -40, "La Local te mira raro", "#ffb347"); }
  }
}
