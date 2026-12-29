// Entry point: wires state, economy, 3D world, input, HUD, audio and platform together.
import * as THREE from './vendor/three.module.min.js';
import { ADS, BUILDINGS, BUILDING_ORDER, COLONY, DAILY, DEBUG_MODE, DISASTER, ECONOMY, EVENTS, FRAME, PLANET, PLANETS, QUALITY, RESIDENTS, SEASON_INFO, SKINS, SPECS, SPEC_LEVEL, TECH, TIMING } from './balance/config.js';
import { makeRequest, requestDone, requestText } from './sim/residents.js';
import { createSlots } from './sim/slots.js';
import { createState, serialize, deserialize, unpackBuildings } from './sim/state.js';
import * as E from './sim/economy.js';
import { advanceCycles, seasonBlend, seasonProgress, clockText } from './sim/cycle.js';
import { chestReward, offlineReward, nextCometDelay, adReady, markAdUsed, flareOffer, startFlare, tickBoost } from './sim/rewards.js';
import { ensureQuests, claimQuest, questProgress, questReward, questText, questIcon } from './sim/quests.js';
import { dayIndex, dailyStreak, dailyReward, takeDaily } from './sim/daily.js';
import { ACHIEVEMENTS, checkAchievements, isComplete } from './sim/achievements.js';
import { createWorld } from './render/world.js';
import { createSky } from './render/sky.js';
import { createSeasons } from './render/seasons.js';
import { createLife } from './render/life.js';
import { canFly, currentPlanet, nextPlanet, flyToNextPlanet } from './sim/planets.js';
import { createComet } from './render/comet.js';
import { createGalaxy } from './render/galaxy.js';
import { createControls } from './input/controls.js';
import { createHud } from './ui/hud.js';
import { setText } from './ui/icons.js';
import { fmt } from './ui/format.js';
import { createDebug } from './ui/debug.js';
import { createSfx } from './audio/sfx.js';
import { createMusic } from './audio/music.js';
import { createPlatform, createAds } from './platform/platform.js';
import { after, pauseAnimations, pauseTimers } from './platform/timers.js';
import { createTelemetry } from './telemetry.js';
import { getLang, resIcon, setLang, setTheme, t } from './i18n.js';

const canvas = document.getElementById('world');
const platform = createPlatform();
platform.init();
const inPlayables = platform.name === 'youtube';
const inPlaygama = platform.name === 'playgama';
const hosted = inPlayables || inPlaygama;   // the platform decides the language, the save goes only through its SDK
// Listen from the very start: a pause that arrives while the game is still loading is applied before the first frame.
let platformPaused = false;
let onPlatformPause = null;
const hearPause = (on) => { platformPaused = on; if (onPlatformPause) onPlatformPause(on); else pauseTimers(on); };
platform.onPause(() => hearPause(true));
platform.onResume(() => hearPause(false));
const tele = createTelemetry(platform, () => state.quality);
// UI language from the platform before any text is built. On a platform: its SDK only, the choice is never
// stored. On the web a language picked by the player wins (kept apart from the save: needed before it loads).
const LANG_KEY = 'planet-town-lang';
let langPick = null;
if (!hosted) try { langPick = localStorage.getItem(LANG_KEY); } catch { /* storage blocked */ }
try { setLang(langPick || await platform.getLanguage()); } catch { setLang('en'); }
document.documentElement.lang = getLang();
canvas.setAttribute('aria-label', t('hud.planet'));

const slots = createSlots();
let state = createState();
// Playables: saveData before a successful loadData is rejected and could overwrite the cloud save.
let canSave = true;
try {
  state = deserialize(await platform.loadData());
} catch (e) {
  canSave = false;
  platform.logWarning('load failed, saving disabled for this session: ' + e?.message);
}
tele.loading('save_loaded', 3, { save_ok: canSave });
// First launch on the web: ask for the language (platforms: the SDK locale is followed).
if (!langPick && !hosted && !state.lastSeen) {
  const pick = await pickLanguage(getLang());
  setLang(pick);
  try { localStorage.setItem(LANG_KEY, pick); } catch { /* storage blocked */ }
  document.documentElement.lang = getLang();
  canvas.setAttribute('aria-label', t('hud.planet'));
}
function pickLanguage(suggested) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'lang-pick';
    box.innerHTML = '<div class="lang-card"><div class="lang-globe"></div><div class="lang-title">Planet Town</div>'
      + '<div class="lang-sub">Выбери язык · Choose language</div>'
      + `<button data-l="ru" class="${suggested === 'ru' ? 'main' : ''}">Русский</button>`
      + `<button data-l="en" class="${suggested === 'en' ? 'main' : ''}">English</button></div>`;
    setText(box.querySelector('.lang-globe'), ':globe:');
    box.addEventListener('click', (e) => {
      const l = e.target.closest('button')?.dataset.l;
      if (!l) return;
      box.remove();
      resolve(l);
    });
    document.body.append(box);
  });
}
// Building names and the resource follow the home planet's civilisation.
const applyTheme = () => setTheme(currentPlanet(state).id, currentPlanet(state).res);
applyTheme();

// Starting quality is known before the renderer exists: weak devices get a context without MSAA (fixed at creation).
const startQuality = location.search.match(/[?&]q=(high|medium|low)\b/)?.[1] || (state.lastSeen ? state.quality : deviceQuality());
const world = createWorld(canvas, slots, currentPlanet(state), { antialias: startQuality !== 'low' });
const skinOf = (id) => SKINS.find((s) => s.id === id) || SKINS[0];
world.setSkin(skinOf(state.skin).mats);
const sky = createSky(world);
sky.setPlanet(currentPlanet(state));
const galaxy = createGalaxy(world);
const seasons = createSeasons(world, slots, currentPlanet(state));
const life = createLife(world, slots, currentPlanet(state), seasons);
const comet = createComet(world);
const sfx = createSfx({ respectSilent: inPlayables });
if (inPlayables) state.sound = true; // no mute button of our own there: YouTube's is the only master switch
sfx.setEnabled(state.sound);
sfx.setAllowed(platform.isAudioEnabled());
sfx.setVolumes(state.opt.fx, state.opt.mus);
sfx.setVibrate(state.opt.vibro);
const music = createMusic(sfx);

// ---------- render quality (config QUALITY) ----------
// ?q=high|medium|low forces a level and turns the auto-lowering off (for testing on devices).
const forcedQuality = location.search.match(/[?&]q=(high|medium|low)\b/)?.[1] || null;
const fps = { t: 0, n: 0, warm: QUALITY.warmupSec, value: 0, ema: 60 };
function applyQuality(level) {
  const q = QUALITY[level];
  state.quality = level;
  world.setQuality(state.opt.shadows ? q : { ...q, shadow: 0 }); // shadows can be turned off on their own
  sky.setQuality(q);
  seasons.setQuality(q);
  life.setQuality(q);
  fps.warm = QUALITY.warmupSec; // a level change recompiles shaders: do not judge those frames
}
// First launch: start at a level that fits the device instead of always 'high' and stuttering down from it.
function deviceQuality() {
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (touch) return cores <= 4 || mem <= 3 ? 'low' : 'medium';
  return cores <= 2 || mem <= 2 ? 'medium' : 'high';
}
let manualQuality = false;   // picked in the settings: no more automatic lowering this session
applyQuality(startQuality);
let potato = false;          // already at the lowest level and still slow: render below native resolution

// Average FPS over a window; one level down when it stays below QUALITY.minFps (never back up).
function trackFps(rawDt) {
  if (rawDt > 0) fps.ema += (1 / rawDt - fps.ema) * 0.05; // smoothed, for the debug readout only
  if (fps.warm > 0) { fps.warm -= rawDt; fps.t = fps.n = 0; return; }
  // A stall (throttled background tab, GC, tab switch) is not render load: start the window over.
  if (rawDt > QUALITY.stallSec) { fps.t = fps.n = 0; return; }
  fps.t += rawDt;
  fps.n++;
  if (fps.t < QUALITY.windowSec) return;
  fps.value = fps.n / fps.t;
  fps.t = fps.n = 0;
  const i = QUALITY.levels.indexOf(state.quality);
  if (!forcedQuality && !manualQuality && state.opt.autoQ && fps.value < QUALITY.minFps && i < QUALITY.levels.length - 1) {
    platform.logWarning(`fps ${fps.value.toFixed(1)}: quality ${state.quality} → ${QUALITY.levels[i + 1]}`);
    applyQuality(QUALITY.levels[i + 1]);
    save();
  } else if (!forcedQuality && !manualQuality && state.opt.autoQ && !potato && state.quality === 'low' && fps.value < QUALITY.potatoFps) {
    potato = true;
    platform.logWarning(`fps ${fps.value.toFixed(1)}: pixel ratio → ${QUALITY.potatoPixelRatio}`);
    world.setQuality({ ...QUALITY.low, shadow: 0, pixelRatio: QUALITY.potatoPixelRatio });
  }
}

