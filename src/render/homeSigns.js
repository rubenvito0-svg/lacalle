/* =====================================================================
   BUZONES DE LOS PORTALES ("SE VENDE" / "TU CASA" / "LA CASA DE EL BOSS") en 2D y 3D
   Solo leen world.homePoints (ver sim/properties.js): cada cartel es un portal
   con varias viviendas; pt.list dice de quién es cada una.
   ===================================================================== */

export const SIGN_COLORS = { sale: "#2e9d57", mine: "#2f8fd6", other: "#7a6a58", boss: "#1c1a17" };
const isMine = (pt, p) => (pt.owners || []).includes(p.id) || (pt.tenants || []).includes(p.id);
const stateOf = (pt, p) => pt.boss ? "boss" : isMine(pt, p) ? "mine" : pt.forSale ? "sale" : "other";

// Texto de la etiqueta del cartel para este jugador
export function homeLabel(pt, p) {
  const mine = (pt.list || []).find(u => u.owner === p.id || u.tenant === p.id);
  if (mine && !pt.boss) return `${pt.name} · ${mine.owner === p.id ? "tienes el " : "vives en el "}${mine.label}`;
  return pt.name;
}
// Una línea por vivienda: de quién es (se pinta debajo del cartel cuando estás cerca)
export function homeLines(pt, p) {
  return (pt.list || []).map(u => ({
    text: u.owner === p.id ? u.text.replace(/: (de \S+|.+ la vende)/, ": TUYA") : u.tenant === p.id ? `${u.text} (tú)` : u.text,
    color: u.owner === p.id || u.tenant === p.id ? "#7fc8ff" : u.st === "libre" || u.st === "venta" || u.st === "alquiler" ? "#7fe08a" : "#d8d0c4",
  }));
}
export const homeLabelColor = (pt, p) => ({ sale: "#7fe08a", mine: "#7fc8ff", other: "#d8d0c4", boss: "#ffd34d" })[stateOf(pt, p)];

const SHORT = { sale: "VENDO", mine: "CASA", other: "PRIV.", boss: "BOSS" };
// 2D: poste y cartel visto desde arriba
export function drawHomeSign2D(g, pt, p) {
  const st = stateOf(pt, p), c = SIGN_COLORS[st];
  g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(pt.x - 9, pt.y - 3, 20, 10);
  g.fillStyle = "#3a3a3a"; g.fillRect(pt.x - 1, pt.y - 2, 3, 8);
  g.fillStyle = c; g.fillRect(pt.x - 10, pt.y - 10, 20, 10);
  g.strokeStyle = st === "boss" ? "#ffd34d" : "#f2f2f2"; g.lineWidth = 1; g.strokeRect(pt.x - 9.5, pt.y - 9.5, 19, 9);
  g.fillStyle = st === "boss" ? "#ffd34d" : "#fff"; g.font = "bold 6px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(SHORT[st], pt.x, pt.y - 5);
}

// 3D: poste con un cartel. tools: { THREE, add, u, canvasTexture }
export function createHomeSigns3D({ THREE, add, u, canvasTexture }) {
  const texts = { sale: ["SE VENDE", "o se alquila · Turia"], mine: ["TU CASA", ""], other: ["PRIVADO", ""], boss: ["LA CASA", "DE EL BOSS"] };
  const mats = {};
  for (const k in texts) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 160;
    const g = c.getContext("2d");
    const gold = k === "boss";
    g.fillStyle = SIGN_COLORS[k]; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = gold ? "#ffd34d" : "#fff"; g.lineWidth = 8; g.strokeRect(10, 10, 236, 140);
    g.fillStyle = gold ? "#ffd34d" : "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 46px system-ui, sans-serif"; g.fillText(texts[k][0], 128, texts[k][1] ? 66 : 80);
    if (texts[k][1]) { g.font = gold ? "bold 34px system-ui, sans-serif" : "22px system-ui, sans-serif"; g.fillText(texts[k][1], 128, 116); }
    mats[k] = new THREE.MeshStandardMaterial({ map: canvasTexture(c), roughness: 0.6 });
  }
  const edge = new THREE.MeshStandardMaterial({ color: "#e8e8e8" });
  const postMat = new THREE.MeshStandardMaterial({ color: "#3a3a3a", metalness: 0.4, roughness: 0.5 });
  const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6);
  const boardGeo = new THREE.BoxGeometry(0.8, 0.5, 0.04);
  const ROT = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
  const signs = new Map();

  function signFor(pt, side) {
    let s = signs.get(pt.id);
    if (s) return s;
    const grp = new THREE.Group();
    const post = new THREE.Mesh(postGeo, postMat); post.position.y = 0.75; grp.add(post);
    const board = new THREE.Mesh(boardGeo, [edge, edge, edge, edge, mats.sale, mats.sale]);
    board.position.y = 1.3; grp.add(board);
    grp.position.set(u(pt.x), 0, u(pt.y));
    grp.rotation.y = ROT[side] || 0;
    add(grp);
    grp.traverse(o => { o.castShadow = true; });
    s = { grp, board, state: "sale" };
    signs.set(pt.id, s);
    return s;
  }

  // sideOf(id) → lado de la fachada ("N", "S"...); visible(pt) → si toca verlo ahora
  return function update(world, p, visible, sideOf) {
    for (const pt of world.homePoints || []) {
      if (pt.use !== "sign") continue;
      const show = visible(pt);
      if (!show && !signs.has(pt.id)) continue;
      const s = signFor(pt, sideOf(pt.id));
      s.grp.visible = show;
      const st = stateOf(pt, p);
      if (st !== s.state) { s.state = st; s.board.material[4] = mats[st]; s.board.material[5] = mats[st]; }
    }
  };
}
