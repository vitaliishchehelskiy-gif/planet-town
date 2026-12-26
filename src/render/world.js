// Scene, camera, planet, slot markers, building meshes and coin particles.
import * as THREE from '../vendor/three.module.min.js';
import { INPUT, WORLD } from '../balance/config.js';
import { buildingGeometry, levelGeometry, specGeometry } from './models.js';
import { createBloom } from './bloom.js';
import { createTerrain } from './terrain.js';
import { patchSurface } from './surface.js';
import { createWater } from './water.js';

const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion();

export const ZOOM_MIN = INPUT.zoomMin;
export const ZOOM_MAX = INPUT.zoomMax;

// Land per planet (config PLANETS id): building lots, rock and peak caps of the ground shader (linear RGB),
// ground grain (0 = smooth cloud tops), flying "coins" (the planet's resource).
const LAND = {
  earth:   { lot: '#d8c79c', rockA: [0.46, 0.42, 0.38], rockB: [0.6, 0.56, 0.5], cap: [0.96, 0.97, 1], grain: 1, coin: '#ffc928', coinGlow: '#d08a00' },
  mars:    { lot: '#b77a56', rockA: [0.36, 0.15, 0.08], rockB: [0.58, 0.28, 0.16], cap: [0.92, 0.84, 0.78], grain: 1, coin: '#e8703a', coinGlow: '#7a2a08' },
  jupiter: { lot: '#aeb8c6', rockA: [0.62, 0.42, 0.28], rockB: [0.82, 0.66, 0.5], cap: [1, 0.94, 0.86], grain: 0.2, coin: '#8ff3ff', coinGlow: '#1c7ed6' },
  pluto:   { lot: '#cdd8e8', rockA: [0.3, 0.33, 0.42], rockB: [0.52, 0.56, 0.66], cap: [1, 1, 1], grain: 0.75, coin: '#b5f5ff', coinGlow: '#3bc9db' },
  venus:   { lot: '#3a2a26', rockA: [0.1, 0.07, 0.06], rockB: [0.24, 0.16, 0.12], cap: [1, 0.42, 0.1], grain: 0.8, coin: '#ffe066', coinGlow: '#c08a00' },
  saturn:  { lot: '#e6dcf5', rockA: [0.62, 0.52, 0.8], rockB: [0.86, 0.74, 0.95], cap: [1, 0.95, 1], grain: 0.5, coin: '#e9d8ff', coinGlow: '#9775fa' },
  europa:  { lot: '#f2ece2', rockA: [0.55, 0.3, 0.18], rockB: [0.8, 0.6, 0.45], cap: [1, 1, 1], grain: 0.6, coin: '#a5f3fc', coinGlow: '#1098ad' },
};

// planetDef: an entry of config PLANETS (relief and river of the land built first).
const STYLE = ['earth', 'mars', 'jupiter', 'pluto', 'venus', 'saturn', 'europa']; // ground shader uStyle

