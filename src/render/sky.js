// Sky gradient, sun & moon on an orbit around the planet, stars, atmosphere glow, clouds and lights (TZ §5, §12).
import * as THREE from '../vendor/three.module.min.js';
import { sunHeight } from '../sim/cycle.js';
import { fbm } from './terrain.js';

const { smoothstep, lerp } = THREE.MathUtils;

const C = (h) => new THREE.Color(h);
const EARTH_SKY = {
  dayTop: '#4fb0ee', dayBottom: '#c6ecff',
  duskTop: '#6c63c2', duskBottom: '#ffaa7f',
  nightTop: '#060a24', nightBottom: '#252c66',
  atmoDay: '#9fe2ff', atmoDusk: '#ffb38a', atmoNight: '#7d6bff',
  hemiDay: '#ffffff', hemiNight: '#6f7fd0',
  groundDay: '#8a9ad0', groundNight: '#252a52',
  cloudDay: '#ffffff', cloudNight: '#8c93c4',
  // clouds: how many of the 10 cloud heaps show; birds; sun: size × and light ×; moon: size ×;
  // stars: share of the starry sky that stays visible by day.
  clouds: 10, birds: true, sun: 1, light: 1, moon: 1, stars: 0,
};
// Each planet's sky (config PLANETS id). Mars: butterscotch day, blue sunsets. Jupiter: amber haze over
// cloud seas, many clouds. Pluto: a black daytime sky full of stars, a far small sun, big Charon.
const SKIES = {
  earth: EARTH_SKY,
  mars: { ...EARTH_SKY, dayTop: '#c98a5e', dayBottom: '#f0c9a0', duskTop: '#4a5f9a', duskBottom: '#8fb4e8',
    nightTop: '#0a0612', nightBottom: '#2a1a24', atmoDay: '#ffb98a', atmoDusk: '#8fb4ff', atmoNight: '#6a4a7a',
    hemiDay: '#ffe6d2', groundDay: '#b07a5a', cloudDay: '#f6d8c4', cloudNight: '#7a6070', clouds: 3, birds: false, sun: 0.75, moon: 0.45 },
  jupiter: { ...EARTH_SKY, dayTop: '#b8865a', dayBottom: '#f4d7aa', duskTop: '#5a3a6a', duskBottom: '#ff9f6a',
    nightTop: '#0c0814', nightBottom: '#3a2230', atmoDay: '#ffcf9a', atmoDusk: '#ff9f6a', atmoNight: '#8a5aff',
    hemiDay: '#fff0dc', groundDay: '#c89a70', cloudDay: '#fff1dc', cloudNight: '#8a7a98', clouds: 10, birds: false, sun: 0.5, light: 0.9, moon: 1.4 },
  pluto: { ...EARTH_SKY, dayTop: '#05071a', dayBottom: '#26305c', duskTop: '#0a0a24', duskBottom: '#3a3a7a',
    nightTop: '#020310', nightBottom: '#0e1236', atmoDay: '#8fa6ff', atmoDusk: '#9a8aff', atmoNight: '#4a4aa0',
    hemiDay: '#dfe6ff', hemiNight: '#5a6ab0', groundDay: '#7a86b0', cloudDay: '#cfd8ff', clouds: 0, birds: false, sun: 0.3, light: 0.75, moon: 2.4, stars: 0.85 },
  // Venus: a smoky blood-orange sky over the lava fields, dark ash clouds, a huge hazy sun, no moon.
  venus: { ...EARTH_SKY, dayTop: '#6a2412', dayBottom: '#e8743a', duskTop: '#3a0e08', duskBottom: '#c8401a',
    nightTop: '#140404', nightBottom: '#4a1206', atmoDay: '#ff7a3a', atmoDusk: '#ff4a1a', atmoNight: '#c8301a',
    hemiDay: '#ffc8a0', hemiNight: '#a8402a', groundDay: '#7a3a22', cloudDay: '#6a4a40', cloudNight: '#3a1a14', clouds: 10, birds: false, sun: 1.6, light: 0.85, moon: 0 },
  // Saturn: a candy violet-pink sky, pink clouds, the rings around the planet itself (world.js).
  saturn: { ...EARTH_SKY, dayTop: '#6f5fd0', dayBottom: '#ffd0ea', duskTop: '#3a2a7a', duskBottom: '#ff9ac8',
    nightTop: '#0c0820', nightBottom: '#3a2060', atmoDay: '#e8c8ff', atmoDusk: '#ff9ad0', atmoNight: '#8a6aff',
    hemiDay: '#fff0ff', hemiNight: '#7a6ad0', groundDay: '#c8b0e8', cloudDay: '#ffe0f4', cloudNight: '#7a6aa8', clouds: 8, birds: false, sun: 0.6, light: 0.95, moon: 1.4, stars: 0.2 },
  // Europa: black sky with a giant striped Jupiter rising, blue ice glow.
  europa: { ...EARTH_SKY, dayTop: '#040814', dayBottom: '#1c3550', duskTop: '#0a1424', duskBottom: '#3a5a7a',
    nightTop: '#01030a', nightBottom: '#0a1a2e', atmoDay: '#8fd8ff', atmoDusk: '#7ab4ff', atmoNight: '#3a6aa0',
    hemiDay: '#e0f4ff', hemiNight: '#4a6a9a', groundDay: '#6a8aa8', cloudDay: '#d8eeff', clouds: 0, birds: false, sun: 0.4, light: 0.8, moon: 3, stars: 0.8 },
};
const SPACE = C('#02030a');
const toSky = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? C(v) : v]));
let SKY = toSky(EARTH_SKY);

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
  const moonMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 3), new THREE.MeshBasicMaterial({ color: '#eef2ff', transparent: true, depthWrite: false }));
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

  // Clouds: soft, slightly see-through cumulus. Each heap is a cluster of camera-facing puffs (one draw
  // call per cloud) with a noisy feathered edge, lit as a volume: sunlit tops, grey-blue bellies, a silver
  // lining on the sun side. Puffs are re-sorted back-to-front every frame. An invisible low-poly heap casts
  // the drifting shadow. Each cloud drifts on its own great circle and slowly breathes.
  const rim = { value: new THREE.Color('#ffffff') };
  const cloudUni = {
    uLit: { value: new THREE.Color('#ffffff') },
    uShade: { value: new THREE.Color('#9aa6c0') },
    uRim: rim,
    uLight: { value: new THREE.Vector3(0, 1, 0) },
    uTime: { value: 0 },
    uOpacity: { value: 0.8 },
  };
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: cloudUni,
    vertexShader: /* glsl */ `
      attribute vec3 iOff; attribute vec4 iData; attribute vec3 iNrm; // iData: size, height 0..1, seed, alpha
      uniform vec3 uLight; uniform float uTime;
      varying vec2 vUv; varying vec2 vQ; varying float vLight; varying float vH; varying float vSeed; varying float vAlpha;
      void main() {
        vUv = uv;
        float a = iData.z * 6.2831 + uTime * 0.05 * (fract(iData.z * 7.13) - 0.5); // puffs slowly churn
        float c = cos(a), s = sin(a);
        vQ = mat2(c, s, -s, c) * (uv - 0.5);
        vLight = dot(normalize(normalMatrix * iNrm), uLight);
        vH = iData.y; vSeed = iData.z; vAlpha = iData.w;
        vec4 mv = modelViewMatrix * vec4(iOff, 1.0);
        mv.xy += (uv - 0.5) * iData.x * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uRim; uniform float uTime; uniform float uOpacity;
      varying vec2 vUv; varying vec2 vQ; varying float vLight; varying float vH; varying float vSeed; varying float vAlpha;
      float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 q = vQ * 2.0;
        vec2 o = vec2(vSeed * 17.3, vSeed * 9.1);
        float n = n2(q * 2.3 + o + uTime * 0.03) * 0.6 + n2(q * 5.3 - o) * 0.4;
        float d = length(q) + (n - 0.5) * 0.65;          // cauliflower edge
        float a = (1.0 - smoothstep(0.2, 1.0, d)) * uOpacity * vAlpha;
        if (a < 0.004) discard;
        float lit = 0.22 + 0.42 * vH + 0.32 * clamp(vLight, 0.0, 1.0) + 0.2 * (vUv.y - 0.5) + 0.14 * (n - 0.5);
        vec3 col = mix(uShade, uLit, clamp(lit, 0.0, 1.0));
        col += uRim * smoothstep(0.45, 0.95, d) * clamp(vLight + 0.25, 0.0, 1.0) * 0.22; // silver lining
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // invisible, shadow only
  const clouds = new THREE.Group();
  const UP = new THREE.Vector3(0, 1, 0);
  const drift = [];
  const SHADE = new THREE.Color().setRGB(0.6, 0.66, 0.8);
  const camLocal = new THREE.Vector3();
  for (let i = 0; i < 10; i++) {
    const size = 0.75 + Math.random() * 0.55;
    const m = cloudMesh(cloudPuffs(i * 13.7, size), cloudMat);
    const caster = new THREE.Mesh(cloudGeometry(i * 13.7, size * 0.9), shadowMat);
    caster.castShadow = true; // soft cloud shadows drift over the ground
    m.add(caster);
    const dir = new THREE.Vector3().randomDirection();
    const holder = new THREE.Object3D();
    m.position.copy(dir).multiplyScalar(R + 3.5 + Math.random() * 0.45);
    m.quaternion.setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * 6.28));
    holder.add(m);
    clouds.add(holder);
    const axis = new THREE.Vector3().randomDirection().cross(dir).normalize(); // a great circle through the cloud
    drift.push({ holder, m, axis, speed: 0.012 + Math.random() * 0.02, ph: Math.random() * 6.28, base: m.position.length(), dir: dir.clone() });
  }
  pivot.add(clouds);
  let cloudTime = 0;

  // Birds: two small V-flocks gliding on great circles between the rooftops and the clouds (day only).
  const birdUni = { value: 0 };
  const birdMat = new THREE.MeshBasicMaterial({ color: '#3d3a58', side: THREE.DoubleSide, transparent: true });
  birdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uT = birdUni;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = dot(instanceMatrix[3].xyz, vec3(3.1, 1.7, 2.3));
        transformed.y += sin(uT * 9.0 + ph) * abs(position.x) * 0.75; }`); // wing flap
  };
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.07, -0.24, 0.02, -0.05, 0, 0, -0.06,   // left wing
    0, 0, 0.07, 0, 0, -0.06, 0.24, 0.02, -0.05,    // right wing
  ], 3));
  const FLOCK = [[0, 0], [-0.3, -0.28], [0.3, -0.28], [-0.6, -0.56], [0.6, -0.56]];
  const flocks = [0, 1].map((f) => ({
    axis: new THREE.Vector3().randomDirection(), ref: new THREE.Vector3(), angle: Math.random() * 6.28, speed: 0.07 + f * 0.025, alt: R + 2.95 + f * 0.25, size: f ? 4 : 5,
  }));
  for (const fl of flocks) fl.ref.set(Math.abs(fl.axis.x) < 0.9 ? 1 : 0, Math.abs(fl.axis.x) < 0.9 ? 0 : 1, 0).cross(fl.axis).normalize(); // a point on the great circle
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, FLOCK.length * 2);
  birds.frustumCulled = false;
  pivot.add(birds);
  const bq = new THREE.Quaternion(), bUp = new THREE.Vector3(), bFwd = new THREE.Vector3(), bRight = new THREE.Vector3(), bP = new THREE.Vector3();
  const bM = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const ref = new THREE.Vector3();
  function updateBirds(dt, day) {
    birdUni.value += dt;
    birdMat.opacity = smoothstep(day, 0.35, 0.7);
    birds.visible = SKY.birds && birdMat.opacity > 0.01;
    let k = 0;
    for (const fl of flocks) {
      fl.angle += dt * fl.speed;
      ref.copy(fl.ref);
      bq.setFromAxisAngle(fl.axis, fl.angle);
      bUp.copy(ref).applyQuaternion(bq);                                   // radial up at the leader
      bFwd.copy(fl.axis).cross(bUp).normalize();                           // direction of travel
      bRight.copy(bUp).cross(bFwd);
      for (let i = 0; i < FLOCK.length; i++, k++) {
        if (i >= fl.size) { birds.setMatrixAt(k, hidden); continue; }
        const [sx, sz] = FLOCK[i];
        const bob = 0.05 * Math.sin(birdUni.value * 1.7 + i * 1.3 + fl.angle * 3);
        bP.copy(bUp).multiplyScalar(fl.alt + bob).addScaledVector(bRight, sx).addScaledVector(bFwd, sz);
        bM.makeBasis(bRight, bUp, bFwd).setPosition(bP);
        birds.setMatrixAt(k, bM);
      }
    }
    birds.instanceMatrix.needsUpdate = true;
  }

  const lightDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const FRONT = new THREE.Vector3(0, 0, 0.9);
  let orbit = 9;
  let sortEvery = 1;
  let sortFrame = 0;

  // space: 0 on the planet, 1 in the galaxy view (sky turns to black space, the sun and moon go away).
  function update(dt, dayTime, space = 0) {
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
    world.sun.intensity = 2.4 * day * SKY.light;
    world.sun.color.setRGB(1, lerp(0.75, 0.96, 1 - dusk), lerp(0.6, 0.86, 1 - dusk));
    tmp.multiplyScalar(-1).add(FRONT).normalize();
    world.moon.position.copy(tmp).multiplyScalar(20);
    world.moon.intensity = 1.0 * (1 - day);
    world.hemi.intensity = lerp(0.7, 1.5, day) * SKY.light;
    world.hemi.color.copy(SKY.hemiNight).lerp(SKY.hemiDay, day);
    world.hemi.groundColor.copy(SKY.groundNight).lerp(SKY.groundDay, day);

    skyMat.uniforms.top.value.copy(SKY.nightTop).lerp(SKY.dayTop, day).lerp(SKY.duskTop, dusk * 0.7);
    skyMat.uniforms.bottom.value.copy(SKY.nightBottom).lerp(SKY.dayBottom, day).lerp(SKY.duskBottom, dusk * 0.8);
    atmoMat.uniforms.color.value.copy(SKY.atmoNight).lerp(SKY.atmoDay, day).lerp(SKY.atmoDusk, dusk * 0.6);
    atmoMat.uniforms.strength.value = lerp(0.8, 0.42, day);
    if (space > 0) {
      skyMat.uniforms.top.value.lerp(SPACE, space);
      skyMat.uniforms.bottom.value.lerp(SPACE, space);
    }
    const sunVis = smoothstep(h, -0.4, -0.1) * (1 - space);
    sunMesh.material.opacity = sunVis;
    sunHalo.material.opacity = sunVis;
    sunMesh.visible = sunVis > 0.01;
    // Under a dark daytime sky (Pluto) the moon stays bright by day: a faint one would cut a dark hole in the glow.
    moonMesh.material.opacity = (1 - 0.75 * day * (1 - SKY.stars)) * smoothstep(-h, -0.4, -0.1) * (1 - space);
    moonHalo.material.opacity = 0.8 * (1 - day) * (1 - space);
    moonMesh.visible = space < 0.99;
    starMat.opacity = Math.max(1 - smoothstep(h, -0.25, 0.1), SKY.stars) * (1 - space);
    stars.rotation.z = a * 0.15;
    cloudUni.uLit.value.copy(SKY.cloudNight).lerp(SKY.cloudDay, day).multiplyScalar(0.95); // stays under the bloom threshold
    cloudUni.uShade.value.copy(cloudUni.uLit.value).multiply(SHADE);
    cloudUni.uLight.value.copy(lightDir).transformDirection(world.camera.matrixWorldInverse);
    rim.value.copy(SKY.cloudNight).lerp(SKY.duskBottom, dusk * 0.8).lerp(SKY.cloudDay, day * (1 - dusk)); // warm lining at dawn/dusk
    cloudTime += dt;
    sortFrame++;
    for (let i = 0; i < drift.length; i++) {
      const c = drift[i];
      c.holder.rotateOnAxis(c.axis, dt * c.speed);
      const breathe = Math.sin(cloudTime * 0.35 + c.ph);
      c.m.position.copy(c.dir).multiplyScalar(c.base + 0.08 * breathe); // gentle bob
      c.m.scale.set(1 + 0.03 * breathe, 1 - 0.025 * breathe, 1 + 0.03 * Math.cos(cloudTime * 0.3 + c.ph));
      // Re-sort every sortEvery frames, staggered across clouds (the view changes slowly).
      if ((sortFrame + i) % sortEvery === 0) sortPuffs(c.m, c.m.worldToLocal(camLocal.copy(world.camera.position)));
    }
    cloudUni.uTime.value = cloudTime;
    updateBirds(dt, day);

    return { lightDir, day, h };
  }

  // Another planet's sky: palette, cloud cover, birds, sun and moon sizes.
  function setPlanet(def) {
    SKY = toSky(SKIES[def.id] || EARTH_SKY);
    drift.forEach((c, i) => { c.holder.visible = i < SKY.clouds; });
    sunMesh.scale.setScalar(SKY.sun);
    moonMesh.scale.setScalar(SKY.moon);
  }

  return {
    update,
    setPlanet,
    setOrbit(r) { orbit = r; },
    setQuality(q) { sortEvery = Math.max(1, q.cloudSort); },
  };
}

