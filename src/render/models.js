// Building models built from primitives. Base sits at y = 0, +y points away from the planet.
// `surf` picks the procedural surface (brick, planks, tiles, metal, glass…), see surface.js.
// Every level (1–5) has its own model: upgrades add extensions and details on top of the level-1 building.
import { createKit } from './kit.js';

const PI = Math.PI;
const GLOW = '#ffe39a';
const WOOD = '#8a5a3c';
const STONE = '#a8a29a';
const GOLD = '#e0b03a';
const FLOWERS = ['#ff6b8a', '#ffd43b', '#f8f0fb', '#b197fc'];

// A few flowers in a row (tiny spheres).
function flowers(k, x0, z0, n, dx, dz, y = 0.1) {
  for (let i = 0; i < n; i++) k.sphere(0.035, FLOWERS[i % 4], { x: x0 + dx * i, y, z: z0 + dz * i, surf: 'plain' });
}

const MODELS = {
  house(k, v, l) {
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
    if (l >= 2) { // flower boxes under the windows, stepping stones, a mailbox
      for (const x of [-0.3, 0.3]) {
        k.box(0.26, 0.06, 0.08, '#b5583f', { x, y: 0.42, z: 0.52, surf: 'plank' });
        flowers(k, x - 0.09, 0.53, 4, 0.06, 0, 0.47);
      }
      for (let i = 0; i < 3; i++) k.cyl(0.07, 0.07, 0.02, 8, STONE, { x: 0.02 * i, y: 0.01, z: 0.64 + i * 0.13, surf: 'stone' });
      k.cyl(0.02, 0.02, 0.24, 6, WOOD, { x: 0.36, y: 0.12, z: 0.78, surf: 'plank' })
        .box(0.12, 0.08, 0.08, '#4d7fc4', { x: 0.36, y: 0.27, z: 0.78, surf: 'metal' });
    }
    if (l >= 3) { // side annex with its own roof and window
      k.box(0.42, 0.46, 0.6, walls, { x: 0.72, y: 0.37, z: 0.05, surf: wallSurf })
        .cone(0.42, 0.3, 4, roof, { x: 0.72, y: 0.75, z: 0.05, ry: PI / 4, sz: 1.35, roof: true, surf: 'tile' })
        .box(0.18, 0.16, 0.04, GLOW, { x: 0.72, y: 0.42, z: 0.36, glow: true })
        .box(0.04, 0.16, 0.18, GLOW, { x: 0.94, y: 0.42, z: 0.05, glow: true });
    }
    if (l >= 4) { // dormer window and a porch roof on posts
      k.box(0.24, 0.2, 0.2, walls, { y: 1.02, z: 0.2, surf: wallSurf })
        .cone(0.2, 0.14, 4, roof, { y: 1.19, z: 0.2, ry: PI / 4, roof: true, surf: 'tile' })
        .box(0.14, 0.12, 0.03, GLOW, { y: 1.02, z: 0.31, glow: true })
        .box(0.5, 0.04, 0.26, roof, { y: 0.62, z: 0.6, roof: true, surf: 'tile' })
        .cyl(0.025, 0.025, 0.5, 8, '#f4efe6', { x: -0.2, y: 0.37, z: 0.7 })
        .cyl(0.025, 0.025, 0.5, 8, '#f4efe6', { x: 0.2, y: 0.37, z: 0.7 });
    }
    if (l >= 5) { // picket fence, garden lamp, round bushes
      for (let i = 0; i < 9; i++) k.box(0.035, 0.16, 0.025, '#f4efe6', { x: -0.9 + i * 0.1, y: 0.08, z: 0.9 });
      k.box(0.82, 0.025, 0.02, '#f4efe6', { x: -0.5, y: 0.11, z: 0.9 })
        .cyl(0.02, 0.02, 0.45, 6, '#4a4f57', { x: 0.62, y: 0.22, z: 0.72, surf: 'metal' })
        .sphere(0.055, GLOW, { x: 0.62, y: 0.47, z: 0.72, glow: true })
        .sphere(0.14, '#4f9a45', { x: -0.62, y: 0.12, z: 0.62, surf: 'leaf' })
        .sphere(0.11, '#5aa84d', { x: -0.42, y: 0.1, z: 0.74, surf: 'leaf' });
    }
  },
  farm(k, v, l) {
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
    if (l >= 2) { // hay bales and a row of cabbages
      for (const [x, z, ry] of [[0.02, 0.32, 0.3], [0.14, 0.18, -0.4], [0.06, 0.2, 1.2]]) {
        k.cyl(0.09, 0.09, 0.14, 12, '#e2c15b', { x, y: 0.09, z, rz: PI / 2, ry, surf: 'cloth' });
      }
      for (let i = 0; i < 5; i++) k.sphere(0.04, '#5fae3d', { x: -0.42 + i * 0.1, y: 0.1, z: 0.62, surf: 'leaf' });
    }
    if (l >= 3) { // windmill
      k.cyl(0.07, 0.13, 0.95, 8, '#efe8da', { x: 0.84, y: 0.48, z: 0.12, surf: 'plaster' })
        .cone(0.11, 0.14, 8, '#5f4436', { x: 0.84, y: 1.02, z: 0.12, roof: true, surf: 'tile' })
        .sphere(0.04, '#5f4436', { x: 0.84, y: 0.92, z: 0.22 });
      for (let b = 0; b < 4; b++) {
        const a = b * PI / 2 + PI / 4;
        k.box(0.07, 0.36, 0.015, '#f6efe3', { x: 0.84 + Math.cos(a) * 0.2, y: 0.92 + Math.sin(a) * 0.2, z: 0.25, rz: a - PI / 2, surf: 'plank' });
      }
    }
    if (l >= 4) { // second silo
      k.cyl(0.15, 0.15, 0.8, 16, '#cfc8b6', { x: 0.06, y: 0.4, z: -0.72, surf: 'metal' })
        .sphere(0.15, '#b8483a', { x: 0.06, y: 0.8, z: -0.72, roof: true, surf: 'metal' }, 2);
    }
    if (l >= 5) { // greenhouse that glows at night, weathervane on the barn
      k.box(0.3, 0.24, 0.26, GLOW, { x: 0.78, y: 0.12, z: 0.55, glow: true })
        .cyl(0.16, 0.16, 0.3, 3, '#dfe8ec', { x: 0.78, y: 0.28, z: 0.55, rz: PI / 2, sx: 0.9, sz: 0.5, roof: true, surf: 'glass' })
        .cyl(0.012, 0.012, 0.3, 5, '#4a4f57', { x: -0.3, y: 1.12, z: -0.15 })
        .box(0.16, 0.06, 0.01, GOLD, { x: -0.3, y: 1.24, z: -0.15, surf: 'metal' });
    }
  },
  park(k, v, l) {
    const leaf = ['#3f9b4f', '#52b05a', '#2f8a5a'][v % 3];
    k.cyl(1.05, 1.05, 0.06, 32, '#79c860', { y: 0.03, roof: true, surf: 'grass' })
      .cyl(0.36, 0.36, 0.05, 24, '#b9a37a', { x: -0.35, y: 0.06, z: 0.35, surf: 'stone' })
      .cyl(0.31, 0.31, 0.04, 24, '#4fa9d8', { x: -0.35, y: 0.08, z: 0.35, surf: 'plain' })
      .cyl(0.07, 0.08, 0.3, 8, WOOD, { x: 0.35, y: 0.18, z: -0.35, surf: 'plank' })
      .cone(0.34, 0.75, 8, leaf, { x: 0.35, y: 0.68, z: -0.35, roof: true, surf: 'leaf' })
      .cyl(0.06, 0.07, 0.25, 8, WOOD, { x: -0.45, y: 0.15, z: -0.3, surf: 'plank' })
      .sphere(0.3, leaf, { x: -0.45, y: 0.5, z: -0.3, roof: true, surf: 'leaf' }, 2)
      .cyl(0.05, 0.06, 0.22, 8, WOOD, { x: 0.05, y: 0.14, z: -0.6, surf: 'plank' })
      .cone(0.25, 0.55, 8, leaf, { x: 0.05, y: 0.5, z: -0.6, roof: true, surf: 'leaf' })
      .box(0.4, 0.05, 0.14, WOOD, { x: 0.4, y: 0.2, z: 0.4, surf: 'plank' })
      .box(0.4, 0.16, 0.04, WOOD, { x: 0.4, y: 0.3, z: 0.34, surf: 'plank' })
      .box(0.04, 0.2, 0.04, '#4a4f57', { x: 0.24, y: 0.1, z: 0.4 })
      .box(0.04, 0.2, 0.04, '#4a4f57', { x: 0.56, y: 0.1, z: 0.4 })
      .box(0.36, 0.02, 0.9, '#d8c8a0', { x: 0.05, y: 0.065, z: 0.35, ry: 0.5, surf: 'stone' })
      .cyl(0.03, 0.03, 0.75, 8, '#4a4f57', { x: 0.05, y: 0.4, z: 0.15, surf: 'metal' })
      .sphere(0.09, GLOW, { x: 0.05, y: 0.8, z: 0.15, glow: true, surf: 'plain' }, 2);
    if (l >= 2) { // flower beds
      flowers(k, -0.85, 0.05, 6, 0.06, 0.07);
      flowers(k, 0.62, -0.72, 6, 0.07, 0.05);
      flowers(k, -0.72, 0.62, 5, 0.08, 0.05);
    }
    if (l >= 3) { // tiered fountain in the pond
      k.cyl(0.05, 0.07, 0.24, 12, STONE, { x: -0.35, y: 0.2, z: 0.35, surf: 'stone' })
        .cyl(0.14, 0.06, 0.06, 16, STONE, { x: -0.35, y: 0.33, z: 0.35, surf: 'stone' })
        .cyl(0.12, 0.12, 0.02, 16, '#7cc9ee', { x: -0.35, y: 0.36, z: 0.35 })
        .sphere(0.05, '#bfe7fb', { x: -0.35, y: 0.42, z: 0.35, sy: 1.6 });
    }
    if (l >= 4) { // gazebo
      k.cyl(0.26, 0.26, 0.04, 12, '#d8c8a0', { x: 0.75, y: 0.07, z: 0.1, surf: 'stone' });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        k.cyl(0.018, 0.018, 0.36, 6, '#f4efe6', { x: 0.75 + Math.cos(a) * 0.2, y: 0.27, z: 0.1 + Math.sin(a) * 0.2 });
      }
      k.cone(0.3, 0.22, 6, '#c0563f', { x: 0.75, y: 0.56, z: 0.1, roof: true, surf: 'tile' })
        .sphere(0.03, GOLD, { x: 0.75, y: 0.69, z: 0.1, surf: 'metal' });
    }
    if (l >= 5) { // golden statue on a pedestal, extra lamp
      k.box(0.16, 0.2, 0.16, STONE, { x: -0.05, y: 0.16, z: -0.22, surf: 'stone' })
        .cyl(0.035, 0.05, 0.22, 8, GOLD, { x: -0.05, y: 0.37, z: -0.22, surf: 'metal' })
        .sphere(0.05, GOLD, { x: -0.05, y: 0.52, z: -0.22, surf: 'metal' })
        .cyl(0.03, 0.03, 0.75, 8, '#4a4f57', { x: -0.7, y: 0.4, z: -0.68, surf: 'metal' })
        .sphere(0.09, GLOW, { x: -0.7, y: 0.8, z: -0.68, glow: true, surf: 'plain' }, 2);
    }
  },
  shop(k, v, l) {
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
    if (l >= 2) { // café table under a parasol, flower pots by the door
      k.cyl(0.13, 0.13, 0.02, 16, '#f4efe6', { x: 0.7, y: 0.22, z: 0.68 })
        .cyl(0.015, 0.015, 0.22, 6, '#4a4f57', { x: 0.7, y: 0.11, z: 0.68, surf: 'metal' })
        .cyl(0.012, 0.012, 0.5, 6, '#4a4f57', { x: 0.7, y: 0.42, z: 0.68, surf: 'metal' })
        .cone(0.26, 0.12, 8, stripe, { x: 0.7, y: 0.66, z: 0.68, surf: 'cloth' });
      for (const x of [0.12, 0.62]) {
        k.cyl(0.06, 0.045, 0.1, 10, '#b5583f', { x, y: 0.05, z: 0.5 });
        k.sphere(0.06, '#5aa84d', { x, y: 0.14, z: 0.5, surf: 'leaf' });
      }
    }
    if (l >= 3) { // upper storey with windows
      k.box(0.8, 0.42, 0.6, walls, { y: 1.07, z: -0.08, surf: 'plaster' })
        .box(0.88, 0.08, 0.68, '#e9e4da', { y: 1.32, z: -0.08, roof: true, surf: 'plaster' });
      for (const x of [-0.24, 0.24]) k.box(0.2, 0.18, 0.04, GLOW, { x, y: 1.08, z: 0.23, glow: true });
    }
    if (l >= 4) { // side kiosk with its own striped awning
      k.box(0.36, 0.42, 0.5, walls, { x: -0.72, y: 0.33, z: -0.12, surf: 'plaster' })
        .box(0.42, 0.06, 0.56, '#e9e4da', { x: -0.72, y: 0.57, z: -0.12, roof: true, surf: 'plaster' })
        .box(0.03, 0.2, 0.3, GLOW, { x: -0.91, y: 0.35, z: -0.12, glow: true });
      for (let i = 0; i < 3; i++) {
        k.box(0.12, 0.03, 0.2, i % 2 ? '#ffffff' : stripe, { x: -0.84 + i * 0.12, y: 0.5, z: 0.2, rx: 0.45, surf: 'cloth' });
      }
    }
    if (l >= 5) { // big glowing sign on the roof
      k.box(0.05, 0.24, 0.05, '#4a4f57', { x: -0.3, y: 1.48, z: -0.08, surf: 'metal' })
        .box(0.05, 0.24, 0.05, '#4a4f57', { x: 0.3, y: 1.48, z: -0.08, surf: 'metal' })
        .box(0.8, 0.22, 0.06, GLOW, { y: 1.68, z: -0.08, glow: true })
        .box(0.86, 0.04, 0.08, stripe, { y: 1.81, z: -0.08, surf: 'metal' });
    }
  },
  factory(k, v, l) {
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
    if (l >= 2) { // storage tank with a pipe into the hall
      k.cyl(0.17, 0.17, 0.5, 16, '#cfd5db', { x: 0.88, y: 0.25, z: -0.3, surf: 'metal' })
        .sphere(0.17, '#cfd5db', { x: 0.88, y: 0.5, z: -0.3, sy: 0.45, roof: true, surf: 'metal' })
        .cyl(0.035, 0.035, 0.3, 8, '#6f7b88', { x: 0.75, y: 0.4, z: -0.3, rz: PI / 2, surf: 'metal' });
    }
    if (l >= 3) { // loading dock with crates
      k.box(0.8, 0.12, 0.28, STONE, { x: -0.2, y: 0.06, z: 0.66, surf: 'stone' })
        .box(0.16, 0.16, 0.16, '#c98b54', { x: -0.48, y: 0.2, z: 0.66, surf: 'plank' })
        .box(0.16, 0.16, 0.16, '#d9a066', { x: -0.3, y: 0.2, z: 0.68, ry: 0.3, surf: 'plank' })
        .box(0.14, 0.14, 0.14, '#c98b54', { x: -0.4, y: 0.35, z: 0.66, ry: 0.6, surf: 'plank' });
    }
    if (l >= 4) { // second tank and a pipe bridge over the roof
      k.cyl(0.14, 0.14, 0.42, 16, '#cfd5db', { x: 0.88, y: 0.21, z: 0.15, surf: 'metal' })
        .sphere(0.14, '#cfd5db', { x: 0.88, y: 0.42, z: 0.15, sy: 0.45, roof: true, surf: 'metal' })
        .cyl(0.03, 0.03, 0.46, 8, '#e0a030', { x: 0.88, y: 0.62, z: -0.07, rx: PI / 2, surf: 'metal' })
        .cyl(0.03, 0.03, 0.5, 8, '#e0a030', { x: 0.63, y: 0.86, z: -0.3, rz: PI / 2, surf: 'metal' });
    }
    if (l >= 5) { // gantry crane and a lit company sign
      k.box(0.06, 1.3, 0.06, '#e0a030', { x: 0.9, y: 0.65, z: 0.62, surf: 'metal' })
        .box(0.9, 0.05, 0.06, '#e0a030', { x: 0.5, y: 1.3, z: 0.62, surf: 'metal' })
        .cyl(0.006, 0.006, 0.36, 4, '#4a4f57', { x: 0.15, y: 1.1, z: 0.62 })
        .box(0.12, 0.08, 0.12, '#4a4f57', { x: 0.15, y: 0.9, z: 0.62, surf: 'metal' })
        .box(0.6, 0.16, 0.04, GLOW, { x: 0.35, y: 0.92, z: 0.51, glow: true });
    }
  },
};

