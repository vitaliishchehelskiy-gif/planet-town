// Dev platform: localStorage persistence and emulated SDK events.
const KEY = 'planet-town-save';

export function createMockPlatform() {
  const pauseCbs = [];
  const resumeCbs = [];
  const audioCbs = [];
  let audioEnabled = true;

  return {
    name: 'mock',
    init() {},
    firstFrameReady() {},
    gameReady() {},
    async saveData(obj) {
      try {
        localStorage.setItem(KEY, JSON.stringify(obj));
      } catch (e) {
        this.logWarning('saveData failed: ' + e.message);
      }
    },
    async loadData() {
      try {
        const s = localStorage.getItem(KEY);
        return s ? JSON.parse(s) : null;
      } catch (e) {
        this.logWarning('loadData failed: ' + e.message);
        return null;
      }
    },
    logError(e) { console.error('[mock]', e); },
    logWarning(msg) { console.warn('[mock]', msg); },
    // Dev: ?lang=en switches the language; Russian by default.
    async getLanguage() { return new URLSearchParams(location.search).get('lang') || 'ru'; },
    isAudioEnabled() { return audioEnabled; },
    onAudioChange(cb) { audioCbs.push(cb); },
    onPause(cb) { pauseCbs.push(cb); },
    onResume(cb) { resumeCbs.push(cb); },
    now() { return Date.now(); },
    // Demo ad (TZ §8.3): the HUD plugs in its countdown screen. `?noads` emulates a region without ads.
    demoAdUi: null,
    async requestRewardedAd() {
      if (/[?&]noads\b/.test(location.search) || !this.demoAdUi) return null;
      return this.demoAdUi();
    },
    async requestInterstitialAd() {
      if (this.demoAdUi && !/[?&]noads\b/.test(location.search)) await this.demoAdUi();
    },
    // Debug emulation hooks.
    emulatePause() { for (const cb of pauseCbs) cb(); },
    emulateResume() { for (const cb of resumeCbs) cb(); },
    emulateAudio(on) {
      audioEnabled = !!on;
      for (const cb of audioCbs) cb(audioEnabled);
    },
    clear() { localStorage.removeItem(KEY); },
  };
}
