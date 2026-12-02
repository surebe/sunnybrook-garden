// Sunnybrook Garden — game state: calendar, purse, seeds, basket, contracts.

import {
  BED_QUADS, CAN_CAPACITY, CROPS, CROP_ORDER, DAYS_PER_SEASON, ENERGY_MAX,
  GOAL_COINS, GOAL_DAY, SEASONS, START_COINS,
} from './config.js';

/** The season a day falls in. Day 1 is Spring day 1; seasons cycle yearly. */
export function seasonForDay(day) {
  const index = Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length;
  return SEASONS[index];
}

/** The day number inside its season, 1..28. */
export function dayOfSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

function zeroedCounts() {
  const counts = {};
  for (const id of CROP_ORDER) counts[id] = 0;
  return counts;
}

export function createGameState() {
  const seeds = zeroedCounts();
  seeds.radish = 4;
  seeds.lettuce = 3;
  seeds.carrot = 3;
  seeds.sunflower = 2;
  return {
    coins: START_COINS,
    seeds,
    harvest: zeroedCounts(),
    day: 1,
    energy: ENERGY_MAX,
    contracts: [],
    water: CAN_CAPACITY,
    weather: 'sunny',
    tool: 'hoe',
    selectedCrop: 'radish',
    earnedTotal: 0,
    harvestedTotal: 0,
    plantedTotal: 0,
    soldTotal: 0,
    message: 'Welcome to Sunnybrook Garden! Till a bed with the Hoe (1), then plant (2).',
    messageAge: 0,
    sleepSummary: null,
    festivalWon: false,
    festivalShown: false,
    muted: false,
    panelOpen: false,
    beds: [],
  };
}

/** (Re)build the seven beds from the painted bed quads, all untilled. */
export function initBeds(state) {
  state.beds = BED_QUADS.map((quad, index) => ({
    index,
    tilled: false,
    wet: false,
    crop: null,
    growth: 0,
    weed: false,
    pest: false,
  }));
  return state.beds;
}

export function goalProgress(state) {
  return Math.min(1, state.earnedTotal / GOAL_COINS);
}

export function goalReached(state) {
  return state.earnedTotal >= GOAL_COINS;
}

export function goalDeadlinePassed(state) {
  return state.day > GOAL_DAY;
}

export function seedCount(state, cropId) {
  return state.seeds[cropId] || 0;
}

export function harvestCount(state, cropId) {
  return state.harvest[cropId] || 0;
}

/** What the whole harvest basket would fetch at market prices. */
export function basketValue(state) {
  let total = 0;
  for (const id of CROP_ORDER) total += (state.harvest[id] || 0) * CROPS[id].sellPrice;
  return total;
}

/** Sell everything in the basket. Returns the coins gained (0 when empty). */
export function sellHarvest(state) {
  const value = basketValue(state);
  if (value <= 0) return 0;
  let count = 0;
  for (const id of CROP_ORDER) {
    count += state.harvest[id] || 0;
    state.harvest[id] = 0;
  }
  state.coins += value;
  state.earnedTotal += value;
  state.soldTotal += count;
  return value;
}

/** Buy one seed of a crop. False when the purse cannot cover the price. */
export function buySeed(state, cropId) {
  const crop = CROPS[cropId];
  if (!crop || state.coins < crop.seedPrice) return false;
  state.coins -= crop.seedPrice;
  state.seeds[cropId] += 1;
  return true;
}

export function setMessage(state, text) {
  state.message = text;
  state.messageAge = 0;
}

/**
 * A fresh delivery contract: a crop that can grow this season, a small
 * quantity, a deadline a little past its growing time, and a reward at
 * one and a half times the market value.
 */
export function makeContract(state, random) {
  const season = seasonForDay(state.day);
  let pool = CROP_ORDER.filter((id) => CROPS[id].seasonBonus[season.name] !== 0);
  if (pool.length === 0) pool = CROP_ORDER.slice();
  const cropId = pool[Math.floor(random() * pool.length)];
  const crop = CROPS[cropId];
  const qty = 2 + Math.floor(random() * 3);
  const days = crop.growDays + 3 + Math.floor(random() * 3);
  const reward = Math.round(qty * crop.sellPrice * 1.5);
  return { crop: cropId, qty, reward, deadline: state.day + days };
}

/** Keep two contracts on the board at all times. */
export function ensureContracts(state, random) {
  while (state.contracts.length < 2) state.contracts.push(makeContract(state, random));
  return state.contracts;
}

export function contractReady(state, contract) {
  return !!contract && (state.harvest[contract.crop] || 0) >= contract.qty;
}

/**
 * Hand over a ready contract: the crops leave the basket, the reward is
 * paid into the purse and the festival total. Returns the reward, or 0
 * when the contract is not ready (or not there).
 */
export function deliverContract(state, index) {
  const contract = state.contracts[index];
  if (!contract || !contractReady(state, contract)) return 0;
  state.harvest[contract.crop] -= contract.qty;
  state.coins += contract.reward;
  state.earnedTotal += contract.reward;
  state.contracts.splice(index, 1);
  return contract.reward;
}
