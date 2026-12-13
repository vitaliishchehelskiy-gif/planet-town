// Comet flying across the screen in front of the planet (TZ §7): a tiny blazing nucleus inside a soft coma,
// a broad curved dust tail with streamers (tinted by the season), a straight narrow blue ion tail, and sparks
// shed behind it. Tails are camera-facing ribbons rebuilt every frame from the flight direction.
import * as THREE from '../vendor/three.module.min.js';
import { COMET } from '../balance/config.js';
import { glowTexture } from './sky.js';

const PLANE_Z = 7.5;   // fly in front of the planet and its buildings
const SEG = 40;        // ribbon segments along a tail
const SPARKS = 36;

const TAIL_VS = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TAIL_FS = /* glsl */ `
  uniform vec3 uColor; uniform float uTime; uniform float uAlpha; uniform float uStreak;
  varying vec2 vUv;
  float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float u = clamp(vUv.x, 0.0, 1.0); // 0 at the head, 1 at the tip (clamped: pow() of a negative is NaN → black bloom blocks)
    float v = vUv.y * 2.0 - 1.0; // across the tail
    float profile = exp(-v * v * 3.2);
    // Streamers: filaments running along the tail, drifting outward.
    float s = n2(vec2(v * uStreak + 3.0, u * 2.5 - uTime * 1.6)) * 0.6 + n2(vec2(v * uStreak * 2.3, u * 6.0 - uTime * 2.4)) * 0.4;
    float streak = mix(1.0, 0.45 + 0.9 * s, smoothstep(0.02, 0.25, u));
    float fade = pow(1.0 - u, 1.7) * smoothstep(0.0, 0.04, u);
    float a = profile * streak * fade * uAlpha;
    vec3 col = uColor * (0.5 + 1.6 * pow(1.0 - u, 3.0)); // white-hot near the coma (HDR → bloom)
    gl_FragColor = vec4(col * a, 1.0);
    #include <colorspace_fragment>
  }`;

