/* =====================================================================
   AMBIENTE 3D DE LOS LOCALES DE OCIO (pubs, coctelerías y discotecas)
   Lo llama interior3d.js al montar un interior con I.venue (data/ocio.js).
   Añade lo que no es un mueble "de caja":
     - rótulo de neón con el nombre del local en la pared del fondo
     - discotecas: pista de baldosas que se encienden al ritmo, bola de
       espejos que gira, láseres desde la cabina y luz de colores
     - pubs: lámpara de billar colgada y luz cálida que parpadea un poco
     - coctelerías: velitas en las mesas y luz que cambia despacio
   Devuelve { tick(time, light) } para animarlo cada fotograma (three3d.js).
   ===================================================================== */

const BPM = { techno: 128, bakalao: 136, latino: 96, rock: 120, rumba: 104, lounge: 112 };

function neonCanvas(text, color) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  let size = 78;
  g.font = `${size}px 'Permanent Marker', 'Bungee', cursive`;
  while (g.measureText(text).width > c.width - 40 && size > 30) { size -= 4; g.font = `${size}px 'Permanent Marker', 'Bungee', cursive`; }
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = color; g.lineJoin = "round";
  for (const blur of [40, 22, 10]) { g.shadowBlur = blur; g.strokeStyle = color; g.lineWidth = 6; g.strokeText(text, 256, 66); }
  g.shadowBlur = 6; g.fillStyle = "#ffffff"; g.fillText(text, 256, 66);
  return c;
}

