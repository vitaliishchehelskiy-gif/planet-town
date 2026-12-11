// Tiny "mesh kit": composes primitives into one vertex-coloured geometry (1 draw call per model).
// Parts flagged `glow` (windows/lamps, lit at night) and `roof` (snow-capped in winter) get their own geometries.
// Boxes get rounded edges and materials use smooth shading; deliberately faceted parts (pyramid roofs,
// prism roofs, star badge) get flat normals here.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { SURF } from './surface.js';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();
const rp = new THREE.Vector3();
const rc = new THREE.Vector3();
const { clamp } = THREE.MathUtils;

// Box with rounded edges and corners of radius r; `bevel` segments per rounded edge.
export function roundedBox(w, h, d, r = Math.min(0.1, Math.min(w, h, d) * 0.3), bevel = r < 0.03 ? 1 : 2) {
  r = Math.min(r, Math.min(w, h, d) / 2 - 1e-4);
  if (r < 0.006) return new THREE.BoxGeometry(w, h, d);
  const S = bevel * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, S, S, S);
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r];
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const remap = (u, k) => {
    const i = Math.round((u + 0.5) * S);
    const j = i <= bevel ? i : S - i; // grid steps from the outer face
    return (i <= bevel ? -1 : 1) * (inner[k] + r * (1 - j / bevel));
  };
  for (let v = 0; v < pos.count; v++) {
    rp.set(remap(pos.getX(v), 0), remap(pos.getY(v), 1), remap(pos.getZ(v), 2));
    rc.set(clamp(rp.x, -inner[0], inner[0]), clamp(rp.y, -inner[1], inner[1]), clamp(rp.z, -inner[2], inner[2]));
    rp.sub(rc);
    if (rp.lengthSq() > 1e-12) {
      rp.normalize();
      nor.setXYZ(v, rp.x, rp.y, rp.z);
      rp.multiplyScalar(r);
    }
    rp.add(rc);
    pos.setXYZ(v, rp.x, rp.y, rp.z);
  }
  return g;
}

export function createKit() {
  const parts = { body: [], glow: [], roof: [] };

  function add(geo, color, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    geo !== g && geo.dispose();
    if (o.flat) g.computeVertexNormals(); // non-indexed → one normal per face
    // Part-local coordinates (-0.5..0.5 across the part) for patterns that must fit the part, e.g. window frames.
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const pc = g.attributes.position;
    const loc = new Float32Array(pc.count * 3);
    for (let i = 0; i < pc.count; i++) {
      for (let a = 0; a < 3; a++) {
        const lo = bb.min.getComponent(a), size = bb.max.getComponent(a) - lo;
        loc[i * 3 + a] = size > 1e-6 ? (pc.array[i * 3 + a] - lo) / size - 0.5 : 0;
      }
    }
    g.setAttribute('loc', new THREE.BufferAttribute(loc, 3));
    dummy.position.set(o.x || 0, o.y || 0, o.z || 0);
    dummy.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    const s = o.s ?? 1;
    dummy.scale.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    tmpColor.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = tmpColor.r;
      col[i * 3 + 1] = tmpColor.g;
      col[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sid = SURF[o.surf ?? (o.glow ? 'glass' : 'plain')] ?? 0;
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(sid), 1));
    (o.glow ? parts.glow : o.roof ? parts.roof : parts.body).push(g);
    return api;
  }

  // Up to 4 segments = a deliberate prism/pyramid (flat); more = round (smooth, at least 16 segments).
  const facet = (seg, o) => (seg <= 4 ? { ...o, flat: true } : o);
  const round = (seg) => (seg <= 4 ? seg : Math.max(seg, 16));

  const api = {
    box: (w, h, d, color, o = {}) => add(roundedBox(w, h, d, o.r), color, o),
    cyl: (rt, rb, h, seg, color, o = {}) => add(new THREE.CylinderGeometry(rt, rb, h, round(seg)), color, facet(seg, o)),
    cone: (r, h, seg, color, o = {}) => add(new THREE.ConeGeometry(r, h, round(seg)), color, facet(seg, o)),
    sphere: (r, color, o, detail = 2) => add(new THREE.IcosahedronGeometry(r, Math.max(detail, 2)), color, o),
    octa: (r, color, o = {}) => add(new THREE.OctahedronGeometry(r, 0), color, { ...o, flat: true }),
    done() {
      return { body: merge(parts.body), glow: merge(parts.glow), roof: merge(parts.roof) };
    },
  };
  return api;
}

function merge(list) {
  if (!list.length) return null;
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const surf = new Float32Array(total);
  const loc = new Float32Array(total * 3);
  let off = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, off * 3);
    nor.set(g.attributes.normal.array, off * 3);
    col.set(g.attributes.color.array, off * 3);
    surf.set(g.attributes.surf.array, off);
    loc.set(g.attributes.loc.array, off * 3);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('surf', new THREE.BufferAttribute(surf, 1));
  out.setAttribute('loc', new THREE.BufferAttribute(loc, 3));
  out.computeBoundingSphere();
  return out;
}