function tailRibbon(color, streak) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((SEG + 1) * 2 * 3);
  const uv = new Float32Array((SEG + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= SEG; i++) {
    uv.set([i / SEG, 0, i / SEG, 1], i * 4);
    if (i < SEG) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uAlpha: { value: 1 }, uStreak: { value: streak } },
    vertexShader: TAIL_VS, fragmentShader: TAIL_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function createComet(world) {
  const { scene, camera } = world;
  const tex = glowTexture();
  const color = new THREE.Color();
  const white = new THREE.Color('#ffffff');

  const group = new THREE.Group();
  group.visible = false;
  // Nucleus: a tiny blazing core; the coma is two soft glows around it.
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), headMat);
  const comaMat = new THREE.SpriteMaterial({ map: tex, color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const coma = new THREE.Sprite(comaMat);
  coma.scale.setScalar(1.5);
  const haloMat = new THREE.SpriteMaterial({ map: tex, color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(3.6);
  head.add(coma, halo);

  const dust = tailRibbon('#fff1d6', 7);
  const ion = tailRibbon('#8fc8ff', 14);
  dust.renderOrder = ion.renderOrder = 5;
  group.add(dust, ion, head);

  // Sparks: little bright grains peeling off the nucleus and drifting back along the tail.
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ map: tex, size: 0.22, color: '#fff4dc', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkPts = new THREE.Points(sparkGeo, sparkMat);
  sparkPts.frustumCulled = false;
  group.add(sparkPts);
  const sparks = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 }));
  scene.add(group);

  let active = false;
  let t = 0;
  let dur = 7;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let arc = 0;
  let time = 0;
  const proj = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const side = new THREE.Vector3();
  const c = new THREE.Vector3();
  const FWD = new THREE.Vector3(0, 0, 1);

  const at = (tt, out) => out.lerpVectors(a, b, tt).setY(out.y + Math.sin(tt * Math.PI) * arc);

  function spawn(hex) {
    color.set(hex);
    // Real comets are near-white: the season colour only tints the coma and the dust tail.
    headMat.color.copy(white).lerp(color, 0.15).multiplyScalar(3.2); // HDR core for bloom
    comaMat.color.copy(white).lerp(color, 0.3).multiplyScalar(1.2);
    haloMat.color.copy(color).lerp(white, 0.35);
    dust.material.uniforms.uColor.value.copy(white).lerp(color, 0.45);
    sparkMat.color.copy(white).lerp(color, 0.3);

    const depth = camera.position.z - PLANE_Z;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * depth;
    const halfW = halfH * camera.aspect;
    const cy = camera.position.y;
    const d = Math.random() < 0.5 ? 1 : -1;
    const y0 = cy + halfH * (0.12 + Math.random() * 0.33);
    const y1 = y0 - halfH * (0.08 + Math.random() * 0.3);
    a.set(-d * (halfW + 1.8), y0, PLANE_Z);
    b.set(d * (halfW + 1.8), y1, PLANE_Z);
    arc = halfH * 0.08;
    dur = COMET.flyMin + Math.random() * (COMET.flyMax - COMET.flyMin);
    t = 0;
    at(0, head.position);
    for (const s of sparks) s.life = s.max = 0;
    active = true;
    group.visible = true;
  }

  // Lay a ribbon along a tail: from the head backwards (opposite to the flight), bending by `curve`.
  function layTail(mesh, len, w0, w1, curve) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      c.copy(head.position).addScaledVector(dir, -len * u).addScaledVector(side, curve * u * u);
      const w = w0 + (w1 - w0) * Math.pow(u, 0.75);
      p.setXYZ(i * 2, c.x + side.x * w, c.y + side.y * w, c.z);
      p.setXYZ(i * 2 + 1, c.x - side.x * w, c.y - side.y * w, c.z);
    }
    p.needsUpdate = true;
  }

  // Returns 'missed' when the comet leaves the screen.
  function update(dt) {
    if (!active) return null;
    t += dt / dur;
    if (t >= 1) {
      active = false;
      group.visible = false;
      return 'missed';
    }
    time += dt;
    at(t - 0.01, prev);
    at(t, head.position);
    dir.subVectors(head.position, prev).normalize();
    side.crossVectors(FWD, dir).normalize(); // in the screen plane, perpendicular to the flight
    if (side.y > 0) side.multiplyScalar(-1);  // the dust tail sags downward, like it lags on its orbit

    layTail(dust, 4.2, 0.1, 0.95, 0.9);
    layTail(ion, 5.6, 0.05, 0.28, 0.08);
    for (const m of [dust, ion]) m.material.uniforms.uTime.value = time;

    const flick = 1 + 0.06 * Math.sin(time * 23) + 0.04 * Math.sin(time * 37);
    coma.scale.setScalar(1.5 * flick);
    halo.scale.setScalar(3.6 + Math.sin(time * 3) * 0.2);

    // Sparks: respawn at the nucleus, drift back and outwards, fade.
    for (let i = 0; i < SPARKS; i++) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.max = s.life = 0.5 + Math.random() * 0.9;
        s.p.copy(head.position);
        s.v.copy(dir).multiplyScalar(-(1.2 + Math.random() * 2.2)).addScaledVector(side, (Math.random() - 0.3) * 1.1);
      }
      s.p.addScaledVector(s.v, dt);
      s.v.multiplyScalar(1 - dt * 0.8);
      const k = s.life / s.max;
      sparkPos[i * 3] = s.p.x;
      sparkPos[i * 3 + 1] = s.p.y;
      sparkPos[i * 3 + 2] = s.p.z + (k < 0.15 ? 100 : 0); // a dying spark is pushed behind the camera (Points have no per-point alpha)
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkMat.opacity = 0.9;
    return null;
  }

  // Screen-space hit test with a finger-sized radius.
  function hit(x, y, width, height) {
    if (!active) return false;
    proj.copy(head.position).project(camera);
    const sx = (proj.x * 0.5 + 0.5) * width;
    const sy = (-proj.y * 0.5 + 0.5) * height;
    return Math.hypot(sx - x, sy - y) <= COMET.hitPx;
  }

  function catchIt() {
    active = false;
    group.visible = false;
    return head.position.clone();
  }

  return {
    spawn, update, hit, catch: catchIt,
    get active() { return active; },
    screenPos(width, height) {
      proj.copy(head.position).project(camera);
      return { x: (proj.x * 0.5 + 0.5) * width, y: (-proj.y * 0.5 + 0.5) * height };
    },
  };
}
