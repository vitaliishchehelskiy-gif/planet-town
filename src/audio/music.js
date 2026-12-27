// Background music: one recorded track per planet (assets/audio/music-*.mp3, made by tools/make-audio.py).
// The season sets its brightness, the night makes it quieter and darker. It plays inside the sfx context, so
// the platform pause, the ad mute and the platform audio setting stop it the same way (the context is
// suspended), and the game's sound setting silences it with the effects.

// Loop length, s. A file is longer: its end is the ringing tail, which sounds over the start of the next pass.
const LOOPS = { earth: 75.7895, mars: 82.2857, jupiter: 68.5714, pluto: 71.1111, venus: 60, saturn: 64, europa: 76.8 };
const SEASON_CUTOFF = { spring: 9000, summer: 14000, autumn: 5500, winter: 7000 };   // low-pass, Hz
const VOLUME = 0.75;       // music under the effects
const NIGHT_DIP = 0.45;    // share of the volume taken away at full night
const FADE = 1.2;          // fade between planets (time constant), s
const RETRY = 20;          // after a failed download, s

export function createMusic(sfx) {
  let ctx = null, out, lp;
  let track = null;        // { planet, gain, buffer, next, sources }

  function build() {
    ctx = sfx.ctx;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(sfx.bus);
    lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.3;
    lp.connect(out);
  }

  function drop(tr) {
    const now = ctx.currentTime;
    tr.gone = true;
    tr.gain.gain.setTargetAtTime(0, now, FADE / 2);
    for (const s of tr.sources) s.stop(now + FADE * 3);
  }

  async function open(planet) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(lp);
    const tr = track = { planet, gain, buffer: null, next: 0, sources: new Set(), retryAt: 0 };
    try {
      const buffer = await sfx.load('music-' + planet);
      if (tr.gone) return;
      tr.buffer = buffer;
      tr.next = ctx.currentTime + 0.1;
      gain.gain.setTargetAtTime(1, ctx.currentTime, FADE);
    } catch { tr.retryAt = performance.now() + RETRY * 1000; }
  }

  function pass(tr, at) {
    const s = ctx.createBufferSource();
    s.buffer = tr.buffer;
    s.connect(tr.gain);
    s.onended = () => { tr.sources.delete(s); s.disconnect(); };
    tr.sources.add(s);
    s.start(at);
  }

  return {
    // planet: config PLANETS id; season: 'spring'..; night: 0..1.
    update(planet, season, night) {
      if (!sfx.ctx || sfx.ctx.state !== 'running') return;
      if (!ctx) build();
      const now = ctx.currentTime;
      out.gain.setTargetAtTime(VOLUME * (1 - NIGHT_DIP * night), now, 1.5);
      lp.frequency.setTargetAtTime((SEASON_CUTOFF[season] || 9000) * (1 - 0.55 * night), now, 2);
      if (!LOOPS[planet]) planet = 'earth';
      if (track && (track.planet !== planet || (track.retryAt && performance.now() > track.retryAt))) { drop(track); track = null; }
      if (!track) { if (sfx.audible) open(planet); return; }   // nothing is downloaded while the sound is off
      if (track.buffer && track.next < now + 1) {
        const at = Math.max(track.next, now + 0.05);
        pass(track, at);
        track.next = at + LOOPS[planet];
      }
    },
  };
}
