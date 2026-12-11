// River ribbon + ponds following the planet's curvature, with an animated water shader:
// flowing ripples, sky reflection at grazing angles, sun glints (bright enough to bloom), foam at the banks,
// and ice in winter.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { RIVER } from './terrain.js';

const ACROSS = 6; // vertices across the ribbon

export function createWater(R, terrain) {
  const rad = R + RIVER.level;
  const pos = [];
  const edge = [];
  const flow = [];
  const pond = [];
  const index = [];
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();

  // River: skip the parts inside the ponds so the surfaces barely overlap.
  const inPond = (n) => terrain.ponds.some((p) => p.n.distanceTo(n) * R < p.r * 0.85);
  const pts = terrain.path.filter((n) => !inPond(n));
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const n = pts[i];
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    tan.subVectors(b, a).normalize();
    side.crossVectors(n, tan).normalize();
    if (i > 0) u += pts[i].distanceTo(pts[i - 1]) * R;
    for (let j = 0; j < ACROSS; j++) {
      const v = (j / (ACROSS - 1)) * 2 - 1;
      tmp.copy(n).addScaledVector(side, (v * RIVER.halfWidth) / R).normalize().multiplyScalar(rad);
      pos.push(tmp.x, tmp.y, tmp.z);
      edge.push(Math.abs(v));
      flow.push(u);
      pond.push(0);
    }
    if (i > 0) {
      const o = (i - 1) * ACROSS;
      for (let j = 0; j < ACROSS - 1; j++) {
        index.push(o + j, o + j + ACROSS, o + j + 1, o + j + 1, o + j + ACROSS, o + j + ACROSS + 1);
      }
    }
  }

  // Ponds: discs in the tangent plane, projected onto the sphere.
  const RINGS = 8;
  const SEG = 40;
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  for (const p of terrain.ponds) {
    const base = pos.length / 3;
    t1.set(0, 1, 0).cross(p.n);
    if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0).cross(p.n);
    t1.normalize();
    t2.crossVectors(p.n, t1);
    const outer = p.r + 0.14;
    pos.push(p.n.x * rad, p.n.y * rad, p.n.z * rad); edge.push(0); flow.push(0); pond.push(1);
    for (let r = 1; r <= RINGS; r++) {
      for (let s = 0; s < SEG; s++) {
        const ang = (s / SEG) * Math.PI * 2;
        // Slightly irregular shoreline.
        const wob = 1 + 0.08 * Math.sin(ang * 3 + p.r * 10) + 0.05 * Math.sin(ang * 5 + 1.3);
        const d = (outer * wob * r) / RINGS / R;
        tmp.copy(p.n).addScaledVector(t1, Math.cos(ang) * d).addScaledVector(t2, Math.sin(ang) * d).normalize().multiplyScalar(rad);
        pos.push(tmp.x, tmp.y, tmp.z);
        edge.push(r / RINGS);
        flow.push(0);
        pond.push(1);
      }
    }
    for (let s = 0; s < SEG; s++) index.push(base, base + 1 + s, base + 1 + ((s + 1) % SEG));
    for (let r = 1; r < RINGS; r++) {
      const a0 = base + 1 + (r - 1) * SEG;
      const b0 = base + 1 + r * SEG;
      for (let s = 0; s < SEG; s++) {
        const s1 = (s + 1) % SEG;
        index.push(a0 + s, b0 + s, a0 + s1, a0 + s1, b0 + s, b0 + s1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1));
  geo.setAttribute('aPond', new THREE.Float32BufferAttribute(pond, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDay: { value: 1 },
      uIce: { value: 0 },
      uLight: { value: new THREE.Vector3(0, 0, 1) },
      uDeep: { value: new THREE.Color('#1f6fb2') },
      uShallow: { value: new THREE.Color('#5cc6d9') },
      uSky: { value: new THREE.Color('#bfe8ff') },
      uIceCol: { value: new THREE.Color('#dcebf6') },
    },
    vertexShader: /* glsl */ `
      attribute float aEdge; attribute float aFlow; attribute float aPond;
      varying float vEdge; varying float vFlow; varying float vPond; varying vec3 vP; varying vec3 vN; varying vec3 vView;
      void main() {
        vEdge = aEdge; vFlow = aFlow; vPond = aPond; vP = position;
        vN = normalize(normalMatrix * normalize(position));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uDay; uniform float uIce; uniform vec3 uLight;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uIceCol;
      varying float vEdge; varying float vFlow; varying float vPond; varying vec3 vP; varying vec3 vN; varying vec3 vView;
      float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        float e = vEdge;
        float flowing = 1.0 - uIce;
        vec3 q = vPond > 0.5
          ? vec3(vP * 2.2) + vec3(0.0, 0.0, uTime * 0.25)
          : vec3(vFlow * 3.2 - uTime * 1.4 * flowing, e * 1.6, vFlow * 0.7);
        float r1 = n3(q);
        float r2 = n3(q * 2.6 + vec3(5.1, 1.7, uTime * 0.6 * flowing));
        float rip = r1 * 0.6 + r2 * 0.4;

        vec3 col = mix(uDeep, uShallow, smoothstep(0.25, 0.95, e));
        col *= 0.88 + 0.24 * rip;
        vec3 N = normalize(vN + vec3(r1 - 0.5, r2 - 0.5, 0.0) * 0.35 * flowing);
        vec3 V = normalize(-vView);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col = mix(col, uSky * mix(0.25, 1.0, uDay), clamp(fres * 0.7, 0.0, 0.7));
        col *= mix(0.3, 1.0, uDay);
        float spec = pow(max(dot(reflect(-uLight, N), V), 0.0), 90.0);
        col += vec3(1.0, 0.95, 0.8) * spec * mix(0.35, 1.5, uDay) * flowing;   // glints (HDR → bloom)
        // Foam along the banks and a few flecks drifting downstream.
        float foam = smoothstep(0.62, 0.9, e) * smoothstep(0.45, 0.75, n3(q * 3.0 + 2.0));
        foam += (1.0 - vPond) * smoothstep(0.8, 0.95, n3(vec3(vFlow * 2.5 - uTime * 1.6, e * 7.0, 3.0))) * smoothstep(0.85, 0.3, e) * 0.35;
        col = mix(col, vec3(0.95, 0.98, 1.0) * mix(0.35, 1.0, uDay), clamp(foam, 0.0, 1.0) * mix(0.5, 0.25, vPond) * flowing);
        // Winter: frozen, matte with cracks.
        float crack = smoothstep(0.03, 0.0, abs(n3(vP * 5.0) - 0.5));
        vec3 ice = uIceCol * (0.86 + 0.14 * n3(vP * 9.0)) * (1.0 - 0.25 * crack) * mix(0.35, 1.0, uDay);
        col = mix(col, ice, uIce);
        float alpha = 1.0 - smoothstep(0.8, 1.0, e);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  const lv = new THREE.Vector3();

  return {
    mesh,
    // env: { lightDir (world), day }; ice 0..1 set by the seasons module.
    update(time, env, camera) {
      mat.uniforms.uTime.value = time;
      if (env) {
        mat.uniforms.uDay.value = env.day;
        lv.copy(env.lightDir).transformDirection(camera.matrixWorldInverse);
        mat.uniforms.uLight.value.copy(lv);
      }
    },
    setIce(v) { mat.uniforms.uIce.value = v; },
  };
}
