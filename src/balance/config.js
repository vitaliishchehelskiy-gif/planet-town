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
  potatoFps: 30,          // still below this on 'low' → render at potatoPixelRatio (weak phones), until reload
  potatoPixelRatio: 0.75,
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
  venus:   { house: '🏯', farm: '🍋', park: '🌋', shop: '🎪', factory: '🔥' },
  saturn:  { house: '🛖', farm: '🫧', park: '🪸', shop: '🛰️', factory: '💫' },
  europa:  { house: '🫙', farm: '🦑', park: '🐚', shop: '⚓', factory: '🧊' },
});
// Civic buildings look alike everywhere; the wonder is each planet's own.
const COMMON_ICONS = { school: '🏫', hospital: '🏥', power: '🔌', port: '🛸' };
export const WONDER_ICONS = Object.freeze({ earth: '🗽', mars: '🗿', jupiter: '🎡', pluto: '💠', venus: '🌺', saturn: '💍', europa: '🐋' });
const building = (o) => text(o, {
  name: () => { const k = `b.${getTheme()}.${o.id}`; const v = t(k); return v === k ? t('b.' + o.id) : v; },
  icon: () => (o.id === 'wonder' ? WONDER_ICONS[getTheme()] : COMMON_ICONS[o.id] || (PLANET_ICONS[getTheme()] || PLANET_ICONS.earth)[o.id]) || '🏛️',
});
export const BUILDINGS = Object.freeze({
  house:   building({ id: 'house',   cost: 25,   income: 1,  unlock: 0,    season: 'autumn' }),
  farm:    building({ id: 'farm',    cost: 175,  income: 4,  unlock: 150,  season: 'spring' }),
  park:    building({ id: 'park',    cost: 400,  income: 0,  unlock: 350,  season: null }),
  shop:    building({ id: 'shop',    cost: 1750, income: 14, unlock: 1500, season: 'summer' }),
  factory: building({ id: 'factory', cost: 12500, income: 80, unlock: 10000, season: 'winter' }),
  // Civic buildings (stage 6). sci: science per second at level 1 (×2 per level); limit: per planet.
  school:   building({ id: 'school',   cost: 900,    income: 2,  unlock: 700,    season: null, sci: 0.3 }),
  hospital: building({ id: 'hospital', cost: 5500,   income: 6,  unlock: 4500,   season: null }),
  power:    building({ id: 'power',    cost: 32000,  income: 30, unlock: 26000,  season: null }),
  port:     building({ id: 'port',     cost: 70000,  income: 60, unlock: 60000,  season: null, limit: 1 }),
  wonder:   building({ id: 'wonder',   cost: 150000, income: 0,  unlock: 140000, season: null, limit: 1 }),
});

// By unlock threshold: the build card, "earn N to open the next" hint and quests follow this order.
export const BUILDING_ORDER = Object.freeze(['house', 'farm', 'park', 'school', 'shop', 'hospital', 'factory', 'power', 'port', 'wonder']);
export const BASE_TYPES = Object.freeze(['house', 'farm', 'park', 'shop', 'factory']);

// ---------- Stage 6: neighbourhood ----------
// Share added to (or taken from) a building's income per level of each neighbour: neighbour type → own type.
export const NEIGHBOR = Object.freeze({
  factory:  { house: -0.05, school: -0.05, hospital: -0.05 },   // smoke: nobody wants to live next to a plant
  power:    { house: -0.04, factory: 0.08, shop: 0.08 },        // power for industry, noise for homes
  house:    { shop: 0.03 },                                      // customers
  hospital: { house: 0.1, school: 0.05 },
  school:   { house: 0.04, shop: 0.03 },
});
export const NEIGHBOR_MIN_MUL = 0.4;   // neighbours never cut income below 40 %

// ---------- Stage 6: resources and trade ----------
// A completed planet keeps mining its resource: yield/s = level sum of its town × perLevel (× spaceport, research).
// Resources pay for level-5 upgrades on later planets (upRes × planet index, of the previous planet's resource),
// for the wonder and for top research; spare ones are sold for local money at the market.
export const COLONY = Object.freeze({
  perLevel: 0.08,
  portBonus: 0.25,        // + per level of the spaceport on the current planet (yield and sell price)
  upRes: Object.freeze({ house: 10, farm: 25, park: 40, shop: 70, factory: 140, school: 35, hospital: 90, power: 180, port: 240, wonder: 400 }),
  wonderRes: 300,         // wonder: this much of every completed planet's resource
  sellPrice: 12,          // 1 unit → 12 × costMul local money (× trade research, × spaceport)
  wonderBonus: 0.06,      // wonder: + to all income on its planet per level
});

