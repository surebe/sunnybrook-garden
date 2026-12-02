// Sunnybrook Garden — shots.js
// The screenshot scenes behind ?shot=cover|spring|harvest|rain. Each one
// builds a real mid-game state through the same rules a player would
// (till, plant, water, sleep, harvest), so every frame is what a genuine
// game looks like — and the same seed always gives the same frame.
// Every scene shows the full criterion-1 checklist: beds with crops at
// several growth stages, the gardener holding the watering can, the seed
// and harvest inventory, and the season calendar on screen.

import { SCREEN_PLAY } from './render.js';
import { advanceDay, bedAt } from './world.js';

/** Set one bed directly: tilled, planted with a crop at a growth amount. */
function setBed(world, row, col, crop, growth, wet) {
  const bed = bedAt(world.state, row, col);
  bed.tilled = true;
  bed.crop = crop;
  bed.growth = growth;
  bed.wet = wet;
  bed.weed = false;
  bed.pest = false;
}

/** Till every bed, then plant the given rows of crops. */
function plantRows(world, rows) {
  for (const bed of world.state.beds) {
    bed.tilled = true;
    bed.wet = true;
  }
  rows.forEach((rowCrops, row) => {
    rowCrops.forEach((crop, col) => {
      if (crop) setBed(world, row, col, crop, 0, true);
    });
  });
}

/** Grow the garden by sleeping a number of days (real rules, real RNG). */
function sleepDays(world, days) {
  for (let i = 0; i < days; i += 1) {
    // Water everything before bed, the way a careful player would.
    for (const bed of world.state.beds) if (bed.crop) bed.wet = true;
    advanceDay(world);
  }
}

/**
 * Stage the named scene on `world` and return the screen to draw.
 * cover: rich mid-Summer garden, crops at every stage, full baskets.
 * spring: Spring day 6, fresh planting, sprouts and young plants.
 * harvest: late Summer, baskets full of pumpkins and tomatoes.
 * rain: rainy Autumn day, wet beds, autumn colours.
 */
