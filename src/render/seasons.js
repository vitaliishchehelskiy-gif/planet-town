// Season look (TZ §6): ground palette, decorative trees, snow/frost on roofs, seasonal particles.
import * as THREE from '../vendor/three.module.min.js';
import { glowTexture } from './sky.js';
import { fbm } from './terrain.js';
import { NOISE } from './surface.js';

const C = (h) => new THREE.Color(h);

export const SEASON_LOOK = {
  spring: { groundA: C('#74bd5e'), groundB: C('#a6d67c'), bank: C('#cdbb86'), accent: C('#f7c8de'), accentShare: 0.08,
    pine: C('#5fb86a'), round: C('#ffaed0'), poplar: C('#7cc46a'), snow: 0, particle: 'petal', comet: '#ff9ccf' },
  summer: { groundA: C('#4a9f43'), groundB: C('#86c456'), bank: C('#d6c286'), accent: C('#f2cf5b'), accentShare: 0.2,
    pine: C('#2f9b4f'), round: C('#4cc35a'), poplar: C('#3fa653'), snow: 0, particle: 'firefly', comet: '#ffd43b' },
  autumn: { groundA: C('#c9a24e'), groundB: C('#dcbc66'), bank: C('#a88c5e'), accent: C('#e58a3a'), accentShare: 0.2,
    pine: C('#4e8f55'), round: C('#f08a2c'), poplar: C('#e8b53c'), snow: 0.22, particle: 'leaf', comet: '#ff922b' },
  winter: { groundA: C('#e7eef8'), groundB: C('#ffffff'), bank: C('#d3dde9'), accent: C('#cfdcef'), accentShare: 0.15,
    pine: C('#3f7d63'), round: C('#e6eef6'), poplar: C('#d9e4ee'), snow: 0.6, particle: 'snow', comet: '#a5d8ff' },
};

