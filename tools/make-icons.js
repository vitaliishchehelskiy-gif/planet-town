// Makes assets/buildings.webp: every building of every planet photographed from its own 3D model.
//   node tools/make-icons.js      (needs Playwright with Chromium, Python with Pillow)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), http = require('http'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..');
const CELL = 112;   // px per building in the sheet

const page = async ({ cell }) => {
  const THREE = await import('/src/vendor/three.module.min.js');
  const { buildingGeometry } = await import('/src/render/models.js');
  const { patchSurface } = await import('/src/render/surface.js');
  const { BUILDING_SHEET: sheet } = await import('/src/ui/icons.js');
  const S = cell * 4;                       // drawn large, scaled down
  const canvas = document.createElement('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(S, S, false);
  gl.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff4dc', 3.1);
  sun.position.set(3, 6, 6);
  scene.add(new THREE.HemisphereLight('#ffffff', '#9aa6d8', 2.5), sun);
  const body = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const glow = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffc06a', emissiveIntensity: 0.25 }));
  const out = document.createElement('canvas');
  const rows = Math.ceil(sheet.names.length / sheet.cols);
  out.width = sheet.cols * cell; out.height = rows * cell;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const flat = document.createElement('canvas'); flat.width = flat.height = S;   // the silhouette, for the outline
  const fc = flat.getContext('2d');
  sheet.names.forEach((name, i) => {
    const p = name.split('-');
    const g = buildingGeometry(p.at(-1), 0, p.at(-1) === 'wonder' ? 3 : 2, p.length > 2 ? p[1] : 'earth');
    const group = new THREE.Group();
    group.add(new THREE.Mesh(g.body, body));
    if (g.roof) group.add(new THREE.Mesh(g.roof, body));
    if (g.glow) group.add(new THREE.Mesh(g.glow, glow));
    scene.add(group);
    // Camera three-quarters from the front, slightly above; framed by the model's own points.
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    cam.position.set(5, 4.6, 9);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const lo = new THREE.Vector2(1e9, 1e9), hi = new THREE.Vector2(-1e9, -1e9), v = new THREE.Vector3();
    for (const m of group.children) {
      const a = m.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(cam.matrixWorldInverse); lo.min(v); hi.max(v); }
    }
    const half = Math.max(hi.x - lo.x, hi.y - lo.y) / 2 * 1.09, cx = (lo.x + hi.x) / 2, cy = (lo.y + hi.y) / 2;
    Object.assign(cam, { left: cx - half, right: cx + half, bottom: cy - half, top: cy + half });
    cam.updateProjectionMatrix();
    gl.render(scene, cam);
    scene.remove(group);
    fc.globalCompositeOperation = 'source-over';
    fc.clearRect(0, 0, S, S);
    fc.drawImage(canvas, 0, 0);
    fc.globalCompositeOperation = 'source-in';
    fc.fillStyle = '#3a2f63';
    fc.fillRect(0, 0, S, S);
    const x = (i % sheet.cols) * cell, y = Math.floor(i / sheet.cols) * cell, w = 2.2;
    for (let a = 0; a < 16; a++) ctx.drawImage(flat, x + w * Math.cos(a * Math.PI / 8), y + w * Math.sin(a * Math.PI / 8), cell, cell);
    ctx.drawImage(canvas, x, y, cell, cell);
  });
  return out.toDataURL('image/png');
};

(async () => {
  const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
  const server = http.createServer((q, a) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (q.url === '/') { a.setHeader('content-type', 'text/html'); a.end('<!DOCTYPE html>'); return; }
    if (!f.startsWith(root) || !fs.existsSync(f)) { a.statusCode = 404; a.end(); return; }
    a.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
    a.end(fs.readFileSync(f));
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await browser.newPage();
    p.on('pageerror', (e) => console.error(e.message));
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const png = path.join(os.tmpdir(), `buildings-${process.pid}.png`);
    fs.writeFileSync(png, Buffer.from((await p.evaluate(page, { cell: CELL })).split(',')[1], 'base64'));
    const out = path.join(root, 'assets', 'buildings.webp');
    execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], quality=88, method=6)', png, out]);
    fs.unlinkSync(png);
    console.log(out, fs.statSync(out).size);
  } finally { await browser.close(); server.close(); }
})();
