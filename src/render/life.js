// Life on the planet (stage 3): roads between neighbouring buildings, vehicles and residents moving along them.
// Every planet has its own look: cars on Earth, rovers and spacesuits on Mars, hover pods and robots on
// Jupiter, sleds on Pluto. Headlights and lanterns light up at night and on the dark side.
// Draw calls: roads 1, vehicles 1, headlight beams 1, residents 1.
import * as THREE from '../vendor/three.module.min.js';
import { LIFE } from '../balance/config.js';
import { RIVER } from './terrain.js';
import { roundedBox } from './kit.js';

const LOT = 1.04;        // roads start at the edge of a building lot (world units from its centre)
const HALF = 0.2;        // road half width
const LIFT = 0.035;      // road above the ground (the ground mesh is a coarse approximation of the relief)
const MAX_HILL = 0.55;   // no road over higher ground (rocky peaks)
const LOT_CLEAR = 1.2;   // a road keeps this far from other lots

const LOOK = {
  earth:   { lane: '#77737d', verge: '#d3c9b0', vehicle: 'car', speed: 0.7, hat: 'hair',
    paint: ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#f783ac', '#f8f9fa', '#9775fa'],
    clothes: ['#ff8787', '#74c0fc', '#ffe066', '#8ce99a', '#e599f7', '#ffa94d', '#63e6be'] },
  // Mars: colonists in spacesuits, six-wheeled rovers on packed-dust tracks.
  mars:    { lane: '#7a4a36', verge: '#a8684a', vehicle: 'buggy', speed: 0.6, hat: 'helmet',
    paint: ['#f1f3f5', '#f76707', '#ced4da', '#ffd43b'],
    clothes: ['#f8f9fa', '#f1f3f5', '#ff922b', '#e9ecef', '#ffd8a8'] },
  // Jupiter: hovering pods glide along glowing sky lanes; little robots walk them.
  jupiter: { lane: '#5f6b7e', verge: '#9fd8ff', vehicle: 'pod', speed: 0.9, hat: 'robot', lift: 0.12,
    paint: ['#74c0fc', '#ffa94d', '#e599f7', '#63e6be', '#f8f9fa'],
    clothes: ['#adb5bd', '#ced4da', '#ffc078', '#a5d8ff', '#e9ecef'] },
  // Pluto: sleds on ice roads, folk in thick fur hoods.
  pluto:   { lane: '#a9b6cc', verge: '#dde6f3', vehicle: 'sled', speed: 0.5, hat: 'beanie',
    paint: ['#5f3dc4', '#1971c2', '#0c8599', '#e8590c', '#862e9c'],
    clothes: ['#7048e8', '#1c7ed6', '#0ca678', '#f08c00', '#ae3ec9', '#e64980'] },
  venus:   { lane: '#1e1614', verge: '#c8541e', vehicle: 'buggy', speed: 0.55, hat: 'helmet',
    paint: ['#f1f3f5', '#fab005', '#e8590c', '#ced4da'],
    clothes: ['#fff3bf', '#ffe066', '#f8f9fa', '#ffc078'] },
  saturn:  { lane: '#9a88c8', verge: '#ffd6f0', vehicle: 'pod', speed: 0.85, hat: 'robot', lift: 0.12,
    paint: ['#e599f7', '#ffd8a8', '#b197fc', '#f8f9fa'],
    clothes: ['#ced4da', '#e9ecef', '#d0bfff', '#ffe8cc'] },
  europa:  { lane: '#9ab4c8', verge: '#e3f2fb', vehicle: 'sled', speed: 0.5, hat: 'beanie',
    paint: ['#1098ad', '#1c7ed6', '#f76707', '#5f3dc4'],
    clothes: ['#15aabf', '#228be6', '#fd7e14', '#7950f2', '#12b886'] },
};
const BRIDGE = { lane: '#8a6a4a', verge: '#5e4632' };