let selected = -1;
let paused = false;
let adPlaying = false;
let visiting = -1;     // planet map: index of a completed planet being looked at, -1 = at home
let visitTown = null;  // its buildings

let fxTapAt = 0;
const hud = createHud(document.getElementById('hud'), {
  onBuild: (type) => doBuild(selected, type),
  onUpgrade: () => doUpgrade(selected),
  onClose: () => select(-1),
  onZoom: (f) => controls.zoomBy(f),
  onSound: () => {
    state.sound = !state.sound;
    sfx.unlock();
    sfx.setEnabled(state.sound);
    hud.setSound(state.sound);
    save();
  },
  onFlare: () => useFlare(),
  onInstant: () => useInstant(),
  onQuests: () => openQuests(),
  onAchievements: () => openAchievements(),
  onClaimQuest: (id) => doClaimQuest(id),
  onFly: () => showComplete(),
  onPlanets: () => openPlanets(),
  onVisit: (p) => travel(p < 0 ? state.planet : p), // -1: back home
  onGalaxyBack: () => closeGalaxy(),
  onGalaxySelect: (p) => galaxySelect(p),
  onGalaxyAction: () => galaxyAction(),
  onBeta: () => openBeta(),
  onEmpire: () => openEmpire(),
  onEmpireTab: (tab) => openEmpire(tab),
  onResident: () => residentTap(),
  onDisasterStop: () => stopDisaster(),
  onQuality: () => {
    const L = QUALITY.levels;
    manualQuality = true;
    applyQuality(L[(L.indexOf(state.quality) + 1) % L.length]);
    hud.toast(t('quality.toast', { q: t('quality.' + state.quality) }));
    save();
  },
  qualityName: () => t('quality.' + state.quality),
  onOpenMenu: () => { sfx.unlock(); sfx.click(); select(-1); },
  getSettings: () => ({
    ...state.opt, quality: state.quality, lang: hosted ? null : getLang(),
    canVibrate: typeof navigator.vibrate === 'function',
  }),
  onSetting: (key, v) => {
    const o = state.opt;
    if (key === 'sound') { state.sound = v; sfx.unlock(); sfx.setEnabled(v); hud.setSound(v); }
    else if (key === 'fx' || key === 'mus') {
      o[key] = v;
      sfx.setVolumes(o.fx, o.mus);
      if (key === 'fx' && performance.now() - fxTapAt > 160) { fxTapAt = performance.now(); sfx.tap(); } // a sample of the new level
    }
    else if (key !== 'reset') sfx.click();
    if (key === 'vibro') { o.vibro = v; sfx.setVibrate(v); if (v) sfx.buzz?.(30); }
    else if (key === 'quality') { manualQuality = true; applyQuality(v); }
    else if (key === 'autoQ') { o.autoQ = v; if (v) manualQuality = false; }
    else if (key === 'shadows') { o.shadows = v; applyQuality(state.quality); }
    else if (key === 'fps') { o.fps = v; if (!v) hud.setFps(null); }
    else if (key === 'lang') {
      try { localStorage.setItem(LANG_KEY, v); } catch { /* storage blocked */ }
      save().finally(() => location.reload()); // every text is built once: a fresh start in the new language
      return;
    } else if (key === 'reset') { askReset(); return; }
    save();
  },
  onFullscreen: () => {
    const d = document;
    (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen()).catch(() => {});
  },
});
// Platforms have a fullscreen button of their own.
if (hosted || !document.fullscreenEnabled) hud.hideFullscreen();
else window.addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) hud.onFullscreenKey(); });
hud.setSound(state.sound);
if (inPlayables) hud.hideSound();
if ('demoAdUi' in platform) platform.demoAdUi = () => hud.demoAd();

// Rewarded ads mute the game and pause the simulation while they play (TZ §8.1).
const ads = createAds(platform, {
  onStart: () => { adPlaying = true; sfx.setAdMute(true); },
  onEnd: () => { adPlaying = false; sfx.setAdMute(false); last = performance.now(); },
});

const controls = createControls(canvas, world, {
  onTap,
  onInteract: () => {
    sfx.unlock();
    if (state.planet === 0 && E.builtCount(state) === 0) teleStep('first_touch');
  },
  onEscape: inPlaygama ? null : () => { if (hud.escape()) return; if (galaxy.active) closeGalaxy(); else if (visiting >= 0) travel(state.planet); else select(-1); },
  isPaused: () => paused,
  onRotate: (ax, ay) => galaxy.active && galaxy.rotate(ax, ay),
  canAutoRotate: () => (galaxy.active ? gxSel < 0 : selected < 0 && (visiting >= 0 || E.builtCount(state) > 0)),
});

for (let i = 0; i < slots.length; i++) world.syncBuilding(i, state.buildings[i], false);

// Start facing a building (or an equator slot for a new game).
{
  const first = state.buildings.findIndex(Boolean);
  const start = first >= 0 ? first : 11;
  world.pivot.quaternion.copy(world.focusQuaternion(start, new THREE.Quaternion()));
}

