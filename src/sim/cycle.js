// Day/night and season clocks (TZ §5–6). Pure: advances state and reports a season change.
import { SEASONS, TIMING } from '../balance/config.js';

export function nextSeason(season) {
  return SEASONS[(SEASONS.indexOf(season) + 1) % SEASONS.length];
}

// Returns the new season id if the season changed during this step, else null.
export function advanceCycles(state, dt) {
  state.dayTime = (state.dayTime + dt / TIMING.daySec) % 1;
  state.seasonTime += dt;
  let changed = null;
  while (state.seasonTime >= TIMING.seasonSec) {
    state.seasonTime -= TIMING.seasonSec;
    state.season = nextSeason(state.season);
    changed = state.season;
  }
  return changed;
}

// Colour blend between the current and next season: t goes 0 → 1 over the last seasonBlendSec.
export function seasonBlend(state) {
  const start = TIMING.seasonSec - TIMING.seasonBlendSec;
  const t = Math.max(0, (state.seasonTime - start) / TIMING.seasonBlendSec);
  return { from: state.season, to: nextSeason(state.season), t: Math.min(1, t) };
}

export function seasonProgress(state) {
  return state.seasonTime / TIMING.seasonSec;
}

// "HH:MM" for dayTime in 0..1 (0 = midnight).
export function clockText(dayTime) {
  const mins = Math.floor(dayTime * 24 * 60) % (24 * 60);
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
}

// Sun height over the visible horizon: >0 day, <0 night (sunrise 06:00, sunset 18:00).
export function sunHeight(dayTime) {
  return Math.sin((dayTime - 0.25) * Math.PI * 2);
}
