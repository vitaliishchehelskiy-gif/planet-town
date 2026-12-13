// Economy rules (TZ §4.2, specialisations §9, stage 6: neighbourhood, resources, research). Pure functions over
// the game state; no DOM, no three.
import { BUILDINGS, BUILDING_ORDER, COLONY, ECONOMY, NEIGHBOR, NEIGHBOR_MIN_MUL, PLANET, PLANETS, SPECS, SPEC_LEVEL, TECH } from '../balance/config.js';

export function builtCount(state) {
  let n = 0;
  for (const b of state.buildings) if (b) n++;
  return n;
}

// ---------- research effects ----------
const TECH_BY_ID = Object.fromEntries(TECH.map((x) => [x.id, x]));
const MUL_FX = new Set(['buildCost', 'upCost', 'tap', 'comet', 'offline', 'events']);
export const techById = (id) => TECH_BY_ID[id] || null;
// Combined effect of the researched techs: a product for price/× keys (1 = none), a sum for the others (0 = none).
export function fx(state, key) {
  const mul = MUL_FX.has(key);
  let v = mul ? 1 : 0;
  for (const id of state.tech || []) {
    const x = TECH_BY_ID[id]?.fx[key];
    if (x != null) v = mul ? v * x : v + x;
  }
  return v;
}

// Prices and unlock thresholds on the current planet (config PLANET.costMul): each next planet costs more.
export function costMul(state) {
  const m = PLANET.costMul;
  return m[Math.min(state.planet || 0, m.length - 1)];
}

// built: buildings already placed; same: how many of them are of this type; mul: costMul of the planet.
export function buildCost(type, built, same = 0, mul = 1) {
  return Math.ceil(BUILDINGS[type].cost * Math.pow(ECONOMY.buildGrowth, built) * Math.pow(ECONOMY.typeGrowth, same) * mul - 1e-9);
}

export function countOf(state, type) {
  let n = 0;
  for (const b of state.buildings) if (b && b.t === type) n++;
  return n;
}

// What the next building of this type costs in this town (with research discounts).
export function buildPrice(state, type) {
  return Math.ceil(buildCost(type, builtCount(state), countOf(state, type), costMul(state)) * fx(state, 'buildCost'));
}

// Cost to go from level L to L+1; Infinity at max level. mul: costMul of the planet.
export function upgradeCost(type, level, mul = 1) {
  if (level >= ECONOMY.maxLevel) return Infinity;
  return Math.ceil(BUILDINGS[type].cost * ECONOMY.upgradeBaseMul * Math.pow(ECONOMY.upgradeGrowth, level - 1) * mul);
}
export function upgradePrice(state, b) {
  const c = upgradeCost(b.t, b.l, costMul(state));
  return Number.isFinite(c) ? Math.ceil(c * fx(state, 'upCost')) : c;
}

// ---------- resources (stage 6) ----------
// The resource a level-5 upgrade needs here: the previous planet's, upRes × planet index. null on the first planet.
export function upgradeRes(state, b) {
  if (!b || b.l !== ECONOMY.maxLevel - 1 || !(state.planet > 0)) return null;
  return { id: PLANETS[state.planet - 1].id, n: COLONY.upRes[b.t] * state.planet };
}
// The wonder costs some of every completed planet's resource.
export function wonderRes(state) {
  return state.done.map((d) => ({ id: PLANETS[d.p].id, n: COLONY.wonderRes }));
}
const hasRes = (state, list) => list.every((r) => (state.res[r.id] || 0) >= r.n);
const takeRes = (state, list) => { for (const r of list) state.res[r.id] -= r.n; };
export const totalRes = (state) => Object.values(state.res).reduce((a, b) => a + b, 0);
// Spends n units of any resources, largest stock first. Returns false (nothing spent) when there are not enough.
export function spendAnyRes(state, n) {
  if (totalRes(state) < n) return false;
  const ids = Object.keys(state.res).sort((a, b) => state.res[b] - state.res[a]);
  for (const id of ids) {
    const take = Math.min(n, state.res[id]);
    state.res[id] -= take;
    n -= take;
    if (n <= 1e-9) break;
  }
  return true;
}