// Season looks of every planet (config PLANETS ids); Earth is SEASON_LOOK above.
// Same fields as SEASON_LOOK: ground colours, bank (shores / canyon floor), accent patches, tree crowns
// (pine = crystals on Pluto), snow on roofs (and ice on the river), particles, comet.
// bands (Jupiter): the ground is cloud belts from groundA to groundB, accent = white storm swirls, spot = the
// great red storm.
const look = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && v[0] === '#' && k !== 'comet' ? C(v) : v]));
export const PLANET_LOOK = {
  earth: SEASON_LOOK,
  // Mars: rust dust, dark basalt fields, deep dry canyon; frost (CO₂) in winter.
  mars: {
    spring: look({ groundA: '#b2532d', groundB: '#d27a4a', bank: '#7f3a22', accent: '#5c2c1e', accentShare: 0.2,
      pine: '#9c4a2c', round: '#a65a36', poplar: '#c06a40', snow: 0, particle: 'dust', comet: '#ffb38a' }),
    summer: look({ groundA: '#bf5f36', groundB: '#e08f5a', bank: '#86402a', accent: '#62301f', accentShare: 0.2,
      pine: '#a04e2e', round: '#a65a36', poplar: '#c06a40', snow: 0, particle: 'dust', comet: '#ffc078' }),
    autumn: look({ groundA: '#a64b2a', groundB: '#c86e40', bank: '#763520', accent: '#55291b', accentShare: 0.22,
      pine: '#94462a', round: '#a65a36', poplar: '#c06a40', snow: 0.05, particle: 'dust', comet: '#ff922b' }),
    winter: look({ groundA: '#b4705a', groundB: '#e6cfc4', bank: '#8a4a36', accent: '#6a3a2c', accentShare: 0.16,
      pine: '#a8604a', round: '#a65a36', poplar: '#c06a40', snow: 0.4, particle: 'snow', comet: '#a5d8ff' }),
  },
  // Jupiter: the town floats on cloud tops; belts drift in hue with the seasons.
  jupiter: {
    spring: look({ groundA: '#c98a58', groundB: '#f3e4c6', bank: '#d9b48a', accent: '#fffaf0', accentShare: 0.14, bands: true, spot: '#c2492b',
      pine: '#e8b07a', round: '#e8b07a', poplar: '#e8b07a', snow: 0, particle: 'ember', comet: '#ffd8a8' }),
    summer: look({ groundA: '#d08a4c', groundB: '#f7e8c4', bank: '#ddb27e', accent: '#ffffff', accentShare: 0.16, bands: true, spot: '#d0472a',
      pine: '#e8b07a', round: '#e8b07a', poplar: '#e8b07a', snow: 0, particle: 'ember', comet: '#ffc078' }),
    autumn: look({ groundA: '#b9704a', groundB: '#ecd6b2', bank: '#c99a70', accent: '#fff4e6', accentShare: 0.14, bands: true, spot: '#b53f26',
      pine: '#e8b07a', round: '#e8b07a', poplar: '#e8b07a', snow: 0, particle: 'ember', comet: '#ff922b' }),
    winter: look({ groundA: '#a8805e', groundB: '#e8dcc8', bank: '#bfa07e', accent: '#ffffff', accentShare: 0.18, bands: true, spot: '#a8452e',
      pine: '#e8b07a', round: '#e8b07a', poplar: '#e8b07a', snow: 0, particle: 'ember', comet: '#d0bfff' }),
  },
  // Pluto: nitrogen ice plains, reddish tholin patches, blue ice crystals; always frozen.
  pluto: {
    spring: look({ groundA: '#d8d0c4', groundB: '#f6f2ec', bank: '#bfb2a2', accent: '#a07a62', accentShare: 0.24,
      pine: '#9fd3ff', round: '#9fd3ff', poplar: '#9fd3ff', snow: 0.7, particle: 'snow', comet: '#b197fc' }),
    summer: look({ groundA: '#d6c6b4', groundB: '#f1e9de', bank: '#b9a690', accent: '#9a6a52', accentShare: 0.3,
      pine: '#a5e0ff', round: '#a5e0ff', poplar: '#a5e0ff', snow: 0.6, particle: 'snow', comet: '#99e9f2' }),
    autumn: look({ groundA: '#d2cbc4', groundB: '#f2efea', bank: '#b8ac9e', accent: '#8f6a58', accentShare: 0.26,
      pine: '#b4c8ff', round: '#b4c8ff', poplar: '#b4c8ff', snow: 0.7, particle: 'snow', comet: '#eebefa' }),
    winter: look({ groundA: '#e4e8ef', groundB: '#ffffff', bank: '#c8ced8', accent: '#a58a7c', accentShare: 0.2,
      pine: '#c5f6fa', round: '#c5f6fa', poplar: '#c5f6fa', snow: 0.85, particle: 'snow', comet: '#99e9f2' }),
  },
  // Venus: black volcanic basalt, glowing lava seams and river, sulphur-yellow vents, smoky ash.
  venus: {
    spring: look({ groundA: '#2a1d19', groundB: '#4a3226', bank: '#1a1210', accent: '#c8a83a', accentShare: 0.12,
      pine: '#3a2a22', round: '#3a2a22', poplar: '#3a2a22', snow: 0, particle: 'spark', comet: '#ff6b2b' }),
    summer: look({ groundA: '#2e1f1a', groundB: '#553828', bank: '#1c1311', accent: '#d4b03a', accentShare: 0.14,
      pine: '#3a2a22', round: '#3a2a22', poplar: '#3a2a22', snow: 0, particle: 'spark', comet: '#ff922b' }),
    autumn: look({ groundA: '#271b17', groundB: '#463024', bank: '#181010', accent: '#bf9a34', accentShare: 0.12,
      pine: '#3a2a22', round: '#3a2a22', poplar: '#3a2a22', snow: 0, particle: 'spark', comet: '#ff6b2b' }),
    winter: look({ groundA: '#3a302c', groundB: '#5e5048', bank: '#221a18', accent: '#a89a80', accentShare: 0.14,
      pine: '#3a2a22', round: '#3a2a22', poplar: '#3a2a22', snow: 0, particle: 'ash', comet: '#ffa94d' }),
  },
  // Saturn: a candy-pastel crystal world, lavender and pink facets, mint patches, amethyst crystals.
  saturn: {
    spring: look({ groundA: '#c9b6ec', groundB: '#f6dcef', bank: '#b7a2e0', accent: '#a8ead2', accentShare: 0.2,
      pine: '#b38cff', round: '#b38cff', poplar: '#b38cff', snow: 0, particle: 'glitter', comet: '#ffd6f0' }),
    summer: look({ groundA: '#d2b6ea', groundB: '#ffe0ee', bank: '#bba0e0', accent: '#9ee8d6', accentShare: 0.22,
      pine: '#c08cff', round: '#c08cff', poplar: '#c08cff', snow: 0, particle: 'glitter', comet: '#e9d8ff' }),
    autumn: look({ groundA: '#c4aee0', groundB: '#f4d8e4', bank: '#ac98d4', accent: '#ffd8a8', accentShare: 0.2,
      pine: '#a07cf0', round: '#a07cf0', poplar: '#a07cf0', snow: 0, particle: 'glitter', comet: '#ffc9c9' }),
    winter: look({ groundA: '#d8d2f4', groundB: '#fbf4ff', bank: '#c2b8ea', accent: '#c5f6fa', accentShare: 0.2,
      pine: '#d0bfff', round: '#d0bfff', poplar: '#d0bfff', snow: 0.3, particle: 'snow', comet: '#a5d8ff' }),
  },
  // Europa: cream-white ice cracked by rust-brown lineae, an open turquoise ocean in the rift.
  europa: {
    spring: look({ groundA: '#eae2d4', groundB: '#fbf8f2', bank: '#7fb8c8', accent: '#9a5a3a', accentShare: 0.2,
      pine: '#4fd8e8', round: '#4fd8e8', poplar: '#4fd8e8', snow: 0.15, particle: 'snow', comet: '#66d9e8' }),
    summer: look({ groundA: '#e6dccc', groundB: '#f8f4ec', bank: '#78b4c6', accent: '#94543a', accentShare: 0.22,
      pine: '#3bc9db', round: '#3bc9db', poplar: '#3bc9db', snow: 0.1, particle: 'snow', comet: '#99e9f2' }),
    autumn: look({ groundA: '#e2d6c4', groundB: '#f6f0e4', bank: '#70acc0', accent: '#8a4e34', accentShare: 0.22,
      pine: '#22b8cf', round: '#22b8cf', poplar: '#22b8cf', snow: 0.15, particle: 'snow', comet: '#74c0fc' }),
    winter: look({ groundA: '#f0ece6', groundB: '#ffffff', bank: '#88c0d0', accent: '#9a6048', accentShare: 0.18,
      pine: '#66d9e8', round: '#66d9e8', poplar: '#66d9e8', snow: 0.3, particle: 'snow', comet: '#99e9f2' }),
  },
};

// Flora per planet: trees (Earth), ice crystals (Pluto), rocks (count, colour; spires = share of tall rock
// pillars; low: rocks also on the plains), grass tufts, floating glowing gas bubbles (Jupiter).
const FLORA = {
  earth:   { trees: 64, stones: 70, stone: '#9b948a', tufts: 1200 },
  mars:    { stones: 170, stone: '#b0603e', spires: 0.22, low: true, bare: true },
  jupiter: { orbs: 60 },
  pluto:   { crystals: 46, stones: 60, stone: '#9aa3b6', bare: true },
  venus:   { stones: 190, stone: '#2a1f1c', spires: 0.45, low: true, bare: true },
  saturn:  { crystals: 52, orbs: 40, orbHue: 0.72 },
  europa:  { crystals: 22, stones: 26, stone: '#b08a72', bare: true },
};
const JUP_SPOT = new THREE.Vector3(0.72, -0.32, 0.61).normalize();