// ---------- models (+z forward, +y up, origin on the ground) ----------
// Part: [geometry, colour, tint (1: painted with the instance colour), glow (lit at night, × colour)].
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
function model(parts) {
  const geos = parts.map(([geo, color, tint = 0, glow = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const life = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      life[i * 2] = tint; life[i * 2 + 1] = glow;
    }
    return { pos: g.attributes.position.array, nor: g.attributes.normal.array, col, life, n };
  });
  const total = geos.reduce((s, g) => s + g.n, 0);
  const out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), color: new Float32Array(total * 3), life: new Float32Array(total * 2) };
  let off = 0;
  for (const g of geos) {
    out.position.set(g.pos, off * 3); out.normal.set(g.nor, off * 3); out.color.set(g.col, off * 3); out.life.set(g.life, off * 2);
    off += g.n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(out.normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(out.color, 3));
  geo.setAttribute('life', new THREE.BufferAttribute(out.life, 2));
  geo.computeBoundingSphere();
  return geo;
}
const box = (w, h, d, r) => roundedBox(w, h, d, r);
const wheel = (r, w) => new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2);
const LAMP = '#fff3c4';
const TAIL = '#ff3b30';

const VEHICLES = {
  car: () => model([
    [at(box(0.13, 0.05, 0.27, 0.02), 0, 0.048, 0), '#ffffff', 1],
    [at(box(0.112, 0.048, 0.14, 0.02), 0, 0.09, -0.02), '#dbe7f0'],
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => [at(wheel(0.028, 0.022), x * 0.062, 0.028, z * 0.085), '#2b2b33']),
    [at(box(0.026, 0.016, 0.01, 0.004), -0.04, 0.052, 0.136), LAMP, 0, 1],
    [at(box(0.026, 0.016, 0.01, 0.004), 0.04, 0.052, 0.136), LAMP, 0, 1],
    [at(box(0.024, 0.012, 0.01, 0.004), -0.042, 0.055, -0.136), TAIL, 0, 0.7],
    [at(box(0.024, 0.012, 0.01, 0.004), 0.042, 0.055, -0.136), TAIL, 0, 0.7],
  ]),
  sled: () => model([
    [at(box(0.012, 0.012, 0.3, 0.005), -0.05, 0.008, 0), '#5c4632'],
    [at(box(0.012, 0.012, 0.3, 0.005), 0.05, 0.008, 0), '#5c4632'],
    [at(box(0.012, 0.03, 0.012, 0.004), -0.05, 0.03, 0.15, -0.6), '#5c4632'],
    [at(box(0.012, 0.03, 0.012, 0.004), 0.05, 0.03, 0.15, -0.6), '#5c4632'],
    [at(box(0.12, 0.035, 0.22, 0.012), 0, 0.045, -0.01), '#ffffff', 1],
    [at(box(0.12, 0.06, 0.02, 0.008), 0, 0.08, -0.115), '#ffffff', 1],
    // rider in a fur coat
    [at(new THREE.CylinderGeometry(0.03, 0.038, 0.07, 10), 0, 0.1, -0.05), '#6d4c41'],
    [at(new THREE.IcosahedronGeometry(0.024, 1), 0, 0.152, -0.05), '#f1c7a5'],
    [at(new THREE.IcosahedronGeometry(0.026, 1).scale(1, 0.7, 1), 0, 0.165, -0.05), '#e9ecef'],
    // lantern on a pole at the front
    [at(box(0.008, 0.08, 0.008, 0.003), 0.045, 0.09, 0.09), '#3b3355'],
    [at(box(0.024, 0.026, 0.024, 0.006), 0.045, 0.14, 0.09), LAMP, 0, 1.2],
  ]),
  buggy: () => model([
    [at(box(0.12, 0.035, 0.24, 0.015), 0, 0.055, 0), '#ffffff', 1],
    [at(box(0.07, 0.03, 0.08, 0.01), 0, 0.085, -0.02), '#343a40'],
    ...[[-1, -1], [1, -1]].map(([x]) => [at(box(0.01, 0.07, 0.01, 0.003), x * 0.05, 0.105, 0.02), '#343a40']),
    [at(box(0.11, 0.01, 0.01, 0.003), 0, 0.14, 0.02), '#343a40'],
    [at(box(0.01, 0.01, 0.12, 0.003), -0.05, 0.14, -0.04), '#343a40'],
    [at(box(0.01, 0.01, 0.12, 0.003), 0.05, 0.14, -0.04), '#343a40'],
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => [at(wheel(0.038, 0.03), x * 0.07, 0.038, z * 0.08), '#2b2b33']),
    [at(box(0.022, 0.02, 0.01, 0.005), -0.035, 0.06, 0.124), LAMP, 0, 1],
    [at(box(0.022, 0.02, 0.01, 0.005), 0.035, 0.06, 0.124), LAMP, 0, 1],
    [at(box(0.02, 0.012, 0.01, 0.004), -0.04, 0.062, -0.124), TAIL, 0, 0.7],
    [at(box(0.02, 0.012, 0.01, 0.004), 0.04, 0.062, -0.124), TAIL, 0, 0.7],
  ]),
  // Hover pod: a rounded capsule with a glass canopy and a glowing ring underneath (no wheels).
  pod: () => model([
    [at(new THREE.IcosahedronGeometry(0.08, 2).scale(0.85, 0.42, 1.6), 0, 0.06, 0), '#ffffff', 1],
    [at(new THREE.IcosahedronGeometry(0.05, 2).scale(0.9, 0.7, 1.3), 0, 0.09, 0.02), '#cfe8ff'],
    [at(new THREE.TorusGeometry(0.075, 0.012, 6, 20).scale(1, 1.6, 1), 0, 0.03, 0, Math.PI / 2), '#8ff3ff', 0, 1.6],
    [at(box(0.03, 0.012, 0.01, 0.004), 0, 0.06, 0.13), LAMP, 0, 1],
  ]),
  boat: () => model([
    [at(box(0.12, 0.05, 0.22, 0.02), 0, 0.01, -0.02), '#ffffff', 1],
    [at(new THREE.ConeGeometry(0.085, 0.12, 4).scale(1, 1, 0.6), 0, 0.01, 0.13, Math.PI / 2, 0, Math.PI / 4), '#ffffff', 1],
    [at(box(0.1, 0.008, 0.2, 0.003), 0, 0.037, -0.02), '#c49a6c'],
    [at(box(0.07, 0.045, 0.07, 0.012), 0, 0.063, -0.05), '#f8f9fa'],
    [at(box(0.072, 0.012, 0.072, 0.004), 0, 0.09, -0.05), '#495057'],
    [at(box(0.006, 0.12, 0.006, 0.002), 0, 0.1, 0.04), '#5e4632'],
    [at(box(0.02, 0.02, 0.02, 0.006), 0, 0.165, 0.04), LAMP, 0, 1.2],
  ]),
};

