// Season look (TZ §6): ground palette, decorative trees, snow/frost on roofs, seasonal particles.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { glowTexture } from './sky.js';

const C = (h) => new THREE.Color(h);

export const SEASON_LOOK = {
  spring: { groundA: C('#74bd5e'), groundB: C('#a6d67c'), bank: C('#cdbb86'), accent: C('#f7c8de'), accentShare: 0.08,
    pine: C('#5fb86a'), round: C('#ffaed0'), snow: 0, particle: 'petal', comet: '#ff9ccf' },
  summer: { groundA: C('#4a9f43'), groundB: C('#86c456'), bank: C('#d6c286'), accent: C('#f2cf5b'), accentShare: 0.2,
    pine: C('#2f9b4f'), round: C('#4cc35a'), snow: 0, particle: 'firefly', comet: '#ffd43b' },
  autumn: { groundA: C('#c9a24e'), groundB: C('#dcbc66'), bank: C('#a88c5e'), accent: C('#e58a3a'), accentShare: 0.2,
    pine: C('#4e8f55'), round: C('#f08a2c'), snow: 0.22, particle: 'leaf', comet: '#ff922b' },
  winter: { groundA: C('#e7eef8'), groundB: C('#ffffff'), bank: C('#d3dde9'), accent: C('#cfdcef'), accentShare: 0.15,
    pine: C('#3f7d63'), round: C('#e6eef6'), snow: 0.6, particle: 'snow', comet: '#a5d8ff' },
};

const PARTICLE = {
  petal:   { color: '#ffb6d5', size: 0.32, fall: 0.55, sway: 0.9, additive: false },
  firefly: { color: '#e6ff7a', size: 0.3,  fall: 0,    sway: 0,   additive: true },
  leaf:    { color: '#f0892f', size: 0.34, fall: 0.7,  sway: 1.1, additive: false },
  snow:    { color: '#ffffff', size: 0.26, fall: 0.6,  sway: 0.5, additive: false },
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

export function createSeasons(world, slots) {
  const { pivot, R, planetFaces, roofMat } = world;
  const UP = new THREE.Vector3(0, 1, 0);

  // ---------- trees ----------
  const rand = rng(1234);
  const spots = [];
  const slotN = slots.map((s) => new THREE.Vector3(...s.normal));
  for (let tries = 0; tries < 6000 && spots.length < 64; tries++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const n = new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
    if (slotN.some((s) => s.distanceTo(n) * R < 1.75)) continue;
    if (world.terrain.waterDist(n) < 0.5) continue;
    if (spots.some((s) => s.n.distanceTo(n) * R < 0.75)) continue;
    spots.push({ n, kind: rand() < 0.55 ? 0 : 1, s: 0.75 + rand() * 0.45, twist: rand() * 6.28, h: world.terrain.sample(n).height });
  }
  const pineMat = new THREE.MeshLambertMaterial({ color: '#5fb86a' });
  const roundMat = new THREE.MeshLambertMaterial({ color: '#4cc35a' });
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#8a5a3c' });
  const pines = spots.filter((s) => s.kind === 0);
  const rounds = spots.filter((s) => s.kind === 1);
  // Soft rounded pine: two smooth stacked cones.
  const pineGeo = mergeSimple([
    new THREE.ConeGeometry(0.34, 0.55, 16).translate(0, 0.5, 0),
    new THREE.ConeGeometry(0.25, 0.48, 16).translate(0, 0.82, 0),
  ]);
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, pines.length);
  const roundMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.32, 3).translate(0, 0.55, 0), roundMat, rounds.length);
  const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.36, 10).translate(0, 0.18, 0), trunkMat, spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tq = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const place = (mesh, list, offset = 0) => list.forEach((s, i) => {
    q.setFromUnitVectors(UP, s.n).multiply(tq.setFromAxisAngle(UP, s.twist));
    m4.compose(pos.copy(s.n).multiplyScalar(R + s.h - 0.05), q, scl.setScalar(s.s));
    mesh.setMatrixAt(i + offset, m4);
  });
  place(pineMesh, pines);
  place(roundMesh, rounds);
  place(trunkMesh, spots);
  for (const m of [pineMesh, roundMesh, trunkMesh]) m.castShadow = m.receiveShadow = true;
  pivot.add(pineMesh, roundMesh, trunkMesh);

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
      : 0.9;
  }

  // ---------- palette blend ----------
  const ca = new THREE.Color();
  const cb = new THREE.Color();
  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  let lastKey = '';

  function faceColor(look, f, out) {
    out.copy(look.groundA).lerp(look.groundB, planetFaces.noise[f]);
    const edge = 1 - look.accentShare;
    out.lerp(look.accent, 0.6 * THREE.MathUtils.smoothstep(planetFaces.noise2[f], edge - 0.04, edge + 0.04));
    out.lerp(look.bank, planetFaces.bank[f]);                       // sand / mud along the water
    if (planetFaces.height[f] < -0.03) out.multiplyScalar(0.8);      // wet river bed
    out.multiplyScalar(1 - 0.12 * THREE.MathUtils.smoothstep(planetFaces.height[f], 0.05, 0.3)); // deeper green on hills
    return out;
  }

  function paint(from, to, t) {
    const key = from + to + t.toFixed(2);
    if (key === lastKey) return;
    lastKey = key;
    const A = SEASON_LOOK[from];
    const B = SEASON_LOOK[to];
    const arr = planetFaces.attr.array;
    for (let f = 0; f < planetFaces.count; f++) {
      faceColor(A, f, ca);
      if (t > 0) ca.lerp(faceColor(B, f, cb), t);
      arr[f * 3] = ca.r; arr[f * 3 + 1] = ca.g; arr[f * 3 + 2] = ca.b; // one entry per vertex
    }
    planetFaces.attr.needsUpdate = true;
    pineMat.color.copy(A.pine).lerp(B.pine, t);
    roundMat.color.copy(tmpA.copy(A.round)).lerp(tmpB.copy(B.round), t);
  }

  let snow = 0;
  return {
    // blend: { from, to, t } from cycle.seasonBlend
    update(dt, time, blend, day) {
      paint(blend.from, blend.to, blend.t);
      setParticles(SEASON_LOOK[blend.from].particle);
      snow = THREE.MathUtils.lerp(SEASON_LOOK[blend.from].snow, SEASON_LOOK[blend.to].snow, blend.t);
      // Snow brightens roofs via emissive; dim it at night so roofs do not glow in the dark.
      roofMat.emissiveIntensity = snow * (0.35 + 0.65 * day);
      world.water?.setIce(THREE.MathUtils.smoothstep(snow, 0.3, 0.55));
      updateParticles(dt, time, day);
    },
  };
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
