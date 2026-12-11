// Terrain: soft hills between building lots, a river that winds through the gaps between lots
// from a spring pond to a lake, and its carved bed. Deterministic (depends only on the slot layout).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const { smoothstep } = THREE.MathUtils;

export const RIVER = {
  clearance: 1.7,    // min distance from the river's centre line to a slot centre
  halfWidth: 0.26,   // water ribbon half width (edges fade and tuck under the banks)
  level: -0.02,      // water surface relative to the planet radius
  bed: -0.085,       // deepest carve
};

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

export function createTerrain(slots, R) {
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

  const pondR = (c) => Math.min(0.78, c - 1.58); // shore stays clear of the biggest buildings
  const ponds = [];
  for (const i of [start, end]) {
    const r = pondR(clr[i]);
    if (r > 0.3) ponds.push({ n: nodes[i].clone(), r });
  }

  // ---------- fields ----------
  // Distance from the water's edge-line (0 on the river centre / inside a pond).
  function waterDist(n) {
    let m = Infinity;
    for (let i = 0; i < path.length; i += 1) {
      const d = path[i].distanceToSquared(n);
      if (d < m) m = d;
    }
    m = Math.sqrt(m) * R;
    for (const p of ponds) m = Math.min(m, Math.max(0, p.n.distanceTo(n) * R - p.r + 0.12));
    return m;
  }

  const waves = [
    [new THREE.Vector3(0.31, 0.86, -0.4).normalize(), 2.1, 0.7],
    [new THREE.Vector3(-0.72, 0.2, 0.66).normalize(), 3.3, 2.1],
    [new THREE.Vector3(0.5, -0.6, 0.62).normalize(), 4.6, 4.0],
    [new THREE.Vector3(-0.1, -0.3, -0.95).normalize(), 9.5, 1.3],
    [new THREE.Vector3(0.8, 0.5, 0.33).normalize(), 12.0, 5.1],
  ];
  const hills = (n) => {
    let s = 0;
    for (let i = 0; i < 3; i++) s += Math.sin(n.dot(waves[i][0]) * waves[i][1] + waves[i][2]);
    const big = smoothstep(s / 3, 0.0, 0.75);                    // rolling hills in some places
    const small = (Math.sin(n.dot(waves[3][0]) * waves[3][1] + waves[3][2]) + Math.sin(n.dot(waves[4][0]) * waves[4][1] + waves[4][2])) * 0.5;
    return 0.34 * big + 0.035 * small;
  };

  // Height above the base radius + a bank weight (sand/mud near water), for one unit direction.
  function sample(n, out = {}) {
    const w = waterDist(n);
    const carve = RIVER.bed * (1 - smoothstep(w, 0.12, 0.3));
    const mask = smoothstep(slotDist(n), 1.4, 2.25) * smoothstep(w, 0.32, 0.95);
    out.height = carve + hills(n) * mask;
    out.bank = 1 - smoothstep(w, 0.22, 0.46);
    out.water = w;
    return out;
  }

  return { path, ponds, sample, waterDist, slotDist };
}
