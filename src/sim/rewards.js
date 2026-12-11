// Reward formulas and ad-offer gating (TZ §7–8). Pure; cooldowns use in-game play time.
import { ADS, COMET } from '../balance/config.js';

export function chestReward(rate) {
  return Math.max(COMET.rewardMin, rate * COMET.rewardRateMul);
}

// Base offline income for an absence of awaySec seconds; 0 if the player was not away long enough.
export function offlineReward(rate, awaySec) {
  if (!(awaySec >= ADS.returnAfterSec) || !(rate > 0)) return 0;
  return ADS.offlineShare * rate * Math.min(awaySec, ADS.offlineMaxSec);
}

export function nextCometDelay(missed, rnd = Math.random) {
  return missed
    ? COMET.missRetryMin + rnd() * (COMET.missRetryMax - COMET.missRetryMin)
    : COMET.gapMin + rnd() * (COMET.gapMax - COMET.gapMin);
}

function cooldownFor(key) {
  return key === 'instant' ? ADS.instantCooldownSec : ADS.cooldownSec;
}

// May we offer the ad bonus `key` right now?
export function adReady(state, key) {
  if (state.playTime < ADS.offersAfterSec) return false;
  const last = state.cd[key];
  return !(last >= 0) || state.playTime - last >= cooldownFor(key);
}

export function markAdUsed(state, key) {
  state.cd[key] = state.playTime;
}

// Solar flare has its own entry rule (40 s and two builds) on top of the cooldown.
export function flareOffer(state) {
  if (state.boostLeft > 0) return 'active';
  if (state.playTime < ADS.flareAfterSec || state.stats.built < ADS.flareAfterBuilds) return 'hidden';
  const last = state.cd.flare;
  if (last >= 0 && state.playTime - last < ADS.cooldownSec) return 'hidden';
  return 'ready';
}

export function startFlare(state, seconds) {
  state.boostLeft = seconds;
  state.boostMul = ADS.flareMul;
}

export function tickBoost(state, dt) {
  if (state.boostLeft > 0) {
    state.boostLeft = Math.max(0, state.boostLeft - dt);
    if (state.boostLeft === 0) state.cd.flare = state.playTime; // cooldown starts when the flare ends
  }
  state.boostMul = state.boostLeft > 0 ? ADS.flareMul : 1;
}
