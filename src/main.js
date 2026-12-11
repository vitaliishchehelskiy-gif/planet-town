// Entry point: wires state, economy, 3D world, input, HUD, audio and platform together.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { ADS, BUILDINGS, BUILDING_ORDER, DAILY, DEBUG_MODE, ECONOMY, FRAME, SEASON_INFO, SPECS, TIMING } from './balance/config.js';
import { createSlots } from './sim/slots.js';
import { createState, serialize, deserialize } from './sim/state.js';
import * as E from './sim/economy.js';
import { advanceCycles, seasonBlend, seasonProgress, clockText } from './sim/cycle.js';
import { chestReward, offlineReward, nextCometDelay, adReady, markAdUsed, flareOffer, startFlare, tickBoost } from './sim/rewards.js';
import { ensureQuests, claimQuest, questProgress, questReward, questText, questIcon } from './sim/quests.js';
import { dayIndex, dailyStreak, dailyReward, takeDaily } from './sim/daily.js';
import { ACHIEVEMENTS, checkAchievements } from './sim/achievements.js';
import { createWorld } from './render/world.js';
import { createSky } from './render/sky.js';
import { createSeasons, SEASON_LOOK } from './render/seasons.js';
import { createComet } from './render/comet.js';
import { createControls } from './input/controls.js';
import { createHud } from './ui/hud.js';
import { fmt } from './ui/format.js';
import { createDebug } from './ui/debug.js';
import { createSfx } from './audio/sfx.js';
import { createPlatform, createAds } from './platform/platform.js';
import { getLang, setLang, t } from './i18n.js';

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

const world = createWorld(canvas, slots);
const sky = createSky(world);
const seasons = createSeasons(world, slots);
const comet = createComet(world);
const sfx = createSfx();
sfx.setEnabled(state.sound);
sfx.setAllowed(platform.isAudioEnabled());

let selected = -1;
let paused = false;
let adPlaying = false;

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
});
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
  onEscape: () => { if (!hud.escape()) select(-1); },
  isPaused: () => paused,
  canAutoRotate: () => selected < 0 && E.builtCount(state) > 0,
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
  if (comet.hit(x, y, window.innerWidth, window.innerHeight)) { catchComet(); return; }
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
    if (err === 'locked') hud.toast(t('toast.locked', { n: fmt(BUILDINGS[type].unlock) }));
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
      unlock: BUILDINGS[type].unlock,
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
    cost: E.upgradeCost(b.t, b.l), can: !E.canUpgrade(state, selected), instant,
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

const rewardText = (r) => (r.ticket ? '🎫' : '🪙 ' + fmt(r.coins));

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

// Playables (Design §5): tell the player when there is no more content.
let pendingComplete = false;
function showComplete() {
  if (hud.modalOpen) { pendingComplete = true; return; }
  pendingComplete = false;
  hud.modal({
    icon: '👑', title: t('complete.title'),
    text: t('complete.text', { n: slots.length, l: ECONOMY.maxLevel }),
    buttons: [{ label: t('complete.ok'), kind: 'primary', onClick: () => {} }],
  });
  sfx.chest();
}

function checkRetention() {
  if (pendingComplete) showComplete();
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
    if (got.some((a) => a.id === 'complete')) showComplete();
  }
}

// ---------- persistence & lifecycle ----------
let resetting = false;
function save() {
  if (resetting || !canSave) return;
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
  if (!comet.active && !hud.modalOpen && E.builtCount(state) > 0) {
    state.cometTimer -= dt;
    if (state.cometTimer <= 0) {
      comet.spawn(SEASON_LOOK[state.season].comet);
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
  requestAnimationFrame(frame);
}

function frame(now) {
  if (paused) { looping = false; return; } // the loop stops entirely; setPaused restarts it on resume
  requestAnimationFrame(frame);
  const dt = Math.min(FRAME.maxDt, Math.max(0, (now - last) / 1000));
  last = now;
  if (adPlaying) return;
  time += dt;
  state.playTime += dt;

  tickBoost(state, dt);
  E.tick(state, slots, dt);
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

  if (selected < 0 && E.builtCount(state) === 0) world.setRing(suggestSlot(), true);

  const rate = E.totalIncome(state, slots);
  const boosted = state.boostMul > 1;
  const txt = Math.floor(state.coins) + '|' + rate.toFixed(1) + boosted;
  if (txt !== coinsText) { coinsText = txt; hud.setMoney(state.coins, rate, boosted); }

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
    tryDaily();
  }

  saveTimer += dt;
  if (saveTimer > TIMING.autosaveSec) { saveTimer = 0; save(); }

  const env = sky.update(dt, state.dayTime);
  seasons.update(dt, time, seasonBlend(state), env.day);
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
    state: () => state, slots, world, save, select, comet, platform, sfx,
    addCoins(n) { E.earn(state, n); },
    warp(n) { warp = n; },
    cometNow() { state.cometTimer = 0; },
    dailyAgain(streak = state.daily.streak) { state.daily.last = dayIndex(platform.now(), new Date().getTimezoneOffset()) - 1; state.daily.streak = streak; },
    playTime(n) { state.playTime = n; },
    unlockAll() { state.earned = Math.max(state.earned, ...BUILDING_ORDER.map((t) => BUILDINGS[t].unlock)); },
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
    nextSeason() { state.seasonTime = TIMING.seasonSec; },
    reset() { resetting = true; platform.clear?.(); location.reload(); },
  };
  const done = (text) => { refreshPanel(); save(); return text; };
  createDebug([
    { label: '+10 000 🪙', run: () => { dbg.addCoins(10000); return done(`Монет: ${fmt(state.coins)}`); } },
    { label: 'Открыть все здания', run: () => { dbg.unlockAll(); return done('Все типы зданий доступны'); } },
    { label: 'Все здания → 5 ур.', run: () => done(`Улучшено зданий: ${dbg.maxAll()}`) },
    { label: 'Следующий сезон', run: () => { dbg.nextSeason(); return done(); } },
    { label: 'Время ×10 / ×1', run: () => { warp = warp === 1 ? 10 : 1; return `Скорость дня и сезонов: ×${warp}`; } },
    { label: 'Комета сейчас', run: () => { dbg.cometNow(); return 'Комета летит'; } },
    { label: 'Ежедневный подарок', run: () => { dbg.dailyAgain(); return 'Подарок появится через секунду'; } },
    { label: '🗑 Сбросить сохранение', run: () => { if (confirm('Стереть сохранение и начать заново?')) dbg.reset(); return 'Отменено'; } },
  ]);
}
