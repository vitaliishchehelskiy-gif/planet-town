// Procedural surface detail for Lambert materials (no image textures, no UVs needed):
// patterns are computed in the shader from the model-space position and normal.
//   building mode: per-vertex `surf` id picks brick, planks, roof tiles, metal, glass, stone, grass…
//   ground mode:   grass/soil grain and soft colour variation (planet, lots).
import * as THREE from '../vendor/three.module.min.js';

export const SURF = { plain: 0, plaster: 1, brick: 2, plank: 3, tile: 4, metal: 5, glass: 6, grass: 7, stone: 8, cloth: 9, soil: 10, leaf: 11 };

export const NOISE = /* glsl */ `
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
// Band-limited noise: fades to its mean once finer than a pixel (no shimmering grain), and a 0..1 fade
// for sharp features (cracks, seams) of a given frequency.
float aaNoise(vec3 q) { return mix(sNoise(q), 0.5, smoothstep(0.35, 0.9, length(fwidth(q)))); }
float aaFade(vec3 q) { return 1.0 - smoothstep(0.3, 0.8, length(fwidth(q))); }
float sBH = 0.0; // relief height of the surface pattern (mortar, seams, tiles), used by the bump below
float sSpec = 0.03; float sShine = 10.0; // specular strength and tightness of the surface (lighting pass below)
// Returns a colour multiplier; em = multiplier for emissive (window bars stay dark).
vec3 surfShade(out float em) {
  vec3 p = vSPos; vec3 n = normalize(vSNor); vec3 a = abs(n);
  int s = int(vSurf + 0.5);
  bool top = a.y > a.x && a.y > a.z;
  vec2 uv = top ? p.xz : (a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y));
  float grit = aaNoise(p * 38.0);
  float k = 0.94 + 0.1 * grit;
  vec3 tint = vec3(1.0);
  sBH = 0.25 * grit;
  em = 1.0;
  if (s == 1) { // plaster: soft blotches, fine sand grit, hairline cracks, damp and dirty near the ground
    float blot = sFbm(p * 9.0);
    float sand = aaNoise(p * 95.0);
    float crack = (1.0 - smoothstep(0.0, 0.025, abs(sNoise(p * 6.0) - 0.5))) * smoothstep(0.6, 0.75, sNoise(p * 2.1 + 9.0)) * aaFade(p * 6.0);
    k *= (0.9 + 0.13 * blot) * (0.94 + 0.09 * sand) * (1.0 - 0.3 * crack);
    tint = mix(vec3(1.0), vec3(0.92, 0.89, 0.83), (1.0 - smoothstep(0.02, 0.32, p.y)) * 0.7);
    sBH = 0.5 * sand + 0.4 * blot - 0.8 * crack;
  } else if (s == 2 && !top) { // brick: every brick its own hue, recessed light mortar, chipped edges
    vec2 b = uv / vec2(0.12, 0.062); b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b); vec2 id = floor(b);
    float edge = min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y));
    float chip = (sNoise(vec3(uv * 90.0, 1.0)) - 0.5) * 0.05;
    float mortar = smoothstep(0.03, 0.08, edge + chip) * aaFade(vec3(b * 2.0, 0.0)) + (1.0 - aaFade(vec3(b * 2.0, 0.0)));
    float r = sHash(vec3(id, 3.0)), r2 = sHash(vec3(id, 7.0));
    vec3 brick = mix(vec3(1.06, 1.0, 0.98), vec3(0.78, 0.7, 0.68), r) * (0.92 + 0.18 * r2 * r2);
    brick *= 0.88 + 0.16 * aaNoise(vec3(uv * 70.0, r * 9.0));
    tint = mix(vec3(1.3, 1.26, 1.18), brick, mortar);
    sBH = mortar * (0.75 + 0.25 * aaNoise(vec3(uv * 50.0, 2.0)));
  } else if (s == 3) { // wooden planks: seams, board-to-board shade, flowing grain lines, the odd knot
    float x = (top ? p.x : uv.x) / 0.085; float f = fract(x); float id = floor(x);
    float along = top ? p.z : uv.y;
    float seam = smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.94, 1.0, f));
    seam = mix(1.0, seam, aaFade(vec3(x * 2.0, 0.0, 0.0)));
    float warp = sNoise(vec3(f * 2.0, along * 3.0, id)) * 7.0;
    float lines = 0.5 + 0.5 * sin((f * 11.0 + warp) * 3.1416);
    lines = mix(0.5, lines, aaFade(vec3(f * 11.0, along * 3.0, 0.0) / 0.085));
    vec2 kp = vec2(f - 0.5, fract(along * 1.7 + sHash(vec3(id, 4.0, 4.0))) - 0.5) * vec2(1.0, 2.5);
    float knot = (1.0 - smoothstep(0.0, 0.12, length(kp))) * step(0.6, sHash(vec3(id, 5.0, 5.0)));
    k *= mix(0.5, 1.0, seam) * (0.84 + 0.18 * sHash(vec3(id, 1.0, 2.0))) * (0.84 + 0.2 * lines) * (1.0 - 0.45 * knot);
    tint = mix(vec3(1.0), vec3(1.06, 0.97, 0.88), sHash(vec3(id, 6.0, 1.0)));
    sBH = seam * 0.8 + 0.25 * lines - 0.3 * knot;
  } else if (s == 4) { // roof tiles: barrel-shaped rows that overlap, per-tile colour, moss patches
    float y = p.y / 0.07; float row = floor(y); float fy = fract(y);
    float h = (p.x + p.z) / 0.1 + 0.5 * mod(row, 2.0); float fx = fract(h);
    float barrel = sqrt(max(sin(fx * 3.1416), 0.0));
    float lap = smoothstep(0.0, 0.6, fy);
    float fade = aaFade(vec3(h, y, 0.0));
    k *= mix(0.86, (0.62 + 0.38 * lap) * (0.8 + 0.22 * barrel), fade);
    float tv = sHash(vec3(row, floor(h), 5.0));
    k *= 0.86 + 0.2 * tv;
    float moss = smoothstep(0.6, 0.78, sFbm(p * 5.0)) * (0.6 + 0.4 * aaNoise(p * 40.0));
    tint = mix(vec3(1.0), vec3(0.72, 0.9, 0.52), moss * 0.55);
    sBH = (lap * 0.7 + barrel * 0.5) * fade;
    sSpec = 0.12 * (1.0 - moss); sShine = 18.0;
  } else if (s == 5) { // corrugated metal: ribs, rust runs down from the top, scratches
    float c = (top ? p.x + p.z : uv.x) * 70.0;
    float rib = 0.5 + 0.5 * sin(c);
    rib = mix(0.5, rib, aaFade(vec3(c / 6.28, 0.0, 0.0)));
    k *= 0.84 + 0.18 * rib;
    float rust = smoothstep(0.58, 0.82, sNoise(vec3(uv.x * 16.0, uv.y * 1.4, 2.0))) * (0.5 + 0.5 * aaNoise(p * 45.0));
    sSpec = 0.45 * (1.0 - 0.8 * rust); sShine = 38.0;
    tint = mix(vec3(1.0), vec3(1.05, 0.72, 0.5), rust * 0.6);
    k *= 0.94 + 0.08 * aaNoise(vec3(uv.x * 30.0, uv.y * 3.0, 1.0));
    sBH = rib * 0.8 + 0.2 * rust;
  } else if (s == 6) { // glass: frame around the edge and a cross, fitted to each window via part-local coords
    vec3 l = vSLoc; vec3 al = abs(l);
    vec2 w = (al.x >= al.y && al.x >= al.z) ? l.zy : ((al.z >= al.y) ? l.xy : l.xz);
    float frame = smoothstep(0.05, 0.09, 0.5 - max(abs(w.x), abs(w.y)));
    float cross = smoothstep(0.02, 0.045, min(abs(w.x), abs(w.y)));
    float glass = frame * cross;
    float sheen = 0.7 + 0.25 * smoothstep(-0.2, 0.5, w.y - w.x) + 0.25 * (1.0 - smoothstep(0.0, 0.06, abs(w.x + w.y - 0.15)));
    k = mix(1.15, sheen, glass);
    em = mix(0.06, 1.0, glass) * (0.85 + 0.15 * smoothstep(-0.5, 0.3, -w.y));
    sBH = (1.0 - glass) * 0.6;
    sSpec = mix(0.2, 0.9, glass); sShine = 90.0;
    // Rooms behind the windows: some dark, some with warm or cool curtains (per window cell).
    float room = sHash(floor(vSPos * 3.3 + 0.5) + 17.0);
    em *= mix(1.0, mix(0.25, 1.0, step(0.28, room)), glass);
    tint = mix(vec3(1.0), room > 0.8 ? vec3(1.1, 0.86, 0.95) : room > 0.6 ? vec3(0.9, 1.0, 1.12) : vec3(1.0), glass * 0.6);
  } else if (s == 7) { // grass: blades and clumps
    float bl = aaNoise(p * 55.0);
    k *= (0.8 + 0.3 * bl) * (0.86 + 0.2 * sNoise(p * 7.0));
    tint = mix(vec3(0.95, 1.0, 0.9), vec3(1.08, 1.04, 0.86), sNoise(p * 11.0));
    sBH = bl;
  } else if (s == 8) { // stone blocks: uneven courses, every block its own tone, recessed joints, pitted face
    float rowH = 0.1; float row = floor(uv.y / rowH);
    float bw = 0.13 + 0.07 * sHash(vec3(row, 9.0, 1.0));
    vec2 b = vec2(uv.x / bw + sHash(vec3(row, 2.0, 2.0)), uv.y / rowH);
    vec2 f = fract(b); vec2 id = floor(b);
    float m = smoothstep(0.0, 0.06, f.x) * (1.0 - smoothstep(0.94, 1.0, f.x)) * smoothstep(0.0, 0.1, f.y) * (1.0 - smoothstep(0.9, 1.0, f.y));
    m = mix(1.0, m, aaFade(vec3(b * 2.0, 0.0)));
    float tone = sHash(vec3(id, 9.0));
    float pit = aaNoise(p * 60.0);
    k *= mix(0.62, (0.82 + 0.26 * tone) * (0.86 + 0.22 * pit) * (0.92 + 0.12 * sFbm(p * 14.0)), m);
    tint = mix(vec3(1.0), vec3(1.04, 1.0, 0.92), sHash(vec3(id, 3.0)));
    sBH = m * (0.7 + 0.3 * pit);
  } else if (s == 9) { // cloth: fine weave and soft folds
    float wv = sin(uv.x * 260.0) * sin(uv.y * 260.0);
    k *= 0.95 + 0.06 * wv * aaFade(vec3(uv * 41.0, 0.0));
    k *= 0.9 + 0.12 * sNoise(vec3(uv * 9.0, 4.0));
    sBH = 0.3 * sNoise(vec3(uv * 9.0, 4.0));
    sSpec = 0.01;
  } else if (s == 10) { // soil / furrows: ridges, clods
    float fur = 0.5 + 0.5 * sin(p.x * 70.0);
    fur = mix(0.5, fur, aaFade(vec3(p.x * 11.0, 0.0, 0.0)));
    float clod = aaNoise(p * 30.0);
    k *= (0.78 + 0.28 * fur) * (0.8 + 0.3 * clod);
    sBH = fur * 0.8 + 0.4 * clod;
  } else if (s == 11) { // foliage: leaf clusters with dark gaps, cool shaded and warm sunlit leaves
    float m = aaNoise(p * 22.0) * 0.6 + aaNoise(p * 48.0 + 5.0) * 0.4;
    float clump = sFbm(p * 5.0);
    float leaves = smoothstep(0.3, 0.8, m);
    float gap = (1.0 - smoothstep(0.14, 0.3, m));
    k *= mix(0.66, 1.1, leaves) * (0.84 + 0.24 * clump) * (1.0 - 0.35 * gap);
    tint = mix(vec3(0.86, 0.94, 1.06), vec3(1.07, 1.05, 0.86), leaves);
    sBH = (leaves * 0.7 + clump * 0.5 - gap * 0.6) * 2.5;
    sSpec = 0.06 * leaves; sShine = 14.0;
  }
  // Weathering: large grime patches, rain streaks running down, contact darkening near the ground.
  float grime = sFbm(p * 3.0 + 11.0);
  k *= 0.9 + 0.12 * grime;
  if (!top) k *= 0.94 + 0.08 * sNoise(vec3(p.x * 18.0, p.y * 2.0, p.z * 18.0));
  if (s != 6) k *= mix(0.6, 1.0, smoothstep(0.0, 0.32, p.y));
#ifdef SURF_SNOW
  // On the roof material the emissive is the snow layer: only on upward-facing surfaces, with a ragged edge.
  em *= smoothstep(0.3, 0.75, n.y + 0.25 * (sNoise(p * 16.0) - 0.5));
#endif
  return tint * k;
}
`;