// ---------- Mars: a colony of white domes, greenhouses, rockets and ore rigs ----------
const HULL = '#ece6dc';
const STEEL = '#8d96a0';
const DARK = '#4a4f57';
const PANEL = '#2b4a7a';
const RUST = '#7a3b26';
const solar = (k, x, z, ry = 0) => k.cyl(0.02, 0.02, 0.3, 6, DARK, { x, y: 0.15, z, surf: 'metal' })
  .box(0.42, 0.02, 0.28, PANEL, { x, y: 0.31, z, rx: -0.5, ry, surf: 'glass' });
// Round windows on a dome of radius r (squashed sy) at height y; skip: angles kept free (the door).
function portholes(k, r, sy, y0, y, n, a0 = 0) {
  const t = Math.min(0.98, (y - y0) / (r * sy));
  const rr = r * Math.sqrt(1 - t * t) + 0.01;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * PI * 2;
    k.sphere(0.06, GLOW, { x: Math.cos(a) * rr, y, z: Math.sin(a) * rr, sz: 0.5, ry: -a + PI / 2, glow: true });
  }
}
function cactus(k, x, z, h, y = 0.14) {
  k.cyl(0.065, 0.075, h, 12, '#4f9a45', { x, y: y + h / 2, z, surf: 'leaf' })
    .sphere(0.065, '#5aa84d', { x, y: y + h, z, surf: 'leaf' });
  if (h > 0.3) {
    k.cyl(0.035, 0.035, 0.14, 10, '#4f9a45', { x: x + 0.09, y: y + h * 0.5, z, rz: PI / 2, surf: 'leaf' })
      .cyl(0.035, 0.035, 0.16, 10, '#4f9a45', { x: x + 0.15, y: y + h * 0.5 + 0.08, z, surf: 'leaf' })
      .sphere(0.035, '#ff6b8a', { x: x + 0.15, y: y + h * 0.5 + 0.17, z });
  }
}
function rocket(k, x, z, s, col) {
  k.cyl(0.12 * s, 0.14 * s, 0.9 * s, 16, HULL, { x, y: 0.1 + 0.45 * s, z, surf: 'metal' })
    .cone(0.12 * s, 0.32 * s, 16, col, { x, y: 0.1 + 1.06 * s, z, surf: 'metal' })
    .cyl(0.125 * s, 0.125 * s, 0.08 * s, 16, col, { x, y: 0.1 + 0.62 * s, z, surf: 'metal' })
    .sphere(0.045 * s, GLOW, { x, y: 0.1 + 0.75 * s, z: z + 0.12 * s, sz: 0.5, glow: true });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    k.box(0.03 * s, 0.26 * s, 0.16 * s, col, { x: x + Math.cos(a) * 0.15 * s, y: 0.1 + 0.13 * s, z: z + Math.sin(a) * 0.15 * s, ry: -a, surf: 'metal' });
  }
}