const PARTICLE = {
  petal:   { color: '#ffb6d5', size: 0.32, fall: 0.55, sway: 0.9, additive: false },
  firefly: { color: '#e6ff7a', size: 0.3,  fall: 0,    sway: 0,   additive: true },
  leaf:    { color: '#f0892f', size: 0.34, fall: 0.7,  sway: 1.1, additive: false },
  snow:    { color: '#ffffff', size: 0.26, fall: 0.6,  sway: 0.5, additive: false },
  rain:    { color: '#a5d8ff', size: 0.16, fall: 3.2,  sway: 0.1, additive: false },
  dust:    { color: '#f3d9a4', size: 0.22, fall: 0.25, sway: 1.6, additive: false },
  ember:   { color: '#ffd29a', size: 0.26, fall: 0,    sway: 0,   additive: true },
  spark:   { color: '#ff7a2a', size: 0.24, fall: 0,    sway: 0,   additive: true },  // Venus: embers over the lava
  ash:     { color: '#6e625e', size: 0.24, fall: 0.35, sway: 1.2, additive: false },
  glitter: { color: '#e4ccff', size: 0.24, fall: 0.2,  sway: 0.6, additive: true },  // Saturn: crystal dust
};

// Deterministic RNG so tree placement is stable between sessions.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// planetDef: a config PLANETS entry; setPlanet(def) rebuilds the flora and palettes for another planet
// (after world.buildLand).
export function createSeasons(world, slots, planetDef) {
  const { pivot, R, roofMat } = world;
  const UP = new THREE.Vector3(0, 1, 0);
  let looks = PLANET_LOOK[planetDef.id] || SEASON_LOOK;

  // ---------- trees ----------
  // Wind: one shared clock; materials bend their vertices by height (crowns sway, roots stay put).
  // Materials are shared by every planet; geometry and placement are rebuilt per planet in buildFlora().
  const wind = { value: 0 };
  const pineMat = sway(new THREE.MeshLambertMaterial({ color: '#5fb86a', vertexColors: true }), wind, 0.035, 'pine');
  const roundMat = sway(new THREE.MeshLambertMaterial({ color: '#4cc35a', vertexColors: true }), wind, 0.035, 'leaf');
  const poplarMat = sway(new THREE.MeshLambertMaterial({ color: '#4fae55', vertexColors: true }), wind, 0.035, 'leaf');
  const trunkMat = sway(new THREE.MeshLambertMaterial({ color: '#8a5a3c', vertexColors: true }), wind, 0.035, 'bark');
  const stoneMat = sway(new THREE.MeshLambertMaterial({ color: '#9b948a', flatShading: true }), wind, 0, 'stone');
  const rockMat = sway(new THREE.MeshLambertMaterial({ color: '#b0603e', flatShading: true }), wind, 0, 'rock'); // no lichen
  const crystalMat = new THREE.MeshLambertMaterial({ color: '#9fd3ff', vertexColors: true, emissive: '#4dabf7', emissiveIntensity: 0.35, flatShading: true });
  const orbMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ff8a3a', emissiveIntensity: 0.55, transparent: true, opacity: 0.85 });
  const tuftMat = sway(new THREE.MeshLambertMaterial({
    color: '#4c9a3e', map: grassTexture(rng(4321)), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide,
  }), wind, 0.8, 'grass');
  let flora = [];         // meshes of the current planet (removed and disposed on rebuild)
  let tufts = [];
  let tuftMesh = null;
  let quality = null;
  const slotN = slots.map((s) => new THREE.Vector3(...s.normal));
  // Level ground check over the whole footprint (not just the centre point): the ground height at a ring of
  // points `rad` world units away must stay within `tol` of the centre, and the centre slope under `maxSlope`.
  const fa = new THREE.Vector3();
  const fb = new THREE.Vector3();
  const fp = new THREE.Vector3();
  const flat = (n, h0, rad, tol, maxSlope) => {
    if (world.terrain.slope(n) > maxSlope) return false;
    fa.set(0, 1, 0).cross(n);
    if (fa.lengthSq() < 0.01) fa.set(1, 0, 0).cross(n);
    fa.normalize();
    fb.copy(n).cross(fa);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      fp.copy(n).addScaledVector(fa, (Math.cos(a) * rad) / R).addScaledVector(fb, (Math.sin(a) * rad) / R).normalize();
      if (Math.abs(world.terrain.sample(fp).height - h0) > tol) return false;
    }
    return true;
  };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tq = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tint = new THREE.Color();
  // s.hidden: cleared away for a road (scale 0).
  const place = (mesh, list, offset = 0) => list.forEach((s, i) => {
    q.setFromUnitVectors(UP, s.n).multiply(tq.setFromAxisAngle(UP, s.twist));
    m4.compose(pos.copy(s.n).multiplyScalar(R + s.h - (s.sink ?? 0.05)), q, s.hidden ? scl.setScalar(0) : scl.set(s.s, s.s * (s.sy || 1), s.s));
    mesh.setMatrixAt(i + offset, m4);
    if (s.tint) mesh.setColorAt(i + offset, tint.setRGB(s.tint, s.tint * (0.96 + 0.08 * ((i * 0.618) % 1)), s.tint)); // each tree its own shade
  });
  let floraLists = [];    // [mesh, spots, clearance from a road centre line]
  let stoneMesh = null;
  function buildFlora(def) {
    for (const m of flora) { pivot.remove(m); m.geometry.dispose(); }
    const F = FLORA[def.id] || FLORA.earth;
    const rand = rng(1234 + (def.relief?.seed || 0));
    const spots = [];
    const wantTrees = F.trees || F.crystals || 0;
    for (let tries = 0; tries < 6000 && spots.length < wantTrees; tries++) {
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const n = new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
      if (slotN.some((s) => s.distanceTo(n) * R < 1.75)) continue;
      if (world.terrain.waterDist(n) < 0.5) continue;
      if (spots.some((s) => s.n.distanceTo(n) * R < 0.75)) continue;
      const h = world.terrain.sample(n).height;
      if (h > 0.3 || !flat(n, h, 0.32, 0.045, 0.045)) continue; // trees only on level ground: no slopes, peaks, cliffs
      const k = rand();
      spots.push({ n, kind: k < 0.45 ? 0 : k < 0.8 ? 1 : 2, s: 0.75 + rand() * 0.45, twist: rand() * 6.28, h, tint: 0.86 + rand() * 0.22 });
    }
    const lists = []; // [mesh, spots, clearance]
    if (F.crystals) {
      // Pluto: clusters of ice crystals instead of trees.
      for (const s of spots) { s.s *= 1.1; s.sink = 0.08; }
      const crystalMesh = new THREE.InstancedMesh(crystalGeometry(rand), crystalMat, spots.length);
      place(crystalMesh, spots);
      lists.push([crystalMesh, spots, 0.5]);
    } else if (spots.length) {
      const pines = spots.filter((s) => s.kind === 0);
      const rounds = spots.filter((s) => s.kind === 1);
      const poplars = spots.filter((s) => s.kind === 2);
      const pineMesh = new THREE.InstancedMesh(pineGeometry(rand), pineMat, pines.length);
      const roundMesh = new THREE.InstancedMesh(crownGeometry(rand), roundMat, rounds.length);
      const poplarMesh = new THREE.InstancedMesh(poplarGeometry(rand), poplarMat, poplars.length);
      const trunkMesh = new THREE.InstancedMesh(trunkGeometry(), trunkMat, spots.length);
      place(pineMesh, pines);
      place(roundMesh, rounds);
      place(poplarMesh, poplars);
      place(trunkMesh, spots);
      lists.push([pineMesh, pines, 0.55], [roundMesh, rounds, 0.55], [poplarMesh, poplars, 0.5], [trunkMesh, spots, 0.55]);
    }
    for (const [m] of lists) { m.castShadow = m.receiveShadow = true; pivot.add(m); }

    // ---------- boulders and grass tufts ----------
    const free = (n, lot, water) => !slotN.some((s) => s.distanceTo(n) * R < lot) && world.terrain.waterDist(n) >= water;
    const randomDir = () => {
      const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      return new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
    };
    const stones = [];
    for (let tries = 0; tries < 6000 && stones.length < (F.stones || 0); tries++) {
      const n = randomDir();
      if (!free(n, 1.3, 0.26)) continue;
      const h = world.terrain.sample(n).height;
      if (h < 0.12 && rand() < (F.low ? 0.2 : 0.75)) continue; // mostly up on the hills, a few on the meadows and banks
      const spire = F.spires && rand() < F.spires;
      const s = spire ? 0.1 + rand() * 0.08 : 0.09 + rand() * (h > 0.3 ? 0.2 : 0.11);
      if (!flat(n, h, s * 1.3, 0.035, 0.07)) continue; // resting on a level patch, not clinging to a slope
      const c = 1 - Math.min(world.terrain.slope(n), 0.5);
      const tan = Math.sqrt(1 - c * c) / c;
      // Spires: tall weathered rock pillars (Mars).
      stones.push({ n, h, s, sy: spire ? 2.6 + rand() * 2.4 : 1, twist: rand() * 6.28, sink: 0.03 + tan * 1.2 * s });
    }
    // Weathered boulder: a sphere shaped by noise (rounded lumps), cut by a few flat fracture planes
    // (sharp faces like broken rock), squashed and flat shaded.
    const stoneGeo = new THREE.IcosahedronGeometry(1, 2);
    {
      const p = stoneGeo.attributes.position;
      const v = new THREE.Vector3();
      const cuts = Array.from({ length: 4 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() * 0.8 - 0.2, rand() - 0.5).normalize(), d: 0.62 + rand() * 0.18 }));
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        let r = 0.8 + 0.4 * fbm(v.x * 1.7 + 3.1, v.y * 1.7, v.z * 1.7 - 2.2, 3);
        for (const c of cuts) { const dn = v.dot(c.n); if (dn > 0 && r * dn > c.d) r = c.d / dn; } // fracture plane
        p.setXYZ(i, v.x * r * 1.2, v.y * r * 0.7, v.z * r);
      }
      stoneGeo.translate(0, 0.35, 0);
      stoneGeo.computeVertexNormals();
    }
    for (const s of stones) s.tint = 0.86 + rand() * 0.24;
    const sMat = F.bare ? rockMat : stoneMat;
    sMat.color.set(F.stone || '#9b948a');
    stoneMesh = new THREE.InstancedMesh(stoneGeo, sMat, stones.length);
    place(stoneMesh, stones);
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;

    // Jupiter: glowing gas bubbles floating above the cloud tops, in small clusters.
    if (F.orbs) {
      const orbs = [];
      for (let tries = 0; tries < 4000 && orbs.length < F.orbs; tries++) {
        const n = randomDir();
        if (!free(n, 1.5, 0)) continue;
        const k = 1 + Math.floor(rand() * 3);
        for (let j = 0; j < k && orbs.length < F.orbs; j++) {
          const m = n.clone().add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.06)).normalize();
          orbs.push({ n: m, h: 0.5 + rand() * 1.4, s: 0.5 + rand() * 0.9, twist: rand() * 6.28, sink: 0, tint: 0, hue: rand() });
        }
      }
      const orbMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 3), orbMat, orbs.length);
      place(orbMesh, orbs);
      const oc = new THREE.Color();
      orbs.forEach((o, i) => orbMesh.setColorAt(i, oc.setHSL((F.orbHue ?? 0.02) + o.hue * 0.12, 0.9, 0.62 + o.hue * 0.2)));
      pivot.add(orbMesh);
      lists.push([orbMesh, orbs, 0]);
    }

    tufts = [];
    for (let tries = 0; tries < 12000 && tufts.length < (F.tufts || 0); tries++) {
      const n = randomDir();
      if (!free(n, 1.12, 0.3)) continue;
      const h = world.terrain.sample(n).height;
      if (h > 0.32 || world.terrain.slope(n) > 0.06) continue; // rock up there, no tufts on slopes
      tufts.push({ n, h, s: 0.7 + rand() * 0.6, twist: rand() * 6.28, sink: 0.02 });
    }
    // A tuft: three crossed quads carrying a drawn clump of blades (alpha-to-coverage cut-out, smooth with MSAA).
    // Normals point straight up so the clump is lit like the meadow under it, not like a flat card.
    const tuftGeo = mergeSimple([0, 1, 2].map((k) => new THREE.PlaneGeometry(0.38, 0.3).translate(0, 0.15, 0).rotateY((k * Math.PI) / 3)));
    {
      const nrm = tuftGeo.attributes.normal;
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    }
    tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tufts.length);
    place(tuftMesh, tufts);
    tuftMesh.receiveShadow = true;
    pivot.add(stoneMesh, tuftMesh);
    floraLists = [...lists, [stoneMesh, stones, 0.32], [tuftMesh, tufts, 0.3]];
    flora = floraLists.map(([m]) => m);
    if (quality) applyQuality(quality);
  }
  buildFlora(planetDef);

  // ---------- particles ----------
  const COUNT = 130;
  const pp = new Float32Array(COUNT * 3);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pMat = new THREE.PointsMaterial({ map: glowTexture(), size: 0.3, transparent: true, depthWrite: false, color: '#ffffff' });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  pivot.add(points);
  const parts = Array.from({ length: COUNT }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), phase: Math.random() * 6.28 }));
  let kind = null;

  function spawn(o, fresh) {
    const k = PARTICLE[kind];
    const dir = new THREE.Vector3().randomDirection();
    if (k.fall) o.p.copy(dir).multiplyScalar(R + (fresh ? 0.3 + Math.random() * 4.5 : 4 + Math.random() * 1.2));
    else o.p.copy(dir).multiplyScalar(R + 0.35 + Math.random() * 1.4);
    o.v.randomDirection().multiplyScalar(0.3);
    o.phase = Math.random() * 6.28;
  }

  function setParticles(newKind) {
    if (kind === newKind) return;
    kind = newKind;
    const k = PARTICLE[kind];
    pMat.color.set(k.color);
    pMat.size = k.size;
    pMat.blending = k.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    pMat.needsUpdate = true;
    for (const o of parts) spawn(o, true);
  }

  const radial = new THREE.Vector3();
  const side = new THREE.Vector3();
  function updateParticles(dt, time, day) {
    const k = PARTICLE[kind];
    for (let i = 0; i < COUNT; i++) {
      const o = parts[i];
      radial.copy(o.p).normalize();
      if (k.fall) {
        side.set(radial.z, 0, -radial.x).normalize().multiplyScalar(Math.sin(time * 1.7 + o.phase) * k.sway);
        o.p.addScaledVector(radial, -k.fall * dt).addScaledVector(side, dt);
        if (o.p.length() < R + 0.1) spawn(o, false);
      } else {
        // Fireflies wander in a shell above the ground.
        o.v.x += (Math.random() - 0.5) * dt * 2;
        o.v.y += (Math.random() - 0.5) * dt * 2;
        o.v.z += (Math.random() - 0.5) * dt * 2;
        o.v.clampLength(0, 0.5);
        o.p.addScaledVector(o.v, dt);
        const len = o.p.length();
        if (len < R + 0.3 || len > R + 2) o.p.setLength(Math.min(R + 2, Math.max(R + 0.3, len)));
      }
      pp[i * 3] = o.p.x;
      pp[i * 3 + 1] = o.p.y;
      pp[i * 3 + 2] = o.p.z;
    }
    pGeo.attributes.position.needsUpdate = true;
    pMat.opacity = kind === 'firefly'
      ? 0.25 + 0.75 * (1 - day) * (0.75 + 0.25 * Math.sin(time * 6))
      : kind === 'ember' ? 0.55 + 0.3 * Math.sin(time * 2.3) : 0.9;
  }

  // ---------- palette blend ----------
  const ca = new THREE.Color();
  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  let lastKey = '';

  function faceColor(look, f, out) {
    const planetFaces = world.planetFaces;
    if (look.bands) {
      // Cloud belts by latitude, wavy and turbulent; white storm swirls; the great red storm.
      const d = planetFaces.dir;
      const x = d[f * 3], y = d[f * 3 + 1], z = d[f * 3 + 2];
      const lat = y + 0.05 * Math.sin(x * 9 + z * 4) + 0.07 * (planetFaces.noise[f] - 0.5);
      const belt = 0.5 + 0.5 * Math.sin(lat * Math.PI * 4.5);
      out.copy(look.groundA).lerp(look.groundB, belt * belt * (3 - 2 * belt));
      out.lerp(look.bank, 0.35 * Math.max(0, Math.sin(lat * Math.PI * 9 + 1.3)) * (1 - belt));
      const edge = 1 - look.accentShare;
      out.lerp(look.accent, 0.55 * THREE.MathUtils.smoothstep(planetFaces.noise2[f], edge - 0.03, edge + 0.05));
      const dx = x - JUP_SPOT.x, dy = (y - JUP_SPOT.y) * 1.9, dz = z - JUP_SPOT.z;
      const sd = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const ss = THREE.MathUtils.smoothstep;
      out.lerp(look.spot, (1 - ss(sd, 0.22, 0.4)) * (0.8 + 0.2 * Math.sin(sd * 40)));
      out.lerp(look.groundB, (1 - ss(sd, 0.4, 0.48)) * ss(sd, 0.36, 0.4) * 0.6); // pale ring
      return out;
    }
    out.copy(look.groundA).lerp(look.groundB, planetFaces.noise[f]);
    const edge = 1 - look.accentShare;
    out.lerp(look.accent, 0.6 * THREE.MathUtils.smoothstep(planetFaces.noise2[f], edge - 0.04, edge + 0.04));
    out.lerp(look.bank, planetFaces.bank[f]);                       // sand / mud along the water
    if (planetFaces.height[f] < -0.03) out.multiplyScalar(0.8);      // wet river bed
    out.multiplyScalar(1 - 0.12 * THREE.MathUtils.smoothstep(planetFaces.height[f], 0.05, 0.3)); // deeper green on hills
    return out;
  }

  // Full palette per season, computed once (the planet has ~100k vertices); blending is then a plain lerp.
  let palettes = {};
  function palette(season) {
    if (palettes[season]) return palettes[season];
    const count = world.planetFaces.count;
    const out = new Float32Array(count * 3);
    for (let f = 0; f < count; f++) {
      faceColor(looks[season], f, ca);
      out[f * 3] = ca.r; out[f * 3 + 1] = ca.g; out[f * 3 + 2] = ca.b;
    }
    return (palettes[season] = out);
  }

  function paint(from, to, t) {
    const key = from + to + t.toFixed(2);
    if (key === lastKey) return;
    lastKey = key;
    const A = looks[from];
    const B = looks[to];
    const attr = world.planetFaces.attr;
    const arr = attr.array;
    const pa = palette(from);
    if (t > 0) {
      const pb = palette(to);
      for (let i = 0; i < arr.length; i++) arr[i] = pa[i] + (pb[i] - pa[i]) * t;
    } else arr.set(pa);
    attr.needsUpdate = true;
    pineMat.color.copy(A.pine).lerp(B.pine, t);
    roundMat.color.copy(tmpA.copy(A.round)).lerp(tmpB.copy(B.round), t);
    poplarMat.color.copy(A.poplar).lerp(B.poplar, t);
    crystalMat.color.copy(A.pine).lerp(B.pine, t);
    tuftMat.color.copy(A.groundA).lerp(B.groundA, t).multiplyScalar(1.05); // the drawn blades already carry their own shading
  }

  // Quality level: share of grass tufts (placed in random order, so any prefix is spread evenly) and particles.
  function applyQuality(q) {
    quality = q;
    tuftMesh.count = Math.floor(tufts.length * q.grass);
    tuftMesh.visible = tuftMesh.count > 0;
    pGeo.setDrawRange(0, Math.ceil(COUNT * q.particles));
  }

  let snow = 0;
  return {
    setQuality: applyQuality,
    // Another planet: new flora on the land world.buildLand(def) has just built, its own season colours.
    setPlanet(def) {
      looks = PLANET_LOOK[def.id] || SEASON_LOOK;
      palettes = {};
      lastKey = '';
      kind = null;
      buildFlora(def);
    },
    // Roads (render/life.js): hide flora standing on them. near(n, d): a road centre line within d of direction n.
    clearRoads(near) {
      for (const [mesh, list, d] of floraLists) {
        let changed = false;
        for (const s of list) {
          const hide = near(s.n, d + (mesh === stoneMesh ? s.s : 0));
          if (hide !== !!s.hidden) { s.hidden = hide; changed = true; }
        }
        if (changed) { place(mesh, list); mesh.instanceMatrix.needsUpdate = true; }
      }
    },
    // Season look of the current planet (comet colour etc.).
    look(season) { return looks[season]; },
    // blend: { from, to, t } from cycle.seasonBlend
    update(dt, time, blend, day) {
      wind.value = time;
      paint(blend.from, blend.to, blend.t);
      setParticles(looks[blend.from].particle);
      snow = THREE.MathUtils.lerp(looks[blend.from].snow, looks[blend.to].snow, blend.t);
      // Snow brightens roofs via emissive; dim it at night so roofs do not glow in the dark.
      roofMat.emissiveIntensity = snow * (0.35 + 0.65 * day);
      world.water?.setIce(THREE.MathUtils.smoothstep(snow, 0.3, 0.55));
      updateParticles(dt, time, day);
    },
  };
}

