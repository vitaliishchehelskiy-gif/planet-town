// Soft bloom: the scene renders into an HDR target, only pixels brighter than `threshold`
// (lit windows, lamps, sun, comet, gold) are blurred over a small mip chain and added back on top.
import * as THREE from '../vendor/three.module.min.js';

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export function createBloom(renderer, { threshold = 1.05, knee = 0.45, strength = 0.9, levels = 4 } = {}) {
  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const mips = Array.from({ length: levels }, () => ({
    a: new THREE.WebGLRenderTarget(1, 1, opts),
    b: new THREE.WebGLRenderTarget(1, 1, opts),
  }));

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);

  // Bright pass with a 4-tap downsample and a soft knee.
  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: threshold }, knee: { value: knee } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D tex; uniform vec2 texel; uniform float threshold; uniform float knee; varying vec2 vUv;
      void main() {
        vec3 c = 0.25 * (texture2D(tex, vUv + texel * vec2(-0.5, -0.5)).rgb + texture2D(tex, vUv + texel * vec2(0.5, -0.5)).rgb
                       + texture2D(tex, vUv + texel * vec2(-0.5, 0.5)).rgb + texture2D(tex, vUv + texel * vec2(0.5, 0.5)).rgb);
        // A single NaN / overflowed pixel would smear into black blocks through the blur: clamp it away.
        c = max(min(c, vec3(48.0)), vec3(0.0));
        if (!(dot(c, vec3(1.0)) < 1e4)) c = vec3(0.0);
        float br = max(c.r, max(c.g, c.b));
        float soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
        soft = soft * soft / (4.0 * knee + 1e-4);
        gl_FragColor = vec4(c * max(soft, br - threshold) / max(br, 1e-4), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });

  const copyMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, texel: { value: new THREE.Vector2() } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D tex; uniform vec2 texel; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(0.25 * (texture2D(tex, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tex, vUv + texel * vec2(1.0, -1.0)).rgb
                                  + texture2D(tex, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tex, vUv + texel * vec2(1.0, 1.0)).rgb), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });

  // Separable 9-tap gaussian (5 bilinear fetches).
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tex, vUv).rgb * 0.2270270270;
        c += (texture2D(tex, vUv + dir * 1.3846153846).rgb + texture2D(tex, vUv - dir * 1.3846153846).rgb) * 0.3162162162;
        c += (texture2D(tex, vUv + dir * 3.2307692308).rgb + texture2D(tex, vUv - dir * 3.2307692308).rgb) * 0.0702702703;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });

  const compMat = new THREE.ShaderMaterial({
    uniforms: {
      base: { value: sceneRT.texture },
      m0: { value: mips[0].a.texture }, m1: { value: mips[1].a.texture },
      m2: { value: mips[2].a.texture }, m3: { value: mips[3].a.texture },
      strength: { value: strength },
    },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D base, m0, m1, m2, m3; uniform float strength; varying vec2 vUv;
      void main() {
        vec3 b = texture2D(m0, vUv).rgb * 0.9 + texture2D(m1, vUv).rgb * 1.0 + texture2D(m2, vUv).rgb * 1.1 + texture2D(m3, vUv).rgb * 1.2;
        vec3 c = max(min(texture2D(base, vUv).rgb, vec3(48.0)), vec3(0.0)) + max(min(b, vec3(48.0)), vec3(0.0)) * strength;
        // Soft shoulder instead of a hard clip, so glow cores stay smooth.
        c = mix(c, 1.0 - exp(-c), smoothstep(0.75, 1.6, max(c.r, max(c.g, c.b))));
        // Light grade: a touch more colour and a soft vignette.
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, 1.08), 0.0);
        c *= mix(0.84, 1.0, (1.0 - smoothstep(0.3, 0.85, length(vUv - 0.5))));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });

  const size = new THREE.Vector2();

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function setSize() {
    renderer.getDrawingBufferSize(size);
    sceneRT.setSize(size.x, size.y);
    let w = size.x;
    let h = size.y;
    for (const m of mips) {
      w = Math.max(1, Math.round(w / 2));
      h = Math.max(1, Math.round(h / 2));
      m.a.setSize(w, h);
      m.b.setSize(w, h);
    }
  }

  function render(scene, camera) {
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);

    brightMat.uniforms.tex.value = sceneRT.texture;
    brightMat.uniforms.texel.value.set(1 / sceneRT.width, 1 / sceneRT.height);
    pass(brightMat, mips[0].a);
    for (let i = 0; i < mips.length; i++) {
      const m = mips[i];
      if (i > 0) {
        const prev = mips[i - 1].a;
        copyMat.uniforms.tex.value = prev.texture;
        copyMat.uniforms.texel.value.set(0.5 / prev.width, 0.5 / prev.height);
        pass(copyMat, m.a);
      }
      blurMat.uniforms.tex.value = m.a.texture;
      blurMat.uniforms.dir.value.set(1 / m.a.width, 0);
      pass(blurMat, m.b);
      blurMat.uniforms.tex.value = m.b.texture;
      blurMat.uniforms.dir.value.set(0, 1 / m.a.height);
      pass(blurMat, m.a);
    }
    pass(compMat, null);
  }

  return {
    render,
    setSize,
    get strength() { return compMat.uniforms.strength.value; },
    set strength(v) { compMat.uniforms.strength.value = v; },
  };
}