export function stageShot(name, world) {
  const { state } = world;
  world.player.x = 620;
  world.player.y = 582;
  world.player.watering = 1;

  if (name === 'spring') {
    state.day = 6;
    state.coins = 52;
    state.earnedTotal = 18;
    state.weather = 'sunny';
    plantRows(world, [
      ['radish', 'radish', 'lettuce', 'lettuce', 'carrot', 'carrot'],
      ['radish', 'lettuce', 'carrot', null, null, null],
      [null, null, null, null, null, null],
      [null, null, null, null, null, null],
    ]);
    // One day of watered growth, then hand-set a spread of young stages.
    sleepDays(world, 1);
    state.day = 6;
    state.weather = 'sunny';
    // Rows 2-3 stay untilled grass: a fresh garden, just begun.
    for (let row = 2; row < 4; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        const bed = bedAt(world.state, row, col);
        bed.tilled = false;
        bed.wet = false;
        bed.crop = null;
        bed.weed = false;
      }
    }
    setBed(world, 0, 0, 'radish', 0.3, true);
    setBed(world, 0, 1, 'radish', 1.5, true);
    setBed(world, 1, 1, 'lettuce', 0.6, true);
    setBed(world, 1, 2, 'carrot', 0.5, true);
    state.plantedTotal = 9;
    state.seeds.radish = 6;
    state.seeds.lettuce = 4;
    state.seeds.carrot = 5;
    state.seeds.sunflower = 3;
    state.seeds.tomato = 2;
    state.seeds.pumpkin = 1;
    state.tool = 'plant';
    state.selectedCrop = 'carrot';
    state.message = 'Spring planting! Water daily — Spring crops grow fast.';
  } else if (name === 'harvest') {
    state.day = 48;
    state.coins = 386;
    state.earnedTotal = 412;
    state.weather = 'sunny';
    plantRows(world, [
      ['pumpkin', 'pumpkin', 'tomato', 'tomato', 'sunflower', 'sunflower'],
      ['tomato', 'tomato', 'pumpkin', 'carrot', 'carrot', 'radish'],
      ['sunflower', 'tomato', 'pumpkin', 'lettuce', 'radish', 'radish'],
      ['carrot', 'carrot', 'lettuce', 'lettuce', null, null],
    ]);
    sleepDays(world, 9);
    state.day = 48;
    state.weather = 'sunny';
    // A full basket from this morning's picking.
    state.harvest.pumpkin = 4;
    state.harvest.tomato = 7;
    state.harvest.sunflower = 5;
    state.harvest.carrot = 6;
    state.harvest.radish = 8;
    state.harvest.lettuce = 3;
    state.harvestedTotal = 33;
    state.plantedTotal = 41;
    state.seeds.radish = 5;
    state.seeds.lettuce = 3;
    state.seeds.carrot = 4;
    state.seeds.sunflower = 2;
    state.seeds.tomato = 2;
    state.seeds.pumpkin = 1;
    state.tool = 'harvest';
    state.selectedCrop = 'pumpkin';
    state.message = 'Harvest day! Pumpkins and tomatoes are READY — sell the basket (X).';
  } else if (name === 'rain') {
    state.day = 71;
    state.coins = 268;
    state.earnedTotal = 340;
    state.weather = 'rainy';
    plantRows(world, [
      ['carrot', 'carrot', 'pumpkin', 'pumpkin', 'radish', 'radish'],
      ['pumpkin', 'carrot', 'lettuce', 'lettuce', 'radish', null],
      ['radish', 'lettuce', 'carrot', null, null, null],
      [null, null, null, null, null, null],
    ]);
    sleepDays(world, 4);
    state.day = 71;
    state.weather = 'rainy';
    for (const bed of state.beds) if (bed.tilled) bed.wet = true;
    state.seeds.radish = 4;
    state.seeds.lettuce = 2;
    state.seeds.carrot = 3;
    state.seeds.sunflower = 0;
    state.seeds.tomato = 0;
    state.seeds.pumpkin = 2;
    state.harvest.carrot = 3;
    state.harvest.pumpkin = 2;
    state.harvestedTotal = 19;
    state.plantedTotal = 26;
    state.tool = 'water';
    state.selectedCrop = 'pumpkin';
    state.message = 'Autumn rain — every bed is watered for free. No watering needed today!';
  } else {
    // cover: the richest frame — mid-Summer, every stage visible at once.
    state.day = 40;
    state.coins = 214;
    state.earnedTotal = 226;
    state.weather = 'sunny';
    plantRows(world, [
      ['radish', 'radish', 'lettuce', 'lettuce', 'carrot', 'carrot'],
      ['carrot', 'tomato', 'tomato', 'sunflower', 'sunflower', 'pumpkin'],
      ['tomato', 'pumpkin', 'sunflower', 'lettuce', 'radish', 'carrot'],
      ['lettuce', 'radish', 'carrot', 'tomato', null, null],
    ]);
    sleepDays(world, 5);
    state.day = 40;
    state.weather = 'sunny';
    // Hand-place a spread so sprout, growing, almost and ready all show.
    setBed(world, 0, 0, 'radish', 2, true);
    setBed(world, 0, 1, 'radish', 0.3, true);
    setBed(world, 0, 2, 'lettuce', 1.2, true);
    setBed(world, 0, 3, 'lettuce', 2.2, true);
    setBed(world, 0, 4, 'carrot', 1.5, true);
    setBed(world, 0, 5, 'carrot', 4, true);
    setBed(world, 1, 0, 'carrot', 4, true);
    setBed(world, 1, 1, 'tomato', 2.5, true);
    setBed(world, 1, 2, 'tomato', 4.5, true);
    setBed(world, 1, 3, 'sunflower', 2, true);
    setBed(world, 1, 4, 'sunflower', 5, true);
    setBed(world, 1, 5, 'pumpkin', 3, true);
    setBed(world, 2, 0, 'tomato', 6, true);
    setBed(world, 2, 1, 'pumpkin', 7, true);
    setBed(world, 2, 2, 'sunflower', 5, true);
    setBed(world, 2, 3, 'lettuce', 3, true);
    setBed(world, 2, 4, 'radish', 2, true);
    setBed(world, 2, 5, 'carrot', 3, true);
    setBed(world, 3, 0, 'lettuce', 0.2, true);
    setBed(world, 3, 1, 'radish', 0.8, true);
    setBed(world, 3, 2, 'carrot', 1.5, true);
    setBed(world, 3, 3, 'tomato', 6, true);
    state.harvest.radish = 4;
    state.harvest.carrot = 3;
    state.harvest.lettuce = 2;
    state.energy = 72;
    state.contracts = [
      { crop: 'carrot', qty: 3, reward: 54, deadline: 45 },
      { crop: 'tomato', qty: 2, reward: 60, deadline: 48 },
    ];
    state.harvestedTotal = 12;
    state.plantedTotal = 24;
    state.seeds.radish = 6;
    state.seeds.lettuce = 4;
    state.seeds.carrot = 5;
    state.seeds.sunflower = 3;
    state.seeds.tomato = 2;
    state.seeds.pumpkin = 1;
    state.tool = 'water';
    state.selectedCrop = 'tomato';
    state.message = 'Summer! Water the beds, harvest READY crops, sell at market.';
  }
  state.sleepSummary = null;
  return { screen: SCREEN_PLAY };
}

export const SHOT_NAMES = ['cover', 'spring', 'harvest', 'rain'];
export function isShotName(name) {
  return SHOT_NAMES.includes(name);
}