// Canvas texture of a grass clump: ~45 curved, tapering blades in light-neutral greens (the material colour
// carries the season), darker at the roots, some bent over, a few dry ones and seed heads.
function grassTexture(rand) {
  const W = 128, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const x = 14 + rand() * (W - 28);
    const h = H * (0.45 + rand() * 0.53);
    const lean = (rand() - 0.5) * 70 * (h / H);
    const w = 2.5 + rand() * 3;
    const tipX = x + lean, tipY = H - h;
    const cx = x + lean * 0.2, cy = H - h * 0.55;
    const l = 0.8 + rand() * 0.2;
    const dry = rand() < 0.12;
    const grd = g.createLinearGradient(0, H, 0, tipY);
    const tone = (k, a = 1) => dry
      ? `rgba(${Math.round(255 * k)},${Math.round(236 * k)},${Math.round(170 * k)},${a})`
      : `rgba(${Math.round(205 * k)},${Math.round(255 * k)},${Math.round(190 * k)},${a})`;
    grd.addColorStop(0, tone(l * 0.7));
    grd.addColorStop(0.55, tone(l * 0.92));
    grd.addColorStop(1, tone(l));
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(x - w / 2, H);
    g.quadraticCurveTo(cx - w * 0.35, cy, tipX, tipY);
    g.quadraticCurveTo(cx + w * 0.35, cy, x + w / 2, H);
    g.closePath();
    g.fill();
    if (rand() < 0.08) { // seed head
      g.fillStyle = tone(l * 0.9);
      g.beginPath();
      g.ellipse(tipX, tipY + 4, 2.2, 6, Math.atan2(lean, h) , 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Concatenate a few indexed geometries (position/normal/uv) into one.
function mergeSimple(list) {
  const out = new THREE.BufferGeometry();
  const idx = [];
  const attrs = { position: [], normal: [], uv: [] };
  let base = 0;
  for (const g of list) {
    for (const k in attrs) attrs[k].push(...g.attributes[k].array);
    for (const i of g.index.array) idx.push(i + base);
    base += g.attributes.position.count;
    g.dispose();
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(attrs.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(attrs.normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(attrs.uv, 2));
  out.setIndex(idx);
  return out;
}

// ---------- surface detail ----------
// Procedural patterns in model space, multiplied into the diffuse colour (with a hue shift: cool shaded
// leaves, warm sunlit ones). Each also sets dBH, a relief height for the bump below, so leaf clusters,
// bark furrows and rock grain catch the light. aaN() fades a noise octave to grey once it gets finer
// than a pixel, so distant trees do not sparkle.
const PATTERN = {
  leaf: { bump: 0.02, glsl: `
    float l1 = aaN(vDPos * 20.0), l2 = aaN(vDPos * 46.0 + 5.0);
    float clump = sFbm(vDPos * 5.0);
    float mixL = l1 * 0.6 + l2 * 0.4;
    float leaves = smoothstep(0.3, 0.8, mixL);
    float gap = (1.0 - smoothstep(0.14, 0.3, mixL));                  // dark holes between leaf clusters
    vec3 k = vec3(mix(0.68, 1.1, leaves) * (0.84 + 0.24 * clump)) * (1.0 - 0.35 * gap);
    k *= mix(vec3(0.86, 0.94, 1.06), vec3(1.07, 1.05, 0.86), leaves);
    dBH = leaves * 0.7 + clump * 0.5 - gap * 0.6;` },
  pine: { bump: 0.015, glsl: `
    float ang = atan(vDPos.z, vDPos.x);
    float needles = aaN(vec3(ang * 26.0, vDPos.y * 5.0, length(vDPos.xz) * 6.0));
    float fine = aaN(vec3(ang * 70.0, vDPos.y * 14.0, 3.0));
    float tufts = aaN(vec3(ang * 9.0, vDPos.y * 10.0, 1.0));
    vec3 k = vec3((0.7 + 0.38 * needles) * (0.86 + 0.2 * fine) * (0.85 + 0.25 * tufts));
    k *= mix(vec3(0.9, 0.96, 1.05), vec3(1.05, 1.04, 0.9), needles);
    dBH = needles * 0.6 + tufts * 0.5 + fine * 0.2;` },
  bark: { bump: 0.01, glsl: `
    float ang = atan(vDPos.z, vDPos.x);
    float furrow = smoothstep(0.3, 0.7, aaN(vec3(ang * 3.0, vDPos.y * 9.0, 1.0)));
    float rough = aaN(vec3(ang * 9.0, vDPos.y * 40.0, 4.0));
    float plates = aaN(vec3(ang * 6.0, vDPos.y * 18.0, 7.0));
    vec3 k = vec3(mix(0.55, 1.08, furrow) * (0.84 + 0.22 * rough) * (0.9 + 0.15 * plates));
    float moss = (1.0 - smoothstep(0.0, 0.25, vDPos.y)) * smoothstep(0.4, 0.7, sNoise(vDPos * 12.0));
    k *= mix(vec3(1.0), vec3(0.7, 1.0, 0.55), moss * 0.6);
    dBH = furrow * 0.8 + rough * 0.3 + plates * 0.2;` },
  grass: { bump: 0, glsl: `
    vec3 k = vec3(mix(0.8, 1.12, smoothstep(0.0, 0.28, vDPos.y)));
    k *= mix(vec3(1.0), vec3(1.1, 1.06, 0.82), smoothstep(0.18, 0.3, vDPos.y) * 0.6); // dry yellowish tips` },
  stone: { bump: 0.012, glsl: `
    float grain = aaN(vDPos * 18.0) * 0.6 + aaN(vDPos * 41.0) * 0.4;
    float blotch = sFbm(vDPos * 3.5);
    float veins = (1.0 - smoothstep(0.0, 0.04, abs(sNoise(vDPos * 2.2 + 4.0) - 0.5))) * (1.0 - smoothstep(0.35, 0.9, length(fwidth(vDPos * 2.2))));
    float crack = (1.0 - smoothstep(0.0, 0.05, abs(sNoise(vDPos * 6.0) - 0.5))) * (1.0 - smoothstep(0.35, 0.9, length(fwidth(vDPos * 6.0))));
    vec3 k = vec3((0.76 + 0.36 * blotch) * (0.82 + 0.32 * grain) * (1.0 - 0.32 * crack));
    k *= mix(vec3(1.0), vec3(1.25, 1.22, 1.15), veins * 0.6);                 // pale quartz veins
    k *= mix(vec3(0.95, 0.97, 1.03), vec3(1.05, 1.0, 0.93), blotch);          // warm and cool mineral patches
    float lichen = smoothstep(0.55, 0.72, sFbm(vDPos * 4.0 + 3.0)) * smoothstep(0.3, 0.8, normalize(vDNor).y);
    k *= mix(vec3(1.0), vec3(0.82, 0.95, 0.6), lichen * 0.7);
    k *= mix(0.72, 1.0, smoothstep(0.05, 0.35, vDPos.y));                   // damp, darker where it meets the soil
    dBH = grain * 0.5 + blotch * 0.7 - crack * 0.8 + lichen * 0.3;` },
  // Bare rock of lifeless worlds: wind-cut layers, grain and cracks, no lichen.
  rock: { bump: 0.014, glsl: `
    float grain = aaN(vDPos * 18.0) * 0.6 + aaN(vDPos * 41.0) * 0.4;
    float blotch = sFbm(vDPos * 3.5);
    float layers = 0.5 + 0.5 * sin(vDPos.y * 26.0 + sNoise(vDPos * 3.0) * 4.0);
    float crack = (1.0 - smoothstep(0.0, 0.05, abs(sNoise(vDPos * 6.0) - 0.5))) * (1.0 - smoothstep(0.35, 0.9, length(fwidth(vDPos * 6.0))));
    vec3 k = vec3((0.74 + 0.36 * blotch) * (0.82 + 0.3 * grain) * (0.86 + 0.18 * layers) * (1.0 - 0.32 * crack));
    k *= mix(0.7, 1.0, smoothstep(0.05, 0.35, vDPos.y));
    dBH = grain * 0.5 + blotch * 0.6 + layers * 0.5 - crack * 0.8;` },
};

// ---------- wind ----------
// Bends a material's vertices sideways by (local height)² with a per-instance phase: crowns sway, roots stay put.
// `pattern` (a PATTERN key) adds the procedural surface detail.
function sway(material, wind, amp, pattern) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    if (pattern) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDPos; varying vec3 vDNor;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDPos = position; vDNor = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDPos; varying vec3 vDNor;\n${NOISE}
float aaN(vec3 p) { return mix(sNoise(p), 0.5, smoothstep(0.35, 0.9, length(fwidth(p)))); }
float dBH = 0.0;
vec3 detailK() {${PATTERN[pattern].glsl}
  return k;
}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= detailK();');
      if (PATTERN[pattern].bump) { // screen-space bump from the pattern's relief (same maths as three's bumpmap)
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float bh = dBH * ${PATTERN[pattern].bump.toFixed(4)};
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec2 dh = vec2(dFdx(bh), dFdy(bh));
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}`);
      }
    }
    if (!amp) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.0);
      #endif
        float ph = dot(ip, vec3(1.7, 1.3, 2.1));
        float bend = ${amp.toFixed(4)} * max(position.y, 0.0) * max(position.y, 0.0);
        transformed.x += bend * (sin(uWind * 1.3 + ph) + 0.35 * sin(uWind * 3.1 + ph * 1.7));
        transformed.z += bend * 0.6 * cos(uWind * 1.1 + ph * 1.3);
      }`);
  };
  material.customProgramCacheKey = () => 'sway' + amp + (pattern || '');
  return material;
}

// ---------- tree models (vertex colour = light multiplier: darker inside and underneath) ----------
const { smoothstep: ss } = THREE.MathUtils;

// Merge non-indexed geometries that carry position, normal and color.
function mergeColored(list) {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const total = list.reduce((s, g) => s + g.attributes[k].array.length, 0);
    const arr = new Float32Array(total);
    let off = 0;
    for (const g of list) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, 3));
  }
  list.forEach((g) => g.dispose());
  out.computeBoundingSphere();
  return out;
}