const levelOf = (state, type) => { let l = 0; for (const b of state.buildings) if (b && b.t === type) l += b.l; return l; };
// Mining of every completed planet, per second: [{ id, rate }].
export function colonyRates(state) {
  const mul = COLONY.perLevel * (1 + COLONY.portBonus * levelOf(state, 'port')) * (1 + fx(state, 'colony'));
  return state.done.map((d) => {
    let sum = 0;
    for (const e of d.b) if (Array.isArray(e)) sum += e[1] || 0;
    return { id: PLANETS[d.p].id, rate: sum * mul };
  });
}
// Local money for one unit of any resource at the market.
export function sellPrice(state) {
  return COLONY.sellPrice * costMul(state) * (1 + fx(state, 'trade')) * (1 + COLONY.portBonus * levelOf(state, 'port'));
}
export function sell(state, id, n) {
  n = Math.min(n, state.res[id] || 0);
  if (!(n >= 1)) return 0;
  n = Math.floor(n);
  state.res[id] -= n;
  const got = n * sellPrice(state);
  earn(state, got);
  return got;
}

// Science per second from schools.
export function sciRate(state) {
  let s = 0;
  for (const b of state.buildings) if (b && BUILDINGS[b.t].sci) s += BUILDINGS[b.t].sci * Math.pow(ECONOMY.incomeLevelGrowth, b.l - 1);
  return s;
}

// ---------- research ----------
// Returns a reason string or null: 'done', 'need' (previous tech missing), 'sci', 'res'.
export function canResearch(state, id) {
  const x = TECH_BY_ID[id];
  if (!x) return 'unknown';
  if (state.tech.includes(id)) return 'done';
  if (x.need && !state.tech.includes(x.need)) return 'need';
  if (state.sci < x.sci) return 'sci';
  if (x.res && totalRes(state) < x.res) return 'res';
  return null;
}
export function research(state, id) {
  const err = canResearch(state, id);
  if (err) return err;
  const x = TECH_BY_ID[id];
  state.sci -= x.sci;
  if (x.res) spendAnyRes(state, x.res);
  state.tech.push(id);
  return null;
}

// Coins to earn on this planet before the type can be built.
export function unlockAt(state, type) {
  return BUILDINGS[type].unlock * costMul(state);
}

export function isUnlocked(state, type) {
  return state.earned >= unlockAt(state, type);
}

export function seasonMultiplier(type, season) {
  return season && BUILDINGS[type].season === season ? ECONOMY.seasonMul : 1;
}

// The chosen specialisation of a building record, or null.
export function specOf(b) {
  return (b && b.s && SPECS[b.t] && SPECS[b.t][b.s - 1]) || null;
}

// A building at SPEC_LEVEL+ without a specialisation must pick one before the next upgrade.
export function needsSpec(b) {
  return !!b && b.l >= SPEC_LEVEL && !b.s && !!SPECS[b.t];
}

// Bonus this building gets from its neighbours: parks give 0.12 × level (×1.5 for a botanical garden),
// "aura" specialisations (apiary, museum, power plant) give their share × level, and the neighbourhood table
// (config NEIGHBOR) adds or takes a share per level (a factory next to houses, a hospital beside them…).
export function parkBonus(state, slots, slotId) {
  const own = state.buildings[slotId];
  let bonus = 0;
  for (const n of slots[slotId].neighbors) {
    const b = state.buildings[n];
    if (!b) continue;
    const sp = specOf(b);
    if (b.t === 'park') bonus += ECONOMY.parkBonusPerLevel * b.l * ((sp && sp.parkMul) || 1);
    if (sp && sp.aura) bonus += sp.aura * b.l;
    if (own) bonus += (NEIGHBOR[b.t]?.[own.t] || 0) * b.l;
  }
  return bonus;
}
export const neighborBonus = parkBonus;

export function baseIncome(b) {
  const sp = specOf(b);
  return (sp && sp.income) || BUILDINGS[b.t].income;
}

// Multiplier on every income of the town: planets done, research, the wonder, the solar flare, events, disasters.
export function townMultiplier(state) {
  return (1 + fx(state, 'income') + COLONY.wonderBonus * levelOf(state, 'wonder'))
    * (state.boostMul || 1) * (state.eventMul || 1) * (state.disasterMul || 1) * planetMultiplier(state);
}

export function buildingIncome(state, slots, slotId, town = townMultiplier(state)) {
  const b = state.buildings[slotId];
  if (!b) return 0;
  const base = baseIncome(b);
  if (!base) return 0;
  const sp = specOf(b);
  return base
    * Math.pow(ECONOMY.incomeLevelGrowth, b.l - 1)
    * ((sp && sp.mul) || 1)
    * Math.max(NEIGHBOR_MIN_MUL, 1 + parkBonus(state, slots, slotId))
    * (1 + (b.t === 'house' || b.t === 'farm' ? fx(state, 'farm') : 0))
    * seasonMultiplier(b.t, state.season)
    * town;
}

