// Entry point: wires state, economy, 3D world, input, HUD, audio and platform together.
import * as THREE from './vendor/three.module.min.js';
import { ADS, BUILDINGS, BUILDING_ORDER, DAILY, DEBUG_MODE, ECONOMY, FRAME, PLANET, PLANETS, QUALITY, SEASON_INFO, SPECS, SPEC_LEVEL, TIMING } from './balance/config.js';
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
import { fmt } from './ui/format.js';
import { createDebug } from './ui/debug.js';
import { createSfx } from './audio/sfx.js';
import { createMusic } from './audio/music.js';
import { createPlatform, createAds } from './platform/platform.js';
import { getLang, resIcon, setLang, setTheme, t } from './i18n.js';

const canvas = document.getElementById('world');
const platform = createPlatform();
platform.init();
// UI language from the platform before any text is built (Playables: SDK getLanguage only).
try { setLang(await platform.getLanguage()); } catch { setLang('en'); }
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
  platform.logWarning('load failed, saving disabled for this session: ' + e.message);
}
const inPlayables = platform.name === 'youtube';
// Building names and the resource follow the home planet's civilisation.
const applyTheme = () => setTheme(currentPlanet(state).id, currentPlanet(state).res);
applyTheme();

const world = createWorld(canvas, slots, currentPlanet(state));
const sky = createSky(world);
sky.setPlanet(currentPlanet(state));
const galaxy = createGalaxy(world);
const seasons = createSeasons(world, slots, currentPlanet(state));
const life = createLife(world, slots, currentPlanet(state), seasons);
const comet = createComet(world);
const sfx = createSfx();
sfx.setEnabled(state.sound);
sfx.setAllowed(platform.isAudioEnabled());
const music = createMusic(sfx);

// ---------- render quality (config QUALITY) ----------
// ?q=high|medium|low forces a level and turns the auto-lowering off (for testing on devices).
const forcedQuality = location.search.match(/[?&]q=(high|medium|low)\b/)?.[1] || null;
const fps = { t: 0, n: 0, warm: QUALITY.warmupSec, value: 0, ema: 60 };
function applyQuality(level) {
  const q = QUALITY[level];
  state.quality = level;
  world.setQuality(q);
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
let manualQuality = false;   // picked with the ⚙️ button: no more automatic lowering this session
applyQuality(forcedQuality || (state.lastSeen ? state.quality : deviceQuality()));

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
  if (!forcedQuality && !manualQuality && fps.value < QUALITY.minFps && i < QUALITY.levels.length - 1) {
    platform.logWarning(`fps ${fps.value.toFixed(1)}: quality ${state.quality} → ${QUALITY.levels[i + 1]}`);
    applyQuality(QUALITY.levels[i + 1]);
    save();
  }
}

let selected = -1;
let paused = false;
let adPlaying = false;
let visiting = -1;     // planet map: index of a completed planet being looked at, -1 = at home
let visitTown = null;  // its buildings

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
  onQuality: () => {
    const L = QUALITY.levels;
    manualQuality = true;
    applyQuality(L[(L.indexOf(state.quality) + 1) % L.length]);
    hud.toast(t('quality.toast', { q: t('quality.' + state.quality) }));
    save();
  },
  onFullscreen: () => {
    const d = document;
    (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen()).catch(() => {});
  },
});
// Playables runs inside YouTube's own player: no fullscreen button of ours there.
if (inPlayables || !document.fullscreenEnabled) hud.hideFullscreen();
else window.addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) hud.onFullscreenKey(); });
hud.setSound(state.sound);
// Playables: no overall mute button in the game; YouTube's own mute is the only master switch.
if (inPlayables) { hud.hideSound(); sfx.setEnabled(true); }
if ('demoAdUi' in platform) platform.demoAdUi = () => hud.demoAd();

// Rewarded ads mute the game and pause the simulation while they play (TZ §8.1).
const ads = createAds(platform, {
  onStart: () => { adPlaying = true; sfx.setAdMute(true); },
  onEnd: () => { adPlaying = false; sfx.setAdMute(false); last = performance.now(); },
});