function colorBy(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = fn(p.getX(i), p.getY(i), p.getZ(i), n.getY(i));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Fluffy crown from overlapping lumpy blobs [x, y, z, r, stretchY]; normals point out of the whole crown.
function blobCrown(list, center, seed) {
  const c = new THREE.Vector3(...center);
  const dir = new THREE.Vector3();
  const out = new THREE.Vector3();
  const parts = list.map(([x, y, z, r, sy = 1], b) => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      dir.fromBufferAttribute(p, i).normalize();
      const k = 0.82 + 0.36 * fbm(dir.x * 2.6 + b * 7.3 + seed, dir.y * 2.6, dir.z * 2.6 - b * 3.1, 2);
      out.set(x + dir.x * r * k, y + dir.y * r * k * sy, z + dir.z * r * k);
      p.setXYZ(i, out.x, out.y, out.z);
      out.sub(c).normalize().lerp(dir, 0.45).normalize();
      n.setXYZ(i, out.x, out.y, out.z);
    }
    return colorBy(g, (px, py, pz) => {
      const inner = Math.min(1, Math.hypot(px - c.x, (py - c.y) * 0.8, pz - c.z) / 0.38);
      const speck = 0.93 + 0.14 * fbm(px * 14 + seed, py * 14, pz * 14, 1);
      return (0.6 + 0.48 * ss(py, c.y - 0.3, c.y + 0.3)) * (0.78 + 0.22 * inner) * speck;
    });
  });
  return mergeColored(parts);
}