// ---------- picking ----------
const scr = { x: 0, y: 0, facing: 0 };
function pick(x, y) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const radius = THREE.MathUtils.clamp(Math.min(w, h) * 0.085 / world.zoom, 40, 64);
  let best = -1;
  let bestD = radius;
  for (let i = 0; i < slots.length; i++) {
    world.slotScreen(i, state.buildings[i] ? 0.7 : 0.15, scr);
    if (scr.facing < 0.2) continue;
    const d = Math.hypot(scr.x - x, scr.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Most camera-facing free slot: where the first-build glow goes.
function suggestSlot() {
  let best = -1;
  let bestF = 0.3;
  for (let i = 0; i < slots.length; i++) {
    if (state.buildings[i]) continue;
    world.slotScreen(i, 0, scr);
    if (scr.facing > bestF) { bestF = scr.facing; best = i; }
  }
  return best;
}

// ---------- actions ----------
const teleStep = (id) => tele.step(id, PLANETS[state.planet].id, state.playTime);
const teleMilestone = (id) => tele.milestone(id, state.playTime);
const teleStart = () => tele.started(PLANETS[state.planet].id, state.planet + 1);

function onTap(x, y) {
  if (galaxy.active) {
    if (galaxy.ready) { const p = galaxy.pick(x, y, window.innerWidth, window.innerHeight); if (p >= 0) galaxySelect(p); }
    return;
  }
  if (comet.hit(x, y, window.innerWidth, window.innerHeight)) { catchComet(); return; }
  if (visiting >= 0) return; // a visited town is only looked at
  const i = pick(x, y);
  if (i < 0) { select(-1); return; }
  if (!state.buildings[i] && E.builtCount(state) === 0) {
    doBuild(i, 'house');   // the very first build is one tap
    return;
  }
  if (state.buildings[i]) tapBuilding(i);
  else sfx.tap();
  select(i);
}

function select(i) {
  selected = i;
  if (i >= 0) {
    world.setRing(i, false);
    world.slotScreen(i, 0, scr);
    if (scr.facing < 0.9) controls.focusOn(world.focusQuaternion(i, new THREE.Quaternion()));
  } else {
    world.setRing(-1, false);
  }
  refreshPanel();
}

function doBuild(i, type) {
  if (i < 0) return;
  const usedTicket = state.tickets > 0;
  const err = E.build(state, i, type, Math.floor(Math.random() * 3));
  if (err) {
    tele.failed('build', err);
    sfx.error();
    if (err === 'coins') hud.toast(t('toast.noCoins'));
    if (err === 'locked') hud.toast(t('toast.locked', { n: fmt(E.unlockAt(state, type)) }));
    if (err === 'limit') hud.toast(t('toast.limit'));
    if (err === 'res') hud.toast(t('toast.res', { need: resText(E.wonderRes(state)) }));
    return;
  }
  state.stats.built++;
  teleStep('building_' + E.builtCount(state));
  state.stats.builtBy[type] = (state.stats.builtBy[type] || 0) + 1;
  if (type === 'wonder') state.stats.wonders++;
  world.syncBuilding(i, state.buildings[i], true);
  world.burstCoins(i, 8);
  sfx.build();
  if (usedTicket) hud.toast(t('toast.freeBuild'));
  select(-1);
  hud.hint(null);
  save();
}

function afterUpgrade(i) {
  state.stats.upgrades++;
  if (state.stats.upgrades === 1) teleMilestone('first_upgrade');
  world.syncBuilding(i, state.buildings[i], true);
  world.burstCoins(i, 10);
  sfx.upgrade();
  if (state.buildings[i].l >= ECONOMY.maxLevel) hud.toast(t('toast.maxLevel'));
  refreshPanel();
  save();
  if (E.needsSpec(state.buildings[i])) after(450, () => openSpec(i)); // level 3 reached: pick a path
}

function doUpgrade(i) {
  if (i < 0) return;
  const err = E.upgrade(state, i);
  if (err) {
    if (err === 'spec') { openSpec(i); return; }
    tele.failed('upgrade', err);
    sfx.error();
    if (err === 'coins') { hud.toast(t('toast.noCoins')); hud.shake(); }
    if (err === 'res') { hud.toast(t('toast.res', { need: resText([E.upgradeRes(state, state.buildings[i])]) })); hud.shake(); }
    return;
  }
  afterUpgrade(i);
}

// Specialisation choice (TZ §9): two paths per building type, picked once at level 3.
function openSpec(i) {
  const b = state.buildings[i];
  if (!E.needsSpec(b) || hud.modalOpen) return;
  const def = BUILDINGS[b.t];
  const buttons = SPECS[b.t].map((sp, n) => ({
    label: `${sp.icon} ${sp.name}`, sub: sp.desc, kind: 'spec',
    onClick: () => {
      if (E.chooseSpec(state, i, n + 1)) return;
      world.syncBuilding(i, state.buildings[i], true);
      world.burstCoins(i, 12);
      sfx.chest();
      hud.toast(`:spark: ${def.name} → ${sp.name}`);
      refreshPanel();
      save();
    },
  }));
  buttons.push({ label: t('spec.later'), kind: 'plain', onClick: () => {} });
  hud.modal({ icon: def.icon, title: t('spec.title'), text: t('spec.text', { name: def.name, level: b.l }), buttons });
}

function tapBuilding(i) {
  const bonus = E.tapBonus(state, slots, i);
  E.earn(state, bonus);
  state.stats.taps++;
  world.slotScreen(i, 1.6, scr);
  hud.float(scr.x, scr.y, '+' + Math.floor(bonus));
  world.burstCoins(i, 3);
  sfx.coin();
}

function grant(amount) {
  E.earn(state, amount);
  hud.float(window.innerWidth / 2, window.innerHeight * 0.35, '+' + fmt(amount), 'big');
  sfx.coin();
  save();
}

// ---------- comets & rewards ----------
function catchComet() {
  const pos = comet.catch();
  world.burstAt(pos, 18);
  sfx.chest();
  state.stats.comets++;
  state.cometTimer = nextCometDelay(false);
  openChest(Math.round(chestReward(E.totalIncome(state, slots)) * E.fx(state, 'comet')));
}

// Offers that need a rewarded ad are hidden where the platform has none.
const hasRewarded = () => platform.rewardedSupported?.() !== false;
const adOffer = (key) => hasRewarded() && adReady(state, key);
const flareMode = () => { const m = flareOffer(state); return m === 'ready' && !hasRewarded() ? 'hidden' : m; };

function openChest(reward) {
  const buttons = [];
  if (adOffer('chest')) {
    buttons.push({
      label: t('ad.offer', { mul: ADS.chestMul, amount: fmt(reward * ADS.chestMul) }), kind: 'ad',
      onClick: async () => {
        const r = await ads.rewarded('chest');
        if (r === 'ok') { markAdUsed(state, 'chest'); grant(reward * ADS.chestMul); }
        else { grant(reward); hud.toast(t('ad.failReward')); }
      },
    });
  }
  buttons.push({ label: t('take'), kind: 'primary', onClick: () => grant(reward) });
  hud.modal({ icon: ':gift:', title: t('chest.title'), text: t('chest.text'), amount: reward, buttons });
}

async function useFlare() {
  if (flareMode() !== 'ready' || ads.busy) return;
  const r = await ads.rewarded('flare');
  if (r === 'ok') {
    startFlare(state, ADS.flareSec);
    hud.banner(t('flare.title'), t('flare.sub', { mul: ADS.flareMul, time: fmtAway(ADS.flareSec) }));
  } else if (inPlaygama) { // Playgama 2.2.5: nothing is given for an ad that was not watched to the end
    hud.toast(t('ad.tryLater'));
    return;
  } else {
    startFlare(state, ADS.flareFallbackSec);
    hud.toast(t('flare.fail', { time: fmtAway(ADS.flareFallbackSec) }));
  }
  sfx.upgrade();
  save();
}

async function useInstant() {
  const i = selected;
  if (i < 0 || !adOffer('instant') || ads.busy) return;
  if (E.needsSpec(state.buildings[i])) { openSpec(i); return; }
  const r = await ads.rewarded('instant');
  if (r !== 'ok') { hud.toast(t('ad.tryLater')); return; }
  markAdUsed(state, 'instant');
  if (state.buildings[i]) {
    if (!E.upgradeFree(state, i)) afterUpgrade(i);
  } else {
    state.tickets++;
    hud.toast(t('toast.pickFree'));
    refreshPanel();
    save();
  }
}

function fmtAway(sec) {
  if (sec < 3600) return t('time.m', { m: Math.max(1, Math.round(sec / 60)) });
  const hh = Math.floor(sec / 3600);
  const mm = Math.round((sec % 3600) / 60);
  return mm ? t('time.hm', { h: hh, m: mm }) : t('time.h', { h: hh });
}

// Offline income on return (TZ §8.2): base share of income (ADS.offlineShare), ×2 for an ad.
function checkReturn(awaySec) {
  if (hud.modalOpen) return;
  const mul = state.boostMul;
  state.boostMul = 1;
  const amount = offlineReward(E.totalIncome(state, slots), awaySec) * E.fx(state, 'offline');
  state.boostMul = mul;
  if (!(amount > 0)) return;
  const buttons = [];
  if (adOffer('return')) {
    buttons.push({
      label: t('ad.offer', { mul: ADS.returnMul, amount: fmt(amount * ADS.returnMul) }), kind: 'ad',
      onClick: async () => {
        const r = await ads.rewarded('return');
        if (r === 'ok') { markAdUsed(state, 'return'); grant(amount * ADS.returnMul); }
        else { grant(amount); hud.toast(t('ad.failReward')); }
      },
    });
  }
  buttons.push({ label: t('take'), kind: 'primary', onClick: () => grant(amount) });
  const capped = awaySec > ADS.offlineMaxSec ? t('return.capped', { time: fmtAway(ADS.offlineMaxSec) }) : '';
  hud.modal({ icon: ':moon:', title: t('return.title'), text: t('return.text', { time: fmtAway(awaySec), capped }), amount, buttons });
}

function refreshPanel() {
  if (selected < 0) { hud.hidePanel(); return; }
  const b = state.buildings[selected];
  const instant = adOffer('instant');
  if (!b) {
    const free = state.tickets > 0;
    hud.showBuild(selected, BUILDING_ORDER.map((type) => ({
      type,
      cost: E.buildPrice(state, type),
      income: BUILDINGS[type].income * E.seasonMultiplier(type, state.season),
      unlock: E.unlockAt(state, type),
      ...buildCardState(type, free),
    })), { instant, tickets: state.tickets });
    return;
  }
  const def = BUILDINGS[b.t];
  const sp = E.specOf(b);
  const income = E.buildingIncome(state, slots, selected);
  const u = {
    icon: sp ? sp.icon : def.icon, name: sp ? `${def.name} · ${sp.name}` : def.name, level: b.l, max: ECONOMY.maxLevel,
    income, next: income * ECONOMY.incomeLevelGrowth,
    cost: E.upgradePrice(state, b), can: !E.canUpgrade(state, selected), instant,
    pickSpec: E.needsSpec(b),
  };
  // Share this building gives to its neighbours per level (parks, apiary, museum, power plant).
  const auraPerLevel = (b.t === 'park' ? ECONOMY.parkBonusPerLevel * ((sp && sp.parkMul) || 1) : 0) + ((sp && sp.aura) || 0);
  const notes = [];
  if (auraPerLevel > 0) {
    const pct = (l) => Math.round(auraPerLevel * 100 * l);
    const aura = b.l >= u.max || u.pickSpec ? t('note.aura', { a: pct(b.l) }) : t('note.auraNext', { a: pct(b.l), b: pct(b.l + 1) });
    if (income > 0) notes.push(aura);
    else u.infoText = t('note.auraIncome', { aura });
    const n = slots[selected].neighbors.filter((j) => state.buildings[j] && E.baseIncome(state.buildings[j]) > 0).length;
    notes.push(t('note.nearby', { n }));
  }
  if (income > 0 || b.t !== 'park') {
    const pb = E.parkBonus(state, slots, selected);
    if (pb > 0) notes.push(t('note.neighbors', { p: Math.round(pb * 100) }));
    if (pb < 0) notes.push(t('note.neighborsBad', { p: Math.round(-pb * 100) }));
    if (sp && sp.mul) notes.push(`${sp.icon} ×${sp.mul}`);
    if (sp && sp.tap) notes.push(t('note.tap', { icon: sp.icon, x: sp.tap }));
    if (E.seasonMultiplier(b.t, state.season) > 1) notes.push(t('note.season', { icon: SEASON_INFO[state.season].icon }));
    if (state.boostMul > 1) notes.push(t('note.flare'));
  }
  if (def.sci) notes.push(t('note.sci', { a: fmtSmall(def.sci * Math.pow(ECONOMY.incomeLevelGrowth, b.l - 1)) }));
  if (b.t === 'wonder') u.infoText = t('note.wonder', { p: Math.round(COLONY.wonderBonus * 100 * b.l) });
  const need = E.upgradeRes(state, b);
  if (need) notes.push(t('note.res', { need: resText([need]) }));
  u.note = notes.join(' · ');
  hud.showUpgrade(selected, u);
}

// ---------- retention: quests, daily gift, achievements (TZ §9) ----------

// Income without the solar flare: quests and achievements should not be won by a temporary ×2.
function baseRate() {
  const mul = state.boostMul;
  state.boostMul = 1;
  const r = E.totalIncome(state, slots);
  state.boostMul = mul;
  return r;
}
const retentionCtx = () => ({ rate: baseRate() });

const rewardText = (r) => (r.ticket ? ':ticket:' : resIcon() + ' ' + fmt(r.coins));

function questItems(ctx) {
  return state.quests.map((q) => {
    const p = questProgress(state, q, ctx);
    return { id: q.id, icon: questIcon(q), text: questText(q), have: p.have, need: p.need, done: p.done, reward: rewardText(questReward(q, ctx.rate)) };
  });
}

function openQuests() {
  sfx.unlock();
  const ctx = retentionCtx();
  if (E.builtCount(state) > 0) ensureQuests(state, ctx);
  if (!state.quests.length) { hud.toast(t('toast.needBuild')); return; }
  select(-1);
  hud.showQuests(questItems(ctx));
}

function openAchievements() {
  sfx.unlock();
  select(-1);
  hud.showAchievements(ACHIEVEMENTS.map((a) => ({ icon: a.icon, name: a.name, desc: a.desc, got: state.ach.includes(a.id) })));
}

let questBreak = false;   // a claimed quest ends a stretch of play: an interstitial once its window is closed
function doClaimQuest(id) {
  const reward = claimQuest(state, id, retentionCtx());
  if (!reward) return;
  if (state.stats.quests === 1) teleMilestone('first_quest');
  notified.delete(id);
  questBreak = inPlaygama;
  if (reward.ticket) {
    hud.toast(t('toast.ticketQuest'));
    sfx.chest();
    save();
  } else {
    grant(reward.coins);
  }
  hud.showQuests(questItems(retentionCtx()));
  checkRetention();
}

// Daily gift: once per local calendar day, never in the first seconds of a new game.
function tryDaily() {
  if (hud.modalOpen || E.builtCount(state) === 0 || state.playTime < DAILY.minPlaySec) return;
  const today = dayIndex(platform.now(), new Date().getTimezoneOffset());
  const streak = dailyStreak(state, today);
  if (!streak) return;
  const r = dailyReward(streak, baseRate());
  const take = (mul) => {
    if (!takeDaily(state, today)) return;
    teleMilestone('daily_gift_' + Math.min(streak, DAILY.streakCap));
    if (r.ticket) { state.tickets += r.ticket; hud.toast(t('toast.ticketPlus')); }
    grant(r.coins * mul);
    checkRetention();
  };
  const buttons = [];
  if (adOffer('daily')) {
    buttons.push({
      label: t('ad.offer', { mul: DAILY.adMul, amount: fmt(r.coins * DAILY.adMul) }), kind: 'ad',
      onClick: async () => {
        const res = await ads.rewarded('daily');
        if (res === 'ok') { markAdUsed(state, 'daily'); take(DAILY.adMul); }
        else { take(1); hud.toast(t('ad.failGift')); }
      },
    });
  }
  buttons.push({ label: t('take'), kind: 'primary', onClick: () => take(1) });
  const text = streak === 1 ? t('daily.first') : t('daily.streak', { n: streak });
  hud.modal({ icon: ':gift:', title: t('daily.title'), text, amount: r.coins, ticket: r.ticket, streak, streakCap: DAILY.streakCap, buttons });
  sfx.chest();
}

const TELE_FUNNEL = new Set(['first', 'town10', 'full', 'complete']);   // achievements the funnel steps already tell about
const notified = new Set();   // quests already announced as done
let questsPrimed = false;

// A complete planet offers the flight to the next one; on the last planet, Playables (Design §5): tell the
// player when there is no more content. Shown once per planet per session; the :rocket: button reopens the offer.
let pendingComplete = false;
let completeShown = isComplete(state) && !canFly(state); // the last planet, finished in an earlier session
function showComplete() {
  if (hud.modalOpen) { pendingComplete = true; return; }
  pendingComplete = false;
  completeShown = true;
  const next = nextPlanet(state);
  if (next && canFly(state)) {
    const mul = 1 + PLANET.incomeBonus * (state.done.length + 1);
    hud.modal({
      icon: next.icon, title: t('fly.title'),
      text: t('fly.text', { n: slots.length, l: PLANET.flyLevel, name: next.name, mul }),
      buttons: [
        { label: t('fly.later'), kind: 'plain', onClick: () => {} },
        { label: t('fly.go'), kind: 'primary', onClick: () => doFly() },
      ],
    });
  } else {
    hud.modal({
      icon: ':crown:', title: t('complete.title'),
      text: t('complete.text', { n: slots.length, l: ECONOMY.maxLevel }),
      buttons: [{ label: t('complete.ok'), kind: 'primary', onClick: () => {} }],
    });
  }
  sfx.chest();
}

// Flight to the next planet: an interstitial ad (a natural pause, TZ §8.3), the warp screen, and the new
// planet is built while the screen is covered. The finished town stays in state.done.
let flying = false;
async function doFly() {
  const next = nextPlanet(state);
  if (flying || visiting >= 0 || !next || !canFly(state)) return;
  flying = true;
  select(-1);
  await ads.interstitial('planet_flight');
  // The galaxy opens (or is already open), the next planet is picked out, the camera dives at it, then the warp.
  if (!galaxy.active) openPlanets(true);
  gxBusy = true;
  galaxy.open(viewIndex(), () => {
    gxBusy = false;
    galaxySelect(state.planet + 1);
    gxBusy = true;
    hud.galaxyCard(null);
    after(900, () => galaxy.dive(state.planet + 1, warpToNext));
  });
}

function warpToNext() {
  const next = nextPlanet(state);
  sfx.fly();
  hud.flight(t('fly.flight', { name: next.name }), PLANET.flightSec, () => {
    teleStep('planet_completed');
    flyToNextPlanet(state);
    teleStart();
    resetLive();
    const def = currentPlanet(state);
    applyTheme();
    hud.setResource();
    leaveGalaxy();
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, null, false);
    world.buildLand(def);
    sky.setPlanet(def);
    seasons.setPlanet(def);
    life.setPlanet(def);
    world.pivot.quaternion.copy(world.focusQuaternion(11, new THREE.Quaternion()));
    completeShown = false;
    notified.clear();
    hud.setFly(false);
    refreshPanel();
    save();
    hud.hint(t('hint.first'));
    after(PLANET.flightSec * 1000 - 600, () => {
      flying = false;
      hud.banner(t('fly.arrived', { icon: def.icon, name: def.name }), t('fly.bonus', { mul: E.planetMultiplier(state) }));
      sfx.upgrade();
    });
  });
}

// ---------- galaxy view (planet map): the camera pulls back into space, planets are picked right there ----------
const viewIndex = () => (visiting >= 0 ? visiting : state.planet);
let gxSel = -1;
let gxBusy = false;   // a dive / flight is under way: no more choices
const gxPos = PLANETS.map(() => ({ x: 0, y: 0, r: 0, behind: true }));

function gxKind(p) {
  if (p === state.planet) return 'home';
  if (beta.on) return 'beta';
  if (state.done.some((d) => d.p === p)) return 'done';
  return p === state.planet + 1 ? 'next' : 'locked';
}
function gxStatus(p) {
  const kind = gxKind(p);
  const done = state.done.find((d) => d.p === p);
  if (kind === 'home') return t('map.home');
  if (kind === 'beta') return t('beta.status');
  if (kind === 'done') return t('map.done', { n: done.b.filter(Boolean).length });
  return kind === 'next' && canFly(state) ? t('gx.ready') : t('gx.lockedShort');
}

function openPlanets(forFlight = false) {
  sfx.unlock();
  select(-1);
  if (galaxy.active || (flying && !forFlight)) return;
  gxSel = -1;
  gxBusy = false;
  galaxy.open(viewIndex());
  hud.hint(null);
  hud.showGalaxy(PLANETS.map((def, p) => ({ p, icon: def.icon, name: def.name, status: gxStatus(p), kind: gxKind(p), here: p === viewIndex() })));
}

function galaxySelect(p) {
  if (gxBusy || p < 0) return;
  gxSel = p;
  const def = PLANETS[p];
  const kind = gxKind(p);
  let action;
  if (p === viewIndex()) action = { label: t('map.here') };
  else if (kind === 'beta') action = { label: t('beta.go') };
  else if (kind === 'home') action = { label: t('map.goHome') };
  else if (kind === 'done') action = { label: t('map.visit') };
  else if (kind === 'next' && canFly(state) && visiting < 0) action = { label: t('gx.fly') };
  else action = { label: t('map.peek') }; // a locked planet: fly over to look at its land, nothing to build there
  hud.galaxyCard({
    icon: def.icon, name: def.name, desc: def.desc, action,
    status: action.label === t('map.peek') ? t('gx.locked', { name: PLANETS[Math.max(0, p - 1)].name }) : gxStatus(p),
    res: t('gx.res', { icon: '%', name: def.resName }).replace('%', def.res), // the planet's own icon, not the theme's
  });
  sfx.tap();
}

function galaxyAction() {
  const p = gxSel;
  if (gxBusy || p < 0) return;
  const kind = gxKind(p);
  if (p === viewIndex()) { closeGalaxy(); return; }
  if (kind === 'beta' || kind === 'home' || kind === 'done') {
    gxBusy = true;
    hud.galaxyCard(null);
    galaxy.dive(p, () => (beta.on ? betaGo(p) : travel(p)));
  } else if (kind === 'next' && canFly(state) && visiting < 0) doFly();
  else {
    gxBusy = true;
    hud.galaxyCard(null);
    galaxy.dive(p, () => travel(p));
  }
}

function closeGalaxy() {
  if (gxBusy || !galaxy.active) return;
  galaxy.close();
  hud.hideGalaxy();
}

// Under the warp screen: back to the planet view at once.
function leaveGalaxy() {
  galaxy.close(true);
  hud.hideGalaxy();
  gxBusy = false;
  gxSel = -1;
}

// Flight between the home planet and another one: a completed planet shows its town, a locked one only its
// empty land. The land and the town are rebuilt under the warp screen.
async function travel(p) {
  const home = p === state.planet;
  const done = state.done.find((d) => d.p === p);
  if (flying || p === (visiting >= 0 ? visiting : state.planet)) return;
  flying = true;
  select(-1);
  if (inPlaygama) await ads.interstitial('planet_flight');
  const def = PLANETS[p];
  sfx.fly();
  hud.flight(t('fly.flight', { name: def.name }), PLANET.flightSec, () => {
    leaveGalaxy();
    resetLive();
    visiting = home ? -1 : p;
    const town = home ? state.buildings : done ? unpackBuildings(done.b) : new Array(slots.length).fill(null);
    visitTown = home ? null : town;
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, null, false);
    world.buildLand(def);
    sky.setPlanet(def);
    seasons.setPlanet(def);
    life.setPlanet(def);
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, town[i], false);
    world.setRing(-1, false);
    const first = town.findIndex(Boolean);
    world.pivot.quaternion.copy(world.focusQuaternion(first >= 0 ? first : 11, new THREE.Quaternion()));
    hud.setVisit(home ? null : { title: `${def.icon} ${def.name}${done ? '' : ' · ' + t('map.peekTag')}`, home: t('map.goHome') });
    hud.hint(home && E.builtCount(state) === 0 ? t('hint.first') : null);
    hud.setFly(false);
    after(PLANET.flightSec * 1000 - 600, () => { flying = false; });
  });
}