const controls = createControls(canvas, world, {
  onTap,
  onInteract: () => sfx.unlock(),
  onEscape: () => { if (hud.escape()) return; if (galaxy.active) closeGalaxy(); else if (visiting >= 0) travel(state.planet); else select(-1); },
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
    sfx.error();
    if (err === 'coins') hud.toast(t('toast.noCoins'));
    if (err === 'locked') hud.toast(t('toast.locked', { n: fmt(E.unlockAt(state, type)) }));
    return;
  }
  state.stats.built++;
  state.stats.builtBy[type] = (state.stats.builtBy[type] || 0) + 1;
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
  world.syncBuilding(i, state.buildings[i], true);
  world.burstCoins(i, 10);
  sfx.upgrade();
  if (state.buildings[i].l >= ECONOMY.maxLevel) hud.toast(t('toast.maxLevel'));
  refreshPanel();
  save();
  if (E.needsSpec(state.buildings[i])) setTimeout(() => openSpec(i), 450); // level 3 reached: pick a path
}

function doUpgrade(i) {
  if (i < 0) return;
  const err = E.upgrade(state, i);
  if (err) {
    if (err === 'spec') { openSpec(i); return; }
    sfx.error();
    if (err === 'coins') { hud.toast(t('toast.noCoins')); hud.shake(); }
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
      hud.toast(`✨ ${def.name} → ${sp.name}`);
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
  openChest(chestReward(E.totalIncome(state, slots)));
}

function openChest(reward) {
  const buttons = [];
  if (adReady(state, 'chest')) {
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
  hud.modal({ icon: '🎁', title: t('chest.title'), text: t('chest.text'), amount: reward, buttons });
}

async function useFlare() {
  if (flareOffer(state) !== 'ready' || ads.busy) return;
  const r = await ads.rewarded('flare');
  if (r === 'ok') {
    startFlare(state, ADS.flareSec);
    hud.banner(t('flare.title'), t('flare.sub', { mul: ADS.flareMul, time: fmtAway(ADS.flareSec) }));
  } else {
    startFlare(state, ADS.flareFallbackSec);
    hud.toast(t('flare.fail', { time: fmtAway(ADS.flareFallbackSec) }));
  }
  sfx.upgrade();
  save();
}

async function useInstant() {
  const i = selected;
  if (i < 0 || !adReady(state, 'instant') || ads.busy) return;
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
  const amount = offlineReward(E.totalIncome(state, slots), awaySec);
  state.boostMul = mul;
  if (!(amount > 0)) return;
  const buttons = [];
  if (adReady(state, 'return')) {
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
  hud.modal({ icon: '🌙', title: t('return.title'), text: t('return.text', { time: fmtAway(awaySec), capped }), amount, buttons });
}

function refreshPanel() {
  if (selected < 0) { hud.hidePanel(); return; }
  const b = state.buildings[selected];
  const instant = adReady(state, 'instant');
  if (!b) {
    const free = state.tickets > 0;
    hud.showBuild(selected, BUILDING_ORDER.map((type) => ({
      type,
      cost: E.buildPrice(state, type),
      income: BUILDINGS[type].income * E.seasonMultiplier(type, state.season),
      unlock: E.unlockAt(state, type),
      state: !E.isUnlocked(state, type) ? 'locked' : free || state.coins >= E.buildPrice(state, type) ? 'ok' : 'coins',
    })), { instant, tickets: state.tickets });
    return;
  }
  const def = BUILDINGS[b.t];
  const sp = E.specOf(b);
  const income = E.buildingIncome(state, slots, selected);
  const u = {
    icon: sp ? sp.icon : def.icon, name: sp ? `${def.name} · ${sp.name}` : def.name, level: b.l, max: ECONOMY.maxLevel,
    income, next: income * ECONOMY.incomeLevelGrowth,
    cost: E.upgradeCost(b.t, b.l, E.costMul(state)), can: !E.canUpgrade(state, selected), instant,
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
    if (sp && sp.mul) notes.push(`${sp.icon} ×${sp.mul}`);
    if (sp && sp.tap) notes.push(t('note.tap', { icon: sp.icon, x: sp.tap }));
    if (E.seasonMultiplier(b.t, state.season) > 1) notes.push(t('note.season', { icon: SEASON_INFO[state.season].icon }));
    if (state.boostMul > 1) notes.push(t('note.flare'));
  }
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

const rewardText = (r) => (r.ticket ? '🎫' : resIcon() + ' ' + fmt(r.coins));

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

function doClaimQuest(id) {
  const reward = claimQuest(state, id, retentionCtx());
  if (!reward) return;
  notified.delete(id);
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
    if (r.ticket) { state.tickets += r.ticket; hud.toast(t('toast.ticketPlus')); }
    grant(r.coins * mul);
    checkRetention();
  };
  const buttons = [];
  if (adReady(state, 'daily')) {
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
  hud.modal({ icon: '🎁', title: t('daily.title'), text, amount: r.coins, ticket: r.ticket, streak, streakCap: DAILY.streakCap, buttons });
  sfx.chest();
}

const notified = new Set();   // quests already announced as done
let questsPrimed = false;

// A complete planet offers the flight to the next one; on the last planet, Playables (Design §5): tell the
// player when there is no more content. Shown once per planet per session; the 🚀 button reopens the offer.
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
      text: t('fly.text', { n: slots.length, l: ECONOMY.maxLevel, name: next.name, mul }),
      buttons: [
        { label: t('fly.later'), kind: 'plain', onClick: () => {} },
        { label: t('fly.go'), kind: 'primary', onClick: () => doFly() },
      ],
    });
  } else {
    hud.modal({
      icon: '👑', title: t('complete.title'),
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
  await ads.interstitial();
  // The galaxy opens (or is already open), the next planet is picked out, the camera dives at it, then the warp.
  if (!galaxy.active) openPlanets(true);
  gxBusy = true;
  galaxy.open(viewIndex(), () => {
    gxBusy = false;
    galaxySelect(state.planet + 1);
    gxBusy = true;
    hud.galaxyCard(null);
    setTimeout(() => galaxy.dive(state.planet + 1, warpToNext), 900);
  });
}

function warpToNext() {
  const next = nextPlanet(state);
  hud.flight(t('fly.flight', { name: next.name }), PLANET.flightSec, () => {
    flyToNextPlanet(state);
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
    setTimeout(() => {
      flying = false;
      hud.banner(t('fly.arrived', { icon: def.icon, name: def.name }), t('fly.bonus', { mul: E.planetMultiplier(state) }));
      sfx.upgrade();
    }, PLANET.flightSec * 1000 - 600);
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
  else action = { label: t('gx.locked', { name: PLANETS[Math.max(0, p - 1)].name }), disabled: true };
  hud.galaxyCard({
    icon: def.icon, name: def.name, desc: def.desc, status: gxStatus(p), action,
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

// Flight between the home planet and a completed one: the land and its town are rebuilt under the warp screen.
function travel(p) {
  const home = p === state.planet;
  const done = state.done.find((d) => d.p === p);
  if (flying || (!home && !done) || p === (visiting >= 0 ? visiting : state.planet)) return;
  flying = true;
  select(-1);
  const def = PLANETS[p];
  hud.flight(t('fly.flight', { name: def.name }), PLANET.flightSec, () => {
    leaveGalaxy();
    visiting = home ? -1 : p;
    const town = home ? state.buildings : unpackBuildings(done.b);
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
    hud.setVisit(home ? null : { title: `${def.icon} ${def.name}`, home: t('map.goHome') });
    hud.hint(home && E.builtCount(state) === 0 ? t('hint.first') : null);
    hud.setFly(false);
    setTimeout(() => { flying = false; }, PLANET.flightSec * 1000 - 600);
  });
}

// ---------- beta test: endless resource, every planet and building open; nothing is saved ----------
// The real save is never touched: saving stops while beta is on, and leaving beta reloads the page.
const BETA_COINS = 1e15;
const beta = { on: false, towns: [] };   // towns: buildings per planet index while in beta

function startBeta() {
  if (beta.on) return;
  beta.on = true;
  state.done.forEach((d) => { beta.towns[d.p] = unpackBuildings(d.b); }); // finished towns are editable copies
  state.coins = BETA_COINS;
  state.earned = Math.max(state.earned, BETA_COINS);   // every building type unlocked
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
  hud.flight(t('fly.flight', { name: def.name }), PLANET.flightSec, () => {
    leaveGalaxy();
    beta.towns[state.planet] = state.buildings;   // the home town, also while a finished one was being visited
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
    world.setRing(-1, false);
    const first = state.buildings.findIndex(Boolean);
    world.pivot.quaternion.copy(world.focusQuaternion(first >= 0 ? first : 11, new THREE.Quaternion()));
    hud.setVisit(null);
    refreshPanel();
    setTimeout(() => { flying = false; }, PLANET.flightSec * 1000 - 600);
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
      icon: '🧪', title: t('beta.title'), text: t('beta.text'),
      buttons: [
        { label: t('beta.enable'), kind: 'spec', onClick: () => startBeta() },
        { label: t('beta.cancel'), kind: 'plain', onClick: () => {} },
      ],
    });
    return;
  }
  const tool = (icon, key, run) => ({ icon, text: t('beta.' + key), sub: t('beta.' + key + '.d'), onClick: () => { hud.closeModal(); run(); refreshPanel(); } });
  hud.showBeta([
    tool('🌌', 'planets', () => openPlanets()),
    tool('🏛', 'showcase', () => { betaShowcase(); sfx.build(); }),
    tool('⭐', 'max', () => { betaMax(); sfx.upgrade(); }),
    tool('🧹', 'clear', () => { betaClear(); sfx.tap(); }),
    tool('🍂', 'season', () => { state.seasonTime = TIMING.seasonSec; }),
    tool('🚪', 'exit', () => { location.reload(); }),
  ]);
}

function checkRetention() {
  if (beta.on) return;   // no quests, achievements or flight offers in the sandbox
  if (visiting < 0 && (pendingComplete || (!completeShown && !flying && isComplete(state)))) showComplete();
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
    // Several at once (e.g. an old save): one summary instead of a pile of toasts.
    if (got.length > 2) hud.toast(t('toast.achMany', { n: got.length }));
    else for (const a of got) hud.toast(`🏆 ${a.name}: ${a.desc}`);
    sfx.upgrade();
    save();
  }
}

// ---------- persistence & lifecycle ----------
let resetting = false;
function save() {
  if (resetting || !canSave || beta.on) return;
  const now = platform.now();
  state.lastSeen = now;
  Promise.resolve(platform.saveData(serialize(state, now))).catch((e) => platform.logWarning('save failed: ' + e.message));
}

// Pause sources: the platform (SDK onPause/onResume, or page visibility outside Playables) and a lost WebGL context.
// Playables: while paused nothing runs — no loop, no rendering, no sound, no input — until onResume.
let hiddenAt = 0;
const pauseBy = { platform: false, gl: false };
function setPaused(source, on) {
  pauseBy[source] = on;
  const p = pauseBy.platform || pauseBy.gl;
  if (p === paused) return;
  paused = p;
  sfx.setPaused(p);
  document.body.classList.toggle('paused', p);
  if (p) {
    hiddenAt = platform.now();
    save();
  } else {
    if (hiddenAt) checkReturn((platform.now() - hiddenAt) / 1000);
    hiddenAt = 0;
    startLoop();
  }
}

// Playables forbids the Page Visibility API: inside YouTube only the SDK's onPause/onResume drive pausing.
if (!inPlayables) {
  document.addEventListener('visibilitychange', () => setPaused('platform', document.hidden));
  window.addEventListener('pagehide', save);
}
platform.onPause(() => setPaused('platform', true));
platform.onResume(() => setPaused('platform', false));
platform.onAudioChange((on) => sfx.setAllowed(on));
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setPaused('gl', true); });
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
    clock: `${env.day > 0.5 ? '☀️' : '🌙'} ${clockText(state.dayTime)}`,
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

  if (selected < 0 && visiting < 0 && !galaxy.active && E.builtCount(state) === 0) world.setRing(suggestSlot(), true);

  const rate = E.totalIncome(state, slots);
  const boosted = state.boostMul > 1;
  const txt = Math.floor(state.coins) + '|' + rate.toFixed(1) + boosted;
  if (txt !== coinsText) { coinsText = txt; hud.setMoney(beta.on ? Infinity : state.coins, rate, boosted); }

  panelTimer += dt;
  if (panelTimer > 0.25) {
    panelTimer = 0;
    refreshPanel();
    hud.setFlare(flareOffer(state), state.boostLeft);
  }

  retentionTimer += dt;
  if (retentionTimer > 0.5) {
    retentionTimer = 0;
    checkRetention();
    if (!beta.on) tryDaily();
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
    if (state.lastSeen > 0) checkReturn((platform.now() - state.lastSeen) / 1000);
  }
}

if (E.builtCount(state) === 0) hud.hint(t('hint.first'));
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
