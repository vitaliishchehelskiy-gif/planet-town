// Procedural surface detail for Lambert materials (no image textures, no UVs needed):
// patterns are computed in the shader from the model-space position and normal.
//   building mode: per-vertex `surf` id picks brick, planks, roof tiles, metal, glass, stone, grass…
//   ground mode:   grass/soil grain and soft colour variation (planet, lots).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const SURF = { plain: 0, plaster: 1, brick: 2, plank: 3, tile: 4, metal: 5, glass: 6, grass: 7, stone: 8, cloth: 9, soil: 10 };

const NOISE = /* glsl */ `
float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float sFbm(vec3 p) { return 0.5 * sNoise(p) + 0.3 * sNoise(p * 2.03 + 7.1) + 0.2 * sNoise(p * 4.11 + 3.7); }
`;

const BUILDING = /* glsl */ `
varying vec3 vSPos; varying vec3 vSNor; varying float vSurf; varying vec3 vSLoc;
${NOISE}
// Returns a colour multiplier; em = multiplier for emissive (window bars stay dark).
vec3 surfShade(out float em) {
  vec3 p = vSPos; vec3 n = normalize(vSNor); vec3 a = abs(n);
  int s = int(vSurf + 0.5);
  bool top = a.y > a.x && a.y > a.z;
  vec2 uv = top ? p.xz : (a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y));
  float k = 0.93 + 0.1 * sNoise(p * 38.0);
  em = 1.0;
  if (s == 1) { // plaster: soft blotches
    k *= 0.9 + 0.12 * sFbm(p * 9.0);
  } else if (s == 2 && !top) { // brick
    vec2 b = uv / vec2(0.12, 0.062); b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b);
    float mortar = smoothstep(0.0, 0.06, f.x) * smoothstep(1.0, 0.94, f.x) * smoothstep(0.0, 0.1, f.y) * smoothstep(1.0, 0.9, f.y);
    float r = sHash(vec3(floor(b), 3.0));
    k *= mix(1.12, 0.82 + 0.22 * r, mortar);
  } else if (s == 3) { // wooden planks
    float x = (top ? p.x : uv.x) / 0.085; float f = fract(x);
    float seam = smoothstep(0.0, 0.07, f) * smoothstep(1.0, 0.93, f);
    float grain = sNoise(vec3(f * 3.0, (top ? p.z : uv.y) * 22.0, floor(x)));
    k *= mix(0.62, 1.0, seam) * (0.86 + 0.16 * sHash(vec3(floor(x), 1.0, 2.0))) * (0.9 + 0.14 * grain);
  } else if (s == 4) { // roof tiles / shingles in rows down the slope
    float y = p.y / 0.07; float row = floor(y); float fy = fract(y);
    float h = (p.x + p.z) / 0.1 + 0.5 * mod(row, 2.0); float fx = fract(h);
    k *= (0.7 + 0.3 * smoothstep(0.0, 0.55, fy)) * mix(0.78, 1.0, smoothstep(0.0, 0.08, fx) * smoothstep(1.0, 0.92, fx));
    k *= 0.88 + 0.18 * sHash(vec3(row, floor(h), 5.0));
  } else if (s == 5) { // corrugated metal + streaks
    float c = (top ? p.x + p.z : uv.x) * 70.0;
    k *= 0.86 + 0.14 * (0.5 + 0.5 * sin(c)) ;
    k *= 0.92 + 0.1 * sNoise(vec3(uv.x * 30.0, uv.y * 3.0, 1.0));
  } else if (s == 6) { // glass: frame around the edge and a cross, fitted to each window via part-local coords
    vec3 l = vSLoc; vec3 al = abs(l);
    vec2 w = (al.x >= al.y && al.x >= al.z) ? l.zy : ((al.z >= al.y) ? l.xy : l.xz);
    float frame = smoothstep(0.05, 0.09, 0.5 - max(abs(w.x), abs(w.y)));
    float cross = smoothstep(0.02, 0.045, min(abs(w.x), abs(w.y)));
    float glass = frame * cross;
    float sheen = 0.7 + 0.25 * smoothstep(-0.2, 0.5, w.y - w.x) + 0.25 * smoothstep(0.06, 0.0, abs(w.x + w.y - 0.15));
    k = mix(1.15, sheen, glass);
    em = mix(0.06, 1.0, glass) * (0.85 + 0.15 * smoothstep(-0.5, 0.3, -w.y));
  } else if (s == 7) { // grass
    k *= 0.8 + 0.3 * sNoise(p * 55.0) * (0.6 + 0.4 * sNoise(p * 7.0));
  } else if (s == 8) { // stone blocks
    vec2 b = uv / vec2(0.16, 0.1); b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b);
    float m = smoothstep(0.0, 0.05, f.x) * smoothstep(1.0, 0.95, f.x) * smoothstep(0.0, 0.08, f.y) * smoothstep(1.0, 0.92, f.y);
    k *= mix(0.7, 0.85 + 0.25 * sHash(vec3(floor(b), 9.0)), m) * (0.9 + 0.15 * sNoise(p * 25.0));
  } else if (s == 9) { // cloth: fine weave
    k *= 0.94 + 0.06 * sin(uv.x * 260.0) * sin(uv.y * 260.0);
  } else if (s == 10) { // soil / furrows
    k *= 0.8 + 0.25 * (0.5 + 0.5 * sin(p.x * 70.0)) * (0.8 + 0.3 * sNoise(p * 30.0));
  }
  // Weathering streaks and contact darkening near the ground.
  k *= 0.95 + 0.07 * sNoise(vec3(p.x * 18.0, p.y * 2.5, p.z * 18.0));
  if (s != 6) k *= mix(0.6, 1.0, smoothstep(0.0, 0.32, p.y));
#ifdef SURF_SNOW
  // On the roof material the emissive is the snow layer: only on upward-facing surfaces, with a ragged edge.
  em *= smoothstep(0.3, 0.75, n.y + 0.25 * (sNoise(p * 16.0) - 0.5));
#endif
  return vec3(k);
}
`;