// ---------- beta test: endless resource, every planet and building open; nothing is saved ----------
// The real save is never touched: saving stops while beta is on, and leaving beta reloads the page.
const BETA_COINS = 1e15;
const beta = { on: false, towns: [] };   // towns: buildings per planet index while in beta

function startBeta() {
  if (beta.on) return;
  beta.on = true;
  tele.mute();   // the sandbox is not real progress; leaving it reloads the page
  state.done.forEach((d) => { beta.towns[d.p] = unpackBuildings(d.b); }); // finished towns are editable copies
  state.coins = BETA_COINS;
  state.earned = Math.max(state.earned, BETA_COINS);   // every building type unlocked
  state.sci = BETA_COINS;
  for (const p of PLANETS) state.res[p.id] = BETA_COINS;
  completeShown = true;
  hud.setBeta(true);
  hud.setFly(false);
  hud.hint(null);
  hud.banner(t('beta.onTitle'), t('beta.onSub'));
  sfx.upgrade();
  if (visiting >= 0) betaGo(visiting);
  refreshPanel();
}

// The town of this planet becomes the one being built (a copy in memory) under the warp screen.
function betaGo(p) {
  if (flying) return;
  flying = true;
  select(-1);
  const def = PLANETS[p];
  sfx.fly();
  hud.flight(t('fly.flight', { name: def.name }), PLANET.flightSec, () => {
    leaveGalaxy();
    resetLive();
    beta.towns[state.planet] = state.buildings;   // the home town, also while a finished one was being visited
    const fresh = !beta.towns[p];                 // first look at this planet: show every building at once
    state.planet = p;
    state.buildings = beta.towns[p] || new Array(slots.length).fill(null);
    visiting = -1;
    visitTown = null;
    applyTheme();
    hud.setResource();
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, null, false);
    world.buildLand(def);
    sky.setPlanet(def);
    seasons.setPlanet(def);
    life.setPlanet(def);
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, state.buildings[i], false);
    if (fresh) betaShowcase();
    world.setRing(-1, false);
    const first = state.buildings.findIndex(Boolean);
    world.pivot.quaternion.copy(world.focusQuaternion(first >= 0 ? first : 11, new THREE.Quaternion()));
    hud.setVisit(null);
    refreshPanel();
    after(PLANET.flightSec * 1000 - 600, () => { flying = false; });
  });
}

