// Sound effects: recorded instruments from assets/audio (made by tools/make-audio.py), played through WebAudio.
// The context starts on the first user gesture.
// Effect → volume.
const EFFECTS = { tap: 0.5, click: 0.35, coin: 0.4, build: 0.7, upgrade: 0.55, error: 0.5, chest: 0.6, comet: 0.4, fly: 0.6 };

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
  const files = {};       // effect → its file, downloaded at start so the very first tap already sounds
  const buffers = {};     // effect → decoded sound

  const fetchFile = async (name) => {
    const r = await fetch(`assets/audio/${name}.mp3`);
    if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
    return r.arrayBuffer();
  };
  const decode = (data) => new Promise((ok, no) => { ctx.decodeAudioData(data, ok, no)?.catch?.(no); });
  for (const name of Object.keys(EFFECTS)) { files[name] = fetchFile(name); files[name].catch(() => {}); }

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
    for (const name of Object.keys(EFFECTS)) files[name].then(decode).then((b) => { buffers[name] = b; }).catch(() => {});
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

  // spread: a small random change of pitch, so repeated taps do not sound like a machine.
  function play(name, spread = 0) {
    if (!ctx || !audible() || !buffers[name]) return;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = buffers[name];
    s.playbackRate.value = 1 + (Math.random() * 2 - 1) * spread;
    g.gain.value = EFFECTS[name];
    s.connect(g).connect(fx);
    s.start();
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
    // A file of assets/audio as a decoded buffer (the music's tracks).
    load: async (name) => decode(await fetchFile(name)),
    comet() { play('comet', 0.03); },
    chest() { buzz([30, 50, 30]); play('chest'); },
    coin() { play('coin', 0.03); },
    tap() { buzz(8); play('tap', 0.06); },
    click() { play('click', 0.04); },
    build() { buzz(25); play('build', 0.03); },
    upgrade() { buzz([20, 40, 20]); play('upgrade'); },
    error() { buzz(60); play('error'); },
    fly() { play('fly'); },
  };
}
