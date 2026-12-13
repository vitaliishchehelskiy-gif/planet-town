// Terrain: soft hills between building lots, a river that winds through the gaps between lots
// from a spring pond to a lake, and its carved bed. Deterministic (depends only on the slot layout).
import * as THREE from '../vendor/three.module.min.js';

const { smoothstep } = THREE.MathUtils;

export const RIVER = {
  clearance: 1.7,    // min distance from the river's centre line to a slot centre
  halfWidth: 0.26,   // water ribbon half width (edges fade and tuck under the banks)
  level: -0.02,      // water surface relative to the planet radius
  bed: -0.085,       // deepest carve
};

// Deterministic 3D value noise (0..1) and fBm for the relief.
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), fx), l(c(0, 1, 0), c(1, 1, 0), fx), fy),
           l(l(c(0, 0, 1), c(1, 0, 1), fx), l(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
}
export function fbm(x, y, z, oct) {
  let s = 0, a = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x, y, z); norm += a;
    x = x * 2.03 + 17.1; y = y * 2.03 - 9.4; z = z * 2.03 + 5.7; a *= 0.5;
  }
  return s / norm;
}

// Unique vertices + edges of an icosphere (graph for path finding).
function sphereGraph(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const ids = new Map();
  const nodes = [];
  const vid = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    if (!ids.has(k)) { ids.set(k, nodes.length); nodes.push(new THREE.Vector3().fromBufferAttribute(pos, i).normalize()); }
    vid[i] = ids.get(k);
  }
  const adj = nodes.map(() => new Set());
  for (let t = 0; t < pos.count; t += 3) {
    const a = vid[t], b = vid[t + 1], c = vid[t + 2];
    adj[a].add(b).add(c); adj[b].add(a).add(c); adj[c].add(a).add(b);
  }
  g.dispose();
  return { nodes, adj: adj.map((s) => [...s]) };
}

// Smallest-first binary heap keyed by cost.
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(cost, id) {
      a.push([cost, id]);
      let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    },
    pop() {
      const top = a[0];
      const last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < a.length && a[l][0] < a[m][0]) m = l;
          if (r < a.length && a[r][0] < a[m][0]) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top;
    },
  };
}

