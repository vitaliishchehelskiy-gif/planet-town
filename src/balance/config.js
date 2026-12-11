// All balance numbers in one place (TZ §4). Tune here after playtests.
import { specDesc, t } from '../i18n.js';

// Debug panel (~ key or triple tap in the top-left corner) and window.__game. Must be false in the published build.
export const DEBUG_MODE = false;

export const FRAME = Object.freeze({
  maxDt: 0.05,            // frame step cap, s: a long stall never jumps the simulation
});

export const INPUT = Object.freeze({
  tapPx: 9,               // finger travel below this is a tap, not a drag
  dragSpeed: 0.0055,      // rad per px at zoom 1
  flingDamp: 3.2,         // inertia decay, 1/s
  focusRate: 7,           // auto-focus on a slot, 1/s
  idleSec: 2.5,           // auto-rotation starts after this much idle time
  autoRotate: 0.12,       // rad/s
  wheelZoom: 0.001,       // zoom per wheel delta unit
  zoomMin: 0.55,
  zoomMax: 1.2,
  keyRotate: 1.4,         // arrows / WASD, rad/s
  keyZoom: 1.6,           // + / − held: zoom factor per second
});

// Display text lives in i18n.js: name / desc / bonus below are getters that read the current language.
const text = (o, fields) => {
  for (const [f, get] of Object.entries(fields)) Object.defineProperty(o, f, { get, enumerable: true });
  return o;
};

export const BUILDINGS = Object.freeze({
  house:   text({ id: 'house',   icon: '🏠', cost: 25,   income: 1,  unlock: 0,    season: 'autumn' }, { name: () => t('b.house') }),
  farm:    text({ id: 'farm',    icon: '🌾', cost: 175,  income: 4,  unlock: 150,  season: 'spring' }, { name: () => t('b.farm') }),
  park:    text({ id: 'park',    icon: '🌳', cost: 400,  income: 0,  unlock: 350,  season: null },     { name: () => t('b.park') }),
  shop:    text({ id: 'shop',    icon: '🏪', cost: 1750, income: 14, unlock: 1500, season: 'summer' }, { name: () => t('b.shop') }),
  factory: text({ id: 'factory', icon: '🏭', cost: 12500, income: 80, unlock: 10000, season: 'winter' }, { name: () => t('b.factory') }),
});

export const BUILDING_ORDER = Object.freeze(['house', 'farm', 'park', 'shop', 'factory']);

export const ECONOMY = Object.freeze({
  startCoins: 30,
  buildGrowth: 1.16,      // build cost × growth^(buildings already placed)
  typeGrowth: 2,          //   × typeGrowth^(buildings of the same type): a mixed town is cheaper than 20 houses
  upgradeBaseMul: 19,     // upgrade L→L+1 = cost × 19 × 7^(L−1)
  upgradeGrowth: 7,
  incomeLevelGrowth: 2,   // income × 2^(L−1)
  maxLevel: 5,
  parkBonusPerLevel: 0.12,
  seasonMul: 1.5,
  tapIncomeMul: 2,        // tap bonus = max(1, income × 2)
  tapMin: 1,
});

export const WORLD = Object.freeze({
  planetRadius: 5,
  slotCount: 24,
  neighborDist: 4.5,
});

export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

const season = (id, icon) => text({ icon }, { name: () => t('season.' + id), bonus: () => t('bonus.' + id) });
export const SEASON_INFO = Object.freeze({
  spring: season('spring', '🌸'),
  summer: season('summer', '☀️'),
  autumn: season('autumn', '🍂'),
  winter: season('winter', '❄️'),
});

export const TIMING = Object.freeze({
  autosaveSec: 6,
  daySec: 80,             // full day/night cycle
  seasonSec: 90,          // one season; a year ≈ 6 min
  seasonBlendSec: 10,     // colours drift to the next season during the last N seconds
});

export const COMET = Object.freeze({
  firstSec: 28,
  gapMin: 55,
  gapMax: 80,
  missRetryMin: 25,       // after a miss the next comet comes sooner
  missRetryMax: 35,
  flyMin: 6.5,
  flyMax: 8,
  hitPx: 64,              // ≥ 58 px finger target
  rewardMin: 20,
  rewardRateMul: 25,      // chest = max(20, income/s × 25)
});

export const ADS = Object.freeze({
  offersAfterSec: 120,    // no ad offers during the first minutes of play
  cooldownSec: 240,       // each bonus at most once per 4 min
  chestMul: 2,
  flareAfterSec: 40,      // solar flare button: after 40 s and two builds
  flareAfterBuilds: 2,
  flareMul: 2,
  flareSec: 120,
  flareFallbackSec: 60,   // ad failed → shorter flare as the base reward
  returnAfterSec: 45,
  offlineShare: 0.3,      // offline ≤ 18 min of income (×2 with an ad): a break must not skip the game
  offlineMaxSec: 3600,
  returnMul: 2,
  instantCooldownSec: 240,
});

// ---------- Stage 4: retention (TZ §9) ----------

// Specialisations, chosen once a building reaches SPEC_LEVEL. mul = own income ×, aura = +share to
// neighbours per level, tap = tap bonus ×, parkMul = park bonus ×, income = own base income (park has none).
export const SPEC_LEVEL = 3;
// desc is generated from the numbers (i18n specDesc).
const spec = (id, o) => text(o, { name: () => t('spec.' + id), desc: () => specDesc(o) });
export const SPECS = Object.freeze({
  house:   [spec('cottage',  { icon: '🏡', mul: 1.6 }),
            spec('hotel',    { icon: '🏨', tap: 4 })],
  farm:    [spec('agro',     { icon: '🚜', mul: 1.6 }),
            spec('apiary',   { icon: '🐝', aura: 0.05 })],
  park:    [spec('garden',   { icon: '🌺', parkMul: 1.5 }),
            spec('rides',    { icon: '🎡', income: 12 })],
  shop:    [spec('bazaar',   { icon: '🛍️', mul: 1.6 }),
            spec('museum',   { icon: '🏛️', aura: 0.06 })],
  factory: [spec('conveyor', { icon: '⚙️', mul: 1.6 }),
            spec('power',    { icon: '⚡', aura: 0.06 })],
});

export const QUESTS = Object.freeze({
  active: 3,
  rewardMin: 15,
  rewardRateSec: 20,      // coins = max(15 × weight, income/s × 20 × weight); income/s as of when the quest was given
  ticketChance: 0.25,     // share of quests that pay a golden ticket instead of coins
  ticketAfter: 3,         // the first quests always pay coins
});

export const DAILY = Object.freeze({
  minPlaySec: 20,         // never interrupts the first seconds of a new game
  baseCoins: 50,
  rateSec: 60,            // day reward = max(50, income/s × 60) × min(streak, 7)
  streakCap: 7,
  ticketEvery: 7,         // every 7th day in a row also gives a golden ticket
  adMul: 2,
});

export const SAVE_VERSION = 2;
