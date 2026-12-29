// Platform interface and adapter selection. The game talks only to this interface.
import { createMockPlatform } from './adapters/mock.js';
import { createPlaygamaPlatform } from './adapters/playgama.js';
import { createYoutubePlatform } from './adapters/youtube.js';

export const PLATFORM_METHODS = Object.freeze([
  'init', 'firstFrameReady', 'gameReady',
  'saveData', 'loadData',
  'logError', 'logWarning',
  'isAudioEnabled', 'onAudioChange',
  'onPause', 'onResume', 'now', 'getLanguage',
  'requestRewardedAd', 'requestInterstitialAd',
  'sendEvent',   // telemetry (src/telemetry.js): a no-op where the platform has no such service
]);

const ADAPTERS = {
  mock: createMockPlatform,
  youtube: createYoutubePlatform,
  playgama: createPlaygamaPlatform,
};

// Playgama in its own archive (only that one ships the Bridge SDK), YouTube inside Playables, otherwise the local mock.
export function detectPlatform() {
  if (window.bridge?.EVENT_NAME) return 'playgama';
  return window.ytgame && window.ytgame.IN_PLAYABLES_ENV ? 'youtube' : 'mock';
}

export function createPlatform(name = detectPlatform()) {
  const factory = ADAPTERS[name] || ADAPTERS.mock;
  const p = factory();
  for (const m of PLATFORM_METHODS) {
    if (typeof p[m] !== 'function') throw new Error(`Platform adapter "${p.name}" lacks method ${m}`);
  }
  return p;
}

// Rewarded-ad helper: mutes audio and pauses the game for the ad's duration.
// Resolves 'ok' (reward granted), 'fail' (no ad / skipped / error) — the caller then gives the base reward.
export function createAds(platform, { onStart, onEnd }) {
  let busy = false;
  return {
    get busy() { return busy; },
    async rewarded(id) {
      if (busy) return 'fail';
      busy = true;
      onStart();
      try {
        const r = await platform.requestRewardedAd(id);
        return r ? 'ok' : 'fail';
      } catch (e) {
        platform.logWarning('rewarded ad error: ' + (e && e.message));
        return 'fail';
      } finally {
        busy = false;
        onEnd();
      }
    },
    // Interstitial (TZ §8.3: only at natural pauses, e.g. the flight to a new planet). Never blocks the game.
    async interstitial(id) {
      if (busy) return;
      busy = true;
      onStart();
      try {
        await platform.requestInterstitialAd(id);
      } catch (e) {
        platform.logWarning('interstitial ad error: ' + (e && e.message));
      } finally {
        busy = false;
        onEnd();
      }
    },
  };
}