// Showcase: every type at every level (type by column, level by row), specialisations alternate.
function betaShowcase() {
  state.buildings.forEach((_, i) => {
    const l = 1 + (Math.floor(i / BUILDING_ORDER.length) % ECONOMY.maxLevel);
    state.buildings[i] = { t: BUILDING_ORDER[i % BUILDING_ORDER.length], l, v: i % 3, s: l >= SPEC_LEVEL && SPECS[BUILDING_ORDER[i % BUILDING_ORDER.length]] ? 1 + (i % 2) : 0 };
    world.syncBuilding(i, state.buildings[i], true);
  });
}
function betaMax() {
  state.buildings.forEach((b, i) => {
    if (!b) return;
    b.l = ECONOMY.maxLevel;
    if (!b.s && SPECS[b.t]) b.s = 1 + (i % 2);
    world.syncBuilding(i, b, true);
  });
}
function betaClear() {
  state.buildings.fill(null);
  for (let i = 0; i < slots.length; i++) world.syncBuilding(i, null, false);
}

function openBeta() {
  sfx.unlock();
  select(-1);
  if (!beta.on) {
    hud.modal({
      icon: ':science:', title: t('beta.title'), text: t('beta.text'),
      buttons: [
        { label: t('beta.enable'), kind: 'spec', onClick: () => startBeta() },
        { label: t('beta.cancel'), kind: 'plain', onClick: () => {} },
      ],
    });
    return;
  }
  const tool = (icon, key, run) => ({ icon, text: t('beta.' + key), sub: t('beta.' + key + '.d'), onClick: () => { hud.closeModal(); run(); refreshPanel(); } });
  hud.showBeta([
    tool(':galaxy:', 'planets', () => openPlanets()),
    tool(':museum:', 'showcase', () => { betaShowcase(); sfx.build(); }),
    tool(':star:', 'max', () => { betaMax(); sfx.upgrade(); }),
    tool(':leaf:', 'clear', () => { betaClear(); sfx.tap(); }),
    tool(':leaf:', 'season', () => { state.seasonTime = TIMING.seasonSec; }),
    tool(':home:', 'exit', () => { location.reload(); }),
  ]);
}

// ---------- stage 6: resources, research, empire sheet, residents, events, disasters ----------
const resIconOf = (id) => PLANETS.find((p) => p.id === id)?.res || '?';
const resText = (list) => list.filter(Boolean).map((r) => `${resIconOf(r.id)} ${fmt(r.n)}`).join(' + ');
const fmtSmall = (x) => (x < 10 ? x.toFixed(1) : fmt(x));
const rand = (a, b) => a + Math.random() * (b - a);

function buildCardState(type, free) {
  const def = BUILDINGS[type];
  if (!E.isUnlocked(state, type)) return { state: 'locked' };
  if (def.limit && E.countOf(state, type) >= def.limit) return { state: 'limit', sub: t('card.limit') };
  if (type === 'wonder') {
    const need = E.wonderRes(state);
    const ok = need.every((r) => (state.res[r.id] || 0) >= r.n);
    if (!ok) return { state: 'res', sub: resText(need) };
    return { state: free || state.coins >= E.buildPrice(state, type) ? 'ok' : 'coins', sub: need.length ? resText(need) : t('note.wonder', { p: Math.round(COLONY.wonderBonus * 100) }) };
  }
  const sub = def.sci ? t('card.sci', { a: fmtSmall(def.sci) }) : undefined;
  return { state: free || state.coins >= E.buildPrice(state, type) ? 'ok' : 'coins', sub };
}

// Second line of the money card: science and the space stock.
function extraLine() {
  const parts = [];
  if (state.sci >= 1 || E.sciRate(state) > 0) parts.push(`:science: ${fmt(Math.floor(state.sci))}`);
  for (const p of PLANETS) if ((state.res[p.id] || 0) >= 1) parts.push(`${p.res} ${fmt(Math.floor(state.res[p.id]))}`);
  return parts;
}