const MARS = {
  house(k, v, l) {
    const accent = ['#e8743b', '#3d8fd8', '#e0b03a'][v % 3];
    k.cyl(0.62, 0.66, 0.12, 24, STEEL, { y: 0.06, surf: 'metal' })
      .sphere(0.6, HULL, { y: 0.1, sy: 0.78, roof: true, surf: 'plaster' })
      .cyl(0.615, 0.615, 0.07, 24, accent, { y: 0.2, surf: 'metal' })
      .box(0.32, 0.32, 0.38, HULL, { y: 0.18, z: 0.6, surf: 'metal' })
      .cyl(0.12, 0.12, 0.04, 16, accent, { y: 0.2, z: 0.8, rx: PI / 2, surf: 'metal' })
      .box(0.1, 0.06, 0.03, GLOW, { y: 0.38, z: 0.8, glow: true })
      .cyl(0.015, 0.015, 0.4, 6, DARK, { x: 0.22, y: 0.72, z: -0.15, surf: 'metal' })
      .sphere(0.035, '#ff6b6b', { x: 0.22, y: 0.93, z: -0.15, glow: true });
    portholes(k, 0.6, 0.78, 0.1, 0.36, 4, PI / 4 + PI / 2);
    if (l >= 2) solar(k, -0.78, -0.25, 0.3).cyl(0.13, 0.13, 0.3, 16, '#cfd5db', { x: 0.62, y: 0.15, z: 0.45, surf: 'metal' });
    if (l >= 3) { // a second, smaller dome joined by a tube
      k.cyl(0.36, 0.38, 0.08, 20, STEEL, { x: 0.7, y: 0.04, z: -0.45, surf: 'metal' })
        .sphere(0.34, HULL, { x: 0.7, y: 0.06, z: -0.45, sy: 0.8, roof: true, surf: 'plaster' })
        .cyl(0.09, 0.09, 0.4, 12, HULL, { x: 0.48, y: 0.14, z: -0.3, rz: PI / 2, ry: 0.6, surf: 'metal' })
        .sphere(0.05, GLOW, { x: 0.7, y: 0.25, z: -0.15, sz: 0.5, glow: true });
    }
    if (l >= 4) { // satellite dish
      k.cyl(0.025, 0.03, 0.5, 8, DARK, { x: -0.55, y: 0.25, z: 0.5, surf: 'metal' })
        .cone(0.24, 0.1, 16, '#f1f3f5', { x: -0.55, y: 0.56, z: 0.5, rx: PI - 0.7, surf: 'metal' })
        .sphere(0.03, accent, { x: -0.55, y: 0.6, z: 0.58 });
    }
    if (l >= 5) { // lit glass cupola and a flag
      k.sphere(0.2, GLOW, { y: 0.55, sy: 0.6, glow: true })
        .cyl(0.012, 0.012, 0.5, 6, '#dee2e6', { x: -0.25, y: 0.75, z: 0.15 })
        .box(0.2, 0.12, 0.01, accent, { x: -0.15, y: 0.93, z: 0.15, surf: 'cloth' });
    }
  },
  farm(k, v, l) {
    const tube = ['#d8efe4', '#e0f0ff', '#f1e6ff'][v % 3];
    const tunnel = (z, len = 1.2, x = -0.05) => k.cyl(0.26, 0.26, len, 16, tube, { x, y: 0.04, z, rz: PI / 2, roof: true, surf: 'glass' })
      .cyl(0.24, 0.24, 0.02, 16, GLOW, { x: x + len / 2 + 0.005, y: 0.04, z, rz: PI / 2, glow: true })
      .cyl(0.24, 0.24, 0.02, 16, GLOW, { x: x - len / 2 - 0.005, y: 0.04, z, rz: PI / 2, glow: true });
    tunnel(-0.35);
    tunnel(0.2);
    k.cyl(0.16, 0.16, 0.5, 16, '#cfd5db', { x: 0.75, y: 0.25, z: -0.6, surf: 'metal' })
      .sphere(0.16, '#cfd5db', { x: 0.75, y: 0.5, z: -0.6, sy: 0.5, surf: 'metal' })
      .cyl(0.03, 0.03, 0.5, 8, STEEL, { x: 0.6, y: 0.12, z: -0.35, rz: PI / 2, ry: 0.8, surf: 'metal' });
    if (l >= 2) tunnel(0.72, 0.9, -0.2);
    if (l >= 3) { // ice drill pulling water out of the ground
      for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [0, 0.1]]) k.box(0.03, 0.9, 0.03, '#e0a030', { x: 0.78 + x * 0.6, y: 0.42, z: 0.15 + z * 0.6, rz: -x, rx: z, surf: 'metal' });
      k.cyl(0.04, 0.04, 0.5, 8, DARK, { x: 0.78, y: 0.3, z: 0.15, surf: 'metal' })
        .box(0.16, 0.1, 0.16, '#e0a030', { x: 0.78, y: 0.88, z: 0.15, surf: 'metal' });
    }
    if (l >= 4) solar(k, -0.82, 0.62, 0.4).sphere(0.18, '#cfd5db', { x: 0.42, y: 0.2, z: -0.78, surf: 'metal' });
    if (l >= 5) { // geodesic biodome with a lit garden inside
      k.sphere(0.42, '#c8f0dc', { x: -0.6, y: 0.02, z: -0.72, sy: 0.9, roof: true, surf: 'glass' })
        .cyl(0.43, 0.43, 0.06, 24, GLOW, { x: -0.6, y: 0.03, z: -0.72, glow: true });
    }
  },
  park(k, v, l) {
    k.cyl(1.02, 1.05, 0.12, 32, STEEL, { y: 0.06, surf: 'metal' })
      .cyl(0.96, 0.96, 0.04, 32, '#d08a5a', { y: 0.13, roof: true, surf: 'soil' });
    cactus(k, 0.35, -0.3, 0.5);
    cactus(k, -0.4, -0.45, 0.36);
    cactus(k, 0.05, 0.45, 0.24);
    for (const [x, z, s] of [[-0.55, 0.2, 0.14], [-0.45, 0.32, 0.09], [0.6, 0.3, 0.12], [0.2, -0.65, 0.1]]) {
      k.sphere(s, '#9a4a2e', { x, y: 0.15, z, sy: 0.7, surf: 'stone' });
    }
    k.cyl(0.02, 0.02, 0.6, 8, DARK, { x: -0.1, y: 0.44, z: 0.05, surf: 'metal' })
      .sphere(0.08, GLOW, { x: -0.1, y: 0.76, z: 0.05, glow: true });
    if (l >= 2) { cactus(k, 0.7, -0.05, 0.3); cactus(k, -0.72, -0.1, 0.2); }
    if (l >= 3) { // glass terrarium with a small green tree inside
      k.sphere(0.32, '#dff6ff', { x: 0.45, y: 0.15, z: 0.45, sy: 0.85, roof: true, surf: 'glass' })
        .cyl(0.33, 0.33, 0.05, 20, STEEL, { x: 0.45, y: 0.16, z: 0.45, surf: 'metal' });
    }
    if (l >= 4) { // red rock arch
      k.box(0.12, 0.5, 0.14, '#a5583a', { x: -0.55, y: 0.38, z: -0.05, surf: 'stone' })
        .box(0.12, 0.5, 0.14, '#a5583a', { x: -0.15, y: 0.38, z: -0.25, surf: 'stone' })
        .box(0.56, 0.12, 0.16, '#a5583a', { x: -0.35, y: 0.66, z: -0.15, ry: 0.46, surf: 'stone' });
    }
    if (l >= 5) { // golden astronaut statue
      k.box(0.2, 0.16, 0.2, STEEL, { y: 0.22, z: -0.1, surf: 'metal' })
        .cyl(0.06, 0.07, 0.22, 10, GOLD, { y: 0.41, z: -0.1, surf: 'metal' })
        .sphere(0.07, GOLD, { y: 0.57, z: -0.1, surf: 'metal' })
        .cyl(0.008, 0.008, 0.3, 5, GOLD, { x: 0.08, y: 0.55, z: -0.1 });
    }
  },
  shop(k, v, l) {
    const col = ['#e03131', '#1c7ed6', '#f08c00'][v % 3];
    k.cyl(0.78, 0.82, 0.08, 32, '#5c6370', { y: 0.04, surf: 'stone' })
      .cyl(0.62, 0.62, 0.012, 32, '#ffd43b', { y: 0.085 })
      .cyl(0.56, 0.56, 0.014, 32, '#5c6370', { y: 0.088, surf: 'stone' });
    rocket(k, 0.05, -0.1, 1, col);
    k.box(0.5, 0.3, 0.42, HULL, { x: -0.62, y: 0.15, z: 0.45, surf: 'metal' })
      .cyl(0.21, 0.21, 0.5, 16, HULL, { x: -0.62, y: 0.3, z: 0.45, rz: PI / 2, sz: 1, roof: true, surf: 'metal' })
      .box(0.32, 0.16, 0.02, GLOW, { x: -0.62, y: 0.18, z: 0.67, glow: true });
    if (l >= 2) {
      for (const [x, z, r] of [[0.6, 0.45, 0.2], [0.72, 0.28, -0.3], [0.62, 0.36, 0.5]]) k.box(0.16, 0.16, 0.16, '#c98b54', { x, y: 0.18 + (r > 0.4 ? 0.16 : 0), z, ry: r, surf: 'plank' });
    }
    if (l >= 3) { // control tower
      k.cyl(0.07, 0.09, 0.8, 10, HULL, { x: -0.7, y: 0.4, z: -0.4, surf: 'metal' })
        .cyl(0.17, 0.13, 0.14, 12, GLOW, { x: -0.7, y: 0.86, z: -0.4, glow: true })
        .cone(0.18, 0.1, 12, col, { x: -0.7, y: 0.98, z: -0.4, roof: true, surf: 'metal' });
    }
    if (l >= 4) rocket(k, 0.6, -0.55, 0.6, '#f1f3f5');
    if (l >= 5) {
      k.box(0.05, 0.3, 0.05, DARK, { x: -0.85, y: 0.5, z: 0.45, surf: 'metal' })
        .box(0.05, 0.3, 0.05, DARK, { x: -0.4, y: 0.5, z: 0.45, surf: 'metal' })
        .box(0.6, 0.18, 0.05, GLOW, { x: -0.62, y: 0.72, z: 0.45, glow: true });
    }
  },
  factory(k, v, l) {
    const rig = ['#e0a030', '#e8590c', '#adb5bd'][v % 3];
    const derrick = (x, z, h) => {
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        k.box(0.035, h, 0.035, rig, { x: x + dx * 0.13, y: h / 2, z: z + dz * 0.13, rz: dx * 0.1, rx: -dz * 0.1, surf: 'metal' });
      }
      for (let i = 1; i < 4; i++) k.box(0.3 - i * 0.05, 0.025, 0.3 - i * 0.05, rig, { x, y: (h * i) / 4, z, surf: 'metal' });
      k.box(0.12, 0.1, 0.12, DARK, { x, y: h + 0.03, z, surf: 'metal' })
        .cyl(0.035, 0.035, h * 0.9, 8, DARK, { x, y: h * 0.45, z, surf: 'metal' });
    };
    derrick(-0.45, -0.3, 1.3);
    k.box(0.6, 0.4, 0.5, '#c9b8a6', { x: 0.35, y: 0.2, z: -0.2, surf: 'metal' })
      .cyl(0.25, 0.25, 0.6, 3, STEEL, { x: 0.35, y: 0.46, z: -0.2, rx: -PI / 2, sx: 1, sz: 0.4, roof: true, surf: 'metal' })
      .box(0.36, 0.14, 0.03, GLOW, { x: 0.35, y: 0.24, z: 0.06, glow: true })
      .cone(0.28, 0.24, 10, RUST, { x: -0.1, y: 0.12, z: 0.5, surf: 'stone' })
      .cone(0.2, 0.18, 10, '#8a4a2e', { x: 0.25, y: 0.09, z: 0.62, surf: 'stone' })
      .box(0.08, 0.04, 0.7, DARK, { x: -0.25, y: 0.35, z: 0.1, rx: 0.45, surf: 'metal' });
    if (l >= 2) { // ore cart
      k.box(0.24, 0.12, 0.16, '#868e96', { x: 0.7, y: 0.1, z: 0.35, surf: 'metal' })
        .cone(0.1, 0.08, 8, RUST, { x: 0.7, y: 0.2, z: 0.35, surf: 'stone' });
    }
    if (l >= 3) derrick(0.75, -0.7, 0.9);
    if (l >= 4) k.cyl(0.16, 0.16, 0.6, 16, '#cfd5db', { x: -0.75, y: 0.3, z: 0.45, surf: 'metal' }).sphere(0.16, '#cfd5db', { x: -0.75, y: 0.6, z: 0.45, sy: 0.5, surf: 'metal' });
    if (l >= 5) { // smelter: a glowing furnace mouth and a tall stack
      k.box(0.34, 0.34, 0.3, '#5c6370', { x: 0.05, y: 0.17, z: -0.75, surf: 'brick' })
        .box(0.16, 0.12, 0.02, GLOW, { x: 0.05, y: 0.14, z: -0.59, glow: true })
        .cyl(0.06, 0.08, 0.7, 10, '#5c6370', { x: 0.15, y: 0.6, z: -0.8, surf: 'brick' });
    }
  },
};

// ---------- Jupiter: a city floating on platforms over the clouds ----------
const DECK = '#9aa6b5';
// Floating platform: a deck on top of an inverted cone, with a lit rim; returns the deck height.
function platform(k, r = 0.8, x = 0, z = 0, y = 0.34) {
  k.cyl(r, r * 0.9, 0.08, 28, DECK, { x, y, z, surf: 'metal' })
    .cone(r * 0.85, 0.36, 28, '#6c7a8c', { x, y: y - 0.22, z, rx: PI, surf: 'metal' })
    .cyl(r * 0.93, r * 0.93, 0.025, 28, GLOW, { x, y: y - 0.05, z, glow: true })
    .cyl(0.04, 0.05, y, 8, DARK, { x, y: y / 2, z, surf: 'metal' });
  return y + 0.04;
}
const balloon = (k, x, y, z, r, col, top) => {
  k.sphere(r, col, { x, y, z, sy: 1.15, roof: true, surf: 'cloth' });
  for (const a of [0, PI / 2, PI, PI * 1.5]) {
    const cx = Math.cos(a) * r * 0.6, cz = Math.sin(a) * r * 0.6;
    const len = y - r - top;
    k.cyl(0.006, 0.006, len, 4, DARK, { x: x + cx * 0.5, y: top + len / 2, z: z + cz * 0.5, rz: -cx / len * 0.5, rx: cz / len * 0.5 });
  }
};