// Round deciduous tree (oak / cherry): a clump of blobs.
function crownGeometry(rand) {
  const s = rand() * 10;
  return blobCrown([
    [0, 0.64, 0, 0.3], [0.21, 0.56, 0.07, 0.22], [-0.19, 0.58, -0.09, 0.22], [0.04, 0.55, -0.22, 0.2],
    [-0.07, 0.6, 0.21, 0.2], [0.03, 0.86, 0.02, 0.21], [0.15, 0.76, -0.1, 0.16],
  ], [0, 0.66, 0], s);
}

// Slim poplar: a tall column of blobs.
function poplarGeometry(rand) {
  const s = rand() * 10;
  return blobCrown([[0, 0.62, 0, 0.19, 1.45], [0.03, 0.93, -0.02, 0.16, 1.5], [0, 1.2, 0.01, 0.1, 1.5]], [0, 0.9, 0], s);
}

// Pine: four jagged drooping tiers.
function pineGeometry() {
  const tiers = [[0.43, 0.48, 0.42], [0.35, 0.44, 0.65], [0.26, 0.4, 0.87], [0.15, 0.32, 1.06]];
  return mergeColored(tiers.map(([r, h, y], t) => {
    const g = new THREE.ConeGeometry(r, h, 12, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const rad = Math.hypot(px, pz);
      if (rad < 1e-4) continue;
      const a = Math.atan2(pz, px);
      const edge = 1 - (py + h / 2) / h;            // 1 at the base ring, 0 at the tip
      const tooth = Math.pow(0.5 + 0.5 * Math.cos(a * 6 + t * 1.3), 2);
      const f = 1 + edge * (0.22 * tooth - 0.1);
      p.setXYZ(i, px * f, py - edge * 0.07 * tooth, pz * f); // spiky skirt with drooping tips
    }
    g.computeVertexNormals();
    const ng = g.toNonIndexed();
    g.dispose();
    const n = ng.attributes.normal;
    for (let i = 0; i < n.count; i++) { // lean normals up a little: softer, fuller look
      const nx = n.getX(i), ny = n.getY(i) + 0.35, nz = n.getZ(i), l = Math.hypot(nx, ny, nz);
      n.setXYZ(i, nx / l, ny / l, nz / l);
    }
    colorBy(ng, (px, py, pz, ny) => (ny < -0.6 ? 0.6 : (0.78 + 0.36 * ss(py, -h / 2, h / 2)) * (0.9 + 0.1 * t / 3)));
    return ng.translate(0, y, 0);
  }));
}

