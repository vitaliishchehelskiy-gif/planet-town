// Comet flying across the screen in front of the planet, with a glowing tail (TZ §7).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { COMET } from '../balance/config.js';
import { glowTexture } from './sky.js';

const TAIL = 22;
const PLANE_Z = 7.5;   // fly in front of the planet and its buildings

export function createComet(world) {
  const { scene, camera } = world;
  const tex = glowTexture();
  const color = new THREE.Color();

  const group = new THREE.Group();
  group.visible = false;
  const headMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), headMat);
  const haloMat = new THREE.SpriteMaterial({ map: tex, color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(3.4);
  head.add(halo);
  group.add(head);

  const tail = [];
  for (let i = 0; i < TAIL; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const s = new THREE.Sprite(m);
    tail.push({ s, p: new THREE.Vector3() });
    group.add(s);
  }
  scene.add(group);

  let active = false;
  let t = 0;
  let dur = 7;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let arc = 0;
  let sparkle = 0;
  const proj = new THREE.Vector3();

  function spawn(hex) {
    color.set(hex);
    headMat.color.copy(color).lerp(new THREE.Color('#ffffff'), 0.55).multiplyScalar(1.9); // HDR core for bloom
    haloMat.color.copy(color);
    tail.forEach((o, i) => o.s.material.color.copy(color).multiplyScalar(1 - (i / TAIL) * 0.5));

    const depth = camera.position.z - PLANE_Z;
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * depth;
    const halfW = halfH * camera.aspect;
    const cy = camera.position.y;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const y0 = cy + halfH * (0.12 + Math.random() * 0.33);
    const y1 = y0 - halfH * (0.08 + Math.random() * 0.3);
    a.set(-dir * (halfW + 1.8), y0, PLANE_Z);
    b.set(dir * (halfW + 1.8), y1, PLANE_Z);
    arc = halfH * 0.08;
    dur = COMET.flyMin + Math.random() * (COMET.flyMax - COMET.flyMin);
    t = 0;
    head.position.copy(a);
    for (const o of tail) o.p.copy(a);
    active = true;
    group.visible = true;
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
    head.position.lerpVectors(a, b, t);
    head.position.y += Math.sin(t * Math.PI) * arc;
    head.rotation.z += dt * 3;
    sparkle += dt;
    halo.scale.setScalar(3.2 + Math.sin(sparkle * 9) * 0.35);
    // Tail: each segment eases toward the one ahead of it.
    for (let i = 0; i < TAIL; i++) {
      const lead = i === 0 ? head.position : tail[i - 1].p;
      tail[i].p.lerp(lead, Math.min(1, dt * 26));
      const k = 1 - i / TAIL;
      tail[i].s.position.copy(tail[i].p);
      tail[i].s.scale.setScalar(0.4 + 1.9 * k);
      tail[i].s.material.opacity = 0.75 * k;
    }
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
