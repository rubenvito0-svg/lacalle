/* =====================================================================
   TABLÓN DE NOVEDADES (menú de inicio)
   Un cartel pegado a la izquierda del menú principal con lo último que se
   ha metido en el juego. Las entradas están en data/novedades.js: para
   añadir una, se toca solo ese fichero.

   Lo que el jugador aún no había visto sale marcado con "NUEVO" (se
   recuerda en localStorage, "lacalle.novedades"). Lo que todavía no está
   instalado sale al final, como "EN CAMINO".
   ===================================================================== */
import { NOVEDADES } from "../data/novedades.js";

const KEY = "lacalle.novedades";
const MAX = 8;                     // cuántas instaladas se enseñan como mucho
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const CSS = `
/* Va a la izquierda, por debajo del título (a la derecha está el «València»).
   Todo en em: la letra base sale del lado más corto, así no se hace enorme en pantallas anchas. */
.lc-news {
  display: none; position: absolute; z-index: 3;
  left: 2.4cqw; top: 46cqh; bottom: 15cqh;
  width: min(24cqw, 44cqh);
  font-size: min(1.05cqw, 1.75cqh);
  transform: rotate(-1.2deg);
  flex-direction: column;
  background: rgba(14, 9, 16, .82);
  border: 1px solid rgba(46, 242, 220, .45);
  box-shadow: 0 0 1.2em rgba(46, 242, 220, .18), 0 1.6em 3em rgba(0, 0, 0, .55);
  animation: lc-news-in .6s .25s cubic-bezier(.2, .9, .25, 1.1) both;
}
.lc-menu.step-main .lc-news { display: flex; }
/* cinta de carrocero en las esquinas, como un cartel pegado en la pared */
.lc-news::before, .lc-news::after {
  content: ""; position: absolute; top: -.8em; width: 4em; height: 1.6em;
  background: rgba(232, 222, 190, .55); box-shadow: 0 1px 2px rgba(0, 0, 0, .4);
}
.lc-news::before { left: -1.1em; transform: rotate(-24deg); }
.lc-news::after { right: -1.1em; transform: rotate(22deg); }
.lc-news-h { padding: 1.1em 1.3em .7em; border-bottom: 1px dashed rgba(244, 234, 216, .2); }
.lc-news-h b {
  display: block; font-family: "Bungee", "Impact", sans-serif; font-weight: normal; font-size: 1.8em; line-height: 1; letter-spacing: .04em;
  background: linear-gradient(180deg, #ffe08a, #ff6a3d 70%, #e8336b);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.lc-news-h span {
  display: inline-block; margin-top: .25em;
  font-family: "Permanent Marker", "Segoe Script", cursive; font-size: 1.1em; color: #2ef2dc;
  text-shadow: 0 0 .5em rgba(46, 242, 220, .7); transform: rotate(-3deg);
}
.lc-news-list {
  list-style: none; margin: 0; padding: .3em 1.3em 1em; overflow-y: auto; flex: 1; min-height: 0;
  scrollbar-width: thin; scrollbar-color: rgba(255, 179, 71, .5) transparent;
  -webkit-mask-image: linear-gradient(#000 85%, transparent); mask-image: linear-gradient(#000 85%, transparent);
}
.lc-news-list li { padding: .8em 0 .7em; border-bottom: 1px solid rgba(255, 255, 255, .06); }
.lc-news-list li:last-child { border-bottom: 0; padding-bottom: 2.2em; }
.lc-news-top { display: flex; align-items: center; gap: .5em; margin-bottom: .3em; }
.lc-news-date { font-size: .85em; letter-spacing: .12em; text-transform: uppercase; opacity: .55; }
.lc-news-tag {
  font-family: "Bungee", "Impact", sans-serif; font-size: .72em; letter-spacing: .06em; line-height: 1;
  padding: .35em .5em; color: #12080f; background: linear-gradient(90deg, #ff6a3d, #e8336b);
}
.lc-news-tag.pronto { color: #ffb347; background: transparent; border: 1px solid rgba(255, 179, 71, .7); }
.lc-news-t { font-family: "Bungee", "Impact", sans-serif; font-size: 1.12em; color: #f4ead8; line-height: 1.15; }
.lc-news-x { font-size: .95em; line-height: 1.4; opacity: .72; margin-top: .25em; }
.lc-news-list li.pronto .lc-news-t { color: rgba(244, 234, 216, .7); }
@keyframes lc-news-in { from { opacity: 0; transform: translateX(-3em) rotate(-4deg); } }
`;

function injectCss() {
  if (document.getElementById("lc-news-css")) return;
  const s = document.createElement("style");
  s.id = "lc-news-css"; s.textContent = CSS;
  document.head.appendChild(s);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fechaCorta = f => { const [, m, d] = String(f).split("-").map(Number); return m && d ? `${d} ${MESES[m - 1]}` : ""; };

function vistas() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return new Set(); }
}

/** Pega el tablón en el menú (root = .lc-menu). Devuelve { refresh } para repintarlo. */
export function addNovedades(root) {
  injectCss();
  const box = document.createElement("aside");
  box.className = "lc-news";
  box.setAttribute("aria-label", "Novedades del juego");
  root.appendChild(box);
  // que la rueda del ratón mueva la lista y no otra cosa
  box.addEventListener("wheel", e => e.stopPropagation(), { passive: true });

  function refresh() {
    const seen = vistas();
    const firstTime = seen.size === 0;      // la primera vez no se marca todo como "NUEVO"
    // primero lo ya instalado (lo más nuevo arriba) y al final lo que está en camino
    const list = [...NOVEDADES.filter(n => !n.pronto).slice(0, MAX), ...NOVEDADES.filter(n => n.pronto)];
    box.innerHTML = `
      <div class="lc-news-h"><b>Novedades</b><span>lo último del barri</span></div>
      <ul class="lc-news-list">${list.map(n => {
        const tag = n.pronto ? `<span class="lc-news-tag pronto">En camino</span>`
          : !firstTime && !seen.has(n.id) ? `<span class="lc-news-tag">Nuevo</span>` : "";
        return `<li class="${n.pronto ? "pronto" : ""}">
          <div class="lc-news-top">${n.pronto ? "" : `<span class="lc-news-date">${fechaCorta(n.fecha)}</span>`}${tag}</div>
          <div class="lc-news-t">${esc(n.titulo)}</div>
          <div class="lc-news-x">${esc(n.texto)}</div>
        </li>`;
      }).join("")}</ul>`;
    // A partir de ahora todo lo instalado cuenta como visto
    try { localStorage.setItem(KEY, JSON.stringify(NOVEDADES.filter(n => !n.pronto).map(n => n.id))); } catch { /* sin localStorage */ }
  }

  return { refresh };
}
