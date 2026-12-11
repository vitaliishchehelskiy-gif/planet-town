// Building slots: evenly spread over the sphere (Fibonacci lattice). DOM/three-free.
import { WORLD } from '../balance/config.js';

export function createSlots(count = WORLD.slotCount, radius = WORLD.planetRadius, neighborDist = WORLD.neighborDist) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const slots = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    const n = [Math.cos(a) * r, y, Math.sin(a) * r];
    slots.push({ id: i, normal: n, pos: [n[0] * radius, n[1] * radius, n[2] * radius], neighbors: [] });
  }
  for (const s of slots) {
    for (const o of slots) {
      if (o === s) continue;
      const dx = s.pos[0] - o.pos[0];
      const dy = s.pos[1] - o.pos[1];
      const dz = s.pos[2] - o.pos[2];
      if (Math.hypot(dx, dy, dz) < neighborDist) s.neighbors.push(o.id);
    }
  }
  return slots;
}
