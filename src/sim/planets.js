// Planets (stage 2): a completed planet opens the flight to the next one. Pure; no DOM, no three.
import { ECONOMY, PLANET, PLANETS, WORLD } from '../balance/config.js';
import { packBuildings } from './state.js';
import { costMul } from './economy.js';

export const currentPlanet = (state) => PLANETS[state.planet] || PLANETS[0];
export const nextPlanet = (state) => PLANETS[state.planet + 1] || null;

// The flight is open once every slot is built up to PLANET.flyLevel and there is a planet left to fly to.
export const readyToFly = (state) => state.buildings.every((b) => b && b.l >= PLANET.flyLevel);
export function canFly(state) {
  return !!nextPlanet(state) && readyToFly(state);
}

// Moves the town to the next planet: the finished town is kept in state.done (its bonus and the planet map),
// the new planet starts like a new game. Progress that is not about this town stays: tickets, stats,
// achievements, daily gift, ad cooldowns, quality and sound. Returns an error string or null.
export function flyToNextPlanet(state) {
  if (!canFly(state)) return nextPlanet(state) ? 'incomplete' : 'last';
  state.done.push({ p: state.planet, b: packBuildings(state.buildings) });
  state.planet++;
  state.coins = Math.ceil(ECONOMY.startCoins * costMul(state)); // the first house stays one tap away
  state.earned = 0;                 // building types unlock again by what is earned on this planet
  state.buildings = new Array(WORLD.slotCount).fill(null);
  state.quests = [];                // new quests fit the new town
  state.boostLeft = 0;
  state.boostMul = 1;
  return null;
}
