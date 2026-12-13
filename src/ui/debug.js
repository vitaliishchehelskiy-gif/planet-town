// Hidden debug panel (only with DEBUG_MODE): ~ key on PC, triple tap in the top-left corner on a phone.
// actions: [{ label, run }] — run() may return a short status text shown under the buttons.
// setInfo(text) shows a live line above the buttons.
const CORNER_PX = 80;
const TRIPLE_MS = 600;

const CSS = `
.dbg { position: fixed; left: 50%; top: calc(10px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 50;
  width: min(320px, calc(100% - 20px)); box-sizing: border-box; padding: 10px; border-radius: 16px;
  background: rgba(20, 16, 40, 0.92); color: #fff; font: 600 14px system-ui, sans-serif; pointer-events: auto; }
.dbg[hidden] { display: none; }
.dbg-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.dbg-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.dbg button { min-height: 44px; border: 0; border-radius: 10px; background: #4c3d8f; color: #fff; font: inherit; cursor: pointer; }
.dbg button:active { transform: scale(0.96); }
.dbg .dbg-close { min-height: 36px; width: 36px; background: transparent; font-size: 18px; }
.dbg-status { margin-top: 8px; min-height: 18px; font-size: 13px; opacity: 0.8; }
`;

export function createDebug(actions) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const box = document.createElement('div');
  box.className = 'dbg';
  box.hidden = true;
  const head = document.createElement('div');
  head.className = 'dbg-head';
  head.textContent = '🛠 Debug';
  const close = document.createElement('button');
  close.className = 'dbg-close';
  close.textContent = '✕';
  close.addEventListener('click', () => toggle(false));
  head.append(close);
  const grid = document.createElement('div');
  grid.className = 'dbg-grid';
  const status = document.createElement('div');
  status.className = 'dbg-status';
  for (const a of actions) {
    const b = document.createElement('button');
    b.textContent = a.label;
    b.addEventListener('click', () => { status.textContent = a.run() || '✓ ' + a.label; });
    grid.append(b);
  }
  const info = document.createElement('div');
  info.className = 'dbg-status';
  box.append(head, info, grid, status);
  // Taps inside the panel must not reach the planet.
  for (const ev of ['pointerdown', 'pointerup', 'wheel']) box.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(box);

  function toggle(on = box.hidden) {
    box.hidden = !on;
    if (on) status.textContent = '';
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote' || e.key === '~' || e.key === '`') { e.preventDefault(); toggle(); }
  });

  let taps = [];
  window.addEventListener('pointerdown', (e) => {
    if (e.clientX > CORNER_PX || e.clientY > CORNER_PX) { taps = []; return; }
    const now = performance.now();
    taps = taps.filter((t) => now - t < TRIPLE_MS);
    taps.push(now);
    if (taps.length >= 3) { taps = []; toggle(); }
  }, true);

  // Live line above the buttons (FPS, quality level); written only while the panel is open.
  function setInfo(text) {
    if (!box.hidden && info.textContent !== text) info.textContent = text;
  }

  return { toggle, setInfo };
}
