// Game state and versioned (de)serialisation (TZ §13).
import { BUILDINGS, BUILDING_ORDER, ECONOMY, PLANETS, QUALITY, SAVE_VERSION, SKINS, TECH, WORLD, SEASONS, SPECS } from '../balance/config.js';
import { QUEST_KINDS } from './quests.js';

export function createState() {
  return {
    coins: ECONOMY.startCoins,
    earned: 0,
    buildings: new Array(WORLD.slotCount).fill(null),
    dayTime: 0.3,          // 0..1
    season: 'spring',
    seasonTime: 0,
    boostLeft: 0,          // solar flare seconds left
    boostMul: 1,
    cometTimer: 28,        // seconds to the next comet
    tickets: 0,            // free builds (instant-build ad, golden ticket)
    playTime: 0,           // seconds of active play; ad cooldowns are measured in it
    cd: {},                // ad bonus key → playTime when last used
    planet: 0,             // index in config PLANETS
    done: [],              // completed planets: { p: index, b: buildings as saved } (kept for the planet map)
    sound: true,
    opt: { fx: 0.8, mus: 0.6, shadows: true, vibro: true, fps: false, autoQ: true }, // player settings (menu)
    quality: QUALITY.levels[0], // render quality level; lowered automatically when FPS drops
    lastSeen: 0,
    quests: [],            // active quests, see sim/quests.js
    questSeq: 0,
    daily: { last: -1, streak: 0 },   // local day number of the last gift, current streak
    ach: [],               // unlocked achievement ids
    sci: 0,                // science (schools), spent on research
    tech: [],              // researched tech ids (config TECH)
    res: {},               // planet id → stock of its resource, mined by completed planets
    skin: 'classic',       // building skin (config SKINS)
    stats: { taps: 0, built: 0, upgrades: 0, comets: 0, seasons: 0, quests: 0, bestStreak: 0, builtBy: {},
      earnedAll: 0, events: 0, residents: 0, disasters: 0, wonders: 0, sold: 0 },
  };
}

export const packBuildings = (list) => list.map((b) => (b ? [b.t, b.l, b.v, b.s || 0] : 0));

function readBuildings(arr, out) {
  if (!Array.isArray(arr)) return out;
  for (let i = 0; i < out.length; i++) {
    const e = arr[i];
    if (Array.isArray(e) && BUILDINGS[e[0]]) {
      const spec = int(e[3], 0, 0, 2);
      out[i] = { t: e[0], l: int(e[1], 1, 1, ECONOMY.maxLevel), v: int(e[2], 0, 0, 7), s: SPECS[e[0]] ? spec : 0 };
    }
  }
  return out;
}

// Saved town (packBuildings) → building objects, e.g. a completed planet for the planet map.
export const unpackBuildings = (arr) => readBuildings(arr, new Array(WORLD.slotCount).fill(null));

export function serialize(state, now) {
  return {
    v: SAVE_VERSION,
    coins: state.coins,
    earned: state.earned,
    b: packBuildings(state.buildings),
    pl: state.planet,
    done: state.done,
    day: state.dayTime,
    season: state.season,
    seasonTime: state.seasonTime,
    boost: state.boostLeft,
    comet: state.cometTimer,
    sound: state.sound,
    opt: state.opt,
    gfx: state.quality,
    tickets: state.tickets,
    play: state.playTime,
    cd: state.cd,
    seen: now,
    stats: state.stats,
    q: state.quests,
    qs: state.questSeq,
    daily: state.daily,
    ach: state.ach,
    sci: state.sci,
    tech: state.tech,
    res: state.res,
    skin: state.skin,
  };
}

const num = (x, d, min = -Infinity, max = Infinity) => (Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d);
const int = (x, d, min, max) => Math.round(num(x, d, min, max));