const GROUND = /* glsl */ `
varying vec3 vSPos; varying vec3 vSNor; varying float vSurf;
uniform float uGroundScale;
${NOISE}
vec3 surfShade(out float em) {
  em = 1.0;
  vec3 p = vSPos * uGroundScale;
  float big = sFbm(p * 0.9);
  float fine = sNoise(p * 26.0) * 0.6 + sNoise(p * 61.0) * 0.4;
  float k = (0.84 + 0.26 * big) * (0.86 + 0.22 * fine);
  vec3 tint = mix(vec3(0.94, 1.0, 0.9), vec3(1.06, 1.0, 0.92), sNoise(p * 2.3));
  return tint * k;
}
`;

// mode: 'building' (uses the `surf`/`loc` attributes) or 'ground'.
// opts.snow: the material's emissive is a snow layer, kept to upward-facing surfaces.
export function patchSurface(material, mode = 'building', groundScale = 1, opts = {}) {
  const building = mode === 'building';
  if (opts.snow) material.defines = { ...material.defines, SURF_SNOW: '' };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGroundScale = { value: groundScale };
    const attrs = building ? 'attribute float surf; attribute vec3 loc;\n' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${attrs}varying vec3 vSPos; varying vec3 vSNor; varying float vSurf; varying vec3 vSLoc;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSPos = position; vSNor = normal; vSurf = ${building ? 'surf' : '0.0'}; vSLoc = ${building ? 'loc' : 'vec3(0.0)'};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${building ? BUILDING : GROUND}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat sEm; diffuseColor.rgb *= surfShade(sEm);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= sEm;');
  };
  material.customProgramCacheKey = () => 'surf-' + mode + (opts.snow ? '-snow' : '');
  return material;
}