const JUPITER = {
  house(k, v, l) {
    const pastel = ['#ffe8cc', '#d0ebff', '#e5dbff'][v % 3];
    const bal = ['#ff922b', '#4dabf7', '#cc5de8'][v % 3];
    const d = platform(k, 0.72);
    k.sphere(0.42, pastel, { y: d + 0.12, sy: 0.5, surf: 'plaster' })
      .cyl(0.3, 0.42, 0.06, 24, '#dee2e6', { y: d + 0.26, roof: true, surf: 'metal' })
      .box(0.16, 0.2, 0.05, GLOW, { y: d + 0.1, z: 0.4, glow: true });
    for (let i = 0; i < 5; i++) {
      const a = PI / 2 + 0.6 + (i / 5) * PI * 1.6;
      k.sphere(0.05, GLOW, { x: Math.cos(a) * 0.41, y: d + 0.14, z: Math.sin(a) * 0.41, sz: 0.5, ry: -a + PI / 2, glow: true });
    }
    balloon(k, 0, d + 0.95, 0, 0.3, bal, d + 0.28);
    if (l >= 2) for (const x of [-0.5, 0.5]) k.cyl(0.07, 0.05, 0.1, 10, '#b5583f', { x, y: d + 0.05, z: 0.4 }).sphere(0.08, '#5aa84d', { x, y: d + 0.15, z: 0.4, surf: 'leaf' });
    if (l >= 3) { // an upper pod on a mast
      k.cyl(0.03, 0.03, 0.3, 8, DARK, { x: 0.45, y: d + 0.3, z: -0.3, surf: 'metal' })
        .sphere(0.22, pastel, { x: 0.45, y: d + 0.5, z: -0.3, sy: 0.55, surf: 'plaster' })
        .sphere(0.05, GLOW, { x: 0.45, y: d + 0.52, z: -0.09, sz: 0.5, glow: true });
    }
    if (l >= 4) balloon(k, -0.45, d + 1.15, -0.25, 0.2, '#ffd43b', d + 0.3);
    if (l >= 5) k.cyl(0.012, 0.012, 0.35, 6, DARK, { y: d + 1.45 }).sphere(0.05, GLOW, { y: d + 1.65, glow: true });
  },
  farm(k, v, l) {
    const d = platform(k, 0.78);
    const funnel = (x, z, s) => k.cone(0.42 * s, 0.55 * s, 20, '#cfd5db', { x, y: d + 0.45 * s, z, rx: PI, surf: 'metal' })
      .cyl(0.43 * s, 0.43 * s, 0.04, 20, '#e0a030', { x, y: d + 0.72 * s, z, surf: 'metal' })
      .cyl(0.05 * s, 0.05 * s, 0.2 * s, 10, DARK, { x, y: d + 0.08 * s, z, surf: 'metal' });
    funnel(-0.2, -0.1, 1);
    k.sphere(0.2, '#ffd8a8', { x: 0.45, y: d + 0.2, z: 0.3, surf: 'metal' })
      .sphere(0.16, '#ffd8a8', { x: 0.5, y: d + 0.16, z: -0.25, surf: 'metal' })
      .cyl(0.03, 0.03, 0.6, 8, '#e0a030', { x: 0.15, y: d + 0.12, z: 0.05, rz: PI / 2, ry: 0.4, surf: 'metal' });
    if (l >= 2) k.sphere(0.07, GLOW, { x: 0.45, y: d + 0.42, z: 0.3, glow: true });
    if (l >= 3) funnel(0.45, -0.45, 0.65);
    if (l >= 4) { // condenser column
      k.cyl(0.1, 0.12, 0.8, 12, '#adb5bd', { x: -0.55, y: d + 0.4, z: 0.4, surf: 'metal' })
        .cyl(0.13, 0.13, 0.05, 12, '#e0a030', { x: -0.55, y: d + 0.55, z: 0.4, surf: 'metal' });
    }
    if (l >= 5) k.sphere(0.12, GLOW, { x: -0.2, y: d + 0.3, z: -0.1, glow: true });
  },
  park(k, v, l) {
    // Alien flora of the cloud tops: lilac moss, coral and teal puffballs on stalks.
    const [moss, puff, puff2] = [['#b892e6', '#ff8fb8', '#5fd6c8'], ['#7fd6c2', '#ffb35c', '#c77dff'], ['#f0a6ca', '#6fc3ff', '#ffd166']][v % 3];
    const d = platform(k, 0.88);
    k.cyl(0.82, 0.82, 0.04, 28, moss, { y: d, roof: true, surf: 'grass' })
      .sphere(0.26, puff, { x: 0.35, y: d + 0.35, z: -0.3, surf: 'leaf' })
      .sphere(0.05, puff2, { x: 0.35, y: d + 0.62, z: -0.3, glow: true })
      .cyl(0.04, 0.05, 0.22, 8, WOOD, { x: 0.35, y: d + 0.11, z: -0.3, surf: 'plank' })
      .cyl(0.25, 0.25, 0.03, 20, '#4fa9d8', { x: -0.3, y: d + 0.03, z: 0.3 })
      .cyl(0.02, 0.02, 0.5, 8, DARK, { x: -0.5, y: d + 0.25, z: -0.3, surf: 'metal' })
      .sphere(0.07, GLOW, { x: -0.5, y: d + 0.52, z: -0.3, glow: true });
    flowers(k, -0.7, -0.05, 6, 0.06, 0.07, d + 0.05);
    const island = (x, y, z, s) => k.cone(0.2 * s, 0.3 * s, 10, '#8a6a46', { x, y, z, rx: PI, surf: 'stone' })
      .cyl(0.2 * s, 0.2 * s, 0.04, 10, moss, { x, y: y + 0.17 * s, z, surf: 'grass' })
      .sphere(0.11 * s, puff2, { x, y: y + 0.3 * s, z, surf: 'leaf' });
    island(0.1, d + 0.95, 0.35, 1);
    if (l >= 2) island(-0.5, d + 1.15, -0.1, 0.7);
    if (l >= 3) { // tiered fountain
      k.cyl(0.04, 0.06, 0.24, 10, '#dee2e6', { x: -0.3, y: d + 0.15, z: 0.3, surf: 'stone' })
        .cyl(0.1, 0.05, 0.05, 12, '#dee2e6', { x: -0.3, y: d + 0.28, z: 0.3, surf: 'stone' });
    }
    if (l >= 4) island(0.55, d + 1.3, -0.45, 0.8);
    if (l >= 5) k.sphere(0.12, GOLD, { x: 0.1, y: d + 1.35, z: 0.35, surf: 'metal' });
  },
  shop(k, v, l) {
    const col = ['#ff6b6b', '#4dabf7', '#ffd43b'][v % 3];
    const d = platform(k, 0.8);
    for (let i = 0; i < 3; i++) {
      const x = -0.45 + i * 0.45;
      k.box(0.34, 0.24, 0.28, '#fff4e6', { x, y: d + 0.12, z: 0.35, surf: 'plank' })
        .box(0.38, 0.03, 0.34, i % 2 ? '#ffffff' : col, { x, y: d + 0.27, z: 0.4, rx: 0.3, surf: 'cloth' })
        .box(0.22, 0.1, 0.02, GLOW, { x, y: d + 0.14, z: 0.5, glow: true });
    }
    // Docked airship.
    k.sphere(0.3, col, { y: d + 1.0, z: -0.2, sx: 2.3, roof: true, surf: 'cloth' })
      .box(0.36, 0.12, 0.14, '#495057', { y: d + 0.66, z: -0.2, surf: 'metal' })
      .box(0.24, 0.06, 0.02, GLOW, { y: d + 0.66, z: -0.12, glow: true })
      .box(0.02, 0.24, 0.2, col, { x: -0.68, y: d + 1.05, z: -0.2, surf: 'cloth' })
      .cyl(0.015, 0.015, 0.6, 6, DARK, { x: 0.3, y: d + 0.3, z: -0.2, surf: 'metal' });
    if (l >= 2) for (const [x, z] of [[0.55, -0.45], [0.42, -0.55]]) k.box(0.14, 0.14, 0.14, '#c98b54', { x, y: d + 0.07, z, surf: 'plank' });
    if (l >= 3) k.cyl(0.03, 0.03, 0.9, 8, '#dee2e6', { x: -0.6, y: d + 0.45, z: -0.5, surf: 'metal' }).sphere(0.05, GLOW, { x: -0.6, y: d + 0.92, z: -0.5, glow: true });
    if (l >= 4) k.sphere(0.14, '#f1f3f5', { x: 0.55, y: d + 1.45, z: 0.3, sx: 2.2, roof: true, surf: 'cloth' }).box(0.14, 0.05, 0.06, '#495057', { x: 0.55, y: d + 1.28, z: 0.3, surf: 'metal' });
    if (l >= 5) k.box(0.6, 0.14, 0.04, GLOW, { y: d + 1.0, z: 0.1, glow: true });
  },
  factory(k, v, l) {
    const ring = ['#e0a030', '#74c0fc', '#e599f7'][v % 3];
    const d = platform(k, 0.82);
    k.cyl(0.2, 0.28, 0.7, 16, '#adb5bd', { y: d + 0.35, surf: 'metal' })
      .cyl(0.5, 0.5, 0.05, 28, ring, { y: d + 0.45, surf: 'metal' })
      .cyl(0.42, 0.42, 0.05, 28, ring, { y: d + 0.7, surf: 'metal' })
      .sphere(0.16, GLOW, { y: d + 0.86, glow: true });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4;
      k.box(0.03, 0.9, 0.03, '#495057', { x: Math.cos(a) * 0.46, y: d + 0.45, z: Math.sin(a) * 0.46, surf: 'metal' });
    }
    if (l >= 2) for (const x of [-0.62, 0.62]) k.cyl(0.11, 0.11, 0.36, 12, '#dee2e6', { x, y: d + 0.18, z: 0.35, surf: 'metal' }).sphere(0.11, '#dee2e6', { x, y: d + 0.36, z: 0.35, sy: 0.5, surf: 'metal' });
    if (l >= 3) k.cyl(0.36, 0.36, 0.04, 28, ring, { y: d + 0.98, surf: 'metal' });
    if (l >= 4) for (const x of [-0.5, 0.5]) k.cyl(0.012, 0.012, 0.8, 5, '#ffd43b', { x, y: d + 0.4, z: -0.5, surf: 'metal' }).sphere(0.04, GLOW, { x, y: d + 0.82, z: -0.5, glow: true });
    if (l >= 5) k.sphere(0.24, GLOW, { y: d + 1.25, glow: true });
  },
};

// ---------- Pluto: igloos, glowing mushroom farms, observatories and crystal mines ----------
const ICE = '#eef3fa';
const CRYST = '#8fd3ff';
const crystal = (k, x, z, s, col = CRYST, lean = 0) => k.octa(0.12 * s, col, { x, y: 0.2 * s, z, sy: 2.6, rz: lean });
const mushroom = (k, x, z, h, r, col) => k.cyl(0.04 + r * 0.12, 0.06 + r * 0.15, h, 10, '#efe6d8', { x, y: h / 2, z })
  .sphere(r, col, { x, y: h, z, sy: 0.45, glow: true })
  .sphere(r * 0.95, '#f8f0e8', { x, y: h - 0.02, z, sy: 0.25 });