function readQuest(q) {
  if (!q || typeof q !== 'object' || !QUEST_KINDS.includes(q.k)) return null;
  if (q.k === 'build' && !BUILDINGS[q.t]) return null;
  const out = { id: int(q.id, 0, 0), k: q.k, need: num(q.need, 1, 1), base: num(q.base, 0, 0) };
  if (q.t) out.t = q.t;
  if (q.ticket) out.ticket = 1;
  if (Number.isFinite(q.r) && q.r >= 0) out.r = q.r;
  return out;
}

// Tolerant load: unknown/corrupt fields fall back to defaults so a bad save never bricks the game.
// v1 saves (stages 1–3) load as is; the new fields start empty.
export function deserialize(data) {
  const s = createState();
  if (!data || typeof data !== 'object' || !(data.v >= 1)) return s;
  s.coins = num(data.coins, s.coins, 0);
  s.earned = num(data.earned, s.earned, 0);
  readBuildings(data.b, s.buildings);
  // v1–v2 saves have no planets: they load as the first planet with nothing completed.
  s.planet = int(data.pl, 0, 0, PLANETS.length - 1);
  if (Array.isArray(data.done)) {
    const seen = new Set();
    for (const d of data.done) {
      const p = d && int(d.p, -1, -1, PLANETS.length - 1);
      if (!(p >= 0) || p >= s.planet || seen.has(p)) continue; // only planets before the current one
      seen.add(p);
      s.done.push({ p, b: packBuildings(readBuildings(d.b, new Array(WORLD.slotCount).fill(null))) });
    }
  }
  s.dayTime = num(data.day, s.dayTime, 0, 1);
  if (SEASONS.includes(data.season)) s.season = data.season;
  s.seasonTime = num(data.seasonTime, 0, 0);
  s.boostLeft = num(data.boost, 0, 0);
  s.cometTimer = num(data.comet, s.cometTimer, 0);
  s.sound = data.sound !== false;
  if (data.opt && typeof data.opt === "object") {
    const o = data.opt;
    s.opt.fx = num(o.fx, s.opt.fx, 0, 1);
    s.opt.mus = num(o.mus, s.opt.mus, 0, 1);
    for (const k of ["shadows", "vibro", "fps", "autoQ"]) if (typeof o[k] === "boolean") s.opt[k] = o[k];
  }
  if (QUALITY.levels.includes(data.gfx)) s.quality = data.gfx;
  s.tickets = Math.floor(num(data.tickets, 0, 0, 99));
  s.playTime = num(data.play, 0, 0);
  if (data.cd && typeof data.cd === 'object') {
    for (const [k, v] of Object.entries(data.cd)) if (Number.isFinite(v)) s.cd[k] = v;
  }
  s.lastSeen = num(data.seen, 0, 0);
  const st = data.stats;
  if (st && typeof st === 'object') {
    for (const k of Object.keys(s.stats)) if (k !== 'builtBy') s.stats[k] = num(st[k], 0, 0);
    if (st.builtBy && typeof st.builtBy === 'object') {
      for (const t of BUILDING_ORDER) if (Number.isFinite(st.builtBy[t])) s.stats.builtBy[t] = Math.max(0, st.builtBy[t]);
    }
  }
  if (Array.isArray(data.q)) s.quests = data.q.map(readQuest).filter(Boolean).slice(0, 3);
  s.questSeq = int(data.qs, 0, 0);
  for (const q of s.quests) if (q.id > s.questSeq) s.questSeq = q.id;
  if (data.daily && typeof data.daily === 'object') {
    s.daily.last = int(data.daily.last, -1, -1);
    s.daily.streak = int(data.daily.streak, 0, 0);
  }
  if (Array.isArray(data.ach)) s.ach = data.ach.filter((x) => typeof x === 'string').slice(0, 64);
  s.sci = num(data.sci, 0, 0);
  if (Array.isArray(data.tech)) s.tech = data.tech.filter((id) => TECH.some((x) => x.id === id));
  if (data.res && typeof data.res === 'object') {
    for (const p of PLANETS) if (Number.isFinite(data.res[p.id])) s.res[p.id] = Math.max(0, data.res[p.id]);
  }
  if (SKINS.some((x) => x.id === data.skin)) s.skin = data.skin;
  return s;
}
