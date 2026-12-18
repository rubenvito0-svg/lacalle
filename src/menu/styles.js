/* Estilos del menú de inicio. Van en un .js (y no en un .css) para que los sirvan
   igual Vite, el lanzador de PowerShell y el servidor online, que solo publica .js de src/. */
export const MENU_CSS = `
/* Menú de inicio de La Calle. Va encima de #stage y escala con él (unidades cqw/cqh). */
.lc-menu {
  position: absolute; inset: 0; z-index: 10;
  container-type: size;
  overflow: hidden;
  color: #f4ead8;
  font-family: system-ui, "Segoe UI", sans-serif;
  user-select: none;
  outline: none;
  /* fondo de reserva mientras carga el 3D (o si no hay 3D) */
  background: radial-gradient(120% 80% at 50% 100%, #3b1f2b 0%, #1a1420 55%, #0e0c12 100%);
  transition: opacity .9s ease;
}
.lc-menu.has-city { background: transparent; }
.lc-menu.closing { opacity: 0; pointer-events: none; }

/* Capas de "cine": viñeta, degradado para leer, grano y franjas */
.lc-shade {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse at center, transparent 45%, rgba(5, 3, 8, .75) 100%),
    linear-gradient(180deg, rgba(10, 6, 14, .55) 0%, rgba(10, 6, 14, .05) 30%, rgba(10, 6, 14, .1) 55%, rgba(10, 6, 14, .8) 100%);
}
.lc-bars::before, .lc-bars::after {
  content: ""; position: absolute; left: 0; right: 0; height: 6cqh; background: #000; z-index: 1;
}
.lc-bars::before { top: 0; } .lc-bars::after { bottom: 0; }
.lc-grain {
  position: absolute; inset: -50%; pointer-events: none; opacity: .07;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  animation: lc-grain 0.6s steps(4) infinite;
}
@keyframes lc-grain {
  0% { transform: translate(0, 0); } 25% { transform: translate(-3%, 2%); }
  50% { transform: translate(2%, -3%); } 75% { transform: translate(-2%, -1%); } 100% { transform: translate(1%, 3%); }
}
/* Fundido a negro entre planos */
.lc-fade { position: absolute; inset: 0; background: #000; opacity: 1; pointer-events: none; transition: opacity .7s ease; }
.lc-fade.off { opacity: 0; }

/* ---------- Título ---------- */
.lc-center {
  /* caja 4:3 centrada: así título y "Crear personaje" caben igual en pantallas anchas o altas
     (dentro, cqw/cqh se miden sobre esta caja) */
  position: absolute; inset: 0; margin: auto; z-index: 2;
  width: min(100cqw, 133.333cqh); height: min(100cqh, 75cqw);
  container-type: size;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 2cqh;
}
.lc-titlebox { position: relative; text-align: center; margin-top: -6cqh; transition: transform .7s cubic-bezier(.2, .8, .2, 1); }
.lc-menu.step-create .lc-titlebox { transform: translateY(-4cqh) scale(.62); }
.lc-title {
  font-family: "Bungee", "Impact", "Arial Black", sans-serif;
  font-size: 15cqw; line-height: .95; letter-spacing: .02em;
  margin: 0; white-space: nowrap;
  background: linear-gradient(180deg, #ffe08a 0%, #ffb347 38%, #ff6a3d 62%, #e8336b 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  -webkit-text-stroke: .25cqw #1b0f14;
  /* sombra larga "extruida" y halo cálido */
  filter:
    drop-shadow(.35cqw .35cqw 0 #5b1630) drop-shadow(.35cqw .35cqw 0 #3e0f22) drop-shadow(.35cqw .35cqw 0 #22080f)
    drop-shadow(0 0 2.2cqw rgba(255, 110, 60, .45));
  animation: lc-in 1.2s cubic-bezier(.2, .9, .25, 1.2) both;
}
.lc-tag {
  position: absolute; right: -3cqw; bottom: -4.2cqw;
  font-family: "Permanent Marker", "Segoe Script", cursive;
  font-size: 5.2cqw; color: #2ef2dc; transform: rotate(-8deg);
  text-shadow: 0 0 .6cqw rgba(46, 242, 220, .9), 0 0 2cqw rgba(46, 242, 220, .55), .25cqw .25cqw 0 #08302c;
  animation: lc-tagin .5s .9s ease-out both, lc-flicker 6s 2s infinite;
}
.lc-sub {
  margin-top: 4.6cqw; font-size: 1.5cqw; letter-spacing: .55em; text-transform: uppercase;
  color: rgba(244, 234, 216, .72); text-shadow: 0 1px 3px #000;
  animation: lc-fadein 1s 1.3s both;
}
@keyframes lc-in { from { opacity: 0; transform: scale(1.35) translateY(-2cqh); filter: blur(12px); } }
@keyframes lc-tagin { from { opacity: 0; clip-path: inset(0 100% 0 0); } to { opacity: 1; clip-path: inset(0 0 0 0); } }
@keyframes lc-fadein { from { opacity: 0; } }
@keyframes lc-flicker {
  0%, 18%, 22%, 60%, 63%, 100% { opacity: 1; }
  20%, 61.5% { opacity: .35; }
}

/* ---------- "Pulsa cualquier tecla" ---------- */
.lc-press {
  font-family: "Bungee", "Impact", sans-serif; font-size: 1.9cqw; letter-spacing: .2em;
  color: #fff; text-shadow: 0 0 1cqw rgba(255, 179, 71, .8), 0 2px 4px #000;
  animation: lc-blink 1.4s ease-in-out infinite, lc-fadein 1s 1.6s both;
  margin-top: 5cqh; cursor: pointer;
}
@keyframes lc-blink { 50% { opacity: .25; } }

/* ---------- Menú principal ---------- */
.lc-nav { display: none; flex-direction: column; align-items: center; gap: 1.4cqh; margin-top: 4cqh; }
.lc-menu.step-main .lc-nav { display: flex; }
.lc-menu:not(.step-press) .lc-press { display: none; }
.lc-btn {
  position: relative; display: block; min-width: 34cqw;
  padding: 1.5cqh 3cqw; border: 0; cursor: pointer;
  font-family: "Bungee", "Impact", sans-serif; font-size: 2.4cqw; letter-spacing: .06em;
  color: #f4ead8; background: rgba(20, 12, 20, .62);
  clip-path: polygon(3% 0, 100% 0, 97% 100%, 0 100%);
  transition: transform .15s ease, background .15s ease, color .15s ease;
  animation: lc-slide .5s both;
}
.lc-btn:nth-child(2) { animation-delay: .08s; }
.lc-btn small {
  display: block; font-family: system-ui, "Segoe UI", sans-serif; font-size: 1.15cqw;
  letter-spacing: .04em; opacity: .7; text-transform: none; margin-top: .3cqh;
}
.lc-btn.sel, .lc-btn:hover:not(:disabled) {
  background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; transform: scale(1.06);
}
.lc-btn.sel::before {
  content: "▶"; position: absolute; left: 1.4cqw; top: 50%; transform: translateY(-50%); font-size: 1.4cqw;
}
.lc-btn:disabled { opacity: .45; cursor: default; }
@keyframes lc-slide { from { opacity: 0; transform: translateX(-4cqw); } }

/* ---------- Crear personaje ---------- */
.lc-create {
  display: none; gap: 3cqw; align-items: stretch;
  padding: 2.4cqh 2.6cqw; margin-top: -3cqh;
  background: rgba(14, 9, 16, .78); border: 1px solid rgba(255, 179, 71, .25);
  box-shadow: 0 2cqh 5cqh rgba(0, 0, 0, .5);
  animation: lc-fadein .4s both;
}
.lc-menu.step-create .lc-create { display: flex; }
#stage .lc-preview { position: static; inset: auto; display: block; align-self: center; width: 17cqw; height: 34cqh; image-rendering: auto; background: #1b1418; border: 1px solid rgba(255, 255, 255, .08); }
.lc-fields { display: flex; flex-direction: column; gap: 1.2cqh; min-width: 38cqw; }
.lc-fields h2 { margin: 0; font-family: "Bungee", "Impact", sans-serif; font-size: 2.2cqw; font-weight: normal; color: #ffb347; }
.lc-label { font-size: 1.2cqw; text-transform: uppercase; letter-spacing: .15em; opacity: .7; margin-bottom: .5cqh; }
.lc-name {
  width: 100%; box-sizing: border-box; font: inherit; font-size: 2cqw; padding: .9cqh 1cqw;
  color: #fff; background: rgba(255, 255, 255, .07); border: 1px solid rgba(255, 255, 255, .2); outline: none;
}
.lc-name:focus { border-color: #2ef2dc; box-shadow: 0 0 0 1px #2ef2dc; }
.lc-swatches { display: flex; gap: .7cqw; flex-wrap: wrap; }
.lc-sw {
  width: 2.4cqw; height: 2.4cqw; border-radius: 50%; border: 2px solid rgba(0, 0, 0, .5); cursor: pointer; padding: 0;
  transition: transform .1s;
}
.lc-sw:hover { transform: scale(1.15); }
.lc-sw.on { outline: 2px solid #fff; outline-offset: 2px; }
.lc-cols { display: flex; gap: 2.4cqw; }
.lc-col { display: flex; flex-direction: column; gap: 1.1cqh; }
.lc-chips { display: flex; gap: .5cqw; flex-wrap: wrap; max-width: 30cqw; }
.lc-chip {
  font: inherit; font-size: 1.15cqw; padding: .5cqh .8cqw; cursor: pointer;
  color: #f4ead8; background: rgba(255, 255, 255, .07); border: 1px solid rgba(255, 255, 255, .18);
}
.lc-chip:hover { border-color: #ffb347; }
.lc-chip.on { background: linear-gradient(90deg, #ff6a3d, #e8336b); border-color: transparent; color: #fff; }
.lc-range { width: 100%; accent-color: #ff6a3d; }
.lc-val { text-transform: none; letter-spacing: 0; opacity: .9; margin-left: .5cqw; }
.lc-row { display: flex; gap: 1cqw; margin-top: 1cqh; }
.lc-row .lc-btn { min-width: 0; flex: 1; font-size: 1.7cqw; padding: 1.2cqh 1.5cqw; animation: none; }
.lc-row .lc-go { background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; }
.lc-row .lc-btn:hover { transform: scale(1.04); }
.lc-note { font-size: 1.1cqw; opacity: .6; }

.lc-btn.lc-small { min-width: 20cqw; font-size: 1.6cqw; padding: 1cqh 2cqw; }

/* ---------- Créditos (rótulo que sube, como en el cine) ---------- */
.lc-credits {
  display: none; position: absolute; inset: 6cqh 0; z-index: 4; overflow: hidden; cursor: pointer;
  background: rgba(8, 5, 10, .82);
  -webkit-mask-image: linear-gradient(transparent, #000 18%, #000 82%, transparent);
  mask-image: linear-gradient(transparent, #000 18%, #000 82%, transparent);
}
.lc-menu.step-credits .lc-credits { display: block; }
.lc-menu.step-credits .lc-titlebox { opacity: 0; }
.lc-roll { position: absolute; left: 0; right: 0; text-align: center; animation: lc-roll 26s linear infinite; }
@keyframes lc-roll { from { transform: translateY(90cqh); } to { transform: translateY(-100%); } }
.lc-cr-title {
  font-family: "Bungee", "Impact", sans-serif; font-size: 7cqw; color: #ffb347;
  text-shadow: .3cqw .3cqw 0 #5b1630, 0 0 2cqw rgba(255, 110, 60, .45);
}
.lc-cr-by { font-family: "Permanent Marker", cursive; font-size: 2.4cqw; color: #2ef2dc; margin-bottom: 7cqh;
  text-shadow: 0 0 1cqw rgba(46, 242, 220, .6); }
.lc-cr-role { font-size: 1.3cqw; letter-spacing: .3em; text-transform: uppercase; opacity: .6; margin-top: 4.5cqh; }
.lc-cr-who { font-family: "Bungee", "Impact", sans-serif; font-size: 2.6cqw; color: #f4ead8; margin-top: .6cqh; }
.lc-cr-end { margin-top: 12cqh; font-family: "Permanent Marker", cursive; font-size: 3cqw; color: #ff6a3d; }
.lc-cr-end span { display: block; font-family: system-ui, sans-serif; font-size: 1.3cqw; color: #f4ead8; opacity: .6; letter-spacing: .3em; margin-top: 1cqh; }

/* ---------- Esquinas ---------- */
.lc-mute {
  position: absolute; right: 2cqw; bottom: 8cqh; z-index: 3;
  font: inherit; font-size: 1.3cqw; color: #f4ead8; cursor: pointer;
  background: rgba(20, 12, 20, .6); border: 1px solid rgba(255, 255, 255, .15); padding: .7cqh 1cqw;
}
.lc-mute:hover { border-color: #2ef2dc; }
.lc-gfx { bottom: calc(8cqh + 4.4cqh + 1.6cqw); }
.lc-inst-btn { bottom: calc(8cqh + 8.8cqh + 3.2cqw); border-color: #2ef2dc; }
.lc-menu.step-create .lc-credit { display: none; }
.lc-credit { position: absolute; left: 2cqw; bottom: 8cqh; z-index: 5; font-size: 1.05cqw; line-height: 1.5; opacity: .55; }
.lc-help { position: absolute; left: 0; right: 0; bottom: 8cqh; z-index: 3; text-align: center; font-size: 1.1cqw; opacity: .55; }
`;
