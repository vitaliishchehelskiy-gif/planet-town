// Procedural sound effects (WebAudio). The context starts on the first user gesture.
export function createSfx() {
  let ctx = null;
  let master = null;
  let enabled = true;   // player setting
  let platformOn = true; // platform audio setting
  let adMute = false;     // muted while an ad plays
  let paused = false;     // silent while the platform has the game paused

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    apply();
    return ctx;
  }

  const live = () => platformOn && !adMute && !paused;
  const audible = () => enabled && live();

  function apply() {
    if (master) master.gain.value = audible() ? 0.5 : 0;
    if (ctx) (live() ? ctx.resume() : ctx.suspend()).catch(() => {});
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
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended' && live()) ctx.resume();
    },
    setEnabled(on) { enabled = on; apply(); },
    setPaused(on) { paused = on; apply(); },
    setAllowed(on) { platformOn = on; apply(); },
    setAdMute(on) { adMute = on; apply(); },
    get audible() { return audible(); },
    // For the music (audio/music.js): same context and output, so it pauses and mutes with the effects.
    get ctx() { return ctx; },
    get bus() { return master; },
    comet() {
      tone(900, 0.5, { type: 'sine', vol: 0.12, slide: 0.4 });
      tone(1400, 0.35, { type: 'triangle', vol: 0.08, slide: 0.6, delay: 0.05 });
    },
    chest() {
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.18, delay: i * 0.06 }));
      tone(1318, 0.5, { type: 'sine', vol: 0.1, delay: 0.28 });
    },
    coin() {
      tone(1320, 0.09, { type: 'triangle', vol: 0.18 });
      tone(1760, 0.14, { type: 'triangle', vol: 0.16, delay: 0.06 });
    },
    tap() { tone(520, 0.08, { type: 'sine', vol: 0.2, slide: 1.6 }); },
    build() {
      tone(180, 0.18, { type: 'square', vol: 0.12, slide: 0.5 });
      tone(660, 0.12, { type: 'triangle', vol: 0.2, delay: 0.08 });
      tone(990, 0.18, { type: 'triangle', vol: 0.18, delay: 0.16 });
    },
    upgrade() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, delay: i * 0.07 }));
    },
    error() { tone(160, 0.16, { type: 'square', vol: 0.1, slide: 0.7 }); },
  };
}
