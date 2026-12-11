// Sky gradient, sun & moon on an orbit around the planet, stars, atmosphere glow, clouds and lights (TZ §5, §12).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { sunHeight } from '../sim/cycle.js';
import { createKit } from './kit.js';

const { smoothstep, lerp } = THREE.MathUtils;

const C = (h) => new THREE.Color(h);
const SKY = {
  dayTop: C('#4fb0ee'), dayBottom: C('#c6ecff'),
  duskTop: C('#6c63c2'), duskBottom: C('#ffaa7f'),
  nightTop: C('#060a24'), nightBottom: C('#252c66'),
  atmoDay: C('#9fe2ff'), atmoDusk: C('#ffb38a'), atmoNight: C('#7d6bff'),
  hemiDay: C('#ffffff'), hemiNight: C('#6f7fd0'),
  groundDay: C('#8a9ad0'), groundNight: C('#252a52'),
  cloudDay: C('#ffffff'), cloudNight: C('#8c93c4'),
};

// Soft radial sprite texture, generated in code.
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.45)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSky(world) {
  const { scene, pivot, R } = world;

  // Gradient dome.
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vDir;
      void main() { gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.35, 0.75, vDir.y)), 1.0);
      #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);

  // Stars.
  const STARS = 420;
  const sp = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(220);
    sp.set([v.x, v.y, v.z], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -9;
  scene.add(stars);

  // Sun and moon with halos.
  const sunMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true }));
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,214,110,1)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sunHalo.scale.setScalar(6);
  sunMesh.add(sunHalo);
  const moonMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: '#eef2ff', transparent: true }));
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(170,190,255,1)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
  moonHalo.scale.setScalar(4);
  moonMesh.add(moonHalo);
  sunMesh.material.color.multiplyScalar(2.6); // HDR: picked up by bloom
  moonMesh.material.color.multiplyScalar(1.5);
  scene.add(sunMesh, moonMesh);

  // Atmosphere: fresnel rim around the planet.
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 1 } },
    vertexShader: `varying vec3 vN;
      void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN;
      void main() { float i = pow(clamp(-vN.z, 0.0, 1.0), 2.2) * 1.7 * strength; // bright at the planet's edge, fading outward
      gl_FragColor = vec4(color * i, 1.0);
      #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.32, 48, 32), atmoMat);
  scene.add(atmo);

  // Clouds drift around the planet (children of the pivot so they turn with it).
  const cloudMat = new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.92 });
  const clouds = new THREE.Group();
  const UP = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 7; i++) {
    const k = createKit();
    const n = 3 + (i % 2);
    for (let j = 0; j < n; j++) {
      k.sphere(0.35 + Math.random() * 0.25, '#ffffff', { x: (j - (n - 1) / 2) * 0.45, y: Math.random() * 0.15, z: (Math.random() - 0.5) * 0.3, sy: 0.7 }, 1);
    }
    const m = new THREE.Mesh(k.done().body, cloudMat);
    m.castShadow = true; // soft cloud shadows drift over the ground
    const dir = new THREE.Vector3().randomDirection();
    m.position.copy(dir).multiplyScalar(R + 3 + Math.random() * 0.6);
    m.quaternion.setFromUnitVectors(UP, dir);
    clouds.add(m);
  }
  pivot.add(clouds);

  const lightDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const FRONT = new THREE.Vector3(0, 0, 0.9);
  let orbit = 9;

  function update(dt, dayTime) {
    const h = sunHeight(dayTime);
    const a = (dayTime - 0.25) * Math.PI * 2;
    // Orbit roughly in the screen plane: rises left, noon on top, sets right, midnight behind/below.
    orbit = world.camera.aspect < 1 ? 7.6 : 9;
    tmp.set(-Math.cos(a), Math.sin(a), 0.3 * Math.sin(a)).normalize();
    sunMesh.position.copy(tmp).multiplyScalar(orbit);
    moonMesh.position.copy(tmp).multiplyScalar(-orbit);

    const day = smoothstep(h, -0.2, 0.3);
    const dusk = 1 - smoothstep(Math.abs(h), 0.05, 0.45);

    // Light comes from the sun's side but leans toward the viewer so the visible face is lit by day.
    lightDir.copy(tmp).add(FRONT).normalize();
    world.sun.position.copy(lightDir).multiplyScalar(20);
    world.sun.intensity = 2.4 * day;
    world.sun.color.setRGB(1, lerp(0.75, 0.96, 1 - dusk), lerp(0.6, 0.86, 1 - dusk));
    tmp.multiplyScalar(-1).add(FRONT).normalize();
    world.moon.position.copy(tmp).multiplyScalar(20);
    world.moon.intensity = 1.0 * (1 - day);
    world.hemi.intensity = lerp(0.7, 1.5, day);
    world.hemi.color.copy(SKY.hemiNight).lerp(SKY.hemiDay, day);
    world.hemi.groundColor.copy(SKY.groundNight).lerp(SKY.groundDay, day);

    skyMat.uniforms.top.value.copy(SKY.nightTop).lerp(SKY.dayTop, day).lerp(SKY.duskTop, dusk * 0.7);
    skyMat.uniforms.bottom.value.copy(SKY.nightBottom).lerp(SKY.dayBottom, day).lerp(SKY.duskBottom, dusk * 0.8);
    atmoMat.uniforms.color.value.copy(SKY.atmoNight).lerp(SKY.atmoDay, day).lerp(SKY.atmoDusk, dusk * 0.6);
    atmoMat.uniforms.strength.value = lerp(0.8, 0.42, day);
    const sunVis = smoothstep(h, -0.4, -0.1);
    sunMesh.material.opacity = sunVis;
    sunHalo.material.opacity = sunVis;
    sunMesh.visible = sunVis > 0.01;
    moonMesh.material.opacity = (1 - 0.75 * day) * smoothstep(-h, -0.4, -0.1);
    moonHalo.material.opacity = 0.8 * (1 - day);
    starMat.opacity = 1 - smoothstep(h, -0.25, 0.1);
    stars.rotation.z = a * 0.15;
    cloudMat.color.copy(SKY.cloudNight).lerp(SKY.cloudDay, day);
    clouds.rotation.y += dt * 0.025;

    return { lightDir, day, h };
  }

  return {
    update,
    setOrbit(r) { orbit = r; },
  };
}