// Permanent bonus from completed planets: 1 + incomeBonus per planet.
export function planetMultiplier(state) {
  return 1 + PLANET.incomeBonus * (state.done ? state.done.length : 0);
}

export function totalIncome(state, slots) {
  const town = townMultiplier(state);
  let sum = 0;
  for (let i = 0; i < state.buildings.length; i++) sum += buildingIncome(state, slots, i, town);
  return sum;
}

// Income per building type (statistics).
export function incomeByType(state, slots) {
  const out = {};
  const town = townMultiplier(state);
  state.buildings.forEach((b, i) => { if (b) out[b.t] = (out[b.t] || 0) + buildingIncome(state, slots, i, town); });
  return out;
}

export function tapBonus(state, slots, slotId) {
  const sp = specOf(state.buildings[slotId]);
  return Math.max(ECONOMY.tapMin, buildingIncome(state, slots, slotId) * ECONOMY.tapIncomeMul) * ((sp && sp.tap) || 1) * fx(state, 'tap');
}

export function earn(state, amount) {
  if (!(amount > 0)) return;
  state.coins += amount;
  state.earned += amount;
  if (state.stats) state.stats.earnedAll = (state.stats.earnedAll || 0) + amount;
}

export function tick(state, slots, dt) {
  earn(state, totalIncome(state, slots) * dt);
  state.sci += sciRate(state) * dt;
  for (const r of colonyRates(state)) state.res[r.id] = (state.res[r.id] || 0) + r.rate * dt;
}

// Returns a reason string on failure, or null on success.
export function canBuild(state, slotId, type) {
  const def = BUILDINGS[type];
  if (!def) return 'unknown';
  if (state.buildings[slotId]) return 'occupied';
  if (!isUnlocked(state, type)) return 'locked';
  if (def.limit && countOf(state, type) >= def.limit) return 'limit';
  if (type === 'wonder' && !hasRes(state, wonderRes(state))) return 'res';
  if (!(state.tickets > 0) && state.coins < buildPrice(state, type)) return 'coins';
  return null;
}

export function build(state, slotId, type, variant = 0) {
  const err = canBuild(state, slotId, type);
  if (err) return err;
  if (state.tickets > 0) state.tickets--; // a ticket makes this build free
  else state.coins -= buildPrice(state, type);
  if (type === 'wonder') takeRes(state, wonderRes(state));
  state.buildings[slotId] = { t: type, l: 1, v: variant, s: 0 };
  return null;
}

export function canUpgrade(state, slotId) {
  const b = state.buildings[slotId];
  if (!b) return 'empty';
  if (needsSpec(b)) return 'spec';         // also for old level-5 saves: pick a path first
  if (b.l >= ECONOMY.maxLevel) return 'max';
  if (state.coins < upgradePrice(state, b)) return 'coins';
  const r = upgradeRes(state, b);
  if (r && !hasRes(state, [r])) return 'res';
  return null;
}

export function upgrade(state, slotId) {
  const err = canUpgrade(state, slotId);
  if (err) return err;
  const b = state.buildings[slotId];
  state.coins -= upgradePrice(state, b);
  const r = upgradeRes(state, b);
  if (r) takeRes(state, [r]);
  b.l++;
  return null;
}

// Pick specialisation 1 or 2 (once, at SPEC_LEVEL+).
export function chooseSpec(state, slotId, choice) {
  const b = state.buildings[slotId];
  if (!b) return 'empty';
  if (!needsSpec(b)) return b.s ? 'chosen' : 'level';
  if (choice !== 1 && choice !== 2) return 'unknown';
  b.s = choice;
  return null;
}

// The next building type not yet unlocked, for "earn N to open" hints.
export function nextLocked(state) {
  for (const t of BUILDING_ORDER) if (!isUnlocked(state, t)) return t;
  return null;
}

// Instant upgrade (rewarded ad): next level without paying.
export function upgradeFree(state, slotId) {
  const b = state.buildings[slotId];
  if (!b) return 'empty';
  if (b.l >= ECONOMY.maxLevel) return 'max';
  if (needsSpec(b)) return 'spec';
  b.l++;
  return null;
}

export function maxLevel(state) {
  let m = 0;
  for (const b of state.buildings) if (b && b.l > m) m = b.l;
  return m;
}
