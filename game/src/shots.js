// Sunnybrook Garden — screenshot scene staging. Each scene builds a
// believable mid-game garden on the seeded world, then hands it to the
// renderer exactly as a player would see it.

import { SCREEN_PLAY } from './render.js';
import { advanceDay, bedAt } from './world.js';

export const SHOT_NAMES = ['cover', 'spring', 'harvest', 'rain'];

export function isShotName(name) {
  return SHOT_NAMES.includes(name);
}

function setBed(world, index, crop, growth, wet = true) {
  const bed = bedAt(world.state, index);
  if (!bed) return;
  bed.tilled = true;
  bed.crop = crop;
  bed.growth = growth;
  bed.wet = wet;
  bed.weed = false;
  bed.pest = false;
}

/** Till and water every bed, then plant the given crops at growth 0. */
function plantList(world, crops) {
  crops.forEach((crop, index) => {
    const bed = bedAt(world.state, index);
    if (!bed) return;
    bed.tilled = true;
    bed.wet = true;
    bed.weed = false;
    bed.pest = false;
    if (crop) setBed(world, index, crop, 0, true);
  });
}

/** Sleep n nights, watering every planted bed before each one. */
function sleepDays(world, n) {
  for (let i = 0; i < n; i += 1) {
    for (const bed of world.state.beds) if (bed.crop) bed.wet = true;
    advanceDay(world);
  }
}

function setSeeds(state, values) {
  const order = ['radish', 'lettuce', 'carrot', 'sunflower', 'tomato', 'pumpkin'];
  order.forEach((id, i) => {
    state.seeds[id] = values[i];
  });
}

function stageSpring(world) {
  const state = world.state;
  state.coins = 52;
  state.earnedTotal = 18;
  plantList(world, ['radish', 'radish', 'lettuce', 'carrot', null, null, 'tomato', null]);
  sleepDays(world, 1);
  state.day = 6;
  state.weather = 'sunny';
  for (const index of [5]) {
    const bed = bedAt(state, index);
    bed.tilled = false;
    bed.wet = false;
    bed.crop = null;
    bed.weed = false;
  }
  setBed(world, 0, 'radish', 0.3, true);
  setBed(world, 1, 'radish', 1.5, false);
  setBed(world, 3, 'lettuce', 0.6, false);
  setBed(world, 4, 'carrot', 0.5, false);
  state.panelOpen = true;
  state.plantedTotal = 9;
  setSeeds(state, [6, 4, 5, 3, 2, 1]);
  state.tool = 'plant';
  state.selectedCrop = 'carrot';
  state.message = 'Spring planting! Water daily — Spring crops grow fast.';
}

function stageHarvest(world) {
  const state = world.state;
  state.coins = 386;
  state.earnedTotal = 412;
  plantList(world, ['pumpkin', 'tomato', 'sunflower', 'carrot', 'radish', 'lettuce', 'tomato', null]);
  sleepDays(world, 9);
  state.day = 48;
  state.weather = 'sunny';
  state.harvest.pumpkin = 4;
  state.harvest.tomato = 7;
  state.harvest.sunflower = 5;
  state.harvest.carrot = 6;
  state.harvest.radish = 8;
  state.harvest.lettuce = 3;
  state.harvestedTotal = 33;
  state.plantedTotal = 41;
  setSeeds(state, [5, 3, 4, 2, 2, 1]);
  state.tool = 'harvest';
  state.selectedCrop = 'pumpkin';
  state.message = 'Harvest day! Pumpkins and tomatoes are READY — sell the basket (X).';
}

function stageRain(world) {
  const state = world.state;
  state.coins = 268;
  state.earnedTotal = 340;
  plantList(world, ['carrot', 'pumpkin', 'radish', 'lettuce', 'radish', null, 'carrot', 'lettuce']);
  sleepDays(world, 4);
  state.day = 71;
  state.weather = 'rainy';
  for (const bed of state.beds) if (bed.tilled) bed.wet = true;
  setSeeds(state, [4, 2, 3, 0, 0, 2]);
  state.harvest.carrot = 3;
  state.harvest.pumpkin = 2;
  state.harvestedTotal = 19;
  state.plantedTotal = 26;
  state.tool = 'water';
  state.selectedCrop = 'pumpkin';
  state.message = 'Autumn rain — every bed is watered for free. No watering needed today!';
}

function stageCover(world) {
  const state = world.state;
  state.coins = 214;
  state.earnedTotal = 226;
  plantList(world, ['radish', 'carrot', 'tomato', 'lettuce', 'radish', 'sunflower', 'tomato', 'sunflower']);
  sleepDays(world, 5);
  state.day = 40;
  state.weather = 'sunny';
  setBed(world, 0, 'tomato', 6, true);
  setBed(world, 1, 'carrot', 4, true);
  setBed(world, 2, 'tomato', 4.5, true);
  setBed(world, 3, 'lettuce', 1.2, true);
  setBed(world, 4, 'radish', 0.3, true);
  setBed(world, 5, 'sunflower', 2, true);
  setBed(world, 6, 'tomato', 3, true);
  setBed(world, 7, 'sunflower', 2, true);
  state.harvest.radish = 4;
  state.harvest.carrot = 3;
  state.harvest.lettuce = 2;
  state.energy = 72;
  state.contracts = [
    { crop: 'carrot', qty: 3, reward: 54, deadline: 45 },
    { crop: 'tomato', qty: 2, reward: 60, deadline: 48 },
  ];
  state.harvestedTotal = 12;
  state.plantedTotal = 19;
  setSeeds(state, [6, 4, 5, 3, 2, 1]);
  state.tool = 'water';
  state.selectedCrop = 'tomato';
  state.message = 'Summer! Water the beds, harvest READY crops, sell at market.';
}

/** Stage one named scene on the world and report the screen to show. */
export function stageShot(name, world) {
  world.player.x = 470;
  world.player.y = 410;
  world.player.facing = 1;
  world.player.watering = 1;
  if (name === 'spring') stageSpring(world);
  else if (name === 'harvest') stageHarvest(world);
  else if (name === 'rain') stageRain(world);
  else stageCover(world);
  world.state.sleepSummary = null;
  return { screen: SCREEN_PLAY };
}