// Puffs of one soft cumulus heap: a wide flat base, rounded towers in the middle, thin wisps around.
function cloudPuffs(seed, size) {
  let s = Math.floor(seed * 1000 + 77) | 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const len = 1.1 * size;
  const top = 0.6 * size;
  const center = new THREE.Vector3(0, size * 0.12, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const out = [];
  const add = (x, y, z, r, alpha) => {
    const p = new THREE.Vector3(x, y, z);
    const nrm = p.clone().sub(center).normalize().lerp(up, 0.25).normalize();
    out.push({ p, size: r * 2.7, h: smoothstep(y, -0.05 * size, top), seed: rnd(), a: alpha, nrm });
  };
  const nb = 9 + Math.floor(rnd() * 4);
  for (let i = 0; i < nb; i++) {
    const x = (i / (nb - 1) * 2 - 1) * len + (rnd() - 0.5) * 0.2 * size;
    const mid = 1 - Math.abs(x) / (len + 0.3);
    add(x, rnd() * 0.06 * size, (rnd() - 0.5) * 0.6 * size * (0.5 + mid), size * (0.22 + 0.18 * mid) * (0.85 + 0.3 * rnd()), 0.9);
  }
  const nt = 6 + Math.floor(rnd() * 4);
  for (let i = 0; i < nt; i++) {
    const x = (rnd() * 2 - 1) * len * 0.7;
    const mid = 1 - Math.abs(x) / (len + 0.3);
    add(x, size * (0.16 + 0.34 * mid * rnd()), (rnd() - 0.5) * 0.4 * size, size * (0.2 + 0.16 * mid) * (0.8 + 0.4 * rnd()), 1);
  }
  for (let i = 0; i < 6; i++) {
    add((rnd() * 2 - 1) * (len + 0.25 * size), rnd() * 0.1 * size, (rnd() - 0.5) * 0.9 * size, size * (0.12 + 0.1 * rnd()), 0.45);
  }
  return out;
}

// Instanced camera-facing quads for a list of puffs.
function cloudMesh(puffs, mat) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.attributes.position);
  g.setAttribute('uv', plane.attributes.uv);
  const n = puffs.length;
  g.setAttribute('iOff', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('iData', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  g.setAttribute('iNrm', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  g.instanceCount = n;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; // quads are expanded in the shader: the plane's bounds mean nothing
  m.userData.puffs = puffs;
  m.userData.order = puffs.map((_, i) => i);
  m.userData.dist = new Float32Array(n);
  sortPuffs(m, new THREE.Vector3(0, 100, 0));
  return m;
}

// Back-to-front by distance to the camera (given in the cloud's local space).
function sortPuffs(m, cam) {
  const { puffs, order, dist } = m.userData;
  for (let i = 0; i < puffs.length; i++) dist[i] = puffs[i].p.distanceToSquared(cam);
  order.sort((a, b) => dist[b] - dist[a]);
  const g = m.geometry;
  const off = g.attributes.iOff, data = g.attributes.iData, nrm = g.attributes.iNrm;
  order.forEach((k, i) => {
    const p = puffs[k];
    off.setXYZ(i, p.p.x, p.p.y, p.p.z);
    data.setXYZW(i, p.size, p.h, p.seed, p.a);
    nrm.setXYZ(i, p.nrm.x, p.nrm.y, p.nrm.z);
  });
  off.needsUpdate = true; data.needsUpdate = true; nrm.needsUpdate = true;
}

// One cumulus heap (now only an invisible shadow caster): lumpy puffs along a long axis, taller in the middle, squashed flat underneath.
// Vertex colour: shaded, slightly blue base rising to white tops; normals point out of the whole heap.
function cloudGeometry(seed, size) {
  let s = Math.floor(seed * 1000) | 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const len = 1.05 * size;
  const puffs = [];
  const n = 7 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) * 2 - 1) * len + (rnd() - 0.5) * 0.2;
    const mid = 1 - Math.abs(x) / (len + 0.3);
    const r = size * (0.24 + 0.24 * mid) * (0.85 + 0.3 * rnd());
    puffs.push([x, r * 0.35 + rnd() * 0.08 * size, (rnd() - 0.5) * 0.55 * size, r]);
  }
  for (let i = 0; i < 3; i++) { // cauliflower top
    const r = size * (0.2 + 0.1 * rnd());
    puffs.push([(rnd() - 0.5) * len * 0.8, size * (0.32 + 0.14 * rnd()), (rnd() - 0.5) * 0.3 * size, r]);
  }
  const center = new THREE.Vector3(0, size * 0.15, 0);
  const dir = new THREE.Vector3(), p = new THREE.Vector3(), nrm = new THREE.Vector3();
  const pos = [], nor = [], col = [];
  puffs.forEach(([x, y, z, r], b) => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      dir.fromBufferAttribute(a, i).normalize();
      const k = 0.86 + 0.28 * fbm(dir.x * 2.2 + b * 5.1 + seed, dir.y * 2.2, dir.z * 2.2 - b * 2.7, 2);
      p.set(x + dir.x * r * k, y + dir.y * r * k, z + dir.z * r * k);
      if (p.y < 0) p.y *= 0.22;                                   // flat underside
      nrm.copy(p).sub(center).normalize().lerp(dir, 0.55);
      if (p.y < 0.02) nrm.lerp(dir.set(0, -1, 0), 0.5);
      nrm.normalize();
      const v = 0.7 + 0.32 * THREE.MathUtils.smoothstep(p.y, -0.02, size * 0.7);
      pos.push(p.x, p.y, p.z); nor.push(nrm.x, nrm.y, nrm.z); col.push(v * 0.97, v * 0.99, Math.min(1.05, v * 1.06));
    }
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