// Empire sheet: research, trade, statistics, skins.
let empTab = 'research';
function openEmpire(tab = empTab) {
  sfx.unlock();
  if (!hud.sheetKey.startsWith('emp')) select(-1);
  empTab = tab;
  hud.showEmpire(empireData());
}
function empireData() {
  const tabs = ['research', 'trade', 'stats', 'skins'].map((id) => ({ id, label: t('emp.' + id) }));
  const rows = [];
  let header = '';
  let key = '';
  if (empTab === 'research') {
    header = t('emp.sciLine', { a: fmt(Math.floor(state.sci)), r: fmtSmall(E.sciRate(state)) });
    for (const x of TECH) {
      const err = E.canResearch(state, x.id);
      const done = err === 'done';
      const need = err === 'need' ? E.techById(x.need) : null;
      key += err ? err[0] : 'y';
      rows.push({
        icon: x.icon, text: x.name, cls: done ? 'done' : need ? 'lock' : '',
        sub: `${need ? t('emp.needTech', { name: need.name }) + ' · ' : ''}${x.desc} · ${x.res ? t('emp.costRes', { s: fmt(x.sci), r: fmt(x.res) }) : t('emp.cost', { s: fmt(x.sci) })}`,
        btn: { label: done ? ':check:' : need ? ':lock:' : t('emp.learn'), disabled: !!err, onClick: () => doResearch(x.id) },
      });
    }
  } else if (empTab === 'trade') {
    const price = E.sellPrice(state);
    header = t('emp.tradeSub', { p: resIcon() + ' ' + fmtSmall(price) });
    const rates = Object.fromEntries(E.colonyRates(state).map((r) => [r.id, r.rate]));
    for (const p of PLANETS) {
      const n = state.res[p.id] || 0;
      if (!(n >= 1) && !rates[p.id]) continue;
      key += p.id + (n >= 1 ? 1 : 0);
      rows.push({
        icon: p.res, text: `${p.resName} · ${p.name}`, sub: t('emp.stock', { n: fmt(Math.floor(n)), r: fmtSmall(rates[p.id] || 0) }),
        btn: { label: t('emp.sell'), disabled: n < 4, onClick: () => doSell(p.id, n * 0.25) },
        btn2: { label: t('emp.sellAll'), disabled: n < 1, onClick: () => doSell(p.id, Infinity) },
      });
    }
    if (!rows.length) rows.push({ icon: ':galaxy:', text: t('emp.noRes') });
  } else if (empTab === 'stats') {
    const s = state.stats;
    const hm = (sec) => `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`;
    header = '';
    const stat = (icon, k, v) => rows.push({ icon, text: t('stat.' + k), sub: v, cls: 'stat' });
    stat(':coins:', 'earnedAll', fmt(s.earnedAll || state.earned));
    stat(':chart:', 'rate', fmtSmall(E.totalIncome(state, slots)) + t('perSec'));
    stat(':science:', 'sci', `${fmt(Math.floor(state.sci))} · +${fmtSmall(E.sciRate(state))}${t('perSec')}`);
    stat(':clock:', 'play', hm(state.playTime));
    stat(':crane:', 'built', fmt(s.built));
    stat(':up:', 'upgrades', fmt(s.upgrades));
    stat(':tap:', 'taps', fmt(s.taps));
    stat(':comet:', 'comets', fmt(s.comets));
    stat(':ufo:', 'events', fmt(s.events));
    stat(':person:', 'residents', fmt(s.residents));
    stat(':shield:', 'disasters', fmt(s.disasters));
    stat(':galaxy:', 'planets', `${state.done.length} / ${PLANETS.length}`);
    stat(':bulb:', 'tech', `${state.tech.length} / ${TECH.length}`);
    const by = E.incomeByType(state, slots);
    for (const type of BUILDING_ORDER) if (by[type] > 0) rows.push({ icon: BUILDINGS[type].icon, text: `${t('stat.byType')}: ${BUILDINGS[type].name}`, sub: fmtSmall(by[type]) + t('perSec'), cls: 'stat' });
    key = Object.keys(by).join();
  } else {
    header = t('emp.skinsSub');
    for (const sk of SKINS) {
      const open = sk.test(state);
      const on = state.skin === sk.id;
      key += (open ? 1 : 0) + (on ? 'o' : '');
      rows.push({
        icon: open ? sk.icon : ':lock:', text: sk.name, sub: sk.desc, cls: on ? 'on' : open ? '' : 'lock',
        btn: { label: on ? t('emp.skinOn') : t('emp.skinPick'), disabled: !open || on, onClick: () => pickSkin(sk.id) },
      });
    }
  }
  return { tab: empTab, tabs, rows, header, key };
}
function doResearch(id) {
  if (E.research(state, id)) { sfx.error(); return; }
  const x = E.techById(id);
  hud.toast(`${x.icon} ${x.name}: ${x.desc}`);
  sfx.upgrade();
  refreshPanel();
  openEmpire();
  save();
}
function doSell(id, n) {
  const got = E.sell(state, id, n);
  if (!got) return;
  state.stats.sold = (state.stats.sold || 0) + got;
  hud.toast(t('emp.sold', { a: resIcon() + ' ' + fmt(got) }));
  sfx.coin();
  openEmpire();
  save();
}
function pickSkin(id) {
  const sk = skinOf(id);
  if (!sk.test(state)) return;
  state.skin = id;
  world.setSkin(sk.mats);
  sfx.chest();
  openEmpire();
  save();
}

// Timers and the live state of events (not saved: a reload simply starts the timers over).
const live = {
  ev: EVENTS.firstSec, aurora: 0,
  dis: DISASTER.firstSec, disaster: null,   // { kind, left }
  resT: RESIDENTS.firstSec, req: null, reqUntil: 0,
};
const calm = () => !hud.modalOpen && !galaxy.active && visiting < 0 && !flying && !beta.on;

function liveTick(dt) {
  const built = E.builtCount(state);
  // Aurora: a temporary income multiplier.
  if (live.aurora > 0) { live.aurora -= dt; if (live.aurora <= 0) { state.eventMul = 1; setFx(); } }
  // Random events.
  if (calm() && built >= EVENTS.minBuilt) {
    live.ev -= dt;
    if (live.ev <= 0) { live.ev = rand(EVENTS.gapMin, EVENTS.gapMax) * E.fx(state, 'events'); startEvent(); }
  }
  // Disasters.
  if (live.disaster) {
    live.disaster.left -= dt;
    state.disasterMul = disasterMul();
    if (live.disaster.left <= 0) endDisaster(true);
  } else if (calm() && built >= DISASTER.minBuilt) {
    live.dis -= dt;
    if (live.dis <= 0) startDisaster();
  }
  // Residents.
  if (live.req) {
    const b = state.buildings[live.req.slot];
    if (!b || (!live.req.accepted && time > live.reqUntil)) live.req = null;
  } else if (calm() && built >= RESIDENTS.minBuilt) {
    live.resT -= dt;
    if (live.resT <= 0) {
      live.resT = rand(RESIDENTS.gapMin, RESIDENTS.gapMax);
      live.req = makeRequest(state, slots);
      live.reqUntil = time + RESIDENTS.waitSec;
    }
  }
  placeResident();
  if (live.disaster) {
    const d = live.disaster;
    const cost = stopCost();
    hud.setDisaster({
      text: t('dis.card', { icon: DISASTER.icons[d.kind], name: t('dis.' + d.kind), p: Math.round((1 - state.disasterMul) * 100), t: Math.ceil(d.left) }),
      stop: state.disasterMul < 1 ? t('dis.stop', { c: resIcon() + ' ' + fmt(cost) }) : '', can: state.coins >= cost,
    });
  }
}

function setFx() {
  const fx = live.disaster ? live.disaster.kind : live.aurora > 0 ? 'aurora' : '';
  if (fx) document.body.dataset.fx = fx; else delete document.body.dataset.fx;
}

const eventReward = (sec, min) => Math.max(min, baseRate() * sec) * E.fx(state, 'comet');
function catchFlyer(x, y, amount) {
  E.earn(state, amount);
  state.stats.events++;
  hud.float(x, y, '+' + fmt(amount), 'big');
  sfx.chest();
}
function startEvent() {
  const W = window.innerWidth, H = window.innerHeight;
  const kind = ['ufo', 'meteors', 'aurora'][Math.floor(Math.random() * 3)];
  if (kind === 'ufo') {
    hud.toast(t('ev.ufo'));
    const ltr = Math.random() < 0.5;
    hud.flyer({ icon: ':ufo:', x0: ltr ? -40 : W + 40, y0: H * rand(0.25, 0.45), x1: ltr ? W + 40 : -40, y1: H * rand(0.2, 0.5), sec: EVENTS.ufoSec,
      onTap: (x, y) => catchFlyer(x, y, eventReward(EVENTS.ufoRewardSec, 25)) });
    sfx.comet();
  } else if (kind === 'meteors') {
    hud.toast(t('ev.meteors'));
    for (let i = 0; i < EVENTS.meteors; i++) {
      after(i * 700, () => {
        const x0 = W * rand(0.15, 1.05);
        hud.flyer({ icon: ':comet:', cls: 'small', x0, y0: -40, x1: x0 - W * 0.35, y1: H + 40, sec: EVENTS.meteorSec * rand(0.55, 0.8),
          onTap: (x, y) => catchFlyer(x, y, eventReward(EVENTS.meteorRewardSec, 5)) });
      });
    }
    sfx.comet();
  } else {
    live.aurora = EVENTS.auroraSec;
    state.eventMul = EVENTS.auroraMul;
    state.stats.events++;
    hud.banner(t('ev.aurora'), t('ev.auroraSub', { m: EVENTS.auroraMul, s: EVENTS.auroraSec }));
    sfx.upgrade();
    setFx();
  }
}

