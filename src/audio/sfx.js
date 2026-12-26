// Procedural sound effects (WebAudio). The context starts on the first user gesture.
// respectSilent: leave the iPhone's ring/silent switch in charge (Playables: the system mute must be respected).
export function createSfx({ respectSilent = false } = {}) {
  let ctx = null;
  let master = null;
  let enabled = true;   // player setting
  let platformOn = true; // platform audio setting
  let adMute = false;     // muted while an ad plays
  let paused = false;     // silent while the platform has the game paused
  let fxVol = 1, musVol = 1; // player sliders 0..1: effects and music
  let vibrate = true;     // short haptic buzz on key actions (Android; iOS Safari has no vibration API)
  let fx = null, mus = null;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    fx = ctx.createGain();
    fx.connect(master);
    mus = ctx.createGain();
    mus.connect(master);
    apply();
    return ctx;
  }

  const live = () => platformOn && !adMute && !paused;
  const audible = () => enabled && live();
  // Only after the player has touched the page: browsers refuse (and log an error) before that.
  const buzz = (p) => { if (vibrate && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(p); } catch (e) { /* blocked */ } };

  function apply() {
    if (master) master.gain.value = audible() ? 0.5 : 0;
    if (fx) fx.gain.value = fxVol * fxVol;   // squared: the slider feels even to the ear
    if (mus) mus.gain.value = musVol * musVol;
    if (ctx) (live() ? ctx.resume() : ctx.suspend()).catch(() => {});
    if (keepAlive) { if (audible()) keepAlive.play().catch(() => {}); else keepAlive.pause(); }
  }

  function tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0 } = {}) {
    if (!ctx || !audible()) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(fx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // iOS: the ring/silent switch mutes Web Audio unless the page's audio session is "playback".
  // Newer Safari has navigator.audioSession; older ones switch to playback while an <audio> element
  // plays, so a looping silent clip keeps the session open.
  let keepAlive = null;
  function playbackSession() {
    if (respectSilent) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
    if (keepAlive || !/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) || !('ontouchend' in document)) return;
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    const s = (o, t) => [...t].forEach((c, i) => b[o + i] = c.charCodeAt(0));
    s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
    v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
    keepAlive = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
    keepAlive.loop = true;
    keepAlive.setAttribute('playsinline', '');
  }

  function unlock() {
    ensure();
    playbackSession();
    if (keepAlive && live() && enabled && keepAlive.paused) keepAlive.play().catch(() => {});
    if (ctx && ctx.state !== 'running' && live()) ctx.resume().catch(() => {});
  }
  // Browsers (iOS above all) only let audio start inside a real gesture: pointerup / touchend / click / key,
  // not pointerdown. Listen on the whole page so any first tap anywhere turns the sound on.
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  // Back from another app / tab iOS leaves the context "interrupted": setPaused(false) or the next tap resumes it.

  return {
    unlock,
    setEnabled(on) { enabled = on; apply(); },
    setPaused(on) { paused = on; apply(); },
    setAllowed(on) { platformOn = on; apply(); },
    setAdMute(on) { adMute = on; apply(); },
    get audible() { return audible(); },
    // For the music (audio/music.js): same context and output, so it pauses and mutes with the effects.
    get ctx() { return ctx; },
    get bus() { return mus; },
    setVolumes(f, m) { fxVol = f; musVol = m; apply(); },
    setVibrate(on) { vibrate = on; },
    buzz,
    comet() {
      tone(900, 0.5, { type: 'sine', vol: 0.12, slide: 0.4 });
      tone(1400, 0.35, { type: 'triangle', vol: 0.08, slide: 0.6, delay: 0.05 });
    },
    chest() {
      buzz([30, 50, 30]);
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.18, delay: i * 0.06 }));
      tone(1318, 0.5, { type: 'sine', vol: 0.1, delay: 0.28 });
    },
    coin() {
      tone(1320, 0.09, { type: 'triangle', vol: 0.18 });
      tone(1760, 0.14, { type: 'triangle', vol: 0.16, delay: 0.06 });
    },
    tap() { buzz(8); tone(520, 0.08, { type: 'sine', vol: 0.2, slide: 1.6 }); },
    build() {
      buzz(25);
      tone(180, 0.18, { type: 'square', vol: 0.12, slide: 0.5 });
      tone(660, 0.12, { type: 'triangle', vol: 0.2, delay: 0.08 });
      tone(990, 0.18, { type: 'triangle', vol: 0.18, delay: 0.16 });
    },
    upgrade() {
      buzz([20, 40, 20]);
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, delay: i * 0.07 }));
    },
    error() { buzz(60); tone(160, 0.16, { type: 'square', vol: 0.1, slide: 0.7 }); },
  };
}
