// Game telemetry: how far players get and how smoothly the game runs. The transport is platform.sendEvent, which
// does nothing outside Playgama. Event names are fixed; whatever varies goes into bounded data fields. Sessions,
// playtime, ads and errors are reported by the Bridge itself and never repeated here.
//
//   loading_step           step_id, step_index, ms — sdk_ready and files_loaded come from playgama/build.py
//   progression_started    level_id (planet), step_index (its number) — an empty town is in front of the player
//   progression_completed  step_id, step_index, level_id, play_sec — the funnel STEPS below
//   progression_failed     step_id, reason — a refused build or upgrade, once per session each
//   milestone_reached      milestone_id, play_sec — first upgrade, first quest, daily gift, achievements
//   performance_sample     about every 30 s of active play
const STEPS = ['first_touch', 'building_1', 'building_2', 'building_3', 'building_5', 'building_8', 'building_12', 'building_18', 'building_24', 'planet_completed'];

const TARGET_FPS = 60;
const SAMPLE_MS = 30000;     // active play per performance sample
const MIN_SAMPLE_MS = 10000; // a shorter window is still sent when the player leaves, unless below this
const BUCKET_MS = 1000;      // one FPS observation
const STARTUP_FRAMES = 2;    // the first render compiles shaders: that is loading, not play

const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
const r1 = (x) => Math.round(x * 10) / 10;

export function createTelemetry(platform, getQuality) {
  const sent = new Set();   // things reported at most once per session
  let muted = false;
  const send = (name, data) => { if (!muted) platform.sendEvent(name, data); };
  const once = (key, name, data) => { if (!sent.has(key)) { sent.add(key); send(name, data); } };

  // ---------- performance ----------
  const measured = platform.name === 'playgama';
  let times = [], fpsSeen = [];
  let active = 0, startedAt = 0, bucketMs = 0, bucketN = 0, glLost = 0;
  let skip = STARTUP_FRAMES;

  function flush() {
    if (active >= MIN_SAMPLE_MS) {
      const s = times.slice().sort((a, b) => a - b);
      const over = (ms) => s.filter((x) => x > ms).length;
      send('performance_sample', {
        target_fps: TARGET_FPS,
        window_ms: Math.round(performance.now() - startedAt),
        active_ms: Math.round(active),
        frame_count: s.length,
        fps_avg: r1(s.length * 1000 / active),
        fps_p10: r1(at(fpsSeen.sort((a, b) => a - b), 0.1)),
        frame_time_p50_ms: r1(at(s, 0.5)),
        frame_time_p95_ms: r1(at(s, 0.95)),
        frame_time_p99_ms: r1(at(s, 0.99)),
        frame_time_max_ms: r1(s[s.length - 1]),
        frames_over_50ms: over(50),
        frames_over_100ms: over(100),
        frames_over_250ms: over(250),
        frames_over_500ms: over(500),
        frames_over_1000ms: over(1000),
        webgl_context_loss_count: glLost,
        quality: getQuality(),
        game_version: platform.version || '',
      });
      glLost = 0;
    }
    times = [];
    fpsSeen = [];
    active = bucketMs = bucketN = 0;
  }

  return {
    mute() { muted = true; },
    loading(step_id, step_index, more) { send('loading_step', { step_id, step_index, ms: Math.round(performance.now()), ...more }); },
    started(level_id, step_index) { send('progression_started', { level_id, step_index }); },
    step(step_id, level_id, playSec) {
      const n = STEPS.indexOf(step_id) + 1;
      if (n) once(`${level_id}:${step_id}`, 'progression_completed', { step_id, step_index: n, level_id, play_sec: Math.round(playSec) });
    },
    failed(step_id, reason) { once(`fail:${step_id}:${reason}`, 'progression_failed', { step_id, reason }); },
    milestone(milestone_id, playSec) { once(`ms:${milestone_id}`, 'milestone_reached', { milestone_id, play_sec: Math.round(playSec) }); },
    contextLost() { glLost++; },
    // One call per animation frame; `playing` is false in windows, menus and flights.
    frame(ms, playing) {
      if (!measured) return;
      if (!playing) { skip = Math.max(skip, 1); return; }
      if (skip) { skip--; return; }
      if (!(ms > 0)) return;
      if (!active) startedAt = performance.now() - ms;
      times.push(ms);
      active += ms;
      bucketMs += ms;
      bucketN++;
      if (bucketMs >= BUCKET_MS) { fpsSeen.push(bucketN * 1000 / bucketMs); bucketMs = bucketN = 0; }
      if (active >= SAMPLE_MS) flush();
    },
    // The game stops: send what was measured, and never count the gap as a frame.
    pause() { flush(); skip = Math.max(skip, 1); },
  };
}
