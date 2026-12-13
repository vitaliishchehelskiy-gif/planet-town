// Background music (stage 4): generative ambient on WebAudio. Every planet has its own scale and timbre,
// every season its own register, pace and brightness; quieter and darker at night. It plays inside the sfx
// context, so the platform pause, the ad mute and the platform audio setting stop it the same way (the
// context is suspended), and the game's sound setting silences it with the effects.

// root: MIDI note; scale: semitones; prog: chord roots as scale degrees (4 chords, 8 beats each).
const PLANET_MUSIC = {
  earth:   { root: 60, scale: [0, 2, 4, 7, 9], pad: 'sine', lead: 'triangle', bass: 'sine', bpm: 76, prog: [0, 3, 1, 2] },
  mars:    { root: 62, scale: [0, 1, 4, 5, 7, 8, 10], pad: 'sawtooth', lead: 'triangle', bass: 'sawtooth', bpm: 70, prog: [0, 1, 0, 6] },
  jupiter: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], pad: 'sawtooth', lead: 'sine', bass: 'triangle', bpm: 56, prog: [0, 5, 3, 4], shimmer: true },
  pluto:   { root: 64, scale: [0, 2, 4, 6, 7, 9, 11], pad: 'sine', lead: 'sine', bass: 'sine', bpm: 54, prog: [0, 4, 5, 3], shimmer: true },
  venus:   { root: 57, scale: [0, 1, 4, 5, 7, 8, 11], pad: 'sawtooth', lead: 'triangle', bass: 'sawtooth', bpm: 64, prog: [0, 1, 5, 4] },
  saturn:  { root: 53, scale: [0, 2, 4, 5, 7, 9, 10], pad: 'sine', lead: 'triangle', bass: 'sine', bpm: 60, prog: [0, 6, 3, 4], shimmer: true },
  europa:  { root: 62, scale: [0, 2, 3, 7, 9], pad: 'sine', lead: 'sine', bass: 'triangle', bpm: 50, prog: [0, 3, 4, 2], shimmer: true },
};
// oct: lead register; density: chance of a lead note per beat; bright: filter ×; tempo: pace ×.
const SEASON_MUSIC = {
  spring: { oct: 0, density: 0.5, bright: 1, tempo: 1 },
  summer: { oct: 0, density: 0.62, bright: 1.25, tempo: 1.08 },
  autumn: { oct: -1, density: 0.4, bright: 0.75, tempo: 0.92 },
  winter: { oct: 1, density: 0.28, bright: 0.85, tempo: 0.85 },
};
const VOLUME = 0.6;        // music under the effects
const NIGHT_DIP = 0.5;     // share of the volume taken away at full night
const AHEAD = 0.3;         // scheduling look-ahead, s

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export function createMusic(sfx) {
  let ctx = null;
  let out, padLP, leadLP, delay;
  let next = 0;            // context time of the next beat
  let beat = 0;
  let deg = 2;             // lead random walk (scale degree)

  function build() {
    ctx = sfx.ctx;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(sfx.bus);
    padLP = ctx.createBiquadFilter();
    padLP.type = 'lowpass';
    padLP.Q.value = 0.4;
    padLP.connect(out);
    leadLP = ctx.createBiquadFilter();
    leadLP.type = 'lowpass';
    leadLP.connect(out);
    // Echo on the lead: a soft, darkened feedback delay instead of a reverb.
    delay = ctx.createDelay(1.5);
    const fb = ctx.createGain();
    const dark = ctx.createBiquadFilter();
    const wet = ctx.createGain();
    fb.gain.value = 0.38;
    dark.type = 'lowpass';
    dark.frequency.value = 1800;
    wet.gain.value = 0.5;
    leadLP.connect(delay);
    delay.connect(dark).connect(fb).connect(delay);
    dark.connect(wet).connect(out);
    next = ctx.currentTime + 0.5;
  }

  function note(p, d, oct = 0) {
    const L = p.scale.length;
    const i = ((d % L) + L) % L;
    return p.root + p.scale[i] + 12 * (Math.floor(d / L) + oct);
  }

  function voice(type, freq, t, attack, hold, release, vol, dest, detune = 0) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + attack + hold + release + 0.05);
  }

  // One beat: a pad chord (+ bass) every 8 beats, a lead note by chance.
  function play(p, s, t, step) {
    if (beat % 8 === 0) {
      const root = p.prog[(beat / 8) % p.prog.length];
      const len = step * 8;
      const soft = p.pad === 'sawtooth' ? 0.45 : 1; // a buzzy pad stays further back
      for (const k of [0, 2, 4]) {
        const f = hz(note(p, root + k));
        voice(p.pad, f, t, 2.2, len - 2.2, 3, 0.03 * soft, padLP, -7);
        voice(p.pad, f, t, 2.2, len - 2.2, 3, 0.03 * soft, padLP, 7);
      }
      voice(p.bass, hz(note(p, root, -1)), t, 1.5, len - 1.5, 2.5, 0.07 * soft, padLP);
    }
    if (Math.random() < s.density) {
      deg += Math.round((Math.random() - 0.5) * 4);
      deg = Math.max(-1, Math.min(9, deg));
      const f = hz(note(p, deg, 1 + s.oct));
      const vol = p.lead === 'sawtooth' ? 0.035 : 0.06;
      voice(p.lead, f, t, 0.015, 0.05, 1.6, vol, leadLP);
      if (p.shimmer && Math.random() < 0.5) voice('sine', f * 2, t + step * 0.5, 0.01, 0.02, 1.2, 0.02, leadLP);
    }
    beat++;
  }

  return {
    // planet: config PLANETS id; season: 'spring'..; night: 0..1.
    update(planet, season, night) {
      if (!sfx.ctx || sfx.ctx.state !== 'running') return;
      if (!ctx) build();
      const p = PLANET_MUSIC[planet] || PLANET_MUSIC.earth;
      const s = SEASON_MUSIC[season] || SEASON_MUSIC.spring;
      const now = ctx.currentTime;
      const dark = 1 - 0.45 * night;
      out.gain.setTargetAtTime(VOLUME * (1 - NIGHT_DIP * night), now, 1.5);
      padLP.frequency.setTargetAtTime(900 * s.bright * dark, now, 2);
      leadLP.frequency.setTargetAtTime(2600 * s.bright * dark, now, 2);
      const step = 60 / (p.bpm * s.tempo);
      delay.delayTime.setTargetAtTime(step * 0.75, now, 0.5);
      // Silenced (sound off) or the tab was away: no backlog of notes, just move on.
      if (!sfx.audible || next < now - 1) { next = Math.max(next, now + 0.05); if (!sfx.audible) return; }
      while (next < now + AHEAD) {
        play(p, s, Math.max(next, now), step);
        next += step;
      }
    },
  };
}