// def: a config PLANETS entry. relief: { seed (noise offset), roll, peaks (hill heights ×) }; river: { width × }.
export function createTerrain(slots, R, def = {}) {
  const relief = { seed: 0, roll: 1, peaks: 1, craters: 0, ...def.relief };
  const riverW = def.river?.width ?? 1;
  // Bed depth × and shore weight × by water kind: a dry canyon is cut deeper, 'none' leaves no bed at all.
  const waterKind = def.river?.water ?? 'river';
  const carveMul = waterKind === 'dry' ? 2.4 : waterKind === 'lava' ? 1.6 : waterKind === 'none' ? 0 : 1;
  const bankMul = waterKind === 'none' ? 0 : 1;
  const slotN = slots.map((s) => new THREE.Vector3(...s.normal));
  const slotDist = (n) => { let m = Infinity; for (const s of slotN) m = Math.min(m, s.distanceTo(n) * R); return m; };

  // ---------- river path ----------
  const { nodes, adj } = sphereGraph(4);
  const clr = nodes.map(slotDist);
  const ok = clr.map((c) => c >= RIVER.clearance);
  let start = -1;
  for (let i = 0; i < nodes.length; i++) if (ok[i] && (start < 0 || clr[i] > clr[start])) start = i;

  // Dijkstra that prefers open ground (far from lots); tracks the real length too.
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const len = new Float64Array(nodes.length).fill(Infinity);
  const prev = new Int32Array(nodes.length).fill(-1);
  const h = heap();
  cost[start] = 0; len[start] = 0; h.push(0, start);
  while (h.size) {
    const [c, i] = h.pop();
    if (c > cost[i]) continue;
    for (const j of adj[i]) {
      if (!ok[j]) continue;
      const d = nodes[i].distanceTo(nodes[j]) * R;
      const nc = c + d * (1 + 2.5 * (2.3 - Math.min(clr[j], 2.3)));
      if (nc < cost[j]) { cost[j] = nc; len[j] = len[i] + d; prev[j] = i; h.push(nc, j); }
    }
  }
  // End: a roomy spot (for the lake) at a pleasant distance along the river.
  let end = -1;
  let best = -Infinity;
  for (let i = 0; i < nodes.length; i++) {
    if (!isFinite(len[i]) || i === start) continue;
    const score = clr[i] * 3 - Math.abs(len[i] - 15) * 0.35;
    if (score > best) { best = score; end = i; }
  }
  let raw = [];
  for (let i = end; i >= 0; i = prev[i]) raw.push(nodes[i].clone());
  raw.reverse();

  // Chaikin smoothing on the sphere, then resample evenly.
  for (let it = 0; it < 3; it++) {
    const out = [raw[0]];
    for (let i = 0; i < raw.length - 1; i++) {
      out.push(raw[i].clone().lerp(raw[i + 1], 0.25).normalize(), raw[i].clone().lerp(raw[i + 1], 0.75).normalize());
    }
    out.push(raw[raw.length - 1]);
    raw = out;
  }
  const STEP = 0.07 / R;
  const path = [raw[0].clone()];
  let carry = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i], b = raw[i + 1];
    const seg = a.distanceTo(b);
    let t = STEP - carry;
    while (t <= seg) { path.push(a.clone().lerp(b, t / seg).normalize()); t += STEP; }
    carry = seg - (t - STEP);
  }
  path.push(raw[raw.length - 1].clone());
  // Width multiplier along the river: a narrow stream at the spring, widening toward the lake,
  // with uneven banks (no constant-width ribbon).
  const width = path.map((n, i) => {
    const t = i / Math.max(1, path.length - 1);
    const wob = fbm(n.x * R * 0.9 + 4.2, n.y * R * 0.9 - 1.3, n.z * R * 0.9 + 8.8, 3) - 0.5;
    return (0.72 + 0.5 * t) * (1 + 0.42 * wob) * riverW;
  });

  const pondR = (c) => Math.min(0.78, c - 1.58); // shore stays clear of the biggest buildings
  const ponds = [];
  for (const i of [start, end]) {
    const r = pondR(clr[i]);
    if (r > 0.3) ponds.push({ n: nodes[i].clone(), r });
  }

  // ---------- fields ----------
  // Distance from the water's edge-line (0 on the river centre / inside a pond). A wider stretch of river
  // counts as "closer", so the carved bed and the sandy banks follow the varying width.
  function waterDist(n) {
    let m = Infinity;
    for (let i = 0; i < path.length; i += 1) {
      const d = Math.sqrt(path[i].distanceToSquared(n)) * R - (width[i] - 1) * RIVER.halfWidth;
      if (d < m) m = d;
    }
    m = Math.max(0, m);
    for (const p of ponds) m = Math.min(m, Math.max(0, p.n.distanceTo(n) * R - p.r + 0.12));
    return m;
  }

  // Relief between lots: rolling hills, ridged rocky peaks in the widest gaps, fine bumps everywhere.
  const hills = (n, open) => {
    const x = n.x * R + relief.seed, y = n.y * R - relief.seed * 0.7, z = n.z * R + relief.seed * 0.4;
    const roll = smoothstep(fbm(x * 0.3, y * 0.3, z * 0.3, 3), 0.3, 0.7);
    const ridge = 1 - Math.abs(2 * fbm(x * 0.36 + 11.3, y * 0.36 - 4.1, z * 0.36 + 7.7, 4) - 1);
    const peaks = Math.pow(smoothstep(ridge, 0.45, 1.0), 1.3) * smoothstep(open, 1.75, 2.4);
    return 0.42 * relief.roll * roll + 0.72 * relief.peaks * peaks;
  };
  const bumps = (n) => (fbm(n.x * R * 2.4 + 3.1, n.y * R * 2.4, n.z * R * 2.4 - 5.3, 3) - 0.5) * 0.12;

  // Impact craters (Mars, Pluto): a bowl with a raised rim, only in the open ground away from lots and water.
  const craters = [];
  if (relief.craters > 0) {
    let s = 9 + relief.seed * 31;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let tries = 0; tries < 600 && craters.length < relief.craters; tries++) {
      const n = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
      if (n.lengthSq() < 0.02 || n.lengthSq() > 1) continue;
      n.normalize();
      const r = 0.42 + rnd() * 0.55;
      if (slotDist(n) < r * 1.5 + 1.15 || waterDist(n) < r * 1.5 + 0.25) continue;
      if (craters.some((c) => c.n.distanceTo(n) * R < (c.r + r) * 1.5)) continue;
      craters.push({ n, r, d: 0.1 + 0.08 * rnd() });
    }
  }
  const crater = (n) => {
    let h = 0;
    for (const c of craters) {
      const x = (c.n.distanceTo(n) * R) / c.r;
      if (x > 1.9) continue;
      if (x < 1) h -= c.d * (1 - x * x);
      h += c.d * 0.5 * Math.exp(-(((x - 1) / 0.28) ** 2));
    }
    return h;
  };

  // Height above the base radius + a bank weight (sand/mud near water), for one unit direction.
  function sample(n, out = {}) {
    const w = waterDist(n);
    const open = slotDist(n);
    const carve = RIVER.bed * carveMul * (1 - smoothstep(w, 0.12, 0.3 + 0.12 * (carveMul > 1)));
    const mask = smoothstep(open, 1.4, 2.25) * smoothstep(w, 0.32, 0.95);
    const fine = smoothstep(open, 1.12, 1.4) * smoothstep(w, 0.2, 0.42);
    out.height = carve + hills(n, open) * mask + bumps(n) * fine + (craters.length ? crater(n) * smoothstep(open, 1.1, 1.4) : 0);
    out.bank = bankMul * (1 - smoothstep(w, 0.22, 0.46));
    out.water = w;
    return out;
  }

  // Ground steepness at a direction as 1 − cos(angle to the radial up), like the ground shader's `slope`.
  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();
  const q = new THREE.Vector3();
  function slope(n) {
    const e = 0.08; // world units
    tA.set(0, 1, 0).cross(n);
    if (tA.lengthSq() < 0.01) tA.set(1, 0, 0).cross(n);
    tA.normalize();
    tB.copy(n).cross(tA);
    const h0 = sample(n).height;
    const gx = (sample(q.copy(n).addScaledVector(tA, e / R).normalize()).height - h0) / e;
    const gy = (sample(q.copy(n).addScaledVector(tB, e / R).normalize()).height - h0) / e;
    const g = Math.hypot(gx, gy);
    return 1 - 1 / Math.sqrt(1 + g * g);
  }

  return { path, width, ponds, sample, waterDist, slotDist, slope };
}
