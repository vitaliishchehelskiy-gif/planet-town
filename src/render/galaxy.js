// Galaxy view (planet selection): the camera pulls back from the home planet into space and the whole system
// appears around it: a star, orbit lines, the other planets, an asteroid belt and a Milky Way backdrop.
// The real planet (with its town) stays at the origin; the others are procedural globes. A tapped planet can
// be flown to: the camera dives at it before the warp screen covers everything.
import * as THREE from '../vendor/three.module.min.js';
import { glowTexture } from './sky.js';
import { NOISE } from './surface.js';

const { smoothstep, lerp } = THREE.MathUtils;

// One entry per config PLANETS index: orbit radius, angle on the orbit, globe radius, look (shader kind).
const ORBITS = [
  { r: 22, a: 0.9, size: 5, kind: 0, atmo: '#7fc8ff' },
  { r: 34, a: 2.5, size: 3.6, kind: 1, atmo: '#ffb08a' },
  { r: 50, a: 4.1, size: 7.5, kind: 2, atmo: '#ffd8a8', ring: true },
  { r: 66, a: 5.6, size: 2.6, kind: 3, atmo: '#c5d4ff' },
  { r: 13, a: 3.3, size: 4.2, kind: 4, atmo: '#ff6a2a' },
  { r: 82, a: 1.6, size: 6.4, kind: 5, atmo: '#e0c4ff', ring: true, ringBig: true, ringColor: '#d8c4ff' },
  { r: 58, a: 0.2, size: 2.2, kind: 6, atmo: '#7fe8ff' },
];
const OPEN_SEC = 1.7;
const DIVE_SEC = 1.25;

const globeVert = /* glsl */ `
varying vec3 vD; varying vec3 vWN; varying vec3 vWP;
void main() {
  vD = normalize(position);
  vWN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const globeFrag = /* glsl */ `