function disasterMul() {
  let power = 0;
  for (const b of state.buildings) if (b && b.t === 'power') power += b.l;
  const protection = Math.min(1, E.fx(state, 'shield') + power * DISASTER.powerShield);
  return 1 - DISASTER.loss * (1 - protection);
}
const stopCost = () => Math.ceil(Math.max(20, baseRate() * DISASTER.stopRateSec));
function startDisaster() {
  const kind = DISASTER.kinds[currentPlanet(state).id] || 'storm';
  live.disaster = { kind, left: DISASTER.sec };
  state.disasterMul = disasterMul();
  const name = `${DISASTER.icons[kind]} ${t('dis.' + kind)}`;
  hud.banner(name, state.disasterMul < 1 ? t('dis.start', { p: Math.round((1 - state.disasterMul) * 100) }) : t('dis.protected'));
  sfx.error();
  setFx();
}
function endDisaster(survived) {
  const d = live.disaster;
  if (!d) return;
  live.disaster = null;
  live.dis = rand(DISASTER.gapMin, DISASTER.gapMax);
  state.disasterMul = 1;
  hud.setDisaster(null);
  setFx();
  if (survived) {
    state.stats.disasters++;
    hud.toast(t('dis.over', { icon: DISASTER.icons[d.kind], name: t('dis.' + d.kind) }));
  }
}
function stopDisaster() {
  if (!live.disaster) return;
  const cost = stopCost();
  if (state.coins < cost) { sfx.error(); hud.toast(t('toast.noCoins')); return; }
  state.coins -= cost;
  state.stats.disasters++;
  hud.toast(t('dis.protected'));
  sfx.upgrade();
  endDisaster(false);
  save();
}
// A planet change (flight, visit, beta) ends whatever was going on.
function resetLive() {
  if (live.disaster) endDisaster(false);
  live.aurora = 0;
  state.eventMul = 1;
  live.req = null;
  hud.clearFlyers();
  setFx();
}

function placeResident() {
  const r = live.req;
  if (!r || !calm() || selected >= 0) { hud.placeResident(null); return; }
  world.slotScreen(r.slot, world.buildingTop(r.slot) + 0.5, scr);
  if (scr.facing < 0.25) { hud.placeResident(null); return; }
  const done = r.accepted && requestDone(state, slots, r);
  const icon = r.k === 'gift' ? ':gift:' : done ? ':ok:' : r.accepted ? (r.k === 'near' ? BUILDINGS[r.t].icon : ':up:') : ':chat:';
  hud.placeResident({ x: scr.x, y: scr.y, icon, ready: done });
}
function residentTap() {
  const r = live.req;
  if (!r) return;
  sfx.unlock();
  if (r.accepted && requestDone(state, slots, r)) {
    const amount = Math.max(RESIDENTS.rewardMin, baseRate() * (r.k === 'gift' ? RESIDENTS.giftSec : RESIDENTS.rewardSec));
    live.req = null;
    E.earn(state, amount);
    state.stats.residents++;
    world.burstCoins(r.slot, 10);
    hud.toast(t('rq.thanks', { a: resIcon() + ' ' + fmt(amount) }));
    sfx.chest();
    save();
    return;
  }
  if (r.accepted) { hud.toast(t('rq.wait', { text: requestText(r) })); sfx.tap(); return; }
  hud.modal({
    icon: ':person:', title: t('rq.title'), text: requestText(r),
    buttons: [
      { label: t('rq.decline'), kind: 'plain', onClick: () => { live.req = null; } },
      { label: t('rq.accept'), kind: 'primary', onClick: () => { r.accepted = true; } },
    ],
  });
}

function checkRetention() {
  if (beta.on) return;   // no quests, achievements or flight offers in the sandbox
  if (visiting < 0 && (pendingComplete || (!completeShown && !flying && (canFly(state) || isComplete(state))))) showComplete();
  hud.setFly(canFly(state) && !flying && visiting < 0);
  const ctx = retentionCtx();
  if (E.builtCount(state) > 0 && ensureQuests(state, ctx) && hud.sheetKey.startsWith('q')) hud.showQuests(questItems(ctx));
  let ready = 0;
  for (const q of state.quests) {
    if (!questProgress(state, q, ctx).done) continue;
    ready++;
    if (!notified.has(q.id)) {
      notified.add(q.id);
      if (questsPrimed) { hud.toast(t('toast.questDone', { text: questText(q) })); sfx.coin(); }
    }
  }
  questsPrimed = true;
  hud.setQuestBadge(ready);
  if (hud.sheetKey.startsWith('q')) hud.showQuests(questItems(ctx));

  const got = checkAchievements(state, ctx);
  if (got.length) {
    for (const a of got) if (!TELE_FUNNEL.has(a.id)) teleMilestone('ach_' + a.id);
    // Several at once (e.g. an old save): one summary instead of a pile of toasts.
    if (got.length > 2) hud.toast(t('toast.achMany', { n: got.length }));
    else for (const a of got) hud.toast(`:trophy: ${a.name}: ${a.desc}`);
    sfx.upgrade();
    save();
  }
}

// Settings → reset progress: asked once more, then a fresh game is saved (the player's settings kept) and the
// first planet is built anew under the warp screen. No page reload: it could cut the save off.
function askReset() {
  hud.modal({
    icon: ':warn:', title: t('reset.title'), text: t('reset.text'),
    buttons: [
      { label: t('reset.yes'), kind: 'danger', onClick: () => doReset() },
      { label: t('reset.no'), kind: 'plain', onClick: () => {} }, // last: Esc means "no"
    ],
  });
}
function doReset() {
  if (flying) return;
  flying = true;
  select(-1);
  const def = PLANETS[0];
  sfx.fly();
  hud.flight(`${def.icon} ${def.name}`, PLANET.flightSec, () => {
    leaveGalaxy();
    resetLive();
    Object.assign(live, { ev: EVENTS.firstSec, dis: DISASTER.firstSec, resT: RESIDENTS.firstSec });
    const { sound, quality, opt } = state;
    state = Object.assign(createState(), { sound, quality, opt });
    visiting = -1;
    visitTown = null;
    completeShown = pendingComplete = false;
    notified.clear();
    questsPrimed = false;
    applyTheme();
    hud.setResource();
    hud.setVisit(null);
    hud.setFly(false);
    world.setSkin(skinOf(state.skin).mats);
    for (let i = 0; i < slots.length; i++) world.syncBuilding(i, null, false);
    world.buildLand(def);
    sky.setPlanet(def);
    seasons.setPlanet(def);
    life.setPlanet(def);
    world.setRing(-1, false);
    world.pivot.quaternion.copy(world.focusQuaternion(11, new THREE.Quaternion()));
    refreshPanel();
    save();
    hud.hint(t('hint.first'));
    after(PLANET.flightSec * 1000 - 600, () => { flying = false; });
  });
}

// ---------- persistence & lifecycle ----------
let resetting = false;
// Resolves once the save is written (or has failed: the next autosave tries again).
async function save() {
  if (resetting || !canSave || beta.on) return;
  const now = platform.now();
  state.lastSeen = now;
  await Promise.resolve(platform.saveData(serialize(state, now))).catch((e) => platform.logWarning('save failed: ' + e?.message)); // the SDK may reject with undefined
}

// Pause sources: the platform (SDK onPause/onResume) and a lost WebGL context. While paused nothing runs — no loop,
// no timers, no animations, no rendering, no sound, no input — until the platform resumes the game.
let hiddenAt = 0;
let pausedByAd = false;   // the pause belongs to an ad: coming back is not a return after an absence
const pauseBy = { platform: false, gl: false };
function setPaused(source, on) {
  pauseBy[source] = on;
  const p = pauseBy.platform || pauseBy.gl;
  if (p === paused) return;
  paused = p;
  sfx.setPaused(p);
  document.body.classList.toggle('paused', p);
  hud.setInert(p);
  world.freeze(p);
  pauseTimers(p);
  pauseAnimations(p);
  if (p) {
    controls.release();
    tele.pause();
    if (firstFrame) return;   // paused while loading: nothing to save, the last visit's time must survive
    hiddenAt = platform.now();
    pausedByAd = adPlaying;
    save();
  } else {
    if (hiddenAt && !pausedByAd) checkReturn((platform.now() - hiddenAt) / 1000);
    hiddenAt = 0;
    startLoop();
  }
}

