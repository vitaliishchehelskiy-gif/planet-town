// Quests (TZ §9): three active tasks built from counters in state.stats. Pure; rnd is injectable for tests.
import { BUILDINGS, BUILDING_ORDER, ECONOMY, QUESTS } from '../balance/config.js';
import { builtCount, isUnlocked, maxLevel } from './economy.js';
import { t } from '../i18n.js';

// Two significant digits: 37 → 37, 1234 → 1200.
function nice(n) {
  if (n < 10) return Math.ceil(n);
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.ceil(n / p) * p;
}

// kind → { counter (stats key) | absolute value, weight for the coin reward, generator }
const KINDS = {
  build: {
    weight: 1.4,
    can: (s) => builtCount(s) < s.buildings.length - 1,
    make: (s, rnd) => {
      const open = BUILDING_ORDER.filter((t) => isUnlocked(s, t) && !BUILDINGS[t].limit);
      const t = open[Math.floor(rnd() * open.length)];
      const free = s.buildings.length - builtCount(s);
      return { t, need: Math.max(1, Math.min(free, BUILDINGS[t].cost >= 1750 ? 1 : 2 + Math.floor(rnd() * 2))) };
    },
    have: (s, q) => (s.stats.builtBy[q.t] || 0) - q.base,
    base: (s, q) => s.stats.builtBy[q.t] || 0,
  },
  upgrade: {
    weight: 1.2,
    can: (s) => builtCount(s) > 0,
    make: (s, rnd) => ({ need: 2 + Math.floor(rnd() * 3) }),
    have: (s, q) => s.stats.upgrades - q.base,
    base: (s) => s.stats.upgrades,
  },
  comets: {
    weight: 1.6,
    can: (s) => builtCount(s) > 0,
    make: (s, rnd) => ({ need: 1 + Math.floor(rnd() * 2) }),
    have: (s, q) => s.stats.comets - q.base,
    base: (s) => s.stats.comets,
  },
  taps: {
    weight: 0.8,
    can: (s) => builtCount(s) > 0,
    make: (s, rnd) => ({ need: 5 * (4 + Math.floor(rnd() * 5)) }),
    have: (s, q) => s.stats.taps - q.base,
    base: (s) => s.stats.taps,
  },
  rate: {
    weight: 1.5,
    can: (s, ctx) => ctx.rate > 0,
    make: (s, rnd, ctx) => ({ need: nice(Math.max(ctx.rate * (1.5 + rnd() * 0.5), ctx.rate + 3)) }),
    have: (s, q, ctx) => ctx.rate,
    base: () => 0,
  },
  level: {
    weight: 1.3,
    can: (s) => builtCount(s) > 0 && maxLevel(s) < ECONOMY.maxLevel,
    make: (s) => ({ need: maxLevel(s) + 1 }),
    have: (s) => maxLevel(s),
    base: () => 0,
  },
};

export const QUEST_KINDS = Object.freeze(Object.keys(KINDS));

const key = (q) => q.k + (q.t || '');

export function questText(q) {
  switch (q.k) {
    case 'build': return t(q.need === 1 ? 'q.build1' : 'q.buildN', { n: q.need, name: BUILDINGS[q.t].name });
    case 'upgrade': case 'comets': case 'taps': case 'rate': case 'level': return t('q.' + q.k, { n: q.need });
    default: return '?';
  }
}

export function questIcon(q) {
  return { build: q.t ? BUILDINGS[q.t].icon : ':crane:', upgrade: ':up:', comets: ':comet:', taps: ':tap:', rate: ':chart:', level: ':star:' }[q.k] || ':scroll:';
}

// { have, need, done } — have is clamped to [0, need].
export function questProgress(state, q, ctx) {
  const k = KINDS[q.k];
  const raw = k ? k.have(state, q, ctx) : 0;
  const have = Math.max(0, Math.min(q.need, raw));
  return { have, need: q.need, done: raw >= q.need };
}

// The coin reward follows the income at the moment the quest was given (q.r), never a higher one reached
// while doing it: otherwise each reward buys the next quest's goal and quests snowball.
export function questReward(q, rate) {
  if (q.ticket) return { ticket: 1 };
  const w = (KINDS[q.k] && KINDS[q.k].weight) || 1;
  const r = q.r >= 0 ? Math.min(rate, q.r) : rate;
  return { coins: Math.round(Math.max(QUESTS.rewardMin * w, r * QUESTS.rewardRateSec * w)) };
}

export function makeQuest(state, ctx, rnd = Math.random) {
  const used = new Set(state.quests.map(key));
  const kinds = QUEST_KINDS.filter((k) => KINDS[k].can(state, ctx) && (k === 'build' || !used.has(k)));
  // Shuffle-pick: try kinds in random order until one gives a quest not already active.
  for (let tries = 0; tries < 12 && kinds.length; tries++) {
    const k = kinds[Math.floor(rnd() * kinds.length)];
    const q = { id: ++state.questSeq, k, ...KINDS[k].make(state, rnd, ctx) };
    if (used.has(key(q))) continue;
    q.base = KINDS[k].base(state, q);
    q.r = Math.round((ctx.rate || 0) * 100) / 100;
    if (state.stats.quests >= QUESTS.ticketAfter && rnd() < QUESTS.ticketChance) q.ticket = 1;
    return q;
  }
  return null;
}

// Top up to QUESTS.active. Returns true if anything was added.
export function ensureQuests(state, ctx, rnd = Math.random) {
  let added = false;
  while (state.quests.length < QUESTS.active) {
    const q = makeQuest(state, ctx, rnd);
    if (!q) break;
    state.quests.push(q);
    added = true;
  }
  return added;
}

// Claim a finished quest: returns its reward ({ coins } | { ticket }) and swaps in a new quest; null if not done.
export function claimQuest(state, id, ctx, rnd = Math.random) {
  const i = state.quests.findIndex((q) => q.id === id);
  if (i < 0) return null;
  const q = state.quests[i];
  if (!questProgress(state, q, ctx).done) return null;
  const reward = questReward(q, ctx.rate);
  state.quests.splice(i, 1);
  state.stats.quests++;
  if (reward.ticket) state.tickets += reward.ticket;
  ensureQuests(state, ctx, rnd);
  return reward;
}

export function questsReady(state, ctx) {
  let n = 0;
  for (const q of state.quests) if (questProgress(state, q, ctx).done) n++;
  return n;
}
