// Planet rotation with inertia, tap detection, wheel/pinch zoom, keyboard, idle auto-rotation (TZ §10).
// Numbers live in INPUT (balance/config.js).
import * as THREE from '../vendor/three.module.min.js';
import { INPUT } from '../balance/config.js';

const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();

// Held key → [rotate x, rotate y, zoom]. Left/up turn the planet like a drag to the right/down.
const KEYS = {
  ArrowLeft: [1, 0, 0], KeyA: [1, 0, 0],
  ArrowRight: [-1, 0, 0], KeyD: [-1, 0, 0],
  ArrowUp: [0, 1, 0], KeyW: [0, 1, 0],
  ArrowDown: [0, -1, 0], KeyS: [0, -1, 0],
  Equal: [0, 0, -1], NumpadAdd: [0, 0, -1],     // + zooms in (smaller zoom value = closer)
  Minus: [0, 0, 1], NumpadSubtract: [0, 0, 1],
};

// onRotate(ax, ay): optional override; returns true when it took the rotation (the galaxy view).
export function createControls(el, world, { onTap, canAutoRotate, onInteract, onEscape, onRotate, isPaused = () => false }) {
  const pointers = new Map();
  const held = new Set(); // codes from KEYS currently pressed
  let drag = null;       // { x, y, sx, sy, moved, t }
  let pinch = null;      // { d, zoom }
  let vx = 0;            // angular velocity, rad/s
  let vy = 0;
  let idle = 0;
  let focus = null;      // target quaternion while auto-focusing a slot

  function rotate(ax, ay) {
    if (onRotate?.(ax, ay)) return;
    world.pivot.quaternion.premultiply(q.setFromAxisAngle(AY, ax));
    world.pivot.quaternion.premultiply(q.setFromAxisAngle(AX, ay));
  }

  const speed = () => INPUT.dragSpeed * world.zoom;

  el.addEventListener('pointerdown', (e) => {
    if (isPaused()) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic or already released pointer */ }
    if (e.isPrimary) { pointers.clear(); pinch = null; } // drop pointers whose 'up' was lost
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    idle = 0;
    focus = null;
    onInteract?.();
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, t: performance.now() };
      vx = vy = 0;
    } else if (pointers.size === 2) {
      drag = null;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: world.zoom };
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    idle = 0;
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      world.setZoom(pinch.zoom * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1));
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy));
    if (drag.moved < INPUT.tapPx) return;
    const k = speed();
    rotate(dx * k, dy * k);
    const now = performance.now();
    const dt = Math.max(1, now - drag.t) / 1000;
    drag.t = now;
    // Smoothed release velocity.
    vx = vx * 0.6 + (dx * k / dt) * 0.4;
    vy = vy * 0.6 + (dy * k / dt) * 0.4;
  });

  function end(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pinch) {
      if (pointers.size < 2) pinch = null;
      drag = null;
      vx = vy = 0;
      return;
    }
    if (drag && e.type === 'pointerup' && drag.moved < INPUT.tapPx) {
      vx = vy = 0;
      onTap(e.clientX, e.clientY);
    } else if (performance.now() - (drag?.t ?? 0) > 80) {
      vx = vy = 0; // finger stopped before release: no fling
    }
    drag = null;
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    idle = 0;
    world.setZoom(world.zoom * Math.exp(e.deltaY * INPUT.wheelZoom));
  }, { passive: false });

  // Keyboard (PC): arrows / WASD rotate, + / − zoom, Esc closes the building panel.
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || isPaused()) return;
    if (e.code === 'Escape') { onEscape?.(); return; }
    if (!KEYS[e.code]) return;
    e.preventDefault(); // arrows must not scroll the YouTube page
    held.add(e.code);
    idle = 0;
    focus = null;
    vx = vy = 0;
    onInteract?.();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear()); // a key released outside the game must not stick

  function keyStep(dt) {
    let rx = 0, ry = 0, z = 0;
    for (const code of held) {
      const k = KEYS[code];
      rx += k[0]; ry += k[1]; z += k[2];
    }
    if (rx || ry) rotate(rx * INPUT.keyRotate * world.zoom * dt, ry * INPUT.keyRotate * world.zoom * dt);
    if (z) world.setZoom(world.zoom * Math.pow(INPUT.keyZoom, z * dt));
  }

  return {
    update(dt) {
      if (held.size) { keyStep(dt); idle = 0; return; }
      if (focus) {
        world.pivot.quaternion.slerp(focus, 1 - Math.exp(-dt * INPUT.focusRate));
        if (world.pivot.quaternion.angleTo(focus) < 0.002) focus = null;
        return;
      }
      if (drag) return;
      if (Math.abs(vx) + Math.abs(vy) > 0.0005) {
        rotate(vx * dt, vy * dt);
        const damp = Math.exp(-dt * INPUT.flingDamp);
        vx *= damp;
        vy *= damp;
        idle = 0;
        return;
      }
      idle += dt;
      if (idle > INPUT.idleSec && canAutoRotate()) rotate(INPUT.autoRotate * dt, 0);
    },
    focusOn(targetQuat) {
      focus = targetQuat.clone();
      vx = vy = 0;
    },
    // The game was paused: forget fingers and keys that are down, their release may never arrive.
    release() {
      pointers.clear();
      held.clear();
      drag = pinch = null;
      vx = vy = 0;
    },
    zoomBy(f) {
      world.setZoom(world.zoom * f);
    },
  };
}
