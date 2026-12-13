// Economy rules (TZ §4.2, specialisations §9). Pure functions over the game state; no DOM, no three.
import { BUILDINGS, BUILDING_ORDER, ECONOMY, PLANET, SPECS, SPEC_LEVEL } from '../balance/config.js';

export function builtCount(state) {
  let n = 0;
  for (const b of state.buildings) if (b) n++;
  return n;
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

// What the next building of this type costs in this town.
export function buildPrice(state, type) {
  return buildCost(type, builtCount(state), countOf(state, type), costMul(state));
}

// Cost to go from level L to L+1; Infinity at max level. mul: costMul of the planet.
export function upgradeCost(type, level, mul = 1) {
  if (level >= ECONOMY.maxLevel) return Infinity;
  return Math.ceil(BUILDINGS[type].cost * ECONOMY.upgradeBaseMul * Math.pow(ECONOMY.upgradeGrowth, level - 1) * mul);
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
// "aura" specialisations (apiary, museum, power plant) give their share × level.
export function parkBonus(state, slots, slotId) {
  let bonus = 0;
  for (const n of slots[slotId].neighbors) {
    const b = state.buildings[n];
    if (!b) continue;
    const sp = specOf(b);
    if (b.t === 'park') bonus += ECONOMY.parkBonusPerLevel * b.l * ((sp && sp.parkMul) || 1);
    if (sp && sp.aura) bonus += sp.aura * b.l;
  }
  return bonus;
}
export const neighborBonus = parkBonus;

export function baseIncome(b) {
  const sp = specOf(b);
  return (sp && sp.income) || BUILDINGS[b.t].income;
}

export function buildingIncome(state, slots, slotId) {
  const b = state.buildings[slotId];
  if (!b) return 0;
  const base = baseIncome(b);
  if (!base) return 0;
  const sp = specOf(b);
  return base
    * Math.pow(ECONOMY.incomeLevelGrowth, b.l - 1)
    * ((sp && sp.mul) || 1)
    * (1 + parkBonus(state, slots, slotId))
    * seasonMultiplier(b.t, state.season)
    * (state.boostMul || 1)
    * planetMultiplier(state);
}

// Permanent bonus from completed planets: 1 + incomeBonus per planet.
export function planetMultiplier(state) {
  return 1 + PLANET.incomeBonus * (state.done ? state.done.length : 0);
}

export function totalIncome(state, slots) {
  let sum = 0;
  for (let i = 0; i < state.buildings.length; i++) sum += buildingIncome(state, slots, i);
  return sum;
}

export function tapBonus(state, slots, slotId) {
  const sp = specOf(state.buildings[slotId]);
  return Math.max(ECONOMY.tapMin, buildingIncome(state, slots, slotId) * ECONOMY.tapIncomeMul) * ((sp && sp.tap) || 1);
}

export function earn(state, amount) {
  if (!(amount > 0)) return;
  state.coins += amount;
  state.earned += amount;
}

export function tick(state, slots, dt) {
  earn(state, totalIncome(state, slots) * dt);
}

// Returns a reason string on failure, or null on success.
export function canBuild(state, slotId, type) {
  if (!BUILDINGS[type]) return 'unknown';
  if (state.buildings[slotId]) return 'occupied';
  if (!isUnlocked(state, type)) return 'locked';
  if (!(state.tickets > 0) && state.coins < buildPrice(state, type)) return 'coins';
  return null;
}

export function build(state, slotId, type, variant = 0) {
  const err = canBuild(state, slotId, type);
  if (err) return err;
  if (state.tickets > 0) state.tickets--; // a ticket makes this build free
  else state.coins -= buildPrice(state, type);
  state.buildings[slotId] = { t: type, l: 1, v: variant, s: 0 };
  return null;
}

export function canUpgrade(state, slotId) {
  const b = state.buildings[slotId];
  if (!b) return 'empty';
  if (needsSpec(b)) return 'spec';         // also for old level-5 saves: pick a path first
  if (b.l >= ECONOMY.maxLevel) return 'max';
  if (state.coins < upgradeCost(b.t, b.l, costMul(state))) return 'coins';
  return null;
}

export function upgrade(state, slotId) {
  const err = canUpgrade(state, slotId);
  if (err) return err;
  const b = state.buildings[slotId];
  state.coins -= upgradeCost(b.t, b.l, costMul(state));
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
