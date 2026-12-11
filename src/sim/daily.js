// Daily gift with a streak (TZ §9). Days are local calendar days; pure, the clock is passed in.
import { DAILY } from '../balance/config.js';

const DAY_MS = 86400000;

// Local day number; tzOffsetMin is Date#getTimezoneOffset() (minutes, UTC − local).
export function dayIndex(ms, tzOffsetMin = 0) {
  return Math.floor((ms - tzOffsetMin * 60000) / DAY_MS);
}

// The streak today's gift would have, or 0 if today's gift is already taken (or the clock went back).
export function dailyStreak(state, today) {
  const d = state.daily;
  if (d.last >= today) return 0;
  return d.last === today - 1 ? d.streak + 1 : 1;
}

export function dailyReward(streak, rate) {
  const day = Math.min(Math.max(1, streak), DAILY.streakCap);
  return {
    coins: Math.round(Math.max(DAILY.baseCoins, rate * DAILY.rateSec) * day),
    ticket: streak > 0 && streak % DAILY.ticketEvery === 0 ? 1 : 0,
  };
}

// Mark today's gift as taken. Returns the streak it was taken with (0 if nothing to take).
export function takeDaily(state, today) {
  const streak = dailyStreak(state, today);
  if (!streak) return 0;
  state.daily.last = today;
  state.daily.streak = streak;
  if (streak > state.stats.bestStreak) state.stats.bestStreak = streak;
  return streak;
}