const PLUTO = {
  house(k, v, l) {
    const door = ['#ff922b', '#4dabf7', '#cc5de8'][v % 3];
    k.sphere(0.56, ICE, { y: 0, sy: 0.85, roof: true, surf: 'stone' })
      .cyl(0.21, 0.23, 0.42, 14, ICE, { y: 0.1, z: 0.55, rx: PI / 2, surf: 'stone' })
      .cyl(0.15, 0.15, 0.02, 14, GLOW, { y: 0.12, z: 0.77, rx: PI / 2, glow: true })
      .box(0.05, 0.2, 0.04, door, { x: -0.18, y: 0.1, z: 0.76 })
      .cyl(0.04, 0.05, 0.3, 8, DARK, { x: 0.2, y: 0.5, z: -0.2, surf: 'metal' })
      .sphere(0.04, '#ff8787', { x: 0.2, y: 0.67, z: -0.2, glow: true });
    portholes(k, 0.56, 0.85, 0, 0.26, 3, PI);
    if (l >= 2) for (const x of [-0.5, 0.5]) k.cyl(0.02, 0.02, 0.4, 6, DARK, { x, y: 0.2, z: 0.75, surf: 'metal' }).sphere(0.06, GLOW, { x, y: 0.42, z: 0.75, glow: true });
    if (l >= 3) k.sphere(0.32, ICE, { x: 0.7, y: 0, z: -0.45, sy: 0.85, roof: true, surf: 'stone' }).sphere(0.05, GLOW, { x: 0.7, y: 0.16, z: -0.15, sz: 0.5, glow: true });
    if (l >= 4) {
      k.cyl(0.025, 0.03, 0.5, 8, DARK, { x: -0.6, y: 0.25, z: -0.35, surf: 'metal' })
        .cone(0.22, 0.09, 16, '#dee2e6', { x: -0.6, y: 0.55, z: -0.35, rx: PI - 0.6, surf: 'metal' });
    }
    if (l >= 5) for (let i = 0; i < 3; i++) crystal(k, -0.75 + i * 0.12, 0.45 - i * 0.05, 0.9 + i * 0.3, '#b197fc');
  },
  farm(k, v, l) {
    const cap = ['#b197fc', '#63e6be', '#ff8cc6'][v % 3];
    k.cyl(0.98, 1.0, 0.05, 28, '#c9d4e6', { y: 0.025, roof: true, surf: 'stone' })
      .cyl(0.86, 0.88, 0.06, 28, '#7a6f96', { y: 0.04, surf: 'soil' });
    // Glowing spores scattered over the bed.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.25 + (i % 3) * 0.2;
      k.sphere(0.03, cap, { x: Math.cos(a) * r, y: 0.09, z: Math.sin(a) * r, glow: true });
    }
    mushroom(k, -0.3, -0.2, 0.55, 0.3, cap);
    mushroom(k, 0.3, 0.15, 0.35, 0.2, cap);
    mushroom(k, -0.15, 0.45, 0.22, 0.13, cap);
    k.box(0.5, 0.3, 0.4, '#dee2e6', { x: 0.5, y: 0.15, z: -0.45, surf: 'metal' })
      .box(0.52, 0.12, 0.42, '#c5f6fa', { x: 0.5, y: 0.36, z: -0.45, roof: true, surf: 'glass' })
      .box(0.3, 0.12, 0.02, GLOW, { x: 0.5, y: 0.18, z: -0.24, glow: true });
    if (l >= 2) { mushroom(k, 0.65, 0.5, 0.25, 0.14, cap); mushroom(k, -0.7, 0.25, 0.3, 0.16, cap); }
    if (l >= 3) mushroom(k, 0.1, -0.55, 0.45, 0.22, '#ffd43b');
    if (l >= 4) k.cyl(0.12, 0.12, 0.4, 12, '#ff922b', { x: -0.65, y: 0.2, z: -0.55, surf: 'metal' }).sphere(0.08, GLOW, { x: -0.65, y: 0.45, z: -0.55, glow: true });
    if (l >= 5) mushroom(k, 0, 0, 0.95, 0.42, cap);
  },
  park(k, v, l) {
    k.cyl(1.02, 1.04, 0.06, 32, '#dbe7f5', { y: 0.03, roof: true, surf: 'plain' })
      .cyl(0.36, 0.36, 0.02, 24, '#a5d8ff', { x: -0.35, y: 0.065, z: 0.35, surf: 'glass' });
    crystal(k, 0.4, -0.35, 1.6);
    crystal(k, 0.55, -0.2, 1, CRYST, 0.4);
    crystal(k, 0.28, -0.55, 0.9, '#c5f6fa', -0.4);
    // Snowman.
    k.sphere(0.16, '#ffffff', { x: 0.45, y: 0.15, z: 0.4 })
      .sphere(0.11, '#ffffff', { x: 0.45, y: 0.38, z: 0.4 })
      .cone(0.025, 0.1, 8, '#ff922b', { x: 0.45, y: 0.4, z: 0.52, rx: PI / 2 })
      .cyl(0.08, 0.08, 0.08, 12, '#343a40', { x: 0.45, y: 0.52, z: 0.4 });
    k.cyl(0.02, 0.02, 0.6, 8, DARK, { x: -0.55, y: 0.3, z: -0.4, surf: 'metal' }).sphere(0.08, GLOW, { x: -0.55, y: 0.62, z: -0.4, glow: true });
    if (l >= 2) { crystal(k, -0.75, 0.0, 1.1, '#b197fc'); crystal(k, -0.1, -0.75, 0.8); }
    if (l >= 3) { // ice arch
      k.box(0.1, 0.5, 0.1, '#c5f6fa', { x: 0.75, y: 0.25, z: 0.1, surf: 'glass' })
        .box(0.1, 0.5, 0.1, '#c5f6fa', { x: 0.35, y: 0.25, z: 0.0, surf: 'glass' })
        .box(0.52, 0.1, 0.12, '#c5f6fa', { x: 0.55, y: 0.52, z: 0.05, ry: 0.24, surf: 'glass' });
    }
    if (l >= 4) for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.sphere(0.035, GLOW, { x: -0.35 + Math.cos(a) * 0.42, y: 0.1, z: 0.35 + Math.sin(a) * 0.42, glow: true }); }
    if (l >= 5) crystal(k, -0.1, 0.05, 2.6, '#e5dbff');
  },
  shop(k, v, l) {
    const trim = ['#5f3dc4', '#1971c2', '#c2255c'][v % 3];
    k.cyl(0.46, 0.5, 0.5, 24, '#e9ecef', { y: 0.25, surf: 'plaster' })
      .sphere(0.47, '#ced4da', { y: 0.5, sy: 0.9, roof: true, surf: 'metal' })
      .box(0.14, 0.5, 0.46, '#343a40', { y: 0.72, z: 0.1, rx: -0.5 })
      .cyl(0.06, 0.08, 0.6, 12, '#495057', { y: 0.85, z: 0.35, rx: 0.9, surf: 'metal' })
      .cyl(0.47, 0.47, 0.05, 24, trim, { y: 0.48, surf: 'metal' })
      .box(0.2, 0.3, 0.04, GLOW, { y: 0.17, z: 0.49, glow: true });
    // Trader's sled with crates.
    k.box(0.4, 0.04, 0.22, '#5c4632', { x: 0.7, y: 0.04, z: 0.45, surf: 'plank' })
      .box(0.14, 0.14, 0.14, '#c98b54', { x: 0.62, y: 0.13, z: 0.45, surf: 'plank' })
      .box(0.12, 0.12, 0.12, trim, { x: 0.78, y: 0.12, z: 0.45, surf: 'cloth' });
    if (l >= 2) for (const x of [-0.6, 0.6]) k.cyl(0.02, 0.02, 0.4, 6, DARK, { x, y: 0.2, z: 0.6, surf: 'metal' }).sphere(0.06, GLOW, { x, y: 0.42, z: 0.6, glow: true });
    if (l >= 3) k.cyl(0.015, 0.015, 0.7, 6, DARK, { x: -0.5, y: 0.6, z: -0.4 }).sphere(0.04, '#ff6b6b', { x: -0.5, y: 0.97, z: -0.4, glow: true });
    if (l >= 4) k.cyl(0.24, 0.26, 0.26, 16, '#e9ecef', { x: -0.7, y: 0.13, z: 0.2, surf: 'plaster' }).sphere(0.24, '#ced4da', { x: -0.7, y: 0.26, z: 0.2, sy: 0.85, roof: true, surf: 'metal' });
    if (l >= 5) k.box(0.7, 0.16, 0.04, GLOW, { y: 0.1, z: 0.62, glow: true });
  },
  factory(k, v, l) {
    const rail = '#6c7a8c';
    k.box(1.0, 0.7, 0.6, '#b8c4d6', { x: -0.2, y: 0.35, z: -0.45, surf: 'stone' })
      .box(0.36, 0.4, 0.04, '#1b1f2e', { x: -0.2, y: 0.2, z: -0.14 })
      .box(0.44, 0.06, 0.06, '#8d96a0', { x: -0.2, y: 0.42, z: -0.13, surf: 'metal' })
      .sphere(0.05, GLOW, { x: -0.2, y: 0.48, z: -0.1, glow: true });
    for (const x of [-0.3, -0.1]) k.box(0.03, 0.03, 0.9, rail, { x, y: 0.02, z: 0.3, surf: 'metal' });
    k.box(0.26, 0.14, 0.18, '#868e96', { x: -0.2, y: 0.12, z: 0.4, surf: 'metal' })
      .octa(0.07, CRYST, { x: -0.2, y: 0.22, z: 0.4, sy: 1.6 });
    crystal(k, 0.55, 0.2, 1.3);
    crystal(k, 0.7, -0.05, 0.9, '#b197fc', 0.5);
    crystal(k, 0.45, 0.45, 0.8, CRYST, -0.5);
    if (l >= 2) { crystal(k, -0.75, 0.3, 1); crystal(k, -0.6, 0.55, 0.7, '#b197fc'); }
    if (l >= 3) { // drill tower on the cliff
      k.box(0.05, 0.7, 0.05, '#e0a030', { x: 0.1, y: 1.05, z: -0.55, surf: 'metal' })
        .box(0.24, 0.12, 0.16, '#e0a030', { x: 0.1, y: 1.4, z: -0.55, surf: 'metal' });
    }
    if (l >= 4) k.box(0.1, 0.05, 0.8, DARK, { x: 0.35, y: 0.35, z: -0.05, rx: 0.5, surf: 'metal' });
    if (l >= 5) k.octa(0.22, GLOW, { x: -0.55, y: 0.95, z: -0.45, sy: 1.8, glow: true });
  },
};

