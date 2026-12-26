// Pausable one-shot timers. Playables: after onPause nothing may run until onResume, so every delay in the
// game goes through after(); while paused the timers are stopped and keep their remaining time.
const timers = new Set();   // { fn, left, started, id }
let paused = false;

function arm(x) {
  x.started = performance.now();
  x.id = setTimeout(() => { timers.delete(x); x.fn(); }, x.left);
}

export function after(ms, fn) {
  const x = { fn, left: Math.max(0, ms), started: 0, id: 0 };
  timers.add(x);
  if (!paused) arm(x);
}

export function pauseTimers(on) {
  if (on === paused) return;
  paused = on;
  for (const x of timers) {
    if (on) { clearTimeout(x.id); x.left = Math.max(0, x.left - (performance.now() - x.started)); }
    else arm(x);
  }
}

// CSS and Web Animations of the interface: frozen in place, then continued.
let frozen = [];
export function pauseAnimations(on) {
  if (on) {
    frozen = (document.getAnimations?.() || []).filter((a) => a.playState === 'running');
    for (const a of frozen) a.pause();
  } else {
    for (const a of frozen) try { a.play(); } catch { /* its element is gone */ }
    frozen = [];
  }
}
