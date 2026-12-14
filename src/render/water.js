// River ribbon + ponds following the planet's curvature, with an animated water shader:
// depth (dark channel, clear shallows that show the bed), current that runs faster mid-stream and in the
// narrows, wind ripples via screen-space bump, Fresnel sky reflection, small sun glints, light foam in the
// rapids, ice in winter. Reed clumps along the shores.
import * as THREE from '../vendor/three.module.min.js';
import { RIVER, fbm } from './terrain.js';

const ACROSS = 9; // vertices across the ribbon

export function createWater(R, terrain) {
  const rad = R + RIVER.level;
  const pos = [];
  const edge = [];
  const side = [];
  const flow = [];
  const pond = [];
  const speed = [];
  const index = [];
  const tmp = new THREE.Vector3();
  const sideV = new THREE.Vector3();
  const tan = new THREE.Vector3();

  // River: skip the parts inside the ponds so the surfaces barely overlap.
  const inPond = (n) => terrain.ponds.some((p) => p.n.distanceTo(n) * R < p.r * 0.85);
  const pts = [];
  terrain.path.forEach((n, i) => { if (!inPond(n)) pts.push({ n, w: terrain.width[i] }); });
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const { n, w } = pts[i];
    const a = pts[Math.max(0, i - 1)].n;
    const b = pts[Math.min(pts.length - 1, i + 1)].n;
    tan.subVectors(b, a).normalize();
    sideV.crossVectors(n, tan).normalize();
    if (i > 0) u += n.distanceTo(pts[i - 1].n) * R;
    const hw = RIVER.halfWidth * w * 1.06; // edge fades out and tucks under the bank
    for (let j = 0; j < ACROSS; j++) {
      const v = (j / (ACROSS - 1)) * 2 - 1;
      tmp.copy(n).addScaledVector(sideV, (v * hw) / R).normalize().multiplyScalar(rad);
      pos.push(tmp.x, tmp.y, tmp.z);
      edge.push(Math.abs(v));
      side.push(v * hw);
      flow.push(u);
      pond.push(0);
      speed.push(1 / w); // narrow stretches run faster
    }
    if (i > 0) {
      const o = (i - 1) * ACROSS;
      for (let j = 0; j < ACROSS - 1; j++) {
        index.push(o + j, o + j + ACROSS, o + j + 1, o + j + 1, o + j + ACROSS, o + j + ACROSS + 1);
      }
    }
  }

  // Ponds: discs in the tangent plane, projected onto the sphere, with an irregular natural shoreline.
  const RINGS = 10;
  const SEG = 56;
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  for (const p of terrain.ponds) {
    const base = pos.length / 3;
    t1.set(0, 1, 0).cross(p.n);
    if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0).cross(p.n);
    t1.normalize();
    t2.crossVectors(p.n, t1);
    const outer = p.r + 0.14;
    pos.push(p.n.x * rad, p.n.y * rad, p.n.z * rad); edge.push(0); side.push(0); flow.push(0); pond.push(1); speed.push(0);
    for (let r = 1; r <= RINGS; r++) {
      for (let s = 0; s < SEG; s++) {
        const ang = (s / SEG) * Math.PI * 2;
        const wob = 0.84 + 0.36 * fbm(Math.cos(ang) * 1.6 + p.r * 7, Math.sin(ang) * 1.6, p.r * 3.1, 3);
        const d = (outer * wob * r) / RINGS / R;
        tmp.copy(p.n).addScaledVector(t1, Math.cos(ang) * d).addScaledVector(t2, Math.sin(ang) * d).normalize().multiplyScalar(rad);
        pos.push(tmp.x, tmp.y, tmp.z);
        edge.push(r / RINGS);
        side.push(0);
        flow.push(0);
        pond.push(1);
        speed.push(0);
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
  geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1));
  geo.setAttribute('aPond', new THREE.Float32BufferAttribute(pond, 1));
  geo.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speed, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDay: { value: 1 },
      uIce: { value: 0 },
      uLava: { value: 0 }, uOcean: { value: 0 },
      uLight: { value: new THREE.Vector3(0, 0, 1) },
      uDeep: { value: new THREE.Color('#123c4a') },
      uMid: { value: new THREE.Color('#1f6873') },
      uShallow: { value: new THREE.Color('#4f9488') },
      uBed: { value: new THREE.Color('#8b8a5e') },
      uSky: { value: new THREE.Color('#bfe3f5') },
      uIceCol: { value: new THREE.Color('#dcebf6') },
    },
    vertexShader: /* glsl */ `
      attribute float aEdge; attribute float aSide; attribute float aFlow; attribute float aPond; attribute float aSpeed;
      varying float vEdge; varying float vSide; varying float vFlow; varying float vPond; varying float vSpeed;
      varying vec3 vP; varying vec3 vN; varying vec3 vView;
      void main() {
        vEdge = aEdge; vSide = aSide; vFlow = aFlow; vPond = aPond; vSpeed = aSpeed; vP = position;
        vN = normalize(normalMatrix * normalize(position));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uDay; uniform float uIce; uniform vec3 uLight; uniform float uLava; uniform float uOcean;
      uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform vec3 uBed; uniform vec3 uSky; uniform vec3 uIceCol;
      varying float vEdge; varying float vSide; varying float vFlow; varying float vPond; varying float vSpeed;
      varying vec3 vP; varying vec3 vN; varying vec3 vView;
      float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      // Band-limited noise: an octave finer than a pixel fades to its mean instead of aliasing into grain.
      float n3a(vec3 x) { return mix(n3(x), 0.5, smoothstep(0.3, 0.8, length(fwidth(x)))); }
      void main() {
        float e = clamp(vEdge, 0.0, 1.0);
        float flowing = 1.0 - uIce;
        float t = uTime;
        float pondW = step(0.5, vPond);
        // Depth: deep channel / pond centre, shallow towards the banks.
        float depth = 1.0 - pow(e, mix(1.7, 1.3, pondW));

        // Surface height field. River: streaks stretched along the current, which runs fastest
        // mid-stream and in the narrows. Pond: slow wind ripples drifting across.
        float adv = t * 0.55 * vSpeed * flowing * (1.0 - 0.6 * e * e);
        vec3 qa = mix(vec3((vFlow - adv) * 1.6, vSide * 4.5, t * 0.25 * flowing),
                      vP * 3.2 + vec3(t * 0.12, 0.0, t * 0.08) * flowing, pondW);
        vec3 qb = mix(vec3((vFlow - adv * 1.3) * 4.2, vSide * 9.0, 3.0 + t * 0.5 * flowing),
                      vP * 8.5 + vec3(0.0, t * 0.2, -t * 0.15) * flowing, pondW);
        float H = n3a(qa) * 0.65 + n3a(qb) * 0.35;

        // Ripples tilt the normal (reflections and glints follow them); smooth, no screen-space grain.
        float amp = 0.32 * flowing * (0.55 + 0.45 * depth);
        vec3 N = normalize(normalize(vN) + vec3(n3a(qa + 11.0) - 0.5, n3a(qb + 5.0) - 0.5, 0.0) * amp);

        // Body colour: the bed shows through the shallows, then teal, then dark deep water.
        vec3 col = mix(uBed, uShallow, smoothstep(0.0, 0.35, depth));
        col = mix(col, uMid, smoothstep(0.3, 0.7, depth));
        col = mix(col, uDeep, smoothstep(0.65, 1.0, depth) * mix(0.75, 1.0, pondW));
        col *= 0.93 + 0.14 * H;
        col *= mix(0.28, 1.0, uDay);

        // Fresnel sky reflection (a faint sheen from above, a mirror at grazing angles).
        vec3 V = normalize(-vView);
        float fres = 0.04 + 0.96 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
        col = mix(col, uSky * mix(0.18, 1.0, uDay), clamp(0.08 + fres * 0.8, 0.0, 0.6));

        // Small sharp sun glints on the ripple crests (bright enough for a little bloom).
        float spec = pow(max(dot(reflect(-uLight, N), V), 0.0), 110.0);
        col += vec3(1.0, 0.96, 0.85) * spec * mix(0.2, 0.75, uDay) * flowing;

        // Foam: white water where the current is fast near the banks, a thin lapping line on pond shores.
        float rap = clamp((vSpeed - 0.95) * 2.0, 0.0, 1.0) * (1.0 - pondW);
        float foam = smoothstep(0.55, 0.9, e) * smoothstep(0.62, 0.85, n3a(qb * 1.4 + 2.0)) * (0.25 + 0.75 * rap);
        foam += pondW * smoothstep(0.84, 0.93, e) * (1.0 - smoothstep(0.9, 0.98, e)) * smoothstep(0.4, 0.7, n3a(qa * 2.0 + 7.0)) * 0.6;
        col = mix(col, vec3(0.92, 0.96, 0.97) * mix(0.3, 0.95, uDay), clamp(foam, 0.0, 1.0) * 0.55 * flowing);

        // Winter: frozen, matte with cracks.
        float crack = (1.0 - smoothstep(0.0, 0.03, abs(n3(vP * 5.0) - 0.5))) * (1.0 - smoothstep(0.3, 0.8, length(fwidth(vP * 5.0))));
        vec3 ice = uIceCol * (0.86 + 0.14 * n3a(vP * 9.0)) * (1.0 - 0.25 * crack) * mix(0.35, 1.0, uDay);
        col = mix(col, ice, uIce);

        // Open ocean (Europa): glowing plankton sparks in the dark under the ice-world sky.
        col += vec3(0.1, 0.75, 0.85) * uOcean * (1.0 - uDay * 0.7) * smoothstep(0.7, 0.95, n3a(qb * 1.7 + t * 0.1)) * 0.6;
        col += vec3(0.0, 0.25, 0.3) * uOcean * depth * 0.4;

        // Lava (Venus): dark cooling crust plates drift on a molten glowing flow; bright in the channel, by day and night.
        if (uLava > 0.5) {
          vec3 q = vec3((vFlow - t * 0.09 * vSpeed) * 2.2, vSide * 4.0, t * 0.03);
          float m = n3a(q * 1.4 + 3.0) * 0.6 + n3a(q * 3.6) * 0.4;
          float crust = smoothstep(0.48, 0.62, m + 0.25 * e);
          float heat = clamp(depth * 0.9 + 0.3 * n3a(q * 2.5 + 9.0), 0.0, 1.0);
          vec3 hot = mix(vec3(1.4, 0.22, 0.02), vec3(2.2, 1.3, 0.35), heat);
          vec3 rock = vec3(0.09, 0.06, 0.05) * (0.7 + 0.6 * n3a(q * 9.0)) + hot * 0.05;
          col = mix(hot, rock, crust);
          col += hot * 0.35 * (1.0 - crust) * (0.5 + 0.5 * sin(t * 1.3 + vFlow * 6.0));
        }

        // Clear shallows: the water thins out over the bed and fades into the bank.
        float alpha = mix(0.72, 0.96, smoothstep(0.0, 0.55, depth)) + fres * 0.3;
        alpha = clamp(alpha, 0.0, 1.0) * (1.0 - smoothstep(0.8, 1.0, e));
        alpha = mix(alpha, 1.0 - smoothstep(0.85, 1.0, e), uIce);
        alpha = mix(alpha, 1.0 - smoothstep(0.88, 1.0, e), uLava);
        gl_FragColor = vec4(clamp(col, 0.0, 3.0), clamp(alpha, 0.0, 1.0));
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

  const reeds = createReeds(R, terrain, pts);
  mesh.add(reeds.mesh);

  const lv = new THREE.Vector3();
  let kind = 'river';
  return {
    mesh,
    // env: { lightDir (world), day }; ice 0..1 set by the seasons module.
    update(time, env, camera) {
      mat.uniforms.uTime.value = time;
      reeds.time.value = time;
      if (env) {
        mat.uniforms.uDay.value = env.day;
        lv.copy(env.lightDir).transformDirection(camera.matrixWorldInverse);
        mat.uniforms.uLight.value.copy(lv);
      }
    },
    // kind: config river.water ('lava', 'ocean' never freeze; the ocean gets deep turquoise colours).
    setKind(k) {
      kind = k;
      mat.uniforms.uLava.value = k === 'lava' ? 1 : 0;
      mat.uniforms.uOcean.value = k === 'ocean' ? 1 : 0;
      if (k === 'ocean') {
        mat.uniforms.uDeep.value.set('#032c66');
        mat.uniforms.uMid.value.set('#0b86b0');
        mat.uniforms.uShallow.value.set('#36d8d2');
        mat.uniforms.uBed.value.set('#cdeee6');
        mat.uniforms.uSky.value.set('#9fe6ff');
      }
      reeds.mesh.visible = k === 'river' || k === 'ice';
      if (k === 'lava' || k === 'ocean') this.setIce(0);
    },
    setIce(v) {
      if (kind === 'lava' || kind === 'ocean') v = 0;
      mat.uniforms.uIce.value = v;
      reeds.setDry(v);
    },
  };
}

// Reed / cattail clumps on the pond shores and here and there along the river banks; they sway in the
// wind and turn to straw when the water freezes.
function createReeds(R, terrain, pts) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const spots = [];
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const tryAdd = (dir) => {
    const s = terrain.sample(dir);
    if (s.height > 0.06 || s.height < -0.06) return; // only on the low wet bank
    if (terrain.slotDist(dir) < 1.35) return;
    if (spots.some((o) => o.n.distanceTo(dir) * R < 0.14)) return;
    spots.push({ n: dir.clone(), h: s.height, s: 0.75 + rand() * 0.5, twist: rand() * 6.28 });
  };
  for (const p of terrain.ponds) {
    t1.set(0, 1, 0).cross(p.n);
    if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0).cross(p.n);
    t1.normalize();
    t2.crossVectors(p.n, t1);
    for (let k = 0; k < 44; k++) {
      const ang = rand() * Math.PI * 2;
      if (fbm(Math.cos(ang) * 2 + p.r * 5, Math.sin(ang) * 2, 1.7, 2) < 0.48) continue; // clustered, with open gaps
      const d = (p.r + 0.06 + rand() * 0.16) / R;
      n.copy(p.n).addScaledVector(t1, Math.cos(ang) * d).addScaledVector(t2, Math.sin(ang) * d).normalize();
      tryAdd(n);
    }
  }
  const sideV = new THREE.Vector3();
  const tan = new THREE.Vector3();
  for (let i = 4; i < pts.length - 4; i += 3) {
    if (rand() > 0.32) continue;
    tan.subVectors(pts[i + 1].n, pts[i - 1].n).normalize();
    sideV.crossVectors(pts[i].n, tan).normalize();
    const off = (RIVER.halfWidth * pts[i].w + 0.05 + rand() * 0.08) * (rand() < 0.5 ? -1 : 1);
    n.copy(pts[i].n).addScaledVector(sideV, off / R).normalize();
    tryAdd(n);
  }

  // One clump: thin leaning blades, two of them carrying brown cattail heads.
  const parts = [];
  const color = [];
  const push = (g, rgb) => {
    const ng = g.toNonIndexed();
    g.dispose();
    const c = ng.attributes.position.count;
    for (let i = 0; i < c; i++) {
      const y = ng.attributes.position.getY(i);
      const k = rgb.length === 3 ? 0.65 + 0.35 * Math.min(1, y / 0.3) : 1;
      color.push(rgb[0] * k, rgb[1] * k, rgb[2] * k);
    }
    parts.push(ng);
  };
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let b = 0; b < 7; b++) {
    const hgt = 0.2 + 0.14 * ((b * 37) % 7) / 7;
    const g = new THREE.ConeGeometry(0.011, hgt, 3).translate(0, hgt / 2, 0);
    e.set((((b * 53) % 11) / 11 - 0.5) * 0.5, b * 0.9, (((b * 29) % 13) / 13 - 0.5) * 0.5);
    g.applyQuaternion(q.setFromEuler(e)).translate(Math.cos(b * 2.4) * 0.025, 0, Math.sin(b * 2.4) * 0.025);
    push(g, [0.36, 0.55, 0.24]);
    if (b === 2 || b === 5) {
      const head = new THREE.CylinderGeometry(0.014, 0.014, 0.055, 6).translate(0, hgt * 0.88, 0);
      head.applyQuaternion(q).translate(Math.cos(b * 2.4) * 0.025, 0, Math.sin(b * 2.4) * 0.025);
      push(head, [0.42, 0.27, 0.15, 1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) { P.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();

  const time = { value: 0 };
  const tint = new THREE.Color('#ffffff');
  const mat = new THREE.MeshLambertMaterial({ color: tint, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uT = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = dot(instanceMatrix[3].xyz, vec3(1.3, 2.1, 0.7));
        float k = position.y * position.y * 1.6;
        transformed.x += sin(uT * 1.7 + ph) * k * 0.35;
        transformed.z += cos(uT * 1.3 + ph * 1.4) * k * 0.2; }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  mesh.count = spots.length;
  const m4 = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  const qq = new THREE.Quaternion();
  const tw = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  spots.forEach((s, i) => {
    qq.setFromUnitVectors(UP, s.n).multiply(tw.setFromAxisAngle(UP, s.twist));
    m4.compose(t1.copy(s.n).multiplyScalar(R + s.h - 0.015), qq, scl.setScalar(s.s));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const green = new THREE.Color('#ffffff');
  const straw = new THREE.Color('#d9b979');
  return {
    mesh,
    time,
    setDry(v) { mat.color.copy(green).lerp(straw, v); },
  };
}