onPlatformPause = (on) => setPaused('platform', on);
platform.onAudioChange((on) => sfx.setAllowed(on));
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); tele.contextLost(); setPaused('gl', true); });
canvas.addEventListener('webglcontextrestored', () => setPaused('gl', false));

// ---------- loop ----------
let last = performance.now();
let saveTimer = 0;
let panelTimer = 0;
let retentionTimer = 0;
let firstFrame = true;
let coinsText = '';
let warp = 1;          // debug time multiplier for the day/season clocks
let time = 0;
let cardTimer = 1;

function seasonCard(env) {
  const info = SEASON_INFO[state.season];
  hud.setSeason({
    name: `${info.icon} ${info.name}`,
    bonus: info.bonus,
    clock: `${env.day > 0.5 ? ':sun:' : ':moon:'} ${clockText(state.dayTime)}`,
    progress: seasonProgress(state),
  });
}

function updateComet(dt) {
  if (!comet.active && !hud.modalOpen && !galaxy.active && E.builtCount(state) > 0) {
    state.cometTimer -= dt;
    if (state.cometTimer <= 0) {
      comet.spawn(seasons.look(state.season).comet);
      sfx.comet();
    }
  }
  if (comet.update(dt) === 'missed') {
    state.cometTimer = nextCometDelay(true);
    hud.toast(t('toast.cometMissed'));
  }
}

let looping = false;
function startLoop() {
  if (looping || paused) return;
  looping = true;
  last = performance.now();
  fps.warm = QUALITY.warmupSec; // first frames after a pause are uneven
  requestAnimationFrame(frame);
}

function frame(now) {
  if (paused) { looping = false; return; } // the loop stops entirely; setPaused restarts it on resume
  requestAnimationFrame(frame);
  const rawDt = Math.max(0, (now - last) / 1000);
  const dt = Math.min(FRAME.maxDt, rawDt);
  last = now;
  if (adPlaying) { fps.warm = QUALITY.warmupSec; return; }
  trackFps(rawDt);
  tele.frame(rawDt * 1000, !hud.modalOpen && !hud.sheetKey && !flying);
  time += dt;
  state.playTime += dt;

  tickBoost(state, dt);
  E.tick(state, slots, dt);
  if (beta.on) state.coins = BETA_COINS;
  const changed = advanceCycles(state, dt * warp);
  if (changed) {
    state.stats.seasons++;
    const info = SEASON_INFO[changed];
    hud.banner(`${info.icon} ${info.name}`, info.bonus);
    sfx.upgrade();
    refreshPanel();
  }
  controls.update(dt);
  updateComet(dt);
  liveTick(dt);

  if (selected < 0 && visiting < 0 && !galaxy.active && E.builtCount(state) === 0) world.setRing(suggestSlot(), true);

  const rate = E.totalIncome(state, slots);
  const boosted = state.boostMul > 1;
  const txt = Math.floor(state.coins) + '|' + rate.toFixed(1) + boosted;
  if (txt !== coinsText) { coinsText = txt; hud.setMoney(beta.on ? Infinity : state.coins, rate, boosted); }

  panelTimer += dt;
  if (panelTimer > 0.25) {
    panelTimer = 0;
    refreshPanel();
    hud.setFlare(flareMode(), state.boostLeft);
    hud.setExtra(extraLine());
  }

  retentionTimer += dt;
  if (retentionTimer > 0.5) {
    retentionTimer = 0;
    checkRetention();
    if (questBreak && !hud.modalOpen && !flying) { questBreak = false; ads.interstitial('quest_claimed'); }
    if (!beta.on) tryDaily();
    if (hud.sheetKey.startsWith('emp')) hud.showEmpire(empireData());
    if (state.opt.fps) hud.setFps(`${Math.round(fps.ema)} FPS`);
  }

  saveTimer += dt;
  if (saveTimer > TIMING.autosaveSec) { saveTimer = 0; save(); }

  const env = sky.update(dt, state.dayTime, galaxy.g);
  if (galaxy.active) {
    galaxy.update(dt);
    const W = window.innerWidth, H = window.innerHeight;
    for (let p = 0; p < gxPos.length; p++) galaxy.screen(p, W, H, gxPos[p]);
    hud.placeGalaxy(gxPos, galaxy.mode === 'diving' ? 0 : THREE.MathUtils.smoothstep(galaxy.g, 0.6, 1), gxSel);
  }
  seasons.update(dt, time, seasonBlend(state), env.day);
  life.update(dt, env, visiting >= 0 ? visitTown : state.buildings);
  music.update((visiting >= 0 ? PLANETS[visiting] : currentPlanet(state)).id, state.season, 1 - THREE.MathUtils.smoothstep(env.day, 0.25, 0.7));
  cardTimer += dt;
  if (cardTimer > 0.2) { cardTimer = 0; seasonCard(env); }

  world.render(dt, env);
  if (firstFrame) {
    firstFrame = false;
    platform.firstFrameReady();
    platform.gameReady();
    tele.loading('first_frame', 4, { quality: state.quality, returning: state.stats.built > 0 });
    if (state.planet === 0 && E.builtCount(state) === 0) teleStart();
    if (state.lastSeen > 0) checkReturn((platform.now() - state.lastSeen) / 1000);
  }
}

if (E.builtCount(state) === 0) hud.hint(t('hint.first'));
if (!canSave) hud.toast(t('toast.noSave'));
if (platformPaused) setPaused('platform', true);
startLoop();

// ---------- debug (DEBUG_MODE only: never in the published build) ----------
if (DEBUG_MODE) {
  const dbg = window.__game = {
    state: () => state, slots, world, save, select, comet, platform, sfx, fps, galaxy,
    addCoins(n) { E.earn(state, n); },
    warp(n) { warp = n; },
    cometNow() { state.cometTimer = 0; },
    dailyAgain(streak = state.daily.streak) { state.daily.last = dayIndex(platform.now(), new Date().getTimezoneOffset()) - 1; state.daily.streak = streak; },
    playTime(n) { state.playTime = n; },
    unlockAll() { state.earned = Math.max(state.earned, ...BUILDING_ORDER.map((t) => E.unlockAt(state, t))); },
    maxAll() {
      let n = 0;
      state.buildings.forEach((b, i) => {
        if (!b || b.l >= ECONOMY.maxLevel) return;
        b.l = ECONOMY.maxLevel;
        if (!b.s && SPECS[b.t]) b.s = 1;   // levels past 3 need a specialisation: take the first one
        world.syncBuilding(i, b, true);
        n++;
      });
      return n;
    },
    // Every slot built (round-robin over the types) and maxed: the planet is complete.
    fillPlanet() {
      state.buildings.forEach((b, i) => {
        if (b) return;
        const t = BUILDING_ORDER[i % BUILDING_ORDER.length];
        state.buildings[i] = { t, l: 1, v: i % 3, s: 0 };
      });
      dbg.maxAll();
      state.buildings.forEach((b, i) => world.syncBuilding(i, b, true));
    },
    nextSeason() { state.seasonTime = TIMING.seasonSec; },
    reset() { resetting = true; platform.clear?.(); location.reload(); },
  };
  const done = (text) => { refreshPanel(); save(); return text; };
  const panel = createDebug([
    { label: 'Качество ↻', run: () => {
      const L = QUALITY.levels;
      applyQuality(L[(L.indexOf(state.quality) + 1) % L.length]);
      save();
      return `Качество: ${state.quality}`;
    } },
    { label: '+10 000 🪙', run: () => { dbg.addCoins(10000); return done(`Монет: ${fmt(state.coins)}`); } },
    { label: 'Открыть все здания', run: () => { dbg.unlockAll(); return done('Все типы зданий доступны'); } },
    { label: 'Все здания → 5 ур.', run: () => done(`Улучшено зданий: ${dbg.maxAll()}`) },
    { label: '🚀 Заполнить планету', run: () => { dbg.fillPlanet(); return done('Планета заполнена'); } },
    { label: 'Следующий сезон', run: () => { dbg.nextSeason(); return done(); } },
    { label: 'Время ×10 / ×1', run: () => { warp = warp === 1 ? 10 : 1; return `Скорость дня и сезонов: ×${warp}`; } },
    { label: 'Комета сейчас', run: () => { dbg.cometNow(); return 'Комета летит'; } },
    { label: 'Ежедневный подарок', run: () => { dbg.dailyAgain(); return 'Подарок появится через секунду'; } },
    { label: '🗑 Сбросить сохранение', run: () => { if (confirm('Стереть сохранение и начать заново?')) dbg.reset(); return 'Отменено'; } },
  ]);
  setInterval(() => {
    const avg = fps.value ? ` · среднее ${fps.value.toFixed(0)}` : '';
    panel.setInfo(`FPS ${fps.ema.toFixed(0)}${avg} · качество ${state.quality}${forcedQuality ? ' (?q)' : ''}`);
  }, 250);
}