export function createWorld(canvas, slots, planetDef, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.antialias !== false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !/[?&]noshadow/.test(location.search);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Bloom post-process (off with ?nobloom for comparison, and on the low quality level). Built on first use.
  const noBloom = /[?&]nobloom/.test(location.search);
  let bloom = null;
  let useBloom = !noBloom;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);

  // Lights are driven by the sky module (day/night).
  const hemi = new THREE.HemisphereLight('#ffffff', '#7a8cc4', 1.6);
  const sun = new THREE.DirectionalLight('#fff4dc', 2.2);
  const moon = new THREE.DirectionalLight('#9fb4ff', 0);
  sun.position.set(6, 8, 10);
  // Sun shadows over the whole planet (the sky module moves the sun; the target stays at the centre).
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 4, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3;
  scene.add(hemi, sun, moon);

  const pivot = new THREE.Group(); // everything that rotates with the planet
  scene.add(pivot);

  const R = WORLD.planetRadius;
  const bodyMat = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const glowMat = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffc06a', emissiveIntensity: 0 }));
  // Gold level pips / star: slightly emissive so they sparkle under bloom.
  const badgeMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffb020', emissiveIntensity: 0.55 });
  // Soft contact shadow under every building (also on low quality, where shadow maps are off).
  const aoGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const aoMat = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,0.5)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#1a1830', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  })();
  // Roofs (and park foliage) whiten with snow/frost via emissive; set by the seasons module.
  const roofMat = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0 }), 'building', 1, { snow: true });

  // Planet: icosphere shaped by the terrain (hills, river bed), smooth normals, soft per-vertex colour
  // patches painted by the seasons module. noise/noise2 are 0..1 and roughly uniform; bank = near water.
  // Built per planet (config PLANETS: relief, river); buildLand() replaces the previous planet's land.
  const groundUni = {
    uRockA: { value: new THREE.Color() }, uRockB: { value: new THREE.Color() }, uCap: { value: new THREE.Color() }, uGrain: { value: 1 },
    uStyle: { value: 0 }, uTime: { value: 0 },
  };
  const lotUni = { uStyle: groundUni.uStyle }; // shared: the pads follow the planet's look
  const planetMat = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground', 1, { terrain: R, uniforms: groundUni });
  let terrain = null;
  let planet = null;
  let planetFaces = null;
  let water = null;
  let landId = 'earth';
  let lots = null;
  let coins = null;
  const disposeTree = (obj) => obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.material && o.material !== planetMat) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
  // Saturn: a belt of pastel ice chunks and a faint dust disc around the planet, slowly turning.
  let belt = null;
  function buildBelt(on) {
    if (belt) { scene.remove(belt); disposeTree(belt); belt = null; }
    if (!on) return;
    let sd = 99;
    const rand = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const N = 1200;
    belt = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
    for (let i = 0; i < N; i++) {
      let r;
      do { r = R * (1.72 + rand() * 0.36); } while (r > R * 1.89 && r < R * 1.93); // the Cassini gap
      const a = rand() * Math.PI * 2;
      p.set(Math.cos(a) * r, (rand() - 0.5) * 0.06, Math.sin(a) * r);
      q.setFromEuler(e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28));
      const k = rand() < 0.03 ? 1.8 + rand() * 1.2 : 0.3 + rand() * 0.9;
      s.set(k, k * (0.6 + rand() * 0.5), k);
      belt.setMatrixAt(i, m.compose(p, q, s));
      belt.setColorAt(i, c.setHSL(0.72 + rand() * 0.25, 0.55, 0.78 + rand() * 0.18));
    }
    const disc = new THREE.Mesh(new THREE.RingGeometry(R * 1.7, R * 2.1, 128, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#e6d4ff', transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
    belt.add(disc);
    belt.rotation.set(1.0, 0, 0); // almost facing the camera: frames the town instead of covering it
    scene.add(belt);
  }
  function buildLand(def) {
    if (planet) { pivot.remove(planet, water.mesh); disposeTree(planet); disposeTree(water.mesh); }
    landId = LAND[def.id] ? def.id : 'earth';
    const L = LAND[landId];
    groundUni.uRockA.value.setRGB(...L.rockA);
    groundUni.uRockB.value.setRGB(...L.rockB);
    groundUni.uCap.value.setRGB(...L.cap);
    groundUni.uGrain.value = L.grain;
    groundUni.uStyle.value = Math.max(0, STYLE.indexOf(L.style || landId));
    lots?.material.color.set(L.lot);
    coins?.material.color.set(L.coin);
    coins?.material.emissive.set(L.coinGlow);
    terrain = createTerrain(slots, R, def);
    const planetGeo = new THREE.IcosahedronGeometry(R, 40); // ~34k faces: enough to carry hills, peaks and the river bed
    const pPos = planetGeo.attributes.position;
    const vCount = pPos.count;
    // First three waves: broad colour patches; last three: small meadows (accent flowers / leaves).
    const waves = Array.from({ length: 6 }, (_, i) => ({ d: new THREE.Vector3().randomDirection(), f: i < 3 ? 2.2 + Math.random() * 2.6 : 7 + Math.random() * 4, ph: Math.random() * 6.28 }));
    const field = (p, from) => {
      let s = 0;
      for (let w = from; w < from + 3; w++) s += Math.sin(p.dot(waves[w].d) * waves[w].f + waves[w].ph);
      return s;
    };
    const rank = (raw) => { // map raw values to their percentile → uniform 0..1
      const idx = Array.from(raw.keys()).sort((a, b) => raw[a] - raw[b]);
      const out = new Float32Array(raw.length);
      idx.forEach((v, i) => { out[v] = i / (raw.length - 1); });
      return out;
    };
    const raw1 = new Float32Array(vCount);
    const raw2 = new Float32Array(vCount);
    const bank = new Float32Array(vCount);
    const heightArr = new Float32Array(vCount);
    const dirs = new Float32Array(vCount * 3);   // unit direction per vertex (cloud bands, spots)
    const cacheT = new Map();
    const smp = {};
    for (let i = 0; i < vCount; i++) {
      v1.fromBufferAttribute(pPos, i).normalize();
      const key = `${v1.x.toFixed(4)},${v1.y.toFixed(4)},${v1.z.toFixed(4)}`;
      let t = cacheT.get(key);
      if (!t) { terrain.sample(v1, smp); t = { h: smp.height, b: smp.bank, key }; cacheT.set(key, t); }
      raw1[i] = field(v1, 0);
      raw2[i] = field(v1, 3);
      dirs[i * 3] = v1.x; dirs[i * 3 + 1] = v1.y; dirs[i * 3 + 2] = v1.z;
      bank[i] = t.b;
      heightArr[i] = t.h;
      v1.multiplyScalar(R + t.h);
      pPos.setXYZ(i, v1.x, v1.y, v1.z);
    }
    // Smooth normals: average the face normals of every face sharing a position.
    {
      const acc = new Map();
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const keys = new Array(vCount);
      for (let i = 0; i < vCount; i++) {
        v1.fromBufferAttribute(pPos, i).normalize();
        keys[i] = `${v1.x.toFixed(3)},${v1.y.toFixed(3)},${v1.z.toFixed(3)}`;
      }
      for (let i = 0; i < vCount; i += 3) {
        a.fromBufferAttribute(pPos, i); b.fromBufferAttribute(pPos, i + 1); c.fromBufferAttribute(pPos, i + 2);
        const fn = c.sub(b).cross(a.sub(b)); // area-weighted
        for (let k = 0; k < 3; k++) {
          let s = acc.get(keys[i + k]);
          if (!s) acc.set(keys[i + k], (s = new THREE.Vector3()));
          s.add(fn);
        }
      }
      const nor = planetGeo.attributes.normal;
      for (let i = 0; i < vCount; i++) {
        const s = acc.get(keys[i]);
        v1.copy(s).normalize();
        nor.setXYZ(i, v1.x, v1.y, v1.z);
      }
    }
    planetGeo.computeBoundingSphere();
    planetGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vCount * 3).fill(0.6), 3));
    planet = new THREE.Mesh(planetGeo, planetMat);
    planet.receiveShadow = true;
    pivot.add(planet);
    planetFaces = { count: vCount, noise: rank(raw1), noise2: rank(raw2), bank, height: heightArr, dir: dirs, attr: planetGeo.attributes.color };

    // River and ponds (a dry canyon or no bed at all: no water).
    water = createWater(R, terrain);
    const wk = def.river?.water ?? 'river';
    water.mesh.visible = wk === 'river' || wk === 'ice' || wk === 'lava' || wk === 'ocean';
    water.setKind(wk);
    pivot.add(water.mesh);
    buildBelt(def.id === 'saturn');
  }
  buildLand(planetDef);

  // Per-slot frames: orientation that maps +y to the slot normal, with a fixed twist.
  const frames = slots.map((s) => {
    const n = new THREE.Vector3(...s.normal);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, n);
    q.multiply(q1.setFromAxisAngle(UP, (s.id * 2.399) % (Math.PI * 2)));
    return { n, q };
  });

  // Lots: a dirt pad under every slot hides the planet's flat facets.
  const lotGeo = new THREE.CylinderGeometry(1.0, 1.08, 0.24, 32);
  lots = new THREE.InstancedMesh(lotGeo, patchSurface(new THREE.MeshLambertMaterial({ color: LAND[landId].lot }), 'ground', 2.2, { lot: true, uniforms: lotUni }), slots.length);
  const markerGeo = new THREE.TorusGeometry(0.78, 0.07, 10, 48).rotateX(Math.PI / 2);
  const markers = new THREE.InstancedMesh(markerGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), slots.length);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < slots.length; i++) {
    const f = frames[i];
    m4.compose(v1.copy(f.n).multiplyScalar(R - 0.1), f.q, v2.set(1, 1, 1));
    lots.setMatrixAt(i, m4);
  }
  lots.receiveShadow = true;
  pivot.add(lots, markers);

  // Highlight ring for the selected / suggested slot.
  const ringMat = new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.9, depthWrite: false });
  ringMat.color.multiplyScalar(1.5); // bright enough to bloom
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 12, 56).rotateX(Math.PI / 2), ringMat);
  const ringGlow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.35, depthWrite: false }));
  ring.add(ringGlow);
  ring.visible = false;
  pivot.add(ring);
  let ringSlot = -1;
  let ringStrong = false;

  // Building meshes per slot.
  const views = slots.map(() => null);
  // Skin (config SKINS): material tints of every building; glow = window light colour.
  let skinGlow = '#ffc06a';
  function setSkin(mats = {}) {
    bodyMat.color.set(mats.body || '#ffffff');
    roofMat.color.set(mats.roof || '#ffffff');
    skinGlow = mats.glow || '#ffc06a';
    for (const v of views) v?.glow.emissive.set(skinGlow);
  }
  const buildingTop = (i) => views[i]?.top ?? 1;

  function placeOnSlot(obj, i, lift = 0) {
    const f = frames[i];
    obj.position.copy(f.n).multiplyScalar(R + lift);
    obj.quaternion.copy(f.q);
  }

  function syncBuilding(i, b, animate) {
    let view = views[i];
    if (!b) {
      if (view) { pivot.remove(view.group); views[i] = null; }
      return;
    }
    const key = b.t + b.v + landId;
    if (!view || view.key !== key) {
      if (view) pivot.remove(view.group);
      const group = new THREE.Group();
      const inner = new THREE.Group();
      // Own glow material per building: windows light up when this side of the planet faces away from the sun.
      const glow = patchSurface(glowMat.clone());
      glow.emissive.set(skinGlow);
      const badge = new THREE.Mesh(levelGeometry(1), badgeMat);
      const ao = new THREE.Mesh(aoGeo, aoMat);
      ao.position.y = -0.025;
      ao.renderOrder = 1;
      group.add(ao, inner, badge);
      placeOnSlot(group, i, 0.06);
      pivot.add(group);
      view = views[i] = { key, type: b.t, group, inner, badge, glow, ao, parts: [], level: 0, spec: 0, flag: null, pop: animate ? 0 : 1, smoke: Math.random() };
    }
    if (view.level !== b.l || view.land !== landId) {
      view.land = landId;
      if (animate && view.level) view.pop = 0;
      // Each level has its own model: the building grows extensions and details as it is upgraded.
      for (const m of view.parts) view.inner.remove(m);
      const g = buildingGeometry(b.t, b.v, b.l, landId);
      const bodyMesh = new THREE.Mesh(g.body, bodyMat);
      bodyMesh.castShadow = bodyMesh.receiveShadow = true;
      view.parts = [bodyMesh];
      if (g.roof) { const rm = new THREE.Mesh(g.roof, roofMat); rm.castShadow = rm.receiveShadow = true; view.parts.push(rm); }
      if (g.glow) view.parts.push(new THREE.Mesh(g.glow, view.glow));
      view.inner.add(...view.parts);
      view.level = b.l;
      view.badge.geometry = levelGeometry(b.l);
      view.baseScale = 1.3 * (1 + 0.07 * (b.l - 1));
      view.ao.scale.setScalar(b.t === 'wonder' || b.t === 'port' ? 2.7 : 2.2 + 0.08 * b.l);
      view.badge.position.set(0, b.l >= 5 ? Math.max(2.3, g.top * view.baseScale + 0.45) : 0, 0);
      view.top = g.top * view.baseScale;
      view.glow.emissive.set(skinGlow);
    }
    const spec = b.s || 0;
    if (view.spec !== spec) {
      if (view.flag) { view.inner.remove(view.flag); view.flag = null; }
      if (spec) {
        view.flag = new THREE.Mesh(specGeometry(spec), bodyMat);
        view.flag.castShadow = true;
        view.inner.add(view.flag);
        if (animate) view.pop = 0;
      }
      view.spec = spec;
    }
    updateMarkers();
  }

  function updateMarkers() {
    for (let i = 0; i < slots.length; i++) {
      const f = frames[i];
      const s = views[i] ? 0 : 1;
      m4.compose(v1.copy(f.n).multiplyScalar(R + 0.09), f.q, v2.set(s, s, s));
      markers.setMatrixAt(i, m4);
    }
    markers.instanceMatrix.needsUpdate = true;
  }
  updateMarkers();

  function setRing(i, strong) {
    ringSlot = i;
    ringStrong = strong;
    ring.visible = i >= 0;
    if (i >= 0) placeOnSlot(ring, i, views[i] ? 0.1 : 0.12);
    const s = views[i] ? 1.25 : 1;
    ring.scale.setScalar(s);
  }

  // Coin particles (one instanced draw call).
  const COINS = 48;
  const coinGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20).rotateX(Math.PI / 2);
  coins = new THREE.InstancedMesh(coinGeo, new THREE.MeshLambertMaterial({ color: LAND[landId].coin, emissive: LAND[landId].coinGlow }), COINS);
  coins.frustumCulled = false;
  const coinData = Array.from({ length: COINS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), n: new THREE.Vector3(), spin: 0 }));
  let coinNext = 0;
  pivot.add(coins);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < COINS; i++) coins.setMatrixAt(i, zero);

  function burstCoins(i, count = 6) {
    const f = frames[i];
    for (let k = 0; k < count; k++) {
      const c = coinData[coinNext];
      coinNext = (coinNext + 1) % COINS;
      c.life = 0.9;
      c.n.copy(f.n);
      c.p.copy(f.n).multiplyScalar(R + 1.0);
      v1.set(Math.random() - 0.5, 0, Math.random() - 0.5).applyQuaternion(f.q).multiplyScalar(3);
      c.v.copy(f.n).multiplyScalar(5 + Math.random() * 2).add(v1);
      c.spin = Math.random() * 6;
    }
  }

  // Coin explosion at a world position (e.g. a caught comet); coins fall toward the planet.
  function burstAt(worldPos, count = 16) {
    const local = pivot.worldToLocal(worldPos.clone());
    for (let k = 0; k < count; k++) {
      const c = coinData[coinNext];
      coinNext = (coinNext + 1) % COINS;
      c.life = 1.1;
      c.n.copy(local).normalize();
      c.p.copy(local);
      c.v.randomDirection().multiplyScalar(4 + Math.random() * 3);
      c.spin = Math.random() * 6;
    }
  }

  const coinQ = new THREE.Quaternion();
  function updateCoins(dt) {
    for (let i = 0; i < COINS; i++) {
      const c = coinData[i];
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) { coins.setMatrixAt(i, zero); continue; }
      c.v.addScaledVector(c.n, -14 * dt);
      c.p.addScaledVector(c.v, dt);
      c.spin += dt * 12;
      coinQ.setFromAxisAngle(c.n, c.spin);
      const s = Math.min(1, c.life * 4);
      m4.compose(c.p, coinQ, v2.set(s, s, s));
      coins.setMatrixAt(i, m4);
    }
    coins.instanceMatrix.needsUpdate = true;
  }

  // Factory smoke: puffs rise from chimney tops (one instanced draw call).
  const PUFFS = 40;
  const CHIMNEYS = [new THREE.Vector3(-0.42, 1.78, -0.28), new THREE.Vector3(0.1, 1.5, -0.3)];
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshLambertMaterial({ color: '#eef0f4' }), PUFFS);
  puffs.frustumCulled = false;
  const puffData = Array.from({ length: PUFFS }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let puffNext = 0;
  for (let i = 0; i < PUFFS; i++) puffs.setMatrixAt(i, zero);
  pivot.add(puffs);

  function emitSmoke(view, slot, chimney) {
    const d = puffData[puffNext];
    puffNext = (puffNext + 1) % PUFFS;
    d.max = d.life = 2 + Math.random() * 0.6;
    d.p.copy(CHIMNEYS[chimney]).multiplyScalar(view.inner.scale.x).applyQuaternion(view.group.quaternion).add(view.group.position);
    v1.set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.25).applyQuaternion(frames[slot].q);
    d.v.copy(frames[slot].n).multiplyScalar(0.55).add(v1);
  }

  const puffQ = new THREE.Quaternion();
  function updateSmoke(dt) {
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      if (!v || v.type !== 'factory' || v.pop < 1 || landId !== 'earth') continue; // chimneys: Earth's factory only
      v.smoke += dt * (1.6 + v.level * 0.3);
      if (v.smoke >= 1) { v.smoke -= 1; emitSmoke(v, i, Math.random() < 0.6 ? 0 : 1); }
    }
    for (let i = 0; i < PUFFS; i++) {
      const d = puffData[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { puffs.setMatrixAt(i, zero); continue; }
      d.p.addScaledVector(d.v, dt);
      const age = 1 - d.life / d.max;
      const s = 0.1 + 0.32 * Math.sin(Math.min(1, age * 1.15) * Math.PI) * (0.4 + age);
      m4.compose(d.p, puffQ, v2.set(s, s, s));
      puffs.setMatrixAt(i, m4);
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  // Window glow per building: 1 when its side of the planet faces away from the light.
  function updateGlow(lightDir, day = 1) {
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      if (!v || !v.glow) continue;
      const d = v1.copy(frames[i].n).applyQuaternion(pivot.quaternion).dot(lightDir);
      const night = 1 - THREE.MathUtils.smoothstep(day, 0.25, 0.7);
      const k = Math.max(THREE.MathUtils.smoothstep(-d, -0.25, 0.2), night) * THREE.MathUtils.lerp(0.9, 2.6, night); // dark side softly, everywhere brightly at night
      v.glow.emissiveIntensity += (k - v.glow.emissiveIntensity) * 0.1;
    }
  }

  // Camera fit: keep the planet (plus buildings) in view; shift it up in portrait.
  let zoom = 1;
  let width = 1;
  let height = 1;
  // While the game is paused nothing may be drawn, and a new buffer size would blank the canvas: resize on resume.
  let frozen = false;
  let resizeDue = false;
  function freeze(on) {
    frozen = on;
    if (!on && resizeDue) resize();
  }
  function resize() {
    if (frozen) { resizeDue = true; return; }
    resizeDue = false;
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    if (useBloom) bloom?.setSize();
    camera.aspect = width / height;
    updateCamera();
  }
  function updateCamera() {
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const portrait = camera.aspect < 1;
    const fitR = R + (portrait ? 2.6 : 2); // tall level-5 buildings must stay inside a narrow phone screen
    const base = fitR / Math.sin(Math.min(vfov, hfov) / 2) * (portrait ? 1 : 1.08);
    const dist = base * zoom;
    const shift = dist * Math.tan(vfov / 2) * (portrait ? 0.2 : 0.08);
    camera.position.set(0, -shift, dist);
    camera.lookAt(0, -shift, 0);
    camera.updateProjectionMatrix();
  }

  // Screen-space info for picking.
  const toCam = new THREE.Vector3();
  function slotScreen(i, lift, out) {
    const f = frames[i];
    v1.copy(f.n).applyQuaternion(pivot.quaternion);
    toCam.copy(camera.position).normalize();
    out.facing = v1.dot(toCam);
    v2.copy(f.n).multiplyScalar(R + lift).applyQuaternion(pivot.quaternion).project(camera);
    out.x = (v2.x * 0.5 + 0.5) * width;
    out.y = (-v2.y * 0.5 + 0.5) * height;
    return out;
  }

  // Rotation that brings slot i to face the camera (slightly above centre).
  function focusQuaternion(i, out) {
    v1.copy(frames[i].n).applyQuaternion(pivot.quaternion);
    v2.set(0, 0.6, 1).normalize();
    q1.setFromUnitVectors(v1, v2);
    return out.copy(q1).multiply(pivot.quaternion);
  }

  let time = 0;
  function render(dt, env) {
    time += dt;
    groundUni.uTime.value = time;
    if (env) updateGlow(env.lightDir, env.day);
    water.update(time, env, camera);
    if (belt) belt.rotation.y = time * 0.025;
    updateSmoke(dt);
    for (const v of views) {
      if (!v) continue;
      if (v.pop < 1) v.pop = Math.min(1, v.pop + dt * 1.8);
      const t = v.pop;
      const e = t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 13); // elastic pop
      const s = (v.baseScale || 1) * e;
      v.inner.scale.set(s, s, s);
      if (v.level >= 5) v.badge.rotation.y = time * 1.6;
    }
    if (ring.visible) {
      const p = 0.5 + 0.5 * Math.sin(time * (ringStrong ? 5 : 3));
      ringMat.opacity = 0.55 + 0.45 * p;
      ringGlow.material.opacity = ringStrong ? 0.2 + 0.35 * p : 0.18;
      const base = views[ringSlot] ? 1.25 : 1;
      ring.scale.setScalar(base * (1 + (ringStrong ? 0.08 : 0.03) * p));
    }
    updateCoins(dt);
    if (useBloom) {
      if (!bloom) { bloom = createBloom(renderer); bloom.setSize(); }
      if (env) bloom.strength = 1.15 - 0.5 * env.day; // glow reads stronger at night
      bloom.render(scene, camera);
    } else renderer.render(scene, camera);
  }

  // Quality level (config QUALITY): pixel ratio, shadow map size (0 = no shadows), bloom.
  function setQuality(q) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    sun.castShadow = q.shadow > 0; // the shadow-light count is part of the program key: materials recompile
    if (q.shadow > 0 && sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(q.shadow, q.shadow);
    }
    useBloom = q.bloom && !noBloom;
    resize();
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    renderer, scene, camera, pivot, frames, roofMat, hemi, sun, moon, R,
    // Land of the current planet: replaced by buildLand(def), so read through the world each time.
    get terrain() { return terrain; },
    get water() { return water; },
    get planetFaces() { return planetFaces; },
    buildLand,
    get landId() { return landId; },
    updateCamera,       // back to the planet view (the galaxy view moves the camera itself)
    syncBuilding, setRing, burstCoins, burstAt, slotScreen, focusQuaternion, render, resize, freeze, setQuality, setSkin, buildingTop,
    get zoom() { return zoom; },
    setZoom(z) { zoom = THREE.MathUtils.clamp(z, ZOOM_MIN, ZOOM_MAX); updateCamera(); },
    get ringSlot() { return ringSlot; },
  };
}
