// Achievements with badges (TZ §9). Checked against the state; unlocked ids are kept in state.ach.
import { BASE_TYPES, ECONOMY, WORLD } from '../balance/config.js';
import { builtCount, maxLevel } from './economy.js';
import { t } from '../i18n.js';

const types = (s) => BASE_TYPES.filter((t) => s.buildings.some((b) => b && b.t === t)).length;
const specs = (s) => s.buildings.filter((b) => b && b.s).length;
// The end of progression: every slot built and at the top level.
export const isComplete = (s) => s.buildings.every((b) => b && b.l >= ECONOMY.maxLevel);

// Names and descriptions come from i18n.js (ach.<id>, ach.<id>.d) in the current language.
const P = { n: WORLD.slotCount, l: ECONOMY.maxLevel };
const named = (a) => Object.defineProperties(a, {
  name: { get: () => t('ach.' + a.id), enumerable: true },
  desc: { get: () => t('ach.' + a.id + '.d', P), enumerable: true },
});

export const ACHIEVEMENTS = Object.freeze([
  { id: 'first',    icon: '🏠', test: (s) => builtCount(s) >= 1 },
  { id: 'town10',   icon: '🏘️', test: (s) => builtCount(s) >= 10 },
  { id: 'full',     icon: '🌍', test: (s) => builtCount(s) >= WORLD.slotCount },
  { id: 'alltypes', icon: '🧩', test: (s) => types(s) >= BASE_TYPES.length },
  { id: 'lvl5',     icon: '⭐', test: (s) => maxLevel(s) >= 5 },
  { id: 'spec',     icon: '✨', test: (s) => specs(s) >= 1 },
  { id: 'comet1',   icon: '☄️', test: (s) => s.stats.comets >= 1 },
  { id: 'comet10',  icon: '🌠', test: (s) => s.stats.comets >= 10 },
  { id: 'taps100',  icon: '👆', test: (s) => s.stats.taps >= 100 },
  { id: 'rate100',  icon: '📈', test: (s, c) => c.rate >= 100 },
  { id: 'rate1k',   icon: '💰', test: (s, c) => c.rate >= 1000 },
  { id: 'year',     icon: '🗓️', test: (s) => s.stats.seasons >= 4 },
  { id: 'quests10', icon: '📜', test: (s) => s.stats.quests >= 10 },
  { id: 'streak3',  icon: '🎁', test: (s) => s.stats.bestStreak >= 3 },
  { id: 'streak7',  icon: '🏅', test: (s) => s.stats.bestStreak >= 7 },
  { id: 'complete', icon: '👑', test: isComplete },
].map(named));

// Unlocks everything newly earned and returns those achievements.
export function checkAchievements(state, ctx) {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (state.ach.includes(a.id)) continue;
    if (a.test(state, ctx)) {
      state.ach.push(a.id);
      got.push(a);
    }
  }
  return got;
}