// Resident: tint = clothes; head, legs and hats keep their colours. Hat per planet.
function person(hat) {
  const parts = [
    [at(box(0.036, 0.03, 0.022, 0.008), 0, 0.016, 0), '#3b3355'],
    [at(new THREE.CylinderGeometry(0.02, 0.026, 0.055, 10), 0, 0.058, 0), '#ffffff', 1],
    [at(new THREE.IcosahedronGeometry(0.019, 1), 0, 0.104, 0), '#f1c7a5'],
  ];
  if (hat === 'hair') parts.push([at(new THREE.IcosahedronGeometry(0.02, 1).scale(1, 0.75, 1), 0, 0.112, -0.004), '#5a3d2b']);
  if (hat === 'beanie') parts.push([at(new THREE.IcosahedronGeometry(0.021, 1).scale(1, 0.8, 1), 0, 0.114, 0), '#ffffff', 1],
    [at(new THREE.IcosahedronGeometry(0.008, 1), 0, 0.133, 0), '#f8f9fa']);
  if (hat === 'straw') parts.push([at(new THREE.CylinderGeometry(0.036, 0.036, 0.005, 14), 0, 0.117, 0), '#e9c46a'],
    [at(new THREE.CylinderGeometry(0.014, 0.018, 0.016, 10), 0, 0.126, 0), '#e9c46a']);
  if (hat === 'helmet') parts.push([at(new THREE.IcosahedronGeometry(0.03, 2), 0, 0.108, 0), '#dff4ff'],
    [at(box(0.03, 0.03, 0.016, 0.006), 0, 0.06, -0.022), '#adb5bd']); // bubble helmet, life-support pack
  if (hat === 'robot') parts.push([at(box(0.04, 0.032, 0.036, 0.008), 0, 0.106, 0), '#ced4da'],
    [at(box(0.026, 0.008, 0.006, 0.002), 0, 0.108, 0.019), '#8ff3ff', 0, 1.4],
    [at(box(0.004, 0.03, 0.004, 0.001), 0, 0.135, 0), '#495057'],
    [at(new THREE.IcosahedronGeometry(0.007, 1), 0, 0.152, 0), '#ff6b6b', 0, 1.2]);
  if (hat === 'cap') parts.push([at(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12), 0, 0.12, 0), '#f8f9fa'],
    [at(box(0.024, 0.004, 0.016, 0.002), 0, 0.116, 0.02), '#1c3d6e']);
  return model(parts);
}