// ---------- Venus: stone pagodas on stilts over hot plains, lemon groves under glass, lava parks ----------
const LAVA = '#ff7a1a';
const BASALT = '#4a3a32';
const VENUS = {
  house(k, v, l) {
    const wall = ['#f6e2b8', '#ffd8a8', '#e8dcc8'][v % 3];
    const roof = ['#c2462a', '#2f7a6a', '#7a3aa8'][v % 3];
    for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) k.cyl(0.05, 0.06, 0.3, 8, BASALT, { x, y: 0.15, z, surf: 'stone' });
    k.box(0.9, 0.08, 0.8, BASALT, { y: 0.32, surf: 'stone' })
      .box(0.74, 0.44, 0.64, wall, { y: 0.58, surf: 'plaster' })
      .cone(0.72, 0.3, 4, roof, { y: 0.95, ry: PI / 4, roof: true, surf: 'tile' })
      .box(0.2, 0.18, 0.03, GLOW, { y: 0.58, z: 0.33, glow: true });
    if (l >= 2) k.box(0.5, 0.3, 0.42, wall, { y: 1.2, surf: 'plaster' }).cone(0.5, 0.24, 4, roof, { y: 1.48, ry: PI / 4, roof: true, surf: 'tile' });
    if (l >= 3) for (const x of [-0.5, 0.5]) k.cyl(0.02, 0.02, 0.5, 6, DARK, { x, y: 0.25, z: 0.6, surf: 'metal' }).sphere(0.06, GLOW, { x, y: 0.52, z: 0.6, glow: true });
    if (l >= 4) k.box(0.14, 0.12, 0.03, GLOW, { y: 1.2, z: 0.22, glow: true }).cyl(0.03, 0.03, 0.3, 6, GOLD, { y: 1.72, surf: 'metal' });
    if (l >= 5) k.box(1.0, 0.04, 0.9, '#d9b26a', { y: 0.04, surf: 'stone' }).sphere(0.07, GOLD, { y: 1.9, surf: 'metal' });
  },
  farm(k, v, l) {
    k.cyl(0.9, 0.92, 0.06, 24, BASALT, { y: 0.03, surf: 'stone' })
      .sphere(0.62, '#fff4cc', { y: 0.06, sy: 0.75, roof: true, surf: 'glass' });
    for (const [x, z, s] of [[-0.2, 0, 1], [0.25, 0.15, 0.8], [0.05, -0.3, 0.7]]) {
      k.cyl(0.03, 0.04, 0.25 * s, 6, WOOD, { x, y: 0.12 * s + 0.06, z, surf: 'plank' }).sphere(0.15 * s, '#7ab648', { x, y: 0.32 * s + 0.06, z, surf: 'leaf' })
        .sphere(0.04, '#ffe066', { x: x + 0.08, y: 0.3 * s + 0.06, z: z + 0.08 });
    }
    if (l >= 2) k.cyl(0.08, 0.08, 0.4, 10, STEEL, { x: 0.72, y: 0.2, z: -0.4, surf: 'metal' });
    if (l >= 3) k.sphere(0.32, '#fff4cc', { x: -0.62, y: 0.04, z: 0.5, sy: 0.75, roof: true, surf: 'glass' });
    if (l >= 4) k.box(0.3, 0.2, 0.3, '#e8dcc8', { x: 0.65, y: 0.1, z: 0.45, surf: 'plaster' }).box(0.16, 0.08, 0.02, GLOW, { x: 0.65, y: 0.12, z: 0.61, glow: true });
    if (l >= 5) k.sphere(0.08, GLOW, { y: 0.56, glow: true });
  },
  park(k, v, l) {
    k.cyl(1.0, 1.02, 0.06, 28, '#6a4a32', { y: 0.03, roof: true, surf: 'stone' })
      .cone(0.45, 0.55, 14, BASALT, { x: 0.25, y: 0.3, z: -0.2, surf: 'stone' })
      .cyl(0.12, 0.16, 0.04, 12, LAVA, { x: 0.25, y: 0.56, z: -0.2, glow: true })
      .cyl(0.06, 0.06, 0.62, 6, LAVA, { x: -0.25, y: 0.07, z: 0.3, rx: PI / 2, rz: 0.6, sx: 1.6, glow: true });
    for (const [x, z] of [[-0.6, -0.3], [0.6, 0.4], [-0.1, 0.65]]) k.octa(0.1, '#ffd43b', { x, y: 0.16, z, sy: 1.8 });
    if (l >= 2) k.cone(0.2, 0.3, 10, BASALT, { x: -0.55, y: 0.15, z: 0.4, surf: 'stone' });
    if (l >= 3) k.cyl(0.02, 0.02, 0.5, 6, DARK, { x: 0.65, y: 0.25, z: -0.5, surf: 'metal' }).sphere(0.07, GLOW, { x: 0.65, y: 0.52, z: -0.5, glow: true });
    if (l >= 4) k.box(0.5, 0.04, 0.14, '#c98b54', { x: -0.2, y: 0.25, z: -0.65, surf: 'plank' });
    if (l >= 5) k.sphere(0.1, LAVA, { x: 0.25, y: 0.75, z: -0.2, glow: true });
  },
  shop(k, v, l) {
    const col = ['#e03131', '#f08c00', '#7048e8'][v % 3];
    k.cyl(0.8, 0.82, 0.08, 28, BASALT, { y: 0.04, surf: 'stone' })
      .cyl(0.55, 0.62, 0.55, 20, '#fff4e6', { y: 0.35, surf: 'cloth' })
      .cone(0.7, 0.5, 20, col, { y: 0.87, roof: true, surf: 'cloth' })
      .box(0.24, 0.3, 0.03, GLOW, { y: 0.24, z: 0.6, glow: true });
    if (l >= 2) k.cyl(0.01, 0.01, 0.4, 4, DARK, { y: 1.3 }).box(0.16, 0.1, 0.01, col, { x: 0.08, y: 1.42 });
    if (l >= 3) k.cyl(0.28, 0.32, 0.3, 14, '#fff4e6', { x: 0.65, y: 0.19, z: 0.3, surf: 'cloth' }).cone(0.36, 0.26, 14, '#ffd43b', { x: 0.65, y: 0.47, z: 0.3, roof: true, surf: 'cloth' });
    if (l >= 4) for (let i = 0; i < 5; i++) k.sphere(0.04, GLOW, { x: Math.cos(i * 1.26) * 0.68, y: 0.62, z: Math.sin(i * 1.26) * 0.68, glow: true });
    if (l >= 5) k.box(0.6, 0.14, 0.04, GLOW, { y: 0.1, z: 0.75, glow: true });
  },
  factory(k, v, l) {
    k.box(1.0, 0.5, 0.7, '#8a6a52', { x: -0.1, y: 0.25, z: -0.2, surf: 'brick' })
      .cyl(0.1, 0.14, 1.1, 12, BASALT, { x: 0.45, y: 0.55, z: -0.4, surf: 'brick' })
      .cyl(0.12, 0.12, 0.06, 12, LAVA, { x: 0.45, y: 1.1, z: -0.4, glow: true })
      .box(0.4, 0.16, 0.03, GLOW, { x: -0.1, y: 0.25, z: 0.16, glow: true })
      .cyl(0.25, 0.3, 0.12, 16, LAVA, { x: 0.3, y: 0.06, z: 0.45, glow: true });
    if (l >= 2) k.cyl(0.07, 0.1, 0.8, 10, BASALT, { x: -0.55, y: 0.4, z: -0.45, surf: 'brick' });
    if (l >= 3) k.box(0.1, 0.06, 0.8, DARK, { x: 0.1, y: 0.45, z: 0.15, rx: 0.4, surf: 'metal' });
    if (l >= 4) k.cyl(0.18, 0.18, 0.5, 14, '#cfd5db', { x: -0.6, y: 0.25, z: 0.45, surf: 'metal' });
    if (l >= 5) k.sphere(0.16, LAVA, { x: 0.3, y: 0.2, z: 0.45, glow: true });
  },
};

// ---------- Saturn: ring-shaped homes on floating discs over pale clouds ----------
const SATURN = {
  house(k, v, l) {
    const c = ['#e9d8ff', '#ffe8cc', '#d0ebff'][v % 3];
    const d = platform(k, 0.7);
    k.sphere(0.36, c, { y: d + 0.24, sy: 0.7, surf: 'plaster' })
      .cyl(0.56, 0.56, 0.04, 28, '#b197fc', { y: d + 0.26, roof: true, surf: 'metal' })
      .box(0.14, 0.14, 0.04, GLOW, { y: d + 0.2, z: 0.35, glow: true });
    if (l >= 2) k.cyl(0.44, 0.44, 0.03, 28, '#ffd8a8', { y: d + 0.4, rz: 0.25, roof: true, surf: 'metal' });
    if (l >= 3) k.sphere(0.18, c, { x: 0.5, y: d + 0.5, z: -0.3, sy: 0.7, surf: 'plaster' }).sphere(0.04, GLOW, { x: 0.5, y: d + 0.52, z: -0.12, glow: true });
    if (l >= 4) k.cyl(0.012, 0.012, 0.4, 5, DARK, { y: d + 0.65 }).sphere(0.05, GLOW, { y: d + 0.87, glow: true });
    if (l >= 5) k.cyl(0.62, 0.62, 0.03, 28, GOLD, { y: d + 0.18, rz: -0.3, roof: true, surf: 'metal' });
  },
  farm(k, v, l) {
    const d = platform(k, 0.78);
    for (const [x, z, s] of [[-0.25, 0, 1], [0.3, -0.2, 0.8], [0.15, 0.4, 0.6]]) {
      k.sphere(0.22 * s, '#c5f6fa', { x, y: d + 0.25 * s, z, roof: true, surf: 'glass' }).sphere(0.08 * s, '#9775fa', { x, y: d + 0.25 * s, z, glow: true });
    }
    if (l >= 2) k.cyl(0.03, 0.03, 0.6, 6, DARK, { x: -0.55, y: d + 0.3, z: -0.4, surf: 'metal' });
    if (l >= 3) k.sphere(0.16, '#c5f6fa', { x: -0.5, y: d + 0.2, z: 0.4, roof: true, surf: 'glass' });
    if (l >= 4) k.cyl(0.1, 0.12, 0.5, 12, '#adb5bd', { x: 0.55, y: d + 0.25, z: 0.35, surf: 'metal' });
    if (l >= 5) k.sphere(0.12, GLOW, { y: d + 0.75, glow: true });
  },
  park(k, v, l) {
    const d = platform(k, 0.86);
    k.cyl(0.8, 0.8, 0.04, 28, '#f3d9fa', { y: d, roof: true, surf: 'grass' });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26, r = 0.45;
      k.cyl(0.03, 0.05, 0.3 + (i % 2) * 0.15, 6, '#ff8cc6', { x: Math.cos(a) * r, y: d + 0.15, z: Math.sin(a) * r, rz: 0.2 })
        .sphere(0.07, '#ffd8f0', { x: Math.cos(a) * r, y: d + 0.34 + (i % 2) * 0.15, z: Math.sin(a) * r, surf: 'leaf' });
    }
    if (l >= 2) k.sphere(0.12, '#ffd8a8', { y: d + 0.9, surf: 'stone' });
    if (l >= 3) k.cyl(0.22, 0.22, 0.02, 20, '#74c0fc', { y: d + 0.03 });
    if (l >= 4) k.cyl(0.25, 0.25, 0.02, 24, GOLD, { y: d + 0.9, rx: 0.4, surf: 'metal' });
    if (l >= 5) k.sphere(0.06, GLOW, { y: d + 0.9, glow: true });
  },
  shop(k, v, l) {
    const col = ['#b197fc', '#ffa94d', '#63e6be'][v % 3];
    const d = platform(k, 0.8);
    k.cyl(0.4, 0.46, 0.4, 20, '#f8f0fc', { y: d + 0.2, surf: 'metal' })
      .sphere(0.42, col, { y: d + 0.4, sy: 0.5, roof: true, surf: 'metal' })
      .cyl(0.7, 0.7, 0.03, 32, col, { y: d + 0.42, roof: true, surf: 'metal' })
      .box(0.2, 0.16, 0.03, GLOW, { y: d + 0.16, z: 0.45, glow: true });
    if (l >= 2) k.box(0.14, 0.14, 0.14, '#c98b54', { x: 0.55, y: d + 0.07, z: 0.4, surf: 'plank' });
    if (l >= 3) k.cyl(0.015, 0.015, 0.6, 6, DARK, { x: -0.5, y: d + 0.3, z: -0.4 }).sphere(0.05, GLOW, { x: -0.5, y: d + 0.62, z: -0.4, glow: true });
    if (l >= 4) k.sphere(0.12, '#f1f3f5', { x: 0.5, y: d + 1.0, z: -0.3, sx: 2, roof: true, surf: 'cloth' });
    if (l >= 5) k.cyl(0.55, 0.55, 0.02, 32, GLOW, { y: d + 0.62, glow: true });
  },
  factory(k, v, l) {
    const d = platform(k, 0.82);
    k.sphere(0.32, '#adb5bd', { y: d + 0.4, surf: 'metal' })
      .cyl(0.6, 0.6, 0.05, 32, '#e599f7', { y: d + 0.4, rx: 0.4, surf: 'metal' })
      .sphere(0.12, GLOW, { y: d + 0.75, glow: true });
    for (let i = 0; i < 3; i++) { const a = i * 2.1; k.box(0.03, 0.4, 0.03, '#495057', { x: Math.cos(a) * 0.3, y: d + 0.2, z: Math.sin(a) * 0.3, surf: 'metal' }); }
    if (l >= 2) k.cyl(0.1, 0.1, 0.36, 12, '#dee2e6', { x: 0.6, y: d + 0.18, z: 0.35, surf: 'metal' });
    if (l >= 3) k.cyl(0.5, 0.5, 0.04, 32, '#ffd8a8', { y: d + 0.45, rx: -0.5, surf: 'metal' });
    if (l >= 4) k.cyl(0.1, 0.1, 0.36, 12, '#dee2e6', { x: -0.6, y: d + 0.18, z: 0.35, surf: 'metal' });
    if (l >= 5) k.sphere(0.2, GLOW, { y: d + 1.0, glow: true });
  },
};

