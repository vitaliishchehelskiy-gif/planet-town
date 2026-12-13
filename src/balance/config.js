// All balance numbers in one place (TZ §4). Tune here after playtests.
import { getTheme, specDesc, t } from '../i18n.js';

// Debug panel (~ key or triple tap in the top-left corner) and window.__game. Must be false in the published build.
export const DEBUG_MODE = false;

export const FRAME = Object.freeze({
  maxDt: 0.05,            // frame step cap, s: a long stall never jumps the simulation
});

// Render quality levels, switched at runtime (auto-lowered when FPS drops; never raised back automatically).
// pixelRatio: cap on devicePixelRatio; shadow: shadow map size (0 = off); grass/particles: share of instances
// drawn; cloudSort: re-sort cloud puffs every N frames; life: share of vehicles and residents (0 = none).
export const QUALITY = Object.freeze({
  levels: Object.freeze(['high', 'medium', 'low']),
  high:   Object.freeze({ pixelRatio: 2,   shadow: 2048, bloom: true,  grass: 1,   particles: 1,   cloudSort: 2, life: 1 }),
  medium: Object.freeze({ pixelRatio: 1.5, shadow: 1024, bloom: true,  grass: 0.5, particles: 0.6, cloudSort: 4, life: 0.6 }),
  low:    Object.freeze({ pixelRatio: 1,   shadow: 0,    bloom: false, grass: 0,   particles: 0.4, cloudSort: 8, life: 0 }),
  minFps: 45,             // average below this over one window → one level down
  windowSec: 3,           // FPS averaging window
  warmupSec: 4,           // ignore the first seconds after start/resume (shader compiles, loading)
  stallSec: 0.25,         // a frame longer than this is a stall, not render load: the window restarts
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

// Every planet has its own civilisation: the five economic roles (house … factory) look, are called and are
// drawn differently per planet (names: i18n 'b.<type>' on Earth, 'b.<planet>.<type>' elsewhere; models:
// render/models.js). The theme is the home planet (i18n setTheme).
export const PLANET_ICONS = Object.freeze({
  earth:   { house: '🏠', farm: '🌾', park: '🌳', shop: '🏪', factory: '🏭' },
  mars:    { house: '⛺', farm: '🌱', park: '🌵', shop: '🚀', factory: '⛏️' },
  jupiter: { house: '🎈', farm: '🌀', park: '☁️', shop: '🛸', factory: '⚡' },
  pluto:   { house: '🧊', farm: '🍄', park: '❄️', shop: '🔭', factory: '🔷' },
});
const building = (o) => text(o, {
  name: () => t(getTheme() === 'earth' ? 'b.' + o.id : `b.${getTheme()}.${o.id}`),
  icon: () => (PLANET_ICONS[getTheme()] || PLANET_ICONS.earth)[o.id],
});
export const BUILDINGS = Object.freeze({
  house:   building({ id: 'house',   cost: 25,   income: 1,  unlock: 0,    season: 'autumn' }),
  farm:    building({ id: 'farm',    cost: 175,  income: 4,  unlock: 150,  season: 'spring' }),
  park:    building({ id: 'park',    cost: 400,  income: 0,  unlock: 350,  season: null }),
  shop:    building({ id: 'shop',    cost: 1750, income: 14, unlock: 1500, season: 'summer' }),
  factory: building({ id: 'factory', cost: 12500, income: 80, unlock: 10000, season: 'winter' }),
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

// ---------- Stage 2: planets ----------
// Played in order. A completed planet (every slot at max level) opens the flight to the next one: the town
// starts over there, and every completed planet adds PLANET.incomeBonus to all income for good.
// relief: seed (noise offset), roll / peaks (hill heights ×), craters (count); river: width ×, water:
// 'river' (flowing water), 'ice' (frozen), 'dry' (an empty canyon), 'none' (no bed at all).
// res: the planet's resource (the money of its civilisation, shown instead of 🪙). Colours, flora, sky,
// vehicles and music live in render/*.js and audio/music.js, keyed by id.
const planet = (id, icon, res, relief, river) => text({ id, icon, res, relief, river }, {
  name: () => t('planet.' + id), resName: () => t('res.' + id), desc: () => t('pdesc.' + id),
});
export const PLANETS = Object.freeze([
  planet('earth',   '🌍', '🪙', { seed: 0,   roll: 1,    peaks: 1 },                 { width: 1,   water: 'river' }),
  planet('mars',    '🔴', '🪨', { seed: 71,  roll: 1.1,  peaks: 0.8, craters: 10 },  { width: 1.4, water: 'dry' }),
  planet('jupiter', '🪐', '🔋', { seed: 113, roll: 0.45, peaks: 0 },                 { width: 1,   water: 'none' }),
  planet('pluto',   '🧊', '💎', { seed: 37,  roll: 1.2,  peaks: 1.6, craters: 4 },   { width: 0.9, water: 'ice' }),
]);
export const PLANET = Object.freeze({
  incomeBonus: 0.5,       // + to every income per completed planet (×1.5, ×2, ×2.5)
  costMul: Object.freeze([1, 2, 3.5, 5]), // prices and unlock thresholds per planet: each next one takes longer
  flightSec: 2.4,         // flight animation; the new land is built while the screen is covered
});

// ---------- Stage 3: life on the planet (render only, no effect on the economy) ----------
// Roads join neighbouring buildings; vehicles and residents grow with the sum of building levels (max 24 × 5).
export const LIFE = Object.freeze({
  vehiclesPerLevel: 0.3,  // vehicles = round(level sum × this), only once there is a road
  residentsPerLevel: 0.6,
  maxVehicles: 30,
  maxResidents: 60,
  boatsPerLevel: 0.12,    // ocean planet: boats sail the river instead of driving
  maxBoats: 12,
});

export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

// Bonus text names the planet's own building of that season.
const seasonBonus = (id) => {
  const b = Object.values(BUILDINGS).find((x) => x.season === id);
  return `${b.icon} ${b.name} ×${ECONOMY.seasonMul}`;
};
const season = (id, icon) => text({ icon }, { name: () => t('season.' + id), bonus: () => seasonBonus(id) });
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

export const SAVE_VERSION = 3;   // v3: planets (pl, done)
