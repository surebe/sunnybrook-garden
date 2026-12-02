// Sunnybrook Garden — state.js
// The save/state of one playthrough: coins, seeds, harvest, the calendar,
// the watering can and the festival goal. Pure data plus the small
// calendar helpers; the beds themselves live in world.js.

import {
  BED_COLS, BED_ROWS, CROPS, CROP_ORDER, DAYS_PER_SEASON,
  GOAL_COINS, GOAL_DAY, SEASONS, START_COINS, CAN_CAPACITY, ENERGY_MAX,
} from './config.js';

/** Which season a day number falls in (day 1 is Spring day 1). */
export function seasonForDay(day) {
  const index = Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length;
  return SEASONS[index];
}

/** Day of the season, 1..28, for a day number. */
export function dayOfSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

/** A fresh playthrough: some coins, a starter pouch of seeds, an empty basket. */
export function createGameState() {
  const seeds = {};
  const harvest = {};
  for (const id of CROP_ORDER) {
    seeds[id] = 0;
    harvest[id] = 0;
  }
  seeds.radish = 4;
  seeds.lettuce = 3;
  seeds.carrot = 3;
  seeds.sunflower = 2;
  return {
    coins: START_COINS,
    seeds,
    harvest,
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
    // Bed grid: BED_ROWS x BED_COLS, each plot { tilled, wet, crop, growth, weed, pest }.
    beds: [],
  };
}

/** Fill a fresh state's beds with empty untilled plots. */
export function initBeds(state) {
  state.beds = [];
  for (let row = 0; row < BED_ROWS; row += 1) {
    for (let col = 0; col < BED_COLS; col += 1) {
      state.beds.push({ row, col, tilled: false, wet: false, crop: null, growth: 0, weed: false, pest: false });
    }
  }
}

/** Total coins earned from selling, for the festival goal bar. */
export function goalProgress(state) {
  return Math.min(1, state.earnedTotal / GOAL_COINS);
}

/** True once the gardener has banked the festival goal. */
export function goalReached(state) {
  return state.earnedTotal >= GOAL_COINS;
}

/** True when the festival deadline (end of Summer) has passed. */
export function goalDeadlinePassed(state) {
  return state.day > GOAL_DAY;
}

/** How many seeds of every kind the pouch holds. */
export function seedCount(state) {
  return CROP_ORDER.reduce((sum, id) => sum + state.seeds[id], 0);
}

/** How many harvested crops sit in the basket. */
export function harvestCount(state) {
  return CROP_ORDER.reduce((sum, id) => sum + state.harvest[id], 0);
}

/** Coins the basket would bring if sold right now. */
export function basketValue(state) {
  return CROP_ORDER.reduce((sum, id) => sum + state.harvest[id] * CROPS[id].sellPrice, 0);
}

/** Sell the whole basket: coins in, basket empty, goal progress moves. */
export function sellHarvest(state) {
  const value = basketValue(state);
  if (value <= 0) return 0;
  for (const id of CROP_ORDER) state.harvest[id] = 0;
  state.coins += value;
  state.earnedTotal += value;
  state.soldTotal += value;
  return value;
}

/** Buy one seed of a crop; false when the pouch cannot afford it. */
export function buySeed(state, cropId) {
  const price = CROPS[cropId].seedPrice;
  if (state.coins < price) return false;
  state.coins -= price;
  state.seeds[cropId] += 1;
  return true;
}

/** A short line for the message bar, replacing whatever was there. */
export function setMessage(state, text) {
  state.message = text;
  state.messageAge = 0;
}

/**
 * A delivery contract: a buyer wants qty of one crop in the basket by a
 * deadline day and pays a 50% premium over the market price.
 */
export function makeContract(state, random) {
  const season = seasonForDay(state.day).name;
  const growable = CROP_ORDER.filter((id) => (CROPS[id].seasonBonus[season] ?? 1) !== 0);
  const pool = growable.length > 0 ? growable : CROP_ORDER;
  const crop = pool[Math.floor(random() * pool.length)];
  const qty = 2 + Math.floor(random() * 3);
  const days = CROPS[crop].growDays + 3 + Math.floor(random() * 3);
  const reward = Math.round(qty * CROPS[crop].sellPrice * 1.5);
  return { crop, qty, reward, deadline: state.day + days };
}

/** Keep two contracts on the board at all times. */
export function ensureContracts(state, random) {
  if (!Array.isArray(state.contracts)) state.contracts = [];
  while (state.contracts.length < 2) state.contracts.push(makeContract(state, random));
}

/** True when the basket already holds everything a contract asks for. */
export function contractReady(state, contract) {
  return state.harvest[contract.crop] >= contract.qty;
}

/**
 * Deliver a contract: the crops leave the basket, the premium lands in
 * the purse and counts toward the festival goal. Returns the reward,
 * or 0 when the basket cannot cover the order yet.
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