// ---------- Europa: pressure jars on the ice, squid farms in ice holes, shell gardens ----------
const EUROPA = {
  house(k, v, l) {
    const c = ['#e3fafc', '#e7f5ff', '#f3f0ff'][v % 3];
    k.cyl(0.5, 0.55, 0.62, 20, c, { y: 0.31, surf: 'metal' })
      .sphere(0.5, '#a5d8ff', { y: 0.62, sy: 0.55, roof: true, surf: 'glass' })
      .cyl(0.52, 0.52, 0.06, 20, '#1098ad', { y: 0.64, surf: 'metal' })
      .box(0.2, 0.26, 0.04, GLOW, { y: 0.24, z: 0.53, glow: true });
    portholes(k, 0.52, 1, 0, 0.42, 3, PI);
    if (l >= 2) k.cyl(0.02, 0.02, 0.4, 6, DARK, { x: 0.5, y: 0.2, z: 0.55, surf: 'metal' }).sphere(0.05, GLOW, { x: 0.5, y: 0.42, z: 0.55, glow: true });
    if (l >= 3) k.cyl(0.25, 0.28, 0.36, 16, c, { x: 0.7, y: 0.18, z: -0.35, surf: 'metal' }).sphere(0.25, '#a5d8ff', { x: 0.7, y: 0.36, z: -0.35, sy: 0.55, roof: true, surf: 'glass' });
    if (l >= 4) k.cone(0.2, 0.09, 16, '#dee2e6', { x: -0.55, y: 0.6, z: -0.35, rx: PI - 0.6, surf: 'metal' });
    if (l >= 5) for (let i = 0; i < 3; i++) crystal(k, -0.75 + i * 0.12, 0.5, 0.8 + i * 0.2, '#66d9e8');
  },
  farm(k, v, l) {
    k.cyl(0.95, 0.98, 0.05, 28, '#dbe7f5', { y: 0.025, roof: true, surf: 'stone' })
      .cyl(0.6, 0.6, 0.02, 28, '#1864ab', { y: 0.055, surf: 'glass' });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      k.cyl(0.02, 0.03, 0.35, 6, '#ff8cc6', { x: Math.cos(a) * 0.3, y: 0.2, z: Math.sin(a) * 0.3, rz: Math.cos(a) * 0.4, rx: -Math.sin(a) * 0.4, glow: true });
    }
    k.sphere(0.14, '#ff8cc6', { y: 0.32, sy: 1.3, glow: true });
    if (l >= 2) k.box(0.4, 0.26, 0.34, '#e3fafc', { x: 0.6, y: 0.13, z: -0.5, surf: 'metal' });
    if (l >= 3) k.cyl(0.25, 0.25, 0.02, 20, '#1864ab', { x: -0.6, y: 0.055, z: 0.45, surf: 'glass' });
    if (l >= 4) k.cyl(0.03, 0.03, 0.7, 6, DARK, { x: -0.6, y: 0.35, z: -0.5, surf: 'metal' }).sphere(0.06, GLOW, { x: -0.6, y: 0.72, z: -0.5, glow: true });
    if (l >= 5) k.sphere(0.2, '#c77dff', { y: 0.5, sy: 1.2, glow: true });
  },
  park(k, v, l) {
    k.cyl(1.02, 1.04, 0.06, 32, '#e3f2fb', { y: 0.03, roof: true, surf: 'plain' });
    const shell = (x, z, s, c) => k.sphere(0.2 * s, c, { x, y: 0.06, z, sy: 0.5, sx: 1.2, surf: 'stone' });
    shell(0.35, -0.3, 1.4, '#ffd8e8');
    shell(-0.4, 0.3, 1, '#fff0d8');
    shell(0.1, 0.5, 0.8, '#e8e0ff');
    crystal(k, -0.5, -0.4, 1.3, '#66d9e8');
    if (l >= 2) crystal(k, 0.65, 0.2, 1, '#a5d8ff');
    if (l >= 3) k.cyl(0.3, 0.3, 0.02, 24, '#1864ab', { x: -0.1, y: 0.065, z: -0.05, surf: 'glass' });
    if (l >= 4) for (let i = 0; i < 5; i++) { const a = i * 1.26; k.sphere(0.035, GLOW, { x: -0.1 + Math.cos(a) * 0.35, y: 0.1, z: -0.05 + Math.sin(a) * 0.35, glow: true }); }
    if (l >= 5) crystal(k, -0.1, -0.05, 2.4, '#e5dbff');
  },
  shop(k, v, l) {
    const trim = ['#1098ad', '#f76707', '#5f3dc4'][v % 3];
    k.box(0.9, 0.06, 0.6, '#8d96a0', { y: 0.03, surf: 'metal' })
      .box(0.6, 0.4, 0.4, '#e3fafc', { x: -0.1, y: 0.26, surf: 'metal' })
      .box(0.62, 0.06, 0.42, trim, { x: -0.1, y: 0.49, roof: true, surf: 'metal' })
      .box(0.24, 0.16, 0.03, GLOW, { x: -0.1, y: 0.26, z: 0.21, glow: true })
      .cyl(0.03, 0.03, 0.9, 6, DARK, { x: 0.4, y: 0.45, z: -0.1, surf: 'metal' })
      .box(0.5, 0.03, 0.03, DARK, { x: 0.2, y: 0.88, z: -0.1, surf: 'metal' });
    if (l >= 2) k.box(0.14, 0.14, 0.14, trim, { x: 0.55, y: 0.13, z: 0.4, surf: 'cloth' });
    if (l >= 3) k.cyl(0.01, 0.01, 0.3, 4, DARK, { x: 0.0, y: 0.73, z: -0.1 }).box(0.06, 0.06, 0.06, '#ffd43b', { x: 0.0, y: 0.56, z: -0.1 });
    if (l >= 4) k.box(0.4, 0.3, 0.3, '#e3fafc', { x: -0.55, y: 0.15, z: 0.45, surf: 'metal' });
    if (l >= 5) k.box(0.6, 0.12, 0.04, GLOW, { y: 0.1, z: 0.62, glow: true });
  },
  factory(k, v, l) {
    k.cyl(0.35, 0.4, 0.5, 18, '#ced4da', { x: -0.2, y: 0.25, z: -0.2, surf: 'metal' })
      .cyl(0.08, 0.08, 1.1, 10, '#495057', { x: 0.35, y: 0.55, z: -0.3, surf: 'metal' })
      .box(0.3, 0.12, 0.2, '#e0a030', { x: 0.35, y: 1.1, z: -0.3, surf: 'metal' })
      .cyl(0.3, 0.3, 0.02, 20, '#1864ab', { x: 0.3, y: 0.02, z: 0.4, surf: 'glass' })
      .box(0.24, 0.12, 0.03, GLOW, { x: -0.2, y: 0.25, z: 0.18, glow: true });
    crystal(k, 0.65, 0.1, 1, '#66d9e8');
    if (l >= 2) crystal(k, -0.65, 0.4, 0.8, '#a5d8ff');
    if (l >= 3) k.cyl(0.2, 0.2, 0.4, 14, '#dee2e6', { x: -0.6, y: 0.2, z: -0.55, surf: 'metal' });
    if (l >= 4) k.box(0.1, 0.05, 0.7, DARK, { x: 0.1, y: 0.4, z: 0.1, rx: 0.5, surf: 'metal' });
    if (l >= 5) k.octa(0.2, GLOW, { x: -0.2, y: 0.8, z: -0.2, sy: 1.6, glow: true });
  },
};

// ---------- civic buildings (stage 6): one design, the planet's palette and footing ----------
// pal: walls, roof, trim; floating planets put everything on a sky platform.
const CIVIC_PAL = {
  earth:   ['#fff3d6', '#d9604f', '#4d7fc4'], mars:  ['#ece6dc', '#c2562e', '#f76707'],
  jupiter: ['#fff4e6', '#4dabf7', '#ff922b'], pluto: ['#eef3fa', '#7048e8', '#1c7ed6'],
  venus:   ['#f6e2b8', '#c2462a', '#7a3aa8'], saturn: ['#f8f0fc', '#b197fc', '#ffa94d'],
  europa:  ['#e3fafc', '#1098ad', '#f76707'],
};
const FLOATING = new Set(['jupiter', 'saturn']);
const footing = (k, planet, r = 0.82) => (FLOATING.has(planet) ? platform(k, r) : (k.box(r * 2.1, 0.08, r * 1.9, STONE, { y: 0.04, surf: 'stone' }), 0.08));

