/* =====================================================================
   AZAR DE LA SIMULACIÓN
   La semilla vive dentro del mundo (world.rng, un número), así que el azar
   se guarda con la partida y un servidor puede reproducir exactamente lo
   mismo. Nunca usar Math.random() dentro de src/sim.
   ===================================================================== */

// mulberry32: rápido y suficiente para un juego
export function random(world) {
  let t = (world.rng = (world.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rand = (world, a, b) => a + random(world) * (b - a);
export const randInt = (world, a, b) => Math.floor(rand(world, a, b + 1));
export const pick = (world, arr) => arr[Math.floor(random(world) * arr.length)];
