// Building models built from primitives. Base sits at y = 0, +y points away from the planet.
// `surf` picks the procedural surface (brick, planks, tiles, metal, glass…), see surface.js.
import { createKit } from './kit.js';

const PI = Math.PI;
const GLOW = '#ffe39a';
const WOOD = '#8a5a3c';
const STONE = '#a8a29a';

const MODELS = {
  house(k, v) {
    const walls = ['#fff3d6', '#d8ecff', '#e9a48a'][v % 3];
    const wallSurf = v % 3 === 2 ? 'brick' : 'plaster';
    const roof = ['#d9604f', '#3f9a94', '#7d62c4'][v % 3];
    k.box(1.06, 0.14, 0.96, STONE, { y: 0.07, surf: 'stone' })
      .box(1.0, 0.68, 0.9, walls, { y: 0.48, surf: wallSurf })
      .cone(0.86, 0.62, 4, roof, { y: 1.12, ry: PI / 4, roof: true, surf: 'tile' })
      .box(0.15, 0.4, 0.15, '#9a8f86', { x: 0.24, y: 1.12, z: -0.16, surf: 'brick' })
      .box(0.19, 0.05, 0.19, '#7d746c', { x: 0.24, y: 1.33, z: -0.16 })
      .box(0.24, 0.42, 0.05, WOOD, { y: 0.32, z: 0.46, surf: 'plank' })
      .box(0.3, 0.04, 0.12, STONE, { y: 0.12, z: 0.5, surf: 'stone' })
      .box(0.22, 0.2, 0.04, GLOW, { x: -0.3, y: 0.58, z: 0.46, glow: true })
      .box(0.22, 0.2, 0.04, GLOW, { x: 0.3, y: 0.58, z: 0.46, glow: true })
      .box(0.26, 0.035, 0.07, '#f4efe6', { x: -0.3, y: 0.465, z: 0.48 })
      .box(0.26, 0.035, 0.07, '#f4efe6', { x: 0.3, y: 0.465, z: 0.48 })
      .box(0.04, 0.2, 0.22, GLOW, { x: 0.51, y: 0.58, glow: true });
  },
  farm(k, v) {
    const barn = ['#c9473f', '#b9653a', '#a8455f'][v % 3];
    k.box(0.8, 0.62, 0.78, barn, { x: -0.3, y: 0.31, z: -0.15, surf: 'plank' })
      .cyl(0.5, 0.5, 0.8, 3, '#5f4436', { x: -0.3, y: 0.78, z: -0.15, rx: -PI / 2, sx: 0.95, sz: 0.55, roof: true, surf: 'tile' })
      .box(0.3, 0.36, 0.04, '#f6efe3', { x: -0.3, y: 0.2, z: 0.25, surf: 'plank' })
      .box(0.16, 0.14, 0.04, GLOW, { x: -0.3, y: 0.66, z: 0.25, glow: true })
      .cyl(0.2, 0.2, 1.0, 16, '#dcd6c6', { x: 0.42, y: 0.5, z: -0.3, surf: 'metal' })
      .sphere(0.2, '#b8483a', { x: 0.42, y: 1.0, z: -0.3, roof: true, surf: 'metal' }, 2)
      .box(0.5, 0.08, 0.42, '#e4b648', { x: 0.38, y: 0.04, z: 0.42, surf: 'soil' })
      .box(0.5, 0.08, 0.42, '#7fb83a', { x: -0.22, y: 0.04, z: 0.62, surf: 'grass' })
      .box(0.5, 0.08, 0.3, '#8a6a46', { x: 0.38, y: 0.04, z: 0.82, surf: 'soil' });
    // Fence posts along the fields.
    for (let i = 0; i < 5; i++) k.box(0.04, 0.16, 0.04, WOOD, { x: -0.5 + i * 0.25, y: 0.08, z: 1.0, surf: 'plank' });
    k.box(1.04, 0.03, 0.03, WOOD, { y: 0.12, z: 1.0, surf: 'plank' });
  },
  park(k, v) {
    const leaf = ['#3f9b4f', '#52b05a', '#2f8a5a'][v % 3];
    k.cyl(1.05, 1.05, 0.06, 32, '#79c860', { y: 0.03, roof: true, surf: 'grass' })
      .cyl(0.36, 0.36, 0.05, 24, '#b9a37a', { x: -0.35, y: 0.06, z: 0.35, surf: 'stone' })
      .cyl(0.31, 0.31, 0.04, 24, '#4fa9d8', { x: -0.35, y: 0.08, z: 0.35, surf: 'plain' })
      .cyl(0.07, 0.08, 0.3, 8, WOOD, { x: 0.35, y: 0.18, z: -0.35, surf: 'plank' })
      .cone(0.34, 0.75, 8, leaf, { x: 0.35, y: 0.68, z: -0.35, roof: true, surf: 'grass' })
      .cyl(0.06, 0.07, 0.25, 8, WOOD, { x: -0.45, y: 0.15, z: -0.3, surf: 'plank' })
      .sphere(0.3, leaf, { x: -0.45, y: 0.5, z: -0.3, roof: true, surf: 'grass' }, 2)
      .cyl(0.05, 0.06, 0.22, 8, WOOD, { x: 0.05, y: 0.14, z: -0.6, surf: 'plank' })
      .cone(0.25, 0.55, 8, leaf, { x: 0.05, y: 0.5, z: -0.6, roof: true, surf: 'grass' })
      .box(0.4, 0.05, 0.14, WOOD, { x: 0.4, y: 0.2, z: 0.4, surf: 'plank' })
      .box(0.4, 0.16, 0.04, WOOD, { x: 0.4, y: 0.3, z: 0.34, surf: 'plank' })
      .box(0.04, 0.2, 0.04, '#4a4f57', { x: 0.24, y: 0.1, z: 0.4 })
      .box(0.04, 0.2, 0.04, '#4a4f57', { x: 0.56, y: 0.1, z: 0.4 })
      .box(0.36, 0.02, 0.9, '#d8c8a0', { x: 0.05, y: 0.065, z: 0.35, ry: 0.5, surf: 'stone' })
      .cyl(0.03, 0.03, 0.75, 8, '#4a4f57', { x: 0.05, y: 0.4, z: 0.15, surf: 'metal' })
      .sphere(0.09, GLOW, { x: 0.05, y: 0.8, z: 0.15, glow: true, surf: 'plain' }, 2);
  },
  shop(k, v) {
    const walls = ['#ffd8a8', '#c3fae8', '#e5dbff'][v % 3];
    const stripe = ['#e8590c', '#1098ad', '#ae3ec9'][v % 3];
    k.box(1.06, 0.12, 0.86, STONE, { y: 0.06, surf: 'stone' })
      .box(1.0, 0.62, 0.8, walls, { y: 0.43, surf: 'plaster' })
      .box(1.1, 0.12, 0.9, '#e9e4da', { y: 0.8, roof: true, surf: 'plaster' })
      .box(0.7, 0.3, 0.04, GLOW, { y: 0.4, z: 0.41, glow: true })
      .box(0.24, 0.42, 0.05, WOOD, { x: 0.38, y: 0.33, z: 0.41, surf: 'plank' })
      .box(0.62, 0.2, 0.06, stripe, { y: 1.0, z: 0.2, surf: 'plank' });
    for (let i = 0; i < 5; i++) {
      k.box(0.22, 0.04, 0.42, i % 2 ? '#ffffff' : stripe, { x: -0.44 + i * 0.22, y: 0.66, z: 0.56, rx: 0.45, surf: 'cloth' });
    }
    k.box(0.2, 0.2, 0.2, '#c98b54', { x: -0.38, y: 0.1, z: 0.62, surf: 'plank' })
      .box(0.16, 0.16, 0.16, '#d9a066', { x: -0.16, y: 0.08, z: 0.7, ry: 0.4, surf: 'plank' });
  },
  factory(k, v) {
    const walls = ['#b9705a', '#c9b8a6', '#a9c3b8'][v % 3];
    k.box(1.4, 0.8, 1.0, walls, { y: 0.4, surf: v % 3 === 0 ? 'brick' : 'metal' });
    for (let i = 0; i < 3; i++) {
      k.cyl(0.32, 0.32, 1.0, 3, '#6f7b88', { x: -0.45 + i * 0.45, y: 0.86, rx: -PI / 2, sx: 0.75, sz: 0.5, roof: true, surf: 'metal' });
    }
    k.cyl(0.13, 0.17, 1.1, 16, '#a2685a', { x: -0.42, y: 1.25, z: -0.28, surf: 'brick' })
      .cyl(0.135, 0.135, 0.12, 16, '#e03131', { x: -0.42, y: 1.65, z: -0.28, surf: 'metal' })
      .cyl(0.11, 0.14, 0.85, 16, '#a2685a', { x: 0.1, y: 1.1, z: -0.3, surf: 'brick' })
      .cyl(0.115, 0.115, 0.1, 16, '#e03131', { x: 0.1, y: 1.4, z: -0.3, surf: 'metal' })
      .box(0.36, 0.46, 0.05, '#5c6670', { x: 0.42, y: 0.23, z: 0.51, surf: 'metal' });
    for (let i = 0; i < 3; i++) k.box(0.22, 0.18, 0.04, GLOW, { x: -0.5 + i * 0.3, y: 0.52, z: 0.51, glow: true });
  },
};