export function decorVenue(THREE, I, { group, own, mat, canvasTexture }) {
  const V = I.venue;
  if (!V) return null;
  const neon = V.neon || "#ff4fa0";
  const anims = [];

  // Rótulo de neón en la pared norte
  const tex = own(canvasTexture(neonCanvas(I.name.replace(/^(Pub|Sala|Cocteleria) /, ""), neon)));
  const signMat = own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(3.2, 0.8)), signMat);
  const neonItem = I.items.find(it => it.t === "neon");
  sign.position.set(neonItem ? neonItem.x + neonItem.w / 2 : I.w / 2, 2.1, 1.3);
  sign.rotation.x = -0.55;   // inclinado hacia la cámara, que mira desde arriba
  group.add(sign);
  anims.push(t => { signMat.opacity = 0.9 + Math.sin(t * 9) * 0.04 + (Math.sin(t * 0.7) > 0.985 ? -0.5 : 0); });   // algún parpadeo

  const bpm = BPM[V.music] || 120, beatHz = bpm / 60;
  let lightFn = null;

  if (I.kind === "disco") {
    // Pista: baldosas de luz
    const P = I.items.find(it => it.t === "pista");
    if (P) {
      const tileGeo = own(new THREE.PlaneGeometry(0.9, 0.9));
      const tiles = [];
      for (let j = 0; j < P.h; j++) for (let i = 0; i < P.w; i++) {
        const m = own(new THREE.MeshStandardMaterial({ color: "#111", emissive: "#ff00aa", emissiveIntensity: 0.6, roughness: 0.3 }));
        const tile = new THREE.Mesh(tileGeo, m);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(P.x + i + 0.5, 0.012, P.y + j + 0.5);
        group.add(tile);
        tiles.push({ m, i, j });
      }
      const col = new THREE.Color();
      anims.push(t => {
        const beat = Math.floor(t * beatHz), ph = (t * beatHz) % 1;
        const mode = Math.floor(beat / 16) % 3;
        for (const T of tiles) {
          let hue, on;
          if (mode === 0) { hue = ((T.i + T.j) * 0.09 + beat * 0.13) % 1; on = (T.i + T.j + beat) % 2 === 0; }
          else if (mode === 1) { hue = (beat * 0.07 + T.j * 0.05) % 1; on = Math.abs(T.i - (beat % P.w)) <= 1; }
          else { hue = (T.i * 0.11 + t * 0.2) % 1; on = Math.sin(T.i * 1.3 + T.j * 2.1 + t * 4) > 0.2; }
          col.setHSL(hue, 1, 0.5);
          T.m.emissive.copy(col);
          T.m.emissiveIntensity = on ? 1.1 * (1 - ph * 0.5) : 0.08;
        }
      });
      // Bola de espejos
      const ballGeo = own(new THREE.IcosahedronGeometry(0.32, 2));
      const ballMat = own(new THREE.MeshStandardMaterial({ color: "#e8e8f0", metalness: 1, roughness: 0.15, flatShading: true, emissive: "#333344" }));
      const ball = new THREE.Mesh(ballGeo, ballMat);
      const cx = P.x + P.w / 2, cz = P.y + P.h / 2;
      ball.position.set(cx, 2.35, cz);
      group.add(ball);
      const wire = new THREE.Mesh(own(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4)), mat("#222"));
      wire.position.set(cx, 2.6, cz); group.add(wire);
      // Motitas de luz que la bola tira sobre la pista
      const dotGeo = own(new THREE.CircleGeometry(0.06, 6));
      const dotMat = own(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }));
      const dots = [];
      for (let k = 0; k < 26; k++) {
        const d = new THREE.Mesh(dotGeo, dotMat);
        d.rotation.x = -Math.PI / 2;
        group.add(d);
        dots.push({ d, a: k * 2.39996, r: 0.6 + (k % 7) * 0.45 });
      }
      anims.push(t => {
        ball.rotation.y = t * 0.8;
        for (const o of dots) {
          const a = o.a + t * 0.8;
          o.d.position.set(cx + Math.cos(a) * o.r * 1.3, 0.02, cz + Math.sin(a) * o.r * 0.8);
        }
      });
      // Láseres desde la cabina del DJ
      const booth = I.items.find(it => it.t === "djbooth");
      if (booth) {
        const bx = booth.x + booth.w / 2, bz = booth.y + 0.3;
        const lasers = [];
        const colors = [neon, "#2ee6d0", "#ffffff", "#ffd34d"];
        for (let k = 0; k < 4; k++) {
          const len = 6;
          const geo = own(new THREE.BoxGeometry(0.025, 0.025, len)); geo.translate(0, 0, len / 2);
          const m = own(new THREE.MeshBasicMaterial({ color: colors[k], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
          const beam = new THREE.Mesh(geo, m);
          beam.position.set(bx + (k - 1.5) * 0.4, 1.35, bz);
          group.add(beam);
          lasers.push({ beam, m, k });
        }
        anims.push(t => {
          const on = Math.floor(t * beatHz / 8) % 2 === 0;
          for (const L of lasers) {
            L.beam.visible = on;
            L.beam.rotation.y = Math.sin(t * 1.3 + L.k * 1.7) * 0.9;
            L.beam.rotation.x = 0.12 + Math.sin(t * 0.9 + L.k) * 0.1;
            L.m.opacity = 0.35 + 0.3 * Math.abs(Math.sin(t * beatHz * Math.PI));
          }
        });
      }
    }
    // Luz del local: color que gira y late con el bombo
    const c = new THREE.Color();
    lightFn = (t, light) => {
      const ph = (t * beatHz) % 1;
      c.setHSL((t * 0.05 + Math.floor(t * beatHz / 4) * 0.17) % 1, 0.85, 0.55);
      light.color.copy(c);
      light.intensity = 9 + 9 * Math.pow(1 - ph, 3);
    };
  } else if (I.kind === "pub") {
    const pool = I.items.find(it => it.t === "pool");
    if (pool) {   // lámpara de billar
      const shade = new THREE.Mesh(own(new THREE.BoxGeometry(pool.w * 0.8, 0.14, 0.45)), mat("#1f4a2a"));
      shade.position.set(pool.x + pool.w / 2, 1.85, pool.y + pool.h / 2);
      group.add(shade);
      const bulb = new THREE.Mesh(own(new THREE.BoxGeometry(pool.w * 0.7, 0.03, 0.35)), own(new THREE.MeshBasicMaterial({ color: "#fff2c0" })));
      bulb.position.set(pool.x + pool.w / 2, 1.77, pool.y + pool.h / 2);
      group.add(bulb);
      for (const dx of [-0.6, 0.6]) {
        const w = new THREE.Mesh(own(new THREE.CylinderGeometry(0.01, 0.01, 0.75, 4)), mat("#222"));
        w.position.set(pool.x + pool.w / 2 + dx, 2.25, pool.y + pool.h / 2); group.add(w);
      }
    }
    lightFn = (t, light) => { light.intensity = 13 + Math.sin(t * 13) * 0.25 + Math.sin(t * 3.1) * 0.4; };
  } else if (I.kind === "cocteleria") {
    // velitas en las mesas bajas
    const flameMat = own(new THREE.MeshBasicMaterial({ color: "#ffcf6a" }));
    const flames = [];
    for (const it of I.items) if (it.t === "lowtable" || it.t === "table") {
      const f = new THREE.Mesh(own(new THREE.SphereGeometry(0.035, 6, 4)), flameMat);
      f.position.set(it.x + it.w / 2, (it.t === "table" ? 0.8 : 0.5), it.y + it.h / 2);
      group.add(f); flames.push(f);
    }
    anims.push(t => { flames.forEach((f, k) => { f.scale.y = 1 + Math.sin(t * 11 + k) * 0.25; }); });
    const c = new THREE.Color();
    lightFn = (t, light) => { c.setHSL(0.62 + Math.sin(t * 0.15) * 0.08, 0.5, 0.62); light.color.lerp(c, 0.5); light.intensity = 12; };
  }

  return {
    tick(t, light) {
      for (const f of anims) f(t);
      if (lightFn && light) lightFn(t, light);
    },
  };
}