// Ground: grass grain, clover/dirt patches; on the planet (GROUND_TERRAIN) also layered rock on steep
// slopes, snow caps on peaks and darker valleys. The bump below gives everything relief under the light.
const GROUND = /* glsl */ `
varying vec3 vSPos; varying vec3 vSNor; varying float vSurf;
uniform float uGroundScale; uniform float uR;
#ifdef GROUND_TERRAIN
uniform vec3 uRockA; uniform vec3 uRockB; uniform vec3 uCap; uniform float uGrain; // per planet (world.js LAND)
uniform float uTime;
#endif
#if defined(GROUND_TERRAIN) || defined(GROUND_LOT)
uniform float uStyle; // 0 earth, 1 mars, 2 jupiter, 3 pluto, 4 venus, 5 saturn, 6 europa
#endif
${NOISE}
float sRock = 0.0;
float sWet = 0.0;
float sStyleH = 0.0; // extra bump height from the planet's own surface pattern
float sSpec = 0.0; float sShine = 30.0; // shine of the ground: wet river beds, ice
vec3 sGlow = vec3(0.0); // self-lit ground (lava cracks on Venus), added after lighting
// Noise octave that fades to grey once it gets finer than a pixel: no shimmering grain in the distance.
float aaS(vec3 q) { return mix(sNoise(q), 0.5, smoothstep(0.35, 0.9, length(fwidth(q)))); }
// Cellular noise: x = distance to the nearest feature point, y = to the second nearest (cell borders: y - x → 0).
vec2 sCell(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = vec3(sHash(i + g), sHash(i + g + 31.7), sHash(i + g + 71.3));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return vec2(d1, d2);
}
// Cellular noise with the nearest cell's random id in z.
vec3 sCellId(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = vec3(sHash(i + g), sHash(i + g + 31.7), sHash(i + g + 71.3));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = sHash(i + g + 5.3); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
#ifdef GROUND_TERRAIN
// Venus: black basalt plates split by glowing lava seams, yellow sulphur vents.
// Saturn: a pastel crystal mosaic (lavender, pink, mint, peach facets) under soft latitude bands, glittering.
// Europa: cream-white ice criss-crossed by long rust-brown double-ridged cracks (lineae), chaos patches.
vec3 otherWorlds(vec3 base, vec3 p, float fine) {
  if (uStyle < 4.5) {
    vec2 cl = sCell(p * 1.5);
    float seam = 1.0 - smoothstep(0.0, 0.07, cl.y - cl.x);
    vec2 cf = sCell(p * 4.5 + 7.0);
    float crack = (1.0 - smoothstep(0.0, 0.04, cf.y - cf.x)) * smoothstep(0.45, 0.65, sNoise(p * 1.7));
    float hot = smoothstep(0.38, 0.62, sNoise(p * 0.7 + 2.0));
    vec3 c = base * (0.6 + 0.6 * sFbm(p * 2.2)) * (0.85 + 0.3 * fine);
    float sul = smoothstep(0.78, 0.88, sFbm(p * 1.9 + 13.0));
    c = mix(c, vec3(0.86, 0.74, 0.22) * (0.8 + 0.3 * fine), sul * 0.75);
    c = mix(c, c * 0.35, seam);
    float pulse = 0.75 + 0.25 * sin(uTime * 1.7 + dot(p, vec3(2.3, 1.7, 3.1)));
    sGlow = vec3(1.0, 0.32, 0.04) * (seam * hot * 0.8 + crack * 0.5) * pulse;
    sStyleH = -0.014 * seam - 0.006 * crack;
    return c;
  }
  if (uStyle < 5.5) {
    vec3 cc = sCellId(p * 2.2);
    float edge = 1.0 - smoothstep(0.0, 0.06, cc.y - cc.x);
    vec3 hue = cc.z < 0.25 ? vec3(0.78, 0.68, 1.0) : cc.z < 0.5 ? vec3(1.0, 0.72, 0.86) : cc.z < 0.75 ? vec3(0.66, 0.96, 0.86) : vec3(1.0, 0.86, 0.68);
    float lat = normalize(vSPos).y;
    float band = 0.5 + 0.5 * sin(lat * 16.0 + sNoise(p * 1.2) * 2.5);
    vec3 c = mix(base, base * hue * 1.15, 0.65) * (0.9 + 0.12 * band) * (0.92 + 0.12 * fine);
    c *= 1.0 - 0.3 * edge;
    c += edge * vec3(0.25, 0.2, 0.32);
    float glit = smoothstep(0.9, 0.97, aaS(p * 70.0));
    c += glit * vec3(0.45, 0.4, 0.55);
    sStyleH = 0.012 * (1.0 - edge) * cc.x - 0.006 * edge;
    return c;
  }
  float lines = 0.0, core = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 dir = normalize(vec3(sin(float(i) * 2.1 + 0.4), cos(float(i) * 1.3 + 1.1), sin(float(i) * 3.7 + 2.0)));
    float d = abs(sin(dot(p, dir) * (2.2 + float(i) * 0.9) + sNoise(p * 0.9 + float(i) * 5.0) * 3.0));
    float on = smoothstep(0.3, 0.55, sNoise(p * 0.6 + float(i) * 9.0));
    lines = max(lines, (1.0 - smoothstep(0.05, 0.16, d)) * on);
    core = max(core, (1.0 - smoothstep(0.0, 0.035, d)) * on);
  }
  float chaos = smoothstep(0.62, 0.78, sFbm(p * 1.1 + 21.0));
  vec3 c = base * (0.95 + 0.08 * sFbm(p * 3.0)) * (0.95 + 0.07 * fine);
  c = mix(c, vec3(0.78, 0.86, 0.95), smoothstep(0.4, 0.7, sFbm(p * 0.8 + 4.0)) * 0.35);
  c = mix(c, vec3(0.66, 0.4, 0.26), lines * 0.75);
  c = mix(c, vec3(0.92, 0.88, 0.84), core * 0.8);
  c = mix(c, vec3(0.6, 0.42, 0.32) * (0.8 + 0.4 * fine), chaos * 0.6);
  c += smoothstep(0.93, 0.98, aaS(p * 80.0)) * vec3(0.25, 0.32, 0.38) * (1.0 - lines);
  sStyleH = 0.01 * core - 0.006 * lines + 0.004 * chaos * fine;
  return c;
}
// The other worlds: dune ripples and basalt pebbles (Mars), drifting cloud swirls (Jupiter),
// polygonal nitrogen-ice plates with dark troughs and frost glints (Pluto).
vec3 alienGround(vec3 base, vec3 p, float fine) {
  if (uStyle < 1.5) {
    float field = smoothstep(0.4, 0.62, sFbm(p * 1.2 + 9.0));
    float rip = sin(dot(p, vec3(0.83, 0.31, 0.47)) * 36.0 + sFbm(p * 2.2) * 10.0);
    float pebble = smoothstep(0.74, 0.8, aaS(p * 30.0)) * (1.0 - field);
    float dust = sFbm(p * 0.8 + 3.0);
    vec3 c = base * (0.78 + 0.38 * dust) * (0.88 + 0.2 * fine);
    c *= 1.0 + 0.09 * rip * field;
    c = mix(c, base * vec3(0.5, 0.42, 0.4), pebble * 0.7);
    c = mix(c, base * vec3(1.18, 1.06, 0.95), smoothstep(0.62, 0.78, dust) * 0.35);
    sStyleH = 0.006 * rip * field + 0.01 * pebble;
    return c;
  }
  if (uStyle < 2.5) {
    vec3 q = p * 1.4 + vec3(uTime * 0.015, 0.0, uTime * 0.006);
    vec3 warp = vec3(sFbm(q + vec3(0.0, uTime * 0.01, 0.0)), sFbm(q + 4.3), sFbm(q - 2.1));
    float w = sFbm(q + 2.2 * warp);
    float wisp = smoothstep(0.58, 0.8, sFbm(q * 2.6 + 3.0 * warp));
    vec3 c = base * (0.82 + 0.36 * w);
    c = mix(c, vec3(1.0, 0.96, 0.9) * max(max(base.r, base.g), 0.4) * 1.1, wisp * 0.35);
    c = mix(c, base * vec3(0.7, 0.55, 0.45), (1.0 - smoothstep(0.2, 0.35, w)) * 0.4);
    sStyleH = 0.02 * w;
    return c;
  }
  if (uStyle > 3.5) return otherWorlds(base, p, fine);
  vec2 cl = sCell(p * 1.35);
  float trough = 1.0 - smoothstep(0.02, 0.12, cl.y - cl.x);
  vec2 cf = sCell(p * 5.0 + 11.0);
  float crack = (1.0 - smoothstep(0.0, 0.035, cf.y - cf.x)) * smoothstep(0.4, 0.6, sNoise(p * 2.0));
  float plate = sHash(floor(p * 1.35 + 0.5));
  vec3 c = base * (0.93 + 0.1 * plate) * (0.94 + 0.1 * fine);
  c = mix(c, c * vec3(0.6, 0.65, 0.82), trough * 0.75);
  c = mix(c, c * vec3(0.72, 0.78, 0.92), crack * 0.6);
  float glint = smoothstep(0.9, 0.96, aaS(p * 85.0)) * (1.0 - trough);
  c += glint * vec3(0.32, 0.38, 0.45);
  sStyleH = -0.02 * trough - 0.006 * crack;
  return c;
}
#endif
#ifdef GROUND_LOT
// Building pads: dirt (Earth), dusty concrete plates (Mars), a riveted metal deck (Jupiter), ice slabs (Pluto).
vec3 lotShade(vec3 base, vec3 col) {
  float top = smoothstep(0.08, 0.115, vSPos.y);
  vec2 xz = vSPos.xz;
  vec3 c = col;
  if (uStyle < 0.5) return col;
  if (uStyle < 1.5) {
    vec2 g = xz * 2.4;
    vec2 d = abs(fract(g + 0.5) - 0.5);
    float seam = 1.0 - smoothstep(0.02, 0.05, min(d.x, d.y));
    float tone = sHash(vec3(floor(g + 0.5), 3.0));
    c = vec3(0.66, 0.6, 0.55) * (0.88 + 0.16 * tone) * (0.9 + 0.15 * sNoise(vec3(xz * 9.0, 1.0)));
    c = mix(c, base * 1.05, smoothstep(0.45, 0.75, sFbm(vec3(xz * 2.0, 5.0))) * 0.55); // drifted dust
    c *= 1.0 - 0.45 * seam;
    sStyleH = -0.004 * seam;
  } else if (uStyle < 2.5) {
    float r = length(xz);
    float ring = 1.0 - smoothstep(0.015, 0.04, abs(fract(r * 4.0) - 0.5) - 0.44);
    float ang = atan(xz.y, xz.x) / 6.2832 * 16.0;
    float rib = 1.0 - smoothstep(0.02, 0.05, abs(fract(ang) - 0.5) * r * 0.4);
    float rivet = 1.0 - smoothstep(0.018, 0.03, length(vec2((fract(ang) - 0.5) * r * 0.39, fract(r * 4.0) - 0.5) * vec2(1.0, 0.25)));
    float grate = 0.5 + 0.5 * sin((xz.x + xz.y) * 90.0);
    c = vec3(0.6, 0.63, 0.68) * (0.92 + 0.1 * grate) * (0.92 + 0.1 * sNoise(vec3(xz * 6.0, 2.0)));
    c *= 1.0 - 0.35 * max(ring, rib);
    c += rivet * vec3(0.25);
    c = mix(c, base, 0.25);
    sStyleH = -0.004 * max(ring, rib) + 0.004 * rivet;
  } else if (uStyle > 3.5 && uStyle < 4.5) { // Venus: basalt flags with hot seams
    vec2 cl = sCell(vec3(xz * 3.0, 0.5));
    float seam = 1.0 - smoothstep(0.02, 0.07, cl.y - cl.x);
    c = vec3(0.2, 0.16, 0.15) * (0.85 + 0.25 * sNoise(vec3(xz * 10.0, 1.0)));
    c *= 1.0 - 0.5 * seam;
    sGlow = vec3(1.0, 0.35, 0.05) * seam * 0.55 * top;
    sStyleH = -0.005 * seam;
  } else if (uStyle > 4.5 && uStyle < 5.5) { // Saturn: pastel crystal tiles
    vec3 cc = sCellId(vec3(xz * 3.4, 0.5));
    float seam = 1.0 - smoothstep(0.02, 0.07, cc.y - cc.x);
    vec3 hue = cc.z < 0.33 ? vec3(0.86, 0.8, 1.0) : cc.z < 0.66 ? vec3(1.0, 0.86, 0.94) : vec3(0.84, 1.0, 0.94);
    c = hue * (0.9 + 0.12 * sNoise(vec3(xz * 8.0, 2.0)));
    c = mix(c, vec3(0.6, 0.5, 0.8), seam * 0.6);
    c += smoothstep(0.9, 0.97, aaS(vec3(xz * 60.0, 3.0))) * vec3(0.35);
    sStyleH = -0.005 * seam;
  } else {
    vec2 cl = sCell(vec3(xz * 3.2, 0.5));
    float seam = 1.0 - smoothstep(0.02, 0.08, cl.y - cl.x);
    c = vec3(0.82, 0.9, 1.0) * (0.9 + 0.12 * sHash(vec3(floor(xz * 3.2), 1.0))) * (0.94 + 0.08 * sNoise(vec3(xz * 12.0, 0.0)));
    c = mix(c, vec3(0.45, 0.58, 0.78), seam * 0.6);
    c += smoothstep(0.92, 0.97, aaS(vec3(xz * 60.0, 3.0))) * vec3(0.3, 0.35, 0.4);
    c = mix(c, base, 0.2);
    sStyleH = -0.005 * seam;
  }
  sStyleH *= top;
  return mix(col, c, top);
}
#endif
vec3 groundShade(vec3 base, out float em) {
  em = 1.0;
  vec3 p = vSPos * uGroundScale;
  float grain = 1.0;
#ifdef GROUND_TERRAIN
  sWet = (1.0 - smoothstep(-0.04, -0.012, length(vSPos) - uR)) * uGrain; // river / pond bed: smooth silt, no grass grain
  grain = uGrain;
#endif
  float big = sFbm(p * 0.9);
  float fine = mix(0.5, mix(aaS(p * 26.0) * 0.6 + aaS(p * 61.0) * 0.4, 0.5, sWet), grain);
  float blades = mix(0.5, mix(aaS(p * 140.0), 0.5, sWet), grain);
  float k = (0.84 + 0.26 * big) * (0.86 + 0.22 * fine) * (0.9 + 0.14 * blades);
  vec3 tint = mix(vec3(0.94, 1.0, 0.9), vec3(1.06, 1.0, 0.92), sNoise(p * 2.3));
  float clover = smoothstep(0.62, 0.7, sFbm(p * 3.1 + 4.0));
  vec3 col = base * tint * k * mix(1.0, 0.86, clover);
  float dirt = smoothstep(0.66, 0.74, sFbm(p * 1.7 - 2.0)) * (0.6 + 0.4 * fine);
  col = mix(col, base * vec3(1.05, 0.9, 0.72) * 0.9, dirt * 0.35);
#ifdef GROUND_LOT
  col = lotShade(base, col);
#endif
#ifdef GROUND_TERRAIN
  if (uStyle > 0.5) col = alienGround(base, p, fine);
  vec3 radial = normalize(vSPos);
  float h = length(vSPos) - uR;
  float slope = 1.0 - dot(normalize(vSNor), radial);
  float jag = sNoise(p * 7.0) - 0.5;
  sRock = smoothstep(0.08, 0.2, slope + 0.06 * jag) * smoothstep(0.12, 0.25, h) + smoothstep(0.5, 0.75, h + 0.15 * jag);
  sRock = clamp(sRock, 0.0, 1.0);
  float strata = 0.9 + 0.1 * sin(h * 30.0 + sNoise(p * 3.0) * 6.0);
  float cracks = (1.0 - smoothstep(0.0, 0.06, abs(sNoise(p * 9.0) - 0.5)));
  vec3 rock = mix(uRockA, uRockB, sFbm(p * 2.6)) * strata * (1.0 - 0.35 * cracks) * (0.85 + 0.22 * fine);
  rock = mix(rock, base * 0.75, 0.25 * (1.0 - smoothstep(0.1, 0.25, slope))); // moss on the gentler rock
  rock = mix(rock, rock * base / max(max(base.r, base.g), 0.001), 0.12);
  col = mix(col, rock, sRock * uGrain);
  float cap = smoothstep(0.7, 0.86, h + 0.12 * jag) * (1.0 - 0.6 * smoothstep(0.12, 0.3, slope));
  col = mix(col, uCap * (0.94 + 0.08 * fine), cap);
  if (uStyle > 3.5 && uStyle < 4.5) sGlow += uCap * cap * 0.8; // Venus: molten volcano tops
  col *= 0.86 + 0.14 * smoothstep(-0.08, 0.2, h);
#endif
  return col;
}
// Procedural bump height (fine grain everywhere, chunky on rock).
float groundBump() {
  vec3 p = vSPos * uGroundScale;
  float g = aaS(p * 16.0) * 0.6 + aaS(p * 43.0) * 0.4;
  float r = sFbm(p * 4.0) + 0.6 * sFbm(p * 12.0) + 0.25 * sin(length(vSPos) * 30.0 + sNoise(p * 3.0) * 6.0);
  float k = 1.0;
#ifdef GROUND_TERRAIN
  k = uGrain;
#endif
  // Shine: wet silt in river beds, polished ice on the frozen worlds.
  sSpec = 0.5 * sWet;
#if defined(GROUND_TERRAIN) || defined(GROUND_LOT)
  if (uStyle > 2.5) { sSpec = max(sSpec, 0.22); sShine = 40.0; }
#endif
  return (0.012 * g + 0.05 * sRock * r) * (1.0 - sWet) * k + sStyleH;
}
`;