// Ice crystal cluster (Pluto): a few tall six-sided spikes leaning out of one base, flat faceted.
function crystalGeometry(rand) {
  const list = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const h = i === 0 ? 1.1 : 0.45 + rand() * 0.5;
    const r = i === 0 ? 0.11 : 0.05 + rand() * 0.04;
    const g = new THREE.CylinderGeometry(0, r, h * 0.28, 6).translate(0, h * 0.86, 0);   // pointed tip
    const body = new THREE.CylinderGeometry(r, r * 1.05, h * 0.72, 6).translate(0, h * 0.36, 0);
    const a = (i / n) * Math.PI * 2 + rand();
    const lean = i === 0 ? 0 : 0.35 + rand() * 0.35;
    for (const p of [g, body]) {
      p.rotateZ(lean).rotateY(a).translate(Math.cos(a) * 0.06 * (i > 0), 0, Math.sin(a) * 0.06 * (i > 0));
      const ng = p.toNonIndexed();
      p.dispose();
      ng.computeVertexNormals();
      list.push(colorBy(ng, (px, py) => 0.75 + 0.3 * ss(py, 0, 1.0)));
    }
  }
  return mergeColored(list);
}

// Tapered trunk, darker at the root, with faint bark streaks.
function trunkGeometry() {
  const g = new THREE.CylinderGeometry(0.045, 0.08, 0.52, 8, 3).translate(0, 0.26, 0);
  const ng = g.toNonIndexed();
  g.dispose();
  return colorBy(ng, (px, py, pz) => (0.7 + 0.35 * ss(py, 0, 0.4)) * (0.9 + 0.1 * Math.sin(Math.atan2(pz, px) * 5)));
}
