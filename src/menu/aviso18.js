/* =====================================================================
   AVISO +18 (menú de inicio)
   La primera vez que alguien abre el juego, antes del menú principal, sale
   un aviso de contenido para adultos que hay que aceptar. Se recuerda en
   localStorage ("lacalle.mayor18"), así que solo sale una vez por navegador.
   Mismo estilo neón que el menú (menu/styles.js).
   ===================================================================== */
const KEY = "lacalle.mayor18";

const CSS = `
.lc-18 { position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
  background: rgba(6,3,10,.86); backdrop-filter: blur(3px); font-family: system-ui, "Segoe UI", sans-serif; color: #f4ead8; }
.lc-18-card { width: min(620px, 86%); padding: 28px 32px 24px; background: rgba(18,11,20,.95); border: 2px solid #e8336b;
  box-shadow: 0 0 28px rgba(232,51,107,.45), inset 0 0 18px rgba(232,51,107,.12); transform: skewX(-2deg); }
.lc-18-card > * { transform: skewX(2deg); }
.lc-18-badge { display: inline-block; font-family: "Bungee", "Impact", sans-serif; font-size: 38px; line-height: 1; padding: 8px 14px;
  border: 3px solid #ffe08a; color: #ffe08a; border-radius: 10px; text-shadow: 0 0 12px #ff6a3d; margin-bottom: 14px; }
.lc-18 h2 { margin: 0 0 10px; font-family: "Bungee", "Impact", sans-serif; font-weight: normal; font-size: 22px;
  background: linear-gradient(90deg, #ffb347, #e8336b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lc-18 p { margin: 0 0 10px; font-size: 15px; line-height: 1.5; opacity: .9; }
.lc-18 ul { margin: 0 0 14px 18px; padding: 0; font-size: 14px; line-height: 1.6; opacity: .85; }
.lc-18-row { display: flex; gap: 12px; margin-top: 16px; flex-wrap: wrap; }
.lc-18 button { cursor: pointer; font: inherit; font-weight: 700; font-size: 15px; padding: 11px 18px; border-radius: 4px; border: 0; }
.lc-18 .yes { background: linear-gradient(90deg, #ffb347, #e8336b); color: #12080f; }
.lc-18 .no { background: transparent; color: #f4ead8; border: 1px solid rgba(244,234,216,.3); }
.lc-18 .yes:hover, .lc-18 .yes:focus { box-shadow: 0 0 14px #e8336b; outline: none; }
.lc-18 small { display: block; margin-top: 12px; opacity: .5; font-size: 12px; }
.lc-18-tag { position: absolute; right: 2cqw; top: 2.4cqh; z-index: 6; font-family: "Bungee", "Impact", sans-serif; font-size: 1.3cqw;
  padding: .25em .5em; border: 2px solid #ffe08a; color: #ffe08a; border-radius: 6px; opacity: .8; }
/* Móvil en horizontal: poco alto, así que más compacto y con scroll si aun así no cabe */
@media (max-height: 520px) {
  .lc-18 { align-items: flex-start; overflow-y: auto; padding: 10px 0; }
  .lc-18-card { margin: auto; padding: 14px 22px 12px; }
  .lc-18-badge { font-size: 24px; padding: 4px 10px; margin-bottom: 6px; }
  .lc-18 h2 { font-size: 18px; margin-bottom: 6px; }
  .lc-18 p { font-size: 13px; margin-bottom: 6px; line-height: 1.4; }
  .lc-18 ul { font-size: 12px; line-height: 1.4; margin-bottom: 6px; }
  .lc-18-row { margin-top: 8px; }
  .lc-18 small { margin-top: 6px; }
}
`;

export const adultOk = () => { try { return localStorage.getItem(KEY) === "si"; } catch { return false; } };

// Etiqueta "+18" fija en una esquina del menú
export function addAdultTag(root) {
  injectCss();
  if (root.querySelector(".lc-18-tag")) return;
  const t = document.createElement("div");
  t.className = "lc-18-tag"; t.textContent = "+18"; t.title = "Juego para mayores de 18 años";
  root.appendChild(t);
}

function injectCss() {
  if (document.getElementById("lc-18-css")) return;
  const s = document.createElement("style");
  s.id = "lc-18-css"; s.textContent = CSS;
  document.head.appendChild(s);
}

// Enseña el aviso y llama a onAccept cuando se acepta. "Salir" lleva fuera del juego.
export function showAviso18(root, onAccept) {
  injectCss();
  const box = document.createElement("div");
  box.className = "lc-18";
  box.innerHTML = `
    <div class="lc-18-card" role="dialog" aria-modal="true" aria-labelledby="lc-18-h">
      <div class="lc-18-badge">+18</div>
      <h2 id="lc-18-h">Contenido para adultos</h2>
      <p>La Calle es un juego de ficción para mayores de 18 años. Retrata la vida callejera de un barrio inventado de València y contiene:</p>
      <ul>
        <li>Drogas, delitos y violencia callejera</li>
        <li>Lenguaje malsonante</li>
        <li>Temas adultos, como el trabajo sexual (siempre fuera de cámara, sin escenas explícitas)</li>
      </ul>
      <p>Al entrar confirmas que tienes 18 años o más.</p>
      <div class="lc-18-row">
        <button class="yes" type="button">Tengo 18 o más · Entrar</button>
        <button class="no" type="button">Salir</button>
      </div>
      <small>Todo es inventado: personajes, bandas y situaciones. Nada de esto es un consejo de vida.</small>
    </div>`;
  root.appendChild(box);
  const yes = box.querySelector(".yes"), no = box.querySelector(".no");
  const accept = () => {
    try { localStorage.setItem(KEY, "si"); } catch {}
    box.removeEventListener("keydown", onKey);
    box.remove();
    onAccept();
  };
  const onKey = e => {
    e.stopPropagation();
    if (e.key === "Enter" && document.activeElement !== no) { e.preventDefault(); accept(); }
  };
  yes.onclick = e => { e.stopPropagation(); accept(); };
  no.onclick = e => { e.stopPropagation(); location.href = "https://www.google.com/"; };
  box.addEventListener("pointerdown", e => e.stopPropagation());
  box.addEventListener("keydown", onKey);
  setTimeout(() => yes.focus(), 30);
  return box;
}
