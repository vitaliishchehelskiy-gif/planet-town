// Residents' requests (stage 6): a gift to collect, a building next door, an upgrade. Pure; no DOM, no three.
import { BUILDINGS, BUILDING_ORDER, ECONOMY } from '../balance/config.js';
import { isUnlocked, needsSpec } from './economy.js';
import { t } from '../i18n.js';

// request: { slot, k: 'gift' | 'near' | 'level', t?, l?, accepted }
export function makeRequest(state, slots, rnd = Math.random) {
  const homes = [];
  state.buildings.forEach((b, i) => { if (b) homes.push(i); });
  if (!homes.length) return null;
  const slot = homes[Math.floor(rnd() * homes.length)];
  const b = state.buildings[slot];
  const near = slots[slot].neighbors;
  const kinds = ['gift'];
  const types = BUILDING_ORDER.filter((x) => isUnlocked(state, x) && !BUILDINGS[x].limit && !near.some((n) => state.buildings[n]?.t === x));
  if (types.length && near.some((n) => !state.buildings[n])) kinds.push('near', 'near');
  if (b.l < ECONOMY.maxLevel && !needsSpec(b)) kinds.push('level');
  const k = kinds[Math.floor(rnd() * kinds.length)];
  const r = { slot, k, accepted: k === 'gift' };
  if (k === 'near') r.t = types[Math.floor(rnd() * types.length)];
  if (k === 'level') r.l = b.l + 1;
  return r;
}

export function requestDone(state, slots, r) {
  const b = state.buildings[r.slot];
  if (!b) return false;
  if (r.k === 'gift') return true;
  if (r.k === 'near') return slots[r.slot].neighbors.some((n) => state.buildings[n]?.t === r.t);
  return b.l >= r.l;
}

export function requestText(r) {
  if (r.k === 'gift') return t('rq.gift');
  if (r.k === 'near') return t('rq.near', { icon: BUILDINGS[r.t].icon, name: BUILDINGS[r.t].name });
  return t('rq.level', { l: r.l });
}