// Screen-space bump mapping (same maths as three's bumpmap); height from groundBump() or the building pattern.
const bump = (height) => /* glsl */ `
{
  float bh = ${height};
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec2 dh = vec2(dFdx(bh), dFdy(bh));
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 bn = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2);
  if (dot(bn, bn) > 1e-30) normal = normalize(bn); // tiny det on small far pixels: keep the normal instead of a NaN
}
`;

// Lambert has no highlights: a Blinn-Phong sun glint (sSpec / sShine from the surface pattern), kept out of
// shadows by comparing the lit diffuse with what full sun would give, plus a soft sky-coloured rim on buildings.
const SHINE = (building) => /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sV = normalize(vViewPosition);
  vec3 sL = directionalLights[0].direction;
  float sNL = max(dot(normal, sL), 0.0);
  float sFull = dot(diffuseColor.rgb, vec3(0.333)) * dot(directionalLights[0].color, vec3(0.333)) * RECIPROCAL_PI * max(sNL, 0.05);
  float sLit = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(sFull, 1e-4), 0.0, 1.0);
  float sH = max(dot(normal, normalize(sL + sV)), 0.0);
  outgoingLight += directionalLights[0].color * clamp(sSpec * pow(sH, sShine) * sNL * sLit, 0.0, 1.5);