export const ECONOMY = Object.freeze({
  startCoins: 50,
  buildGrowth: 1.16,      // build cost × growth^(buildings already placed)
  typeGrowth: 2,          //   × typeGrowth^(buildings of the same type): a mixed town is cheaper than 20 houses
  upgradeBaseMul: 16,     // upgrade L→L+1 = cost × 16 × 6^(L−1)
  upgradeGrowth: 6,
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
// 'river' (flowing water), 'ice' (frozen), 'dry' (an empty canyon), 'none' (no bed at all), 'lava' (molten
// glowing rock), 'ocean' (open turquoise water that never freezes).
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
  planet('venus',   '🟡', '🟨', { seed: 151, roll: 1.3,  peaks: 1.1, craters: 6 },   { width: 1.2, water: 'lava' }),
  planet('saturn',  '💫', '⚗️', { seed: 199, roll: 0.8,  peaks: 0.3 },                { width: 1,   water: 'none' }),
  planet('europa',  '🌐', '💧', { seed: 233, roll: 0.7,  peaks: 0.5, craters: 3 },   { width: 1.5, water: 'ocean' }),
]);
export const PLANET = Object.freeze({
  incomeBonus: 0.5,       // + to every income per completed planet (×1.5, ×2, ×2.5)
  flyLevel: 4,            // the flight opens once every slot is built and at least at this level
  costMul: Object.freeze([1, 1.8, 3, 4.2, 5.6, 7.2, 9]), // prices and unlock thresholds per planet: each next one takes longer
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

// ---------- Stage 6: research, events, disasters, residents, skins ----------
// Research: paid with science (🔬, made by schools) and, at the top, with space resources (res: units of any).
// Kept across planets. fx: buildCost / upCost (× price), income (+ share), farm (+ share to houses and farms),
// tap (×), comet (× comet and event rewards), colony / trade (+ share), shield (− disaster loss), offline (×),
// events (× gap between events).
const tech = (id, icon, sci, fx, need = null, res = 0) => text({ id, icon, sci, fx, need, res }, {
  name: () => t('tech.' + id), desc: () => t('tech.' + id + '.d'),
});
export const TECH = Object.freeze([
  tech('cranes',    '🏗️', 15,   { buildCost: 0.85 }),
  tech('fert',      '🧪', 30,   { farm: 0.25 }),
  tech('fingers',   '👆', 40,   { tap: 2 }),
  tech('engineers', '🔧', 80,   { upCost: 0.85 }, 'cranes'),
  tech('scope',     '🔭', 120,  { comet: 1.5 }, 'fingers'),
  tech('radar',     '📡', 200,  { events: 0.7 }, 'scope'),
  tech('shield',    '🛡️', 260,  { shield: 0.5 }, 'engineers'),
  tech('auto',      '🤖', 400,  { offline: 2 }, 'fert'),
  tech('mining',    '⛏️', 600,  { colony: 0.5 }, 'engineers', 50),
  tech('routes',    '🛤️', 900,  { trade: 0.3 }, 'mining', 100),
  tech('domes',     '🫧', 1500, { shield: 0.5 }, 'shield', 200),
  tech('cranes2',   '🏙️', 2500, { buildCost: 0.85, upCost: 0.85 }, 'domes', 400),
  tech('quantum',   '⚛️', 5000, { income: 0.2 }, 'cranes2', 800),
]);

// Random events: a UFO and a meteor shower to tap, an aurora that lifts income for a while.
export const EVENTS = Object.freeze({
  firstSec: 50, gapMin: 60, gapMax: 110, minBuilt: 2,
  ufoSec: 7, ufoRewardSec: 30,        // reward = max(25, income/s × 30)
  meteors: 6, meteorSec: 7, meteorRewardSec: 6,
  auroraSec: 40, auroraMul: 1.5,
});
// Disasters: one per planet; income × (1 − loss × (1 − protection)) while one lasts.
export const DISASTER = Object.freeze({
  firstSec: 180, gapMin: 200, gapMax: 320, minBuilt: 6,
  sec: 35, loss: 0.4,
  powerShield: 0.04,      // protection per level of power plants on the planet
  stopRateSec: 20,        // "protect now" costs income/s × 20
  kinds: Object.freeze({ earth: 'storm', mars: 'dust', jupiter: 'lightning', pluto: 'blizzard', venus: 'acid', saturn: 'meteor', europa: 'quake' }),
  icons: Object.freeze({ storm: '⛈️', dust: '🌪️', lightning: '⚡', blizzard: '🌨️', acid: '☁️', meteor: '☄️', quake: '🫨' }),
});
// Residents ask for small favours: a gift to collect, a building next door, an upgrade.
export const RESIDENTS = Object.freeze({ firstSec: 35, gapMin: 40, gapMax: 75, waitSec: 150, minBuilt: 3, giftSec: 15, rewardSec: 40, rewardMin: 30 });

// Skins: tints for every building (material colours), unlocked by playing. test(state) → unlocked.
const skin = (id, icon, mats, test) => text({ id, icon, mats, test }, { name: () => t('skin.' + id), desc: () => t('skin.' + id + '.d') });
export const SKINS = Object.freeze([
  skin('classic', '🏠', {}, () => true),
  skin('frost',   '❄️', { body: '#e3f4ff', roof: '#bfe6ff' }, (s) => s.done.length >= 1),
  skin('candy',   '🍬', { body: '#ffe0f0', roof: '#ffb3e0' }, (s) => s.stats.residents >= 5),
  skin('neon',    '🌈', { body: '#c8ccff', glow: '#ff4fd8' }, (s) => s.tech.length >= 5),
  skin('gold',    '👑', { body: '#fff1cc', roof: '#ffd25a', glow: '#ffd25a' }, (s) => s.ach.length >= 10),
  skin('royal',   '💜', { body: '#efe2ff', roof: '#b18cff' }, (s) => s.stats.wonders >= 1),
]);

export const SAVE_VERSION = 4;   // v3: planets (pl, done); v4: science, research, resources, skin
