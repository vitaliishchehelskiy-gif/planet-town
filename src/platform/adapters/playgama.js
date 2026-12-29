// Playgama adapter over the Bridge SDK (`window.bridge`, shipped only in the Playgama archive: playgama/build.py).
// index.html has already waited for bridge.initialize() when the game starts.

import { after } from '../timers.js';

const KEY = 'save';
const LOAD_RETRY_MS = [400, 1200];  // waits before the 2nd and 3rd attempt to read the save
const SAVE_GAP_MS = 10000;          // saves are gathered into at most one write per this time
const AD_OPEN_MS = 12000;           // an ad that has not opened by then never holds the game up

export function createPlaygamaPlatform() {
  const { bridge } = window;
  const { EVENT_NAME } = bridge;
  const pauseCbs = [];
  const resumeCbs = [];
  let paused = false;
  let writtenAt = -Infinity;
  let waiting = null;   // the newest save not written yet

  async function write(obj) {
    waiting = null;
    writtenAt = performance.now();
    await bridge.storage.set([KEY], [JSON.stringify(obj)]);
  }

  // Shows an ad and resolves true when its reward was earned. The state is read right after the call too:
  // the Bridge sends no event when an ad is refused twice in a row.
  function playAd(event, stateOf, show) {
    return new Promise((resolve) => {
      let rewarded = false, opened = false, over = false;
      const finish = () => {
        if (over) return;
        over = true;
        bridge.advertisement.off(event, onState);
        resolve(rewarded);
      };
      const onState = (s) => {
        if (s === 'opened') opened = true;
        else if (s === 'rewarded') rewarded = true;
        else if (s === 'closed') setTimeout(finish, rewarded ? 0 : 300); // some platforms report the reward after closing
        else if (s === 'failed') finish();
      };
      bridge.advertisement.on(event, onState);
      try { show(); } catch (e) { console.warn('[bridge] ad', e); finish(); return; }
      if (stateOf() !== 'loading' && stateOf() !== 'opened') finish();
      setTimeout(() => { if (!opened) finish(); }, AD_OPEN_MS);
    });
  }

  return {
    name: 'playgama',
    version: window.GAME_VERSION || '',   // set by playgama/build.py
    init() {
      paused = bridge.platform.isPaused === true; // already in the background
      bridge.platform.on(EVENT_NAME.PAUSE_STATE_CHANGED, (on) => {
        if (!!on === paused) return;
        paused = !!on;
        for (const cb of paused ? pauseCbs : resumeCbs) cb();
      });
    },
    firstFrameReady() { bridge.setGameLoadingProgress(100); },
    gameReady() { bridge.platform.sendMessage('game_ready'); },
    async saveData(obj) {
      const gap = SAVE_GAP_MS - (performance.now() - writtenAt);
      if (paused || gap <= 0) return write(obj); // paused: the player may be leaving
      if (!waiting) after(gap, () => { if (waiting) write(waiting).catch((e) => this.logWarning('save failed: ' + e?.message)); });
      waiting = obj;
    },
    async loadData() {
      let s;
      for (let i = 0; ; i++) {
        try { [s] = await bridge.storage.get([KEY]); break; } catch (e) {
          if (i >= LOAD_RETRY_MS.length) throw e || new Error('storage.get rejected');
          await new Promise((resolve) => after(LOAD_RETRY_MS[i], resolve));
        }
      }
      if (!s) return null;
      if (typeof s === 'object') return s; // the Bridge parses JSON itself
      try { return JSON.parse(s); } catch { this.logWarning('save is not valid JSON'); return null; }
    },
    logError(e) { console.error(e); },
    logWarning(msg) { console.warn(msg); },
    isAudioEnabled() { return bridge.platform.isAudioEnabled !== false; },
    onAudioChange(cb) { bridge.platform.on(EVENT_NAME.AUDIO_STATE_CHANGED, (on) => cb(!!on)); },
    onPause(cb) { pauseCbs.push(cb); if (paused) cb(); },
    onResume(cb) { resumeCbs.push(cb); },
    now() { return Date.now(); },
    async getLanguage() { return bridge.platform.language || 'en'; },
    sendEvent(name, data) { try { bridge.analytics.send(name, data); } catch (e) { console.warn('[bridge] event', e); } },
    rewardedSupported() { return bridge.advertisement.isRewardedSupported !== false; },
    async requestRewardedAd(id) {
      if (!this.rewardedSupported()) return null;
      const ad = bridge.advertisement;
      return playAd(EVENT_NAME.REWARDED_STATE_CHANGED, () => ad.rewardedState, () => ad.showRewarded(id));
    },
    // The Bridge itself decides how often an interstitial may appear; a call that comes too early just fails.
    async requestInterstitialAd(id) {
      const ad = bridge.advertisement;
      if (ad.isInterstitialSupported === false) return;
      await playAd(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, () => ad.interstitialState, () => ad.showInterstitial(id));
    },
  };
}