// Light cone on the ground in front of a vehicle; `fade` is 1 at the lamp, 0 at the far end.
function beamGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.05, 0.012, 0.17, 0.05, 0.012, 0.17, -0.19, 0.012, 0.7, 0.19, 0.012, 0.7]), 3));
  g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array([1, 1, 0, 0]), 1));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  return g;
}

// Lambert with per-vertex `life`: x blends the instance colour in (paint, clothes), y lights the part at night
// and on the planet's dark side (the instance's up vector against the light, like the building windows).
function lifeMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 life;\nuniform vec3 uLight;\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <color_vertex>', `vColor = color * mix(vec3(1.0), instanceColor, life.x);
      {
        vec3 upW = normalize((modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vGlow = life.y * max(uNight, 1.0 - smoothstep(-0.2, 0.25, dot(upW, uLight)));
      }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow * 2.2;');
  };
  return m;
}

function beamMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uColor: { value: new THREE.Color('#ffe9a8').multiplyScalar(0.55) } },
    vertexShader: `
      attribute float fade;
      uniform vec3 uLight;
      uniform float uNight;
      varying float vA;
      void main() {
        vec3 upW = normalize((modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vA = fade * fade * max(uNight, 1.0 - smoothstep(-0.2, 0.25, dot(upW, uLight)));
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() { gl_FragColor = vec4(uColor * vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createLife(world, slots, planetDef, seasons) {
  const { pivot, R } = world;
  const slotN = slots.map((s) => new THREE.Vector3(...s.normal));
  const uniforms = { uLight: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 } };
  let look = LOOK[planetDef.id] || LOOK.earth;
  let share = 1;            // QUALITY.life

  // ---------- roads ----------
  const roadMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const roads = new THREE.Mesh(new THREE.BufferGeometry(), roadMat);
  roads.receiveShadow = true;
  pivot.add(roads);

  // Every pair of neighbouring slots gets a candidate road (built once per planet); the town uses a sparse,
  // non-crossing subset of the ones between built lots.
  let candidates = [];
  const smp = {};
  const v1 = new THREE.Vector3();
  function buildCandidates() {
    candidates = [];
    for (let a = 0; a < slots.length; a++) {
      for (const b of slots[a].neighbors) {
        if (b <= a) continue;
        const na = slotN[a], nb = slotN[b];
        const ang = na.angleTo(nb);
        const axis = new THREE.Vector3().crossVectors(na, nb).normalize();
        const t0 = LOT / R, t1 = ang - LOT / R;
        if (t1 <= t0) continue;
        const steps = Math.max(2, Math.ceil(((t1 - t0) * R) / 0.09));
        const N = [], P = [], bridge = [];
        let ok = true;
        for (let k = 0; k <= steps && ok; k++) {
          const n = na.clone().applyAxisAngle(axis, t0 + ((t1 - t0) * k) / steps);
          world.terrain.sample(n, smp);
          if (smp.height > MAX_HILL) ok = false;
          for (let o = 0; o < slots.length && ok; o++) if (o !== a && o !== b && slotN[o].distanceTo(n) * R < LOT_CLEAR) ok = false;
          const wet = smp.height < RIVER.level + 0.02;
          N.push(n);
          P.push(n.clone().multiplyScalar(R + Math.max(smp.height, RIVER.level + 0.03) + LIFT));
          bridge.push(wet);
        }
        if (!ok) continue;
        const cum = [0];
        for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + P[k].distanceTo(P[k - 1]));
        candidates.push({ a, b, d: na.distanceTo(nb), N, P, bridge, cum, len: cum[cum.length - 1], mid: na.clone().add(nb).normalize(), half: (ang * R) / 2 });
      }
    }
  }

  let edges = [];            // roads in use
  let nodeEdges = [];        // slot → indices into edges
  function buildRoads(town) {
    const built = (i) => !!town[i];
    // Relative neighbourhood graph over the built lots: no third building closer to both ends.
    edges = candidates.filter((c) => built(c.a) && built(c.b) && !slots.some((s, k) => k !== c.a && k !== c.b && built(k)
      && slotN[k].distanceTo(slotN[c.a]) < c.d && slotN[k].distanceTo(slotN[c.b]) < c.d));
    nodeEdges = slots.map(() => []);
    edges.forEach((e, i) => { nodeEdges[e.a].push(i); nodeEdges[e.b].push(i); });

    // Ribbon: verge | lane | verge across, one mesh for all roads.
    const OFF = [-1, -0.74, -0.74, 0.74, 0.74, 1];
    const pos = [], nor = [], col = [], idx = [];
    const cLane = new THREE.Color(), cVerge = new THREE.Color(), cBL = new THREE.Color(BRIDGE.lane), cBV = new THREE.Color(BRIDGE.verge);
    cLane.set(look.lane); cVerge.set(look.verge);
    const side = new THREE.Vector3(), fwd = new THREE.Vector3();
    for (const e of edges) {
      const base = pos.length / 3;
      for (let k = 0; k < e.P.length; k++) {
        const p = e.P[k], n = e.N[k];
        fwd.subVectors(e.P[Math.min(k + 1, e.P.length - 1)], e.P[Math.max(k - 1, 0)]).normalize();
        side.crossVectors(n, fwd).normalize();
        for (let c = 0; c < OFF.length; c++) {
          v1.copy(p).addScaledVector(side, OFF[c] * HALF);
          pos.push(v1.x, v1.y, v1.z);
          nor.push(n.x, n.y, n.z);
          const lane = c >= 2 && c <= 3;
          const cc = e.bridge[k] ? (lane ? cBL : cBV) : (lane ? cLane : cVerge);
          col.push(cc.r, cc.g, cc.b);
        }
        if (k > 0) {
          const r0 = base + (k - 1) * OFF.length, r1 = base + k * OFF.length;
          for (let c = 0; c < OFF.length - 1; c++) {
            if (c === 1 || c === 3) continue; // zero-width colour seams
            idx.push(r0 + c, r1 + c, r0 + c + 1, r0 + c + 1, r1 + c, r1 + c + 1);
          }
        }
      }
    }
    roads.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    roads.geometry = g;
    seasons.clearRoads(nearRoad);
  }

  // Is any road centre line within d (world units) of unit direction n?
  function nearRoad(n, d) {
    for (const e of edges) {
      if (e.mid.distanceTo(n) * R > e.half + d) continue;
      for (const m of e.N) if (m.distanceTo(n) * R < d) return true;
    }
    return false;
  }

  // ---------- movers ----------
  // A route: { P (points), N (up), cum (length so far), len }. Agents move along one; at its end a vehicle or
  // a resident turns into the lot (hidden for a moment) and comes out on another road of that lot.
  const MAXV = Math.max(LIFE.maxVehicles, LIFE.maxBoats);
  const vehicles = new THREE.InstancedMesh(new THREE.BufferGeometry(), lifeMaterial(uniforms), MAXV);
  const beams = new THREE.InstancedMesh(beamGeometry(), beamMaterial(uniforms), MAXV);
  const people = new THREE.InstancedMesh(new THREE.BufferGeometry(), lifeMaterial(uniforms), LIFE.maxResidents);
  for (const m of [vehicles, beams, people]) {
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pivot.add(m);
  }
  vehicles.receiveShadow = people.receiveShadow = true;
  const white = new THREE.Color('#ffffff');
  for (let i = 0; i < MAXV; i++) vehicles.setColorAt(i, white);
  for (let i = 0; i < LIFE.maxResidents; i++) people.setColorAt(i, white);

  const cars = [];
  const walkers = [];
  let river = null;        // the river as a route (boats)

  function paint() {
    const c = new THREE.Color();
    for (let i = 0; i < MAXV; i++) vehicles.setColorAt(i, c.set(pick(look.paint)));
    for (let i = 0; i < LIFE.maxResidents; i++) people.setColorAt(i, c.set(pick(look.clothes)));
    vehicles.instanceColor.needsUpdate = people.instanceColor.needsUpdate = true;
  }

  function setLook(def) {
    look = LOOK[def.id] || LOOK.earth;
    vehicles.geometry.dispose();
    vehicles.geometry = VEHICLES[look.vehicle]().scale(1.25, 1.25, 1.25);
    people.geometry.dispose();
    people.geometry = person(look.hat).scale(1.7, 1.7, 1.7); // larger than life: readable from orbit
    paint();
    // River route for boats: along the water surface, from the spring pond to the lake.
    const path = world.terrain.path;
    const P = path.map((n) => n.clone().multiplyScalar(R + RIVER.level - 0.004));
    const cum = [0];
    for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + P[k].distanceTo(P[k - 1]));
    river = { P, N: path, cum, len: cum[cum.length - 1] };
    cars.length = walkers.length = 0;
    townKey = '';
    candidates = [];
  }

  // Place an agent on a random road (or the river) at a random point.
  function spawn(a, boat) {
    a.e = boat ? -1 : Math.floor(Math.random() * edges.length);
    const r = route(a);
    a.dir = Math.random() < 0.5 ? 1 : -1;
    a.s = Math.random() * r.len;
    a.k = 0;
    a.wait = 0;
    a.prev = -1;
    a.phase = Math.random() * 6.28;
  }
  const route = (a) => (a.e < 0 ? river : edges[a.e]);

  function arrive(a, boat) {
    const r = route(a);
    a.s = 0;
    a.k = 0;
    if (boat) { a.dir = -a.dir; a.wait = rand(1, 3); return; } // turn around at the pond / lake
    const node = a.dir > 0 ? r.b : r.a;
    const out = nodeEdges[node];
    let next = pick(out);
    if (out.length > 1) while (next === a.e) next = pick(out); // not straight back unless it is a dead end
    a.prev = a.e;
    a.e = next;
    a.dir = edges[next].a === node ? 1 : -1;
    a.wait = rand(a.walker ? 0.6 : 0.2, a.walker ? 3 : 1.4);
  }

  const P = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  const M = new THREE.Matrix4();
  const HIDE = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);

  // Agent pose → M. lane: sideways offset; lift: up offset; fade: grows / shrinks at the road ends.
  function pose(a, r, lane, lift, fadeLen) {
    const s = a.dir > 0 ? a.s : r.len - a.s;
    const c = r.cum;
    let k = Math.min(a.k, c.length - 2);
    while (k < c.length - 2 && c[k + 1] < s) k++;
    while (k > 0 && c[k] > s) k--;
    a.k = k;
    const t = THREE.MathUtils.clamp((s - c[k]) / Math.max(1e-6, c[k + 1] - c[k]), 0, 1);
    P.lerpVectors(r.P[k], r.P[k + 1], t);
    U.lerpVectors(r.N[k], r.N[k + 1], t).normalize();
    F.subVectors(r.P[k + 1], r.P[k]).normalize();
    if (a.dir < 0) F.negate();
    X.crossVectors(U, F).normalize();
    Y.crossVectors(F, X);
    P.addScaledVector(X, lane).addScaledVector(U, lift);
    const f = fadeLen > 0 ? THREE.MathUtils.clamp(Math.min(a.s, r.len - a.s) / fadeLen, 0.001, 1) : 1;
    M.makeBasis(X.multiplyScalar(f), Y.multiplyScalar(f), F.multiplyScalar(f)).setPosition(P);
  }

  let townKey = '';
  let wantV = 0, wantP = 0;
  let boats = false;
  function syncTown(town) {
    let key = '';
    let levels = 0;
    for (const b of town) { key += b ? '1' : '0'; levels += b ? b.l : 0; }
    const full = key + levels;
    if (full === townKey) return;
    const roadsChanged = key !== townKey.slice(0, key.length);
    townKey = full;
    boats = look.vehicle === 'boat';
    if (!candidates.length) buildCandidates();
    if (roadsChanged) buildRoads(town);
    const roadsOn = edges.length > 0;
    if (roadsChanged && roadsOn) {
      if (!boats) for (const a of cars) spawn(a, false);
      for (const a of walkers) spawn(a, false);
    }
    wantV = boats ? Math.min(LIFE.maxBoats, Math.round(levels * LIFE.boatsPerLevel))
      : roadsOn ? Math.min(LIFE.maxVehicles, Math.round(levels * LIFE.vehiclesPerLevel)) : 0;
    wantP = roadsOn ? Math.min(LIFE.maxResidents, Math.round(levels * LIFE.residentsPerLevel)) : 0;
    if (!roadsOn) walkers.length = 0;
    if (!roadsOn && !boats) cars.length = 0;
  }

  function update(dt, env, town) {
    syncTown(town);
    if (env) {
      uniforms.uLight.value.copy(env.lightDir);
      uniforms.uNight.value = 1 - THREE.MathUtils.smoothstep(env.day, 0.25, 0.7);
    }
    const nV = Math.floor(wantV * share);
    const nP = Math.floor(wantP * share);
    while (cars.length < nV) { const a = { speed: look.speed * rand(0.8, 1.2), lane: boats ? 0.07 : 0.085 }; spawn(a, boats); cars.push(a); }
    while (walkers.length < nP) { const a = { walker: true, speed: rand(0.16, 0.26), lane: (Math.random() < 0.5 ? -1 : 1) * rand(0.16, 0.19) }; spawn(a, false); walkers.push(a); }

    for (let i = 0; i < nV; i++) {
      const a = cars[i];
      if (a.wait > 0) { a.wait -= dt; vehicles.setMatrixAt(i, HIDE); beams.setMatrixAt(i, HIDE); continue; }
      const r = route(a);
      a.s += a.speed * dt;
      if (a.s >= r.len) arrive(a, boats);
      a.phase += dt * 2;
      pose(a, route(a), a.lane, boats ? Math.sin(a.phase) * 0.006 : (look.lift || 0) * (1 + 0.15 * Math.sin(a.phase)), boats ? 0.3 : 0.14);
      vehicles.setMatrixAt(i, M);
      beams.setMatrixAt(i, M);
    }
    for (let i = 0; i < nP; i++) {
      const a = walkers[i];
      if (a.wait > 0) { a.wait -= dt; people.setMatrixAt(i, HIDE); continue; }
      const r = route(a);
      a.s += a.speed * dt;
      if (a.s >= r.len) arrive(a, false);
      a.phase += dt * a.speed * 55;
      pose(a, route(a), a.lane, Math.abs(Math.sin(a.phase)) * 0.008, 0.1);
      people.setMatrixAt(i, M);
    }
    vehicles.count = nV;
    beams.count = boats ? 0 : nV;
    people.count = nP;
    vehicles.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = people.instanceMatrix.needsUpdate = true;
  }

  setLook(planetDef);

  return {
    // After world.buildLand(def) + seasons.setPlanet(def): new roads, vehicles and residents for that planet.
    setPlanet: setLook,
    setQuality(q) {
      share = q.life ?? 1;
      vehicles.visible = beams.visible = people.visible = share > 0;
    },
    // town: the buildings shown (home or a visited planet); roads follow it, the crowd grows with its levels.
    update,
  };
}