const cache = new Map();

export function buildingGeometry(type, variant) {
  const key = type + variant;
  if (!cache.has(key)) {
    const k = createKit();
    MODELS[type](k, variant);
    cache.set(key, k.done());
  }
  return cache.get(key);
}

// Gold level pips (1–4) in front of the building, or a star badge at level 5.
const pipCache = new Map();
export function levelGeometry(level) {
  if (!pipCache.has(level)) {
    const k = createKit();
    if (level >= 5) {
      k.octa(0.3, '#ffd43b', { y: 0, sy: 1.25, sz: 0.35 }).octa(0.3, '#fab005', { sy: 0.35, sx: 1.25, sz: 0.35, rz: PI / 4 });
    } else {
      for (let i = 0; i < level; i++) k.sphere(0.075, '#ffd43b', { x: (i - (level - 1) / 2) * 0.2, y: 0.09, z: 0.98 }, 0);
    }
    pipCache.set(level, k.done().body);
  }
  return pipCache.get(level);
}

// Specialisation pennant beside the building: orange for option 1, violet for option 2.
const specCache = new Map();
export function specGeometry(spec) {
  if (!specCache.has(spec)) {
    const k = createKit();
    const col = spec === 1 ? '#ff922b' : '#9775fa';
    k.cyl(0.03, 0.03, 1.1, 5, '#868e96', { x: -0.7, y: 0.55, z: 0.45 })
      .box(0.34, 0.22, 0.03, col, { x: -0.52, y: 0.98, z: 0.45 })
      .sphere(0.05, '#ffd43b', { x: -0.7, y: 1.12, z: 0.45 }, 0);
    specCache.set(spec, k.done().body);
  }
  return specCache.get(spec);
}