#if NUM_HEMI_LIGHTS > 0 && ${building ? 1 : 0}
  float sRim = pow(1.0 - max(dot(normal, sV), 0.0), 3.0);
  outgoingLight += hemisphereLights[0].skyColor * diffuseColor.rgb * sRim * 0.18;
#endif
}
#endif${building ? "" : "\noutgoingLight += sGlow;"}`;

// mode: 'building' (uses the `surf`/`loc` attributes) or 'ground'.
// opts.snow: the material's emissive is a snow layer, kept to upward-facing surfaces.
export function patchSurface(material, mode = 'building', groundScale = 1, opts = {}) {
  const building = mode === 'building';
  if (opts.snow) material.defines = { ...material.defines, SURF_SNOW: '' };
  if (opts.terrain) material.defines = { ...material.defines, GROUND_TERRAIN: '' };
  if (opts.lot) material.defines = { ...material.defines, GROUND_LOT: '' };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGroundScale = { value: groundScale };
    shader.uniforms.uR = { value: opts.terrain || 0 };
    if (opts.uniforms) Object.assign(shader.uniforms, opts.uniforms);
    const attrs = building ? 'attribute float surf; attribute vec3 loc;\n' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${attrs}varying vec3 vSPos; varying vec3 vSNor; varying float vSurf; varying vec3 vSLoc;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSPos = position; vSNor = normal; vSurf = ${building ? 'surf' : '0.0'}; vSLoc = ${building ? 'loc' : 'vec3(0.0)'};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${building ? BUILDING : GROUND}`)
      .replace('#include <color_fragment>', building
        ? '#include <color_fragment>\nfloat sEm; diffuseColor.rgb *= surfShade(sEm);'
        : '#include <color_fragment>\nfloat sEm; diffuseColor.rgb = groundShade(diffuseColor.rgb, sEm);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= sEm;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bump(building ? 'sBH * 0.0055' : 'groundBump()')}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `${SHINE(building)}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'surf-' + mode + (opts.snow ? '-snow' : '') + (opts.terrain ? '-terrain' : '') + (opts.lot ? '-lot' : '');
  return material;
}