uniform int uKind; uniform vec3 uLight; uniform vec3 uAtmo; uniform float uFade; uniform float uTime;
varying vec3 vD; varying vec3 vWN; varying vec3 vWP;
${NOISE}
vec3 gGlow = vec3(0.0); // self-lit (Venus lava), not shaded by the sun
vec3 surface(vec3 d) {
  if (uKind == 0) { // Earth: oceans, continents, ice caps, clouds
    float c = sFbm(d * 2.1 + 3.0) + 0.25 * sFbm(d * 6.0);
    float land = smoothstep(0.58, 0.62, c);
    vec3 col = mix(vec3(0.03, 0.14, 0.38), vec3(0.06, 0.3, 0.55), sFbm(d * 4.0));
    vec3 ground = mix(vec3(0.16, 0.4, 0.12), vec3(0.55, 0.45, 0.24), smoothstep(0.4, 0.7, sNoise(d * 5.0)));
    col = mix(col, ground, land);
    col = mix(col, vec3(0.95), smoothstep(0.82, 0.88, abs(d.y) + 0.05 * sNoise(d * 9.0)));
    float cl = smoothstep(0.55, 0.78, sFbm(d * 3.2 + vec3(uTime * 0.02, 0.0, 0.0)));
    return mix(col, vec3(1.0), cl * 0.85);
  }
  if (uKind == 1) { // Mars: rust, dark basalt, a white polar cap
    vec3 col = mix(vec3(0.5, 0.18, 0.07), vec3(0.78, 0.4, 0.2), sFbm(d * 3.0));
    col = mix(col, vec3(0.28, 0.12, 0.07), smoothstep(0.55, 0.62, sFbm(d * 1.8 + 7.0)) * 0.8);
    col *= 0.85 + 0.25 * sNoise(d * 14.0);
    return mix(col, vec3(0.95, 0.92, 0.9), smoothstep(0.86, 0.9, d.y + 0.04 * sNoise(d * 8.0)));
  }
  if (uKind == 2) { // Jupiter: belts, turbulence, the great red spot
    float lat = d.y + 0.05 * sin(d.x * 9.0 + d.z * 4.0 + uTime * 0.05) + 0.08 * (sFbm(d * 4.0 + vec3(uTime * 0.01, 0.0, 0.0)) - 0.5);
    float belt = 0.5 + 0.5 * sin(lat * 3.1416 * 4.5);
    vec3 col = mix(vec3(0.6, 0.36, 0.2), vec3(0.95, 0.86, 0.7), belt);
    col = mix(col, vec3(0.75, 0.55, 0.4), 0.4 * max(0.0, sin(lat * 3.1416 * 9.0 + 1.3)) * (1.0 - belt));
    vec3 sp = vec3(0.72, -0.32, 0.61);
    vec3 q = d - normalize(sp); q.y *= 1.9;
    float s = (1.0 - smoothstep(0.18, 0.32, length(q)));
    return mix(col, vec3(0.72, 0.24, 0.12), s);
  }
  if (uKind == 4) { // Venus: black basalt with glowing lava rivers
    vec3 col = mix(vec3(0.08, 0.05, 0.04), vec3(0.22, 0.14, 0.1), sFbm(d * 3.0));
    float lava = 1.0 - smoothstep(0.0, 0.05, abs(sNoise(d * 4.0) - 0.5));
    lava = max(lava, 1.0 - smoothstep(0.0, 0.03, abs(sNoise(d * 9.0 + 3.0) - 0.5)) * 0.7);
    gGlow = vec3(1.0, 0.32, 0.05) * lava * (0.8 + 0.2 * sin(uTime * 1.5));
    return col;
  }
  if (uKind == 5) { // Saturn: candy pastel belts, lavender to pink to mint
    float lat = d.y + 0.03 * sFbm(d * 5.0 + vec3(uTime * 0.01, 0.0, 0.0));
    float belt = 0.5 + 0.5 * sin(lat * 3.1416 * 6.0);
    vec3 col = mix(vec3(0.66, 0.56, 0.92), vec3(1.0, 0.82, 0.92), belt);
    return mix(col, vec3(0.66, 0.94, 0.86), smoothstep(0.6, 0.9, sin(lat * 3.1416 * 2.0 + 1.0)) * 0.5);
  }
  if (uKind == 6) { // Europa: cream ice, rust lineae, turquoise rifts
    vec3 col = mix(vec3(0.9, 0.86, 0.8), vec3(0.99, 0.97, 0.94), sFbm(d * 3.0));
    float cr = 1.0 - smoothstep(0.0, 0.04, abs(sNoise(d * 5.0) - 0.5));
    float cr2 = 1.0 - smoothstep(0.0, 0.03, abs(sNoise(d * 8.0 + 4.0) - 0.5));
    col = mix(col, vec3(0.6, 0.34, 0.2), max(cr, cr2 * 0.7) * 0.85);
    return mix(col, vec3(0.1, 0.7, 0.75), smoothstep(0.66, 0.72, sFbm(d * 2.0 + 9.0)));
  }
  // Pluto: beige ice, dark reddish tholins, the bright heart
  vec3 col = mix(vec3(0.62, 0.5, 0.4), vec3(0.86, 0.8, 0.72), sFbm(d * 3.0));
  col = mix(col, vec3(0.32, 0.2, 0.15), smoothstep(0.58, 0.64, sFbm(d * 2.0 + 5.0)) * 0.8);
  vec3 h = d - normalize(vec3(0.3, 0.05, 1.0));
  float heart = (1.0 - smoothstep(0.35, 0.45, length(h + vec3(0.08, 0.0, 0.0) * sign(h.x)) + 0.1 * sNoise(d * 7.0)));
  return mix(col, vec3(0.97, 0.95, 0.92), heart);
}
void main() {
  vec3 n = normalize(vWN);
  vec3 v = normalize(cameraPosition - vWP);
  float lam = max(dot(n, uLight), 0.0);
  vec3 col = surface(vD) * (0.05 + 1.15 * lam);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += uAtmo * rim * (0.15 + 0.9 * lam);
  col += gGlow;
  gl_FragColor = vec4(col, uFade);
  #include <colorspace_fragment>
}`;

export function createGalaxy(world) {
  const { scene, camera } = world;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  let home = 0;
  const center = new THREE.Vector3();          // the star
  const pos = ORBITS.map(() => new THREE.Vector3());
  const fade = { value: 0 };                    // shared by the system's materials

  // ---------- star ----------
  const starCore = new THREE.Mesh(new THREE.IcosahedronGeometry(4.5, 3), new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true }));
  starCore.material.color.multiplyScalar(3);
  const halo = (size, rgba, o) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(rgba), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: o }));
    s.scale.setScalar(size);
    s.userData.o = o;
    return s;
  };
  const halos = [halo(34, 'rgba(255,214,140,1)', 0.95), halo(90, 'rgba(255,150,90,1)', 0.35)];
  starCore.add(...halos);
  group.add(starCore);

  // ---------- orbits, globes, belt ----------
  const orbitMat = new THREE.LineBasicMaterial({ color: '#9fb4ff', transparent: true, opacity: 0, depthWrite: false });
  const globes = ORBITS.map((o) => {
    const pts = Array.from({ length: 200 }, (_, i) => { const a = (i / 200) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); });
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), orbitMat);
    group.add(line);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uKind: { value: o.kind }, uLight: { value: new THREE.Vector3(1, 0, 0) }, uAtmo: { value: new THREE.Color(o.atmo) }, uFade: { value: 0 }, uTime: { value: 0 } },
      vertexShader: globeVert, fragmentShader: globeFrag, transparent: true,
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(o.size, 12), mat);
    mesh.rotation.z = 0.2;
    if (o.ring) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(o.size * 1.35, o.size * (o.ringBig ? 2.4 : 1.9), 96, 1),
        new THREE.MeshBasicMaterial({ color: o.ringColor || '#d9c09a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.userData.o = 0.35;
      mesh.add(ring);
    }
    group.add(mesh);
    return { line, mesh, mat };
  });
  // Asteroid belt between Mars and Jupiter.
  const belt = (() => {
    const n = 1400;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 41 + (Math.random() + Math.random() - 1) * 2.6;
      p.set([Math.cos(a) * r, (Math.random() - 0.5) * 1.2, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: '#c9b8a6', size: 0.35, transparent: true, opacity: 0, depthWrite: false }));
  })();
  group.add(belt);

  // ---------- backdrop: Milky Way band, stars, nebulae (follows the camera: infinitely far) ----------
  const back = new THREE.Group();
  back.visible = false;
  scene.add(back);
  {
    const n = 6000;
    const p = new Float32Array(n * 3);
    const c = new Float32Array(n * 3);
    const band = new THREE.Vector3(0.3, 1, 0.2).normalize();   // band = great circle around this axis
    const u = new THREE.Vector3(1, 0, 0).cross(band).normalize();
    const w = band.clone().cross(u);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3();
      if (i < n * 0.65) {
        const a = Math.random() * Math.PI * 2;
        const off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.22;
        v.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(band, off).normalize();
        col.setHSL(0.6 + Math.random() * 0.35, 0.5, 0.6 + Math.random() * 0.35);
      } else {
        v.randomDirection();
        col.setHSL(0.55 + Math.random() * 0.2, 0.3, 0.75 + Math.random() * 0.25);
      }
      v.multiplyScalar(900);
      p.set([v.x, v.y, v.z], i * 3);
      c.set([col.r, col.g, col.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
    stars.userData.o = 0.95;
    back.add(stars);
    const NEB = [['rgba(140,90,255,1)', 520, 0.3], ['rgba(255,90,170,1)', 420, 0.22], ['rgba(70,160,255,1)', 600, 0.25], ['rgba(255,170,90,1)', 340, 0.18], ['rgba(110,220,255,1)', 380, 0.16]];
    NEB.forEach(([rgba, size, o], i) => {
      const s = halo(size, rgba, o);
      const a = (i / NEB.length) * Math.PI * 2 + 0.4;
      s.position.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(band, (i % 2 ? 0.12 : -0.1)).normalize().multiplyScalar(850);
      s.material.opacity = 0;
      back.add(s);
    });
    back.traverse((o) => { o.renderOrder = -8; o.frustumCulled = false; });
  }

  // ---------- layout ----------
  function layout(h) {
    home = h;
    const o = ORBITS[h];
    center.set(-Math.cos(o.a) * o.r, 0, -Math.sin(o.a) * o.r);
    starCore.position.copy(center);
    ORBITS.forEach((q, i) => {
      pos[i].set(center.x + Math.cos(q.a) * q.r, 0, center.z + Math.sin(q.a) * q.r);
      const gl = globes[i];
      gl.line.position.copy(center);
      gl.mesh.position.copy(pos[i]);
      gl.mesh.visible = i !== h;           // the home planet is the real one at the origin
      gl.mat.uniforms.uLight.value.copy(center).sub(pos[i]).normalize();
    });
    belt.position.copy(center);
  }

  // ---------- camera ----------
  const from = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  const to = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  const cur = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  function planetView(out) {
    world.updateCamera();
    out.p.copy(camera.position);
    tmp.set(0, 0, -1).applyQuaternion(camera.quaternion);
    out.t.copy(camera.position).addScaledVector(tmp, camera.position.length());
  }
  // Orbit of the system camera around the middle of the system: yaw around the vertical, pitch = elevation.
  const PITCH0 = Math.atan2(0.95, 0.75);
  let yaw = 0;
  let pitch = PITCH0;
  function systemView(out) {
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    // Fit every planet (and its label) on screen: the middle of their bounding box, the farthest one sets the span.
    let x0 = center.x, x1 = center.x, z0 = center.z, z1 = center.z;
    for (const q of pos) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    out.t.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    let span = 0;
    pos.forEach((q, i) => { span = Math.max(span, Math.hypot(q.x - out.t.x, q.z - out.t.z) + ORBITS[i].size * 1.9 + 4); });
    // Room for the near planets when turned; portrait needs more: the tilted near orbits come out wider than the span.
    const dist = (span / Math.sin(Math.min(vfov, hfov) / 2)) * (camera.aspect < 1 ? 1.06 : 0.95) * world.zoom;
    const away = tmp.set(0, 0, 0).sub(center).normalize();
    away.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    out.p.copy(away).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch)).multiplyScalar(dist).add(out.t);
  }
  // Drag / keys / fling while the system is open: ax, ay in radians (same as the planet rotation).
  function rotate(ax, ay) {
    if (mode !== 'open') return mode !== 'off'; // swallow input during the fly-out / dive
    yaw -= ax;
    pitch = THREE.MathUtils.clamp(pitch + ay, 0.12, 1.45);
    return true;
  }

  let mode = 'off';     // off | opening | open | closing | diving
  let t = 0;
  let g = 0;            // 0 planet view … 1 system view
  let onDone = null;
  let diveTo = -1;
  let time = 0;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  function setFar(on) {
    camera.far = on ? 2600 : 400;
    camera.updateProjectionMatrix();
  }

  function open(homeIndex, done) {
    if (mode === 'open') { done?.(); return; }
    if (mode === 'opening') { if (done) onDone = done; return; } // still pulling back: call it once there
    layout(homeIndex);
    planetView(from);
    yaw = 0;
    pitch = PITCH0;
    mode = 'opening';
    t = 0;
    onDone = done || null;
    group.visible = back.visible = true;
    setFar(true);
  }
  function close(instant) {
    if (mode === 'off') return;
    if (instant) { finish(); return; }
    planetView(to);
    from.p.copy(cur.p); from.t.copy(cur.t);
    mode = 'closing';
    t = 0;
  }
  function finish() {
    mode = 'off';
    g = 0;
    group.visible = back.visible = false;
    setFar(false);
    world.updateCamera();
  }
  function dive(p, done) {
    if (mode !== 'open') return;
    diveTo = p;
    from.p.copy(cur.p); from.t.copy(cur.t);
    const target = p === home ? tmp.set(0, 0, 0) : pos[p];
    const size = p === home ? 6 : ORBITS[p].size;
    to.t.copy(target);
    to.p.copy(cur.p).sub(target).normalize().multiplyScalar(size * 2.6).add(target);
    mode = 'diving';
    t = 0;
    onDone = done;
  }

  const light = new THREE.Vector3();
  function update(dt) {
    if (mode === 'off') return 0;
    time += dt;
    t += dt;
    if (mode === 'opening') {
      const k = Math.min(1, t / OPEN_SEC);
      g = ease(k);
      systemView(to);
      cur.p.lerpVectors(from.p, to.p, g);
      cur.t.lerpVectors(from.t, to.t, g);
      if (k >= 1) { mode = 'open'; const cb = onDone; onDone = null; cb?.(); }
    } else if (mode === 'open') {
      g = 1;
      systemView(to);
      cur.p.lerp(to.p, 1 - Math.exp(-dt * 10));
      cur.t.lerp(to.t, 1 - Math.exp(-dt * 10));
    } else if (mode === 'closing') {
      const k = Math.min(1, t / (OPEN_SEC * 0.8));
      g = 1 - ease(k);
      cur.p.lerpVectors(from.p, to.p, ease(k));
      cur.t.lerpVectors(from.t, to.t, ease(k));
      if (k >= 1) { finish(); return 0; }
    } else if (mode === 'diving') {
      const k = Math.min(1, t / DIVE_SEC);
      const e = k * k * (3 - 2 * k);
      cur.p.lerpVectors(from.p, to.p, e);
      cur.t.lerpVectors(from.t, to.t, e);
      if (k >= 1 && onDone) { const cb = onDone; onDone = null; cb(); }
    }
    camera.position.copy(cur.p);
    camera.lookAt(cur.t);
    back.position.copy(camera.position);

    // System fades in once the camera is out of the atmosphere.
    const f = smoothstep(g, 0.2, 0.75);
    fade.value = f;
    starCore.material.opacity = f;
    for (const h of halos) h.material.opacity = h.userData.o * f;
    orbitMat.opacity = 0.32 * f;
    belt.material.opacity = 0.85 * f;
    for (const gl of globes) {
      gl.mat.uniforms.uFade.value = f;
      gl.mat.uniforms.uTime.value = time;
      gl.mesh.rotation.y += dt * 0.05;
      gl.mesh.children.forEach((c) => { c.material.opacity = c.userData.o * f; });
    }
    back.children.forEach((c) => { c.material.opacity = (c.userData.o ?? 0.25) * smoothstep(g, 0.05, 0.6); });
    starCore.rotation.y += dt * 0.1;

    // The real planet is lit by the star.
    light.copy(center).normalize().multiplyScalar(20);
    world.sun.position.lerp(light, g);
    world.sun.intensity = lerp(world.sun.intensity, 2.6, g);
    world.hemi.intensity = lerp(world.hemi.intensity, 0.45, g);
    return g;
  }

  // Screen position (px) and on-screen radius of planet p; behind: the planet is behind the camera.
  const v = new THREE.Vector3();
  const side = new THREE.Vector3();
  function screen(p, w, h, out) {
    const P = p === home ? v.set(0, 0, 0) : v.copy(pos[p]);
    const r = p === home ? world.R * 1.1 : ORBITS[p].size;
    side.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(r).add(P);
    P.project(camera);
    side.project(camera);
    out.x = (P.x * 0.5 + 0.5) * w;
    out.y = (-P.y * 0.5 + 0.5) * h;
    out.r = Math.abs(side.x - P.x) * 0.5 * w;
    out.behind = P.z > 1;
    return out;
  }
  const sc = {};
  function pick(x, y, w, h) {
    let best = -1;
    let bestD = Infinity;
    for (let p = 0; p < ORBITS.length; p++) {
      screen(p, w, h, sc);
      if (sc.behind) continue;
      const d = Math.hypot(sc.x - x, sc.y - y);
      if (d < Math.max(36, sc.r * 1.3) && d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  return {
    open, close, dive, update, screen, pick, rotate,
    get active() { return mode !== 'off'; },
    get ready() { return mode === 'open'; },
    get mode() { return mode; },
    get g() { return g; },
  };
}
