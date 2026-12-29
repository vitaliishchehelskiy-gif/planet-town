// YouTube Playables adapter over the `ytgame` SDK (loaded by index.html before the game).
// Every call is guarded: a missing or throwing SDK feature must never break the game.

import { after } from '../timers.js';

const LOAD_RETRY_MS = [400, 1200];   // waits before the 2nd and 3rd attempt to read the cloud save

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.warn('[ytgame]', e); return fallback; }
}

export function createYoutubePlatform() {
  const yt = window.ytgame;

  return {
    name: 'youtube',
    init() {},
    firstFrameReady() { safe(() => yt.game.firstFrameReady()); },
    gameReady() { safe(() => yt.game.gameReady()); },
    async saveData(obj) {
      await yt.game.saveData(JSON.stringify(obj));
    },
    async loadData() {
      // A temporary failure (API_UNAVAILABLE) must not cost the player their progress: try again, then give up.
      let s;
      for (let i = 0; ; i++) {
        try { s = await yt.game.loadData(); break; } catch (e) {
          if (i >= LOAD_RETRY_MS.length) throw e || new Error('loadData rejected'); // the SDK may reject with undefined
          await new Promise((resolve) => after(LOAD_RETRY_MS[i], resolve));
        }
      }
      if (!s) return null;
      try { return JSON.parse(s); } catch { this.logWarning('cloud save is not valid JSON'); return null; }
    },
    logError(e) { console.error(e); safe(() => yt.health.logError()); },
    logWarning(msg) { console.warn(msg); safe(() => yt.health.logWarning()); },
    isAudioEnabled() { return safe(() => yt.system.isAudioEnabled(), true) !== false; },
    onAudioChange(cb) { safe(() => yt.system.onAudioEnabledChange(cb)); },
    onPause(cb) { safe(() => yt.system.onPause(cb)); },
    onResume(cb) { safe(() => yt.system.onResume(cb)); },
    now() { return Date.now(); },
    sendEvent() {},
    // The only allowed source of the user's locale (navigator.language is forbidden in Playables).
    async getLanguage() {
      try { return await yt.system.getLanguage(); } catch (e) { console.warn('[ytgame] getLanguage failed', e); return 'en'; }
    },
    // Ads are in public preview: resolve null when the API is absent, false when no reward was granted.
    async requestRewardedAd(id) {
      if (typeof yt.ads?.requestRewardedAd !== 'function') return null;
      try {
        const granted = await yt.ads.requestRewardedAd(id);
        return granted !== false;
      } catch (e) {
        console.warn('[ytgame] rewarded ad failed', e);
        return false;
      }
    },
    async requestInterstitialAd() {
      if (typeof yt.ads?.requestInterstitialAd !== 'function') return;
      try { await yt.ads.requestInterstitialAd(); } catch (e) { console.warn('[ytgame] interstitial failed', e); }
    },
  };
}