const CIVIC = {
  school(k, v, l, planet) {
    const [w, r, tr] = CIVIC_PAL[planet] || CIVIC_PAL.earth;
    const d = footing(k, planet);
    k.box(1.2, 0.5, 0.6, w, { y: d + 0.25, z: -0.1, surf: 'plaster' })
      .box(1.26, 0.06, 0.66, r, { y: d + 0.53, z: -0.1, roof: true, surf: 'tile' })
      .box(0.3, 0.3, 0.3, w, { y: d + 0.71, z: -0.1, surf: 'plaster' })
      .cone(0.28, 0.24, 4, r, { y: d + 0.98, z: -0.1, ry: PI / 4, roof: true, surf: 'tile' })
      .cyl(0.09, 0.09, 0.02, 16, '#f8f9fa', { y: d + 0.74, z: 0.06, rx: PI / 2 })
      .box(0.22, 0.3, 0.04, WOOD, { y: d + 0.15, z: 0.21, surf: 'plank' });
    for (const x of [-0.42, -0.22, 0.22, 0.42]) k.box(0.14, 0.16, 0.03, GLOW, { x, y: d + 0.3, z: 0.21, glow: true });
    if (l >= 2) k.cyl(0.015, 0.015, 0.7, 6, '#adb5bd', { x: 0.75, y: d + 0.35, z: 0.45, surf: 'metal' }).box(0.2, 0.12, 0.01, tr, { x: 0.86, y: d + 0.62, z: 0.45 });
    if (l >= 3) k.box(0.4, 0.4, 0.5, w, { x: -0.75, y: d + 0.2, z: 0.15, surf: 'plaster' }).box(0.44, 0.05, 0.54, r, { x: -0.75, y: d + 0.42, z: 0.15, roof: true, surf: 'tile' });
    if (l >= 4) k.sphere(0.14, '#ced4da', { x: 0.4, y: d + 0.56, z: -0.2, sy: 0.8, surf: 'metal' }).cyl(0.03, 0.04, 0.18, 6, DARK, { x: 0.4, y: d + 0.68, z: -0.1, rx: 0.8, surf: 'metal' });
    if (l >= 5) k.sphere(0.06, GOLD, { y: d + 1.15, z: -0.1, surf: 'metal' });
  },
  hospital(k, v, l, planet) {
    const [w, r] = CIVIC_PAL[planet] || CIVIC_PAL.earth;
    const d = footing(k, planet);
    k.box(0.9, 0.8, 0.7, w, { y: d + 0.4, surf: 'plaster' })
      .box(0.94, 0.05, 0.74, r, { y: d + 0.82, roof: true, surf: 'metal' })
      .box(0.24, 0.07, 0.03, '#e03131', { y: d + 0.62, z: 0.36 })
      .box(0.07, 0.24, 0.03, '#e03131', { y: d + 0.62, z: 0.36 })
      .box(0.3, 0.26, 0.04, GLOW, { y: d + 0.15, z: 0.36, glow: true });
    for (const x of [-0.3, 0.3]) k.box(0.16, 0.14, 0.03, GLOW, { x, y: d + 0.42, z: 0.36, glow: true });
    if (l >= 2) k.box(0.5, 0.04, 0.3, r, { y: d + 0.32, z: 0.5, roof: true, surf: 'metal' });
    if (l >= 3) k.box(0.5, 0.55, 0.5, w, { x: 0.7, y: d + 0.28, z: -0.15, surf: 'plaster' }).box(0.14, 0.12, 0.03, GLOW, { x: 0.7, y: d + 0.3, z: 0.11, glow: true });
    if (l >= 4) k.cyl(0.22, 0.22, 0.02, 20, '#f8f9fa', { y: d + 0.86 }).box(0.14, 0.01, 0.04, '#e03131', { y: d + 0.875 });
    if (l >= 5) k.box(0.36, 0.22, 0.2, '#f8f9fa', { x: -0.62, y: d + 0.11, z: 0.45, surf: 'metal' }).sphere(0.05, '#4dabf7', { x: -0.62, y: d + 0.26, z: 0.45, glow: true });
  },
  power(k, v, l, planet) {
    const [w, , tr] = CIVIC_PAL[planet] || CIVIC_PAL.earth;
    const d = footing(k, planet);
    k.cyl(0.3, 0.42, 0.9, 20, '#dee2e6', { x: -0.3, y: d + 0.45, z: -0.2, surf: 'plaster' })
      .box(0.6, 0.45, 0.5, w, { x: 0.35, y: d + 0.22, z: 0.1, surf: 'metal' })
      .box(0.3, 0.1, 0.03, GLOW, { x: 0.35, y: d + 0.25, z: 0.36, glow: true })
      .box(0.12, 0.24, 0.03, '#ffd43b', { x: 0.35, y: d + 0.6, z: 0.35, rz: 0.3 });
    if (l >= 2) k.cyl(0.25, 0.34, 0.7, 20, '#dee2e6', { x: -0.55, y: d + 0.35, z: 0.45, surf: 'plaster' });
    if (l >= 3) for (const x of [0.75, 0.95]) k.box(0.03, 0.9, 0.03, '#868e96', { x, y: d + 0.45, z: -0.45, surf: 'metal' });
    if (l >= 4) k.box(0.5, 0.03, 0.03, '#868e96', { x: 0.85, y: d + 0.85, z: -0.45, surf: 'metal' }).sphere(0.05, tr, { x: 0.85, y: d + 0.95, z: -0.45, glow: true });
    if (l >= 5) k.sphere(0.12, GLOW, { x: -0.3, y: d + 0.95, z: -0.2, glow: true });
  },
  port(k, v, l, planet) {
    const [w, r, tr] = CIVIC_PAL[planet] || CIVIC_PAL.earth;
    const d = footing(k, planet, 0.9);
    k.cyl(0.62, 0.66, 0.06, 28, '#5c6370', { y: d + 0.03, surf: 'stone' })
      .cyl(0.5, 0.5, 0.012, 28, '#ffd43b', { y: d + 0.065 })
      .box(0.4, 0.3, 0.3, w, { x: -0.65, y: d + 0.15, z: 0.45, surf: 'metal' })
      .box(0.24, 0.1, 0.03, GLOW, { x: -0.65, y: d + 0.16, z: 0.61, glow: true });
    rocket(k, 0, 0, 0.9, tr);
    if (l >= 2) k.cyl(0.07, 0.09, 0.8, 10, w, { x: 0.7, y: d + 0.4, z: -0.4, surf: 'metal' }).cyl(0.16, 0.12, 0.12, 12, GLOW, { x: 0.7, y: d + 0.86, z: -0.4, glow: true });
    if (l >= 3) k.cone(0.22, 0.12, 16, '#dee2e6', { x: -0.6, y: d + 0.5, z: -0.4, rx: PI - 0.6, surf: 'metal' });
    if (l >= 4) rocket(k, 0.62, 0.4, 0.5, r);
    if (l >= 5) for (let i = 0; i < 6; i++) k.sphere(0.03, GLOW, { x: Math.cos(i * 1.05) * 0.56, y: d + 0.08, z: Math.sin(i * 1.05) * 0.56, glow: true });
  },
  // The wonder: a big plaza and a monument of the planet's own (WONDER_ICONS in config).
  wonder(k, v, l, planet) {
    const [w, r, tr] = CIVIC_PAL[planet] || CIVIC_PAL.earth;
    const d = footing(k, planet, 0.95);
    k.cyl(0.85, 0.95, 0.16, 32, '#e9ecef', { y: d + 0.08, surf: 'stone' })
      .cyl(0.7, 0.75, 0.12, 32, w, { y: d + 0.22, surf: 'stone' });
    const y = d + 0.28;
    const tops = {
      earth: () => k.box(0.36, 0.5, 0.36, '#8ce99a', { y: y + 0.25, surf: 'stone' }).cyl(0.13, 0.18, 0.8, 14, '#63c48a', { y: y + 0.9, surf: 'metal' })
        .sphere(0.14, '#63c48a', { y: y + 1.38, surf: 'metal' }).cone(0.18, 0.14, 7, '#63c48a', { y: y + 1.55, surf: 'metal' })
        .cyl(0.03, 0.03, 0.4, 6, '#63c48a', { x: 0.16, y: y + 1.55, rz: -0.3, surf: 'metal' }).sphere(0.07, GLOW, { x: 0.24, y: y + 1.78, glow: true }),
      mars: () => k.box(0.42, 1.1, 0.34, '#a5583a', { y: y + 0.55, surf: 'stone' }).box(0.46, 0.3, 0.4, '#a5583a', { y: y + 1.25, z: 0.03, surf: 'stone' })
        .box(0.3, 0.06, 0.06, '#5c2c1e', { y: y + 1.2, z: 0.24 }).box(0.08, 0.08, 0.04, GLOW, { x: -0.1, y: y + 1.32, z: 0.23, glow: true })
        .box(0.08, 0.08, 0.04, GLOW, { x: 0.1, y: y + 1.32, z: 0.23, glow: true }),
      jupiter: () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.sphere(0.07, GLOW, { x: Math.cos(a) * 0.55, y: y + 0.75 + Math.sin(a) * 0.55, z: 0, glow: true }); }
        k.cyl(0.55, 0.55, 0.04, 32, tr, { y: y + 0.75, rx: PI / 2, surf: 'metal' }).cyl(0.45, 0.45, 0.06, 32, '#1b1f2e', { y: y + 0.75, rx: PI / 2 })
          .box(0.06, 0.8, 0.06, DARK, { x: -0.2, y: y + 0.4, rz: 0.25, surf: 'metal' }).box(0.06, 0.8, 0.06, DARK, { x: 0.2, y: y + 0.4, rz: -0.25, surf: 'metal' }); },
      pluto: () => k.octa(0.3, '#99e9f2', { y: y + 0.75, sy: 2.6 }).octa(0.14, '#e5dbff', { x: 0.3, y: y + 0.35, sy: 2.2, rz: -0.4 })
        .octa(0.14, '#b197fc', { x: -0.3, y: y + 0.3, sy: 2.2, rz: 0.4 }).sphere(0.1, GLOW, { y: y + 1.6, glow: true }),
      venus: () => k.cyl(0.04, 0.05, 0.6, 8, '#2f9e44', { y: y + 0.3 })
        .sphere(0.26, '#ff6b9a', { x: 0.2, y: y + 0.75, sx: 0.6, rz: -0.5, surf: 'leaf' }).sphere(0.26, '#ff6b9a', { x: -0.2, y: y + 0.75, sx: 0.6, rz: 0.5, surf: 'leaf' })
        .sphere(0.26, '#ff8cc6', { y: y + 0.75, z: 0.2, sz: 0.6, rx: 0.5, surf: 'leaf' }).sphere(0.26, '#ff8cc6', { y: y + 0.75, z: -0.2, sz: 0.6, rx: -0.5, surf: 'leaf' })
        .sphere(0.12, '#ffd43b', { y: y + 0.82, glow: true }),
      saturn: () => k.cyl(0.05, 0.08, 0.5, 8, DARK, { y: y + 0.25, surf: 'metal' }).sphere(0.36, '#f4e0b0', { y: y + 0.85, surf: 'metal' })
        .cyl(0.72, 0.72, 0.03, 40, '#d9c09a', { y: y + 0.85, rz: 0.35, roof: true, surf: 'metal' }).cyl(0.55, 0.55, 0.035, 40, GOLD, { y: y + 0.85, rz: 0.35, surf: 'metal' }),
      europa: () => k.sphere(0.34, '#4dabf7', { y: y + 0.45, sx: 1.6, surf: 'metal' }).cone(0.22, 0.4, 4, '#4dabf7', { x: -0.62, y: y + 0.55, rz: PI / 2, sx: 0.4, surf: 'metal' })
        .sphere(0.05, '#1b1f2e', { x: 0.4, y: y + 0.52, z: 0.25 }).cyl(0.02, 0.06, 0.5, 8, '#a5d8ff', { x: 0.2, y: y + 0.95, glow: true }),
    };
    (tops[planet] || tops.earth)();
    if (l >= 2) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.cyl(0.04, 0.05, 0.5, 8, r, { x: Math.cos(a) * 0.78, y: d + 0.25, z: Math.sin(a) * 0.78, surf: 'stone' }); }
    if (l >= 3) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.sphere(0.06, GLOW, { x: Math.cos(a) * 0.78, y: d + 0.55, z: Math.sin(a) * 0.78, glow: true }); }
    if (l >= 4) flowers(k, -0.55, 0.62, 8, 0.12, 0, d + 0.18);
    if (l >= 5) k.cyl(0.88, 0.88, 0.02, 40, GOLD, { y: d + 0.17, surf: 'metal' });
  },
};

const MODEL_SETS = { earth: MODELS, mars: MARS, jupiter: JUPITER, pluto: PLUTO, venus: VENUS, saturn: SATURN, europa: EUROPA };

const cache = new Map();

// planet: config PLANETS id; every planet builds its own civilisation.
export function buildingGeometry(type, variant, level = 1, planet = 'earth') {
  const key = `${planet}-${type}${variant}-${level}`;
  if (!cache.has(key)) {
    const k = createKit();
    if (CIVIC[type]) CIVIC[type](k, variant, level, planet);
    else (MODEL_SETS[planet] || MODELS)[type](k, variant, level);
    const g = k.done();
    // Highest point of the model, so the level-5 star can float just above it.
    g.top = Math.max(...[g.body, g.roof, g.glow].filter(Boolean).map((x) => { x.computeBoundingBox(); return x.boundingBox.max.y; }));
    cache.set(key, g);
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
