// Sunnybrook Garden — config.js
// Every tunable number of the game lives here: crops, seasons, prices,
// the festival goal, the garden layout and the palette. No other file
// hard-codes a crop price or a season length.

// Canvas the game draws in (logical pixels; the page scales it to fit).
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// The garden: 4 rows x 6 columns of beds, each one plot a crop can grow in.
// The garden IS the painting: seven beds, each a trapezoid fitted to one
// of the painting's own beds (corners TL, TR, BR, BL in screen space),
// listed front-to-back (click priority + draw order).
export const BED_QUADS = [
  [[325, 602], [665, 665], [760, 718], [340, 718]],
  [[500, 480], [690, 445], [820, 590], [585, 560]],
  [[688, 428], [908, 386], [1016, 478], [798, 498]],
  [[398, 292], [540, 310], [580, 352], [448, 336]],
  [[342, 242], [468, 252], [492, 288], [368, 280]],
  [[478, 232], [642, 224], [668, 264], [516, 274]],
  [[680, 234], [795, 216], [832, 258], [710, 268]],
];

// One season lasts 28 days; the year is Spring, Summer, Autumn, Winter.
export const DAYS_PER_SEASON = 28;
export const SEASONS = [
  { name: 'Spring', short: 'SPR', skyTop: '#8ec9ee', skyBottom: '#dff3d8', grass: '#79c25e', grassDark: '#5da744', accent: '#ff8fb3' },
  { name: 'Summer', short: 'SUM', skyTop: '#5fb2f0', skyBottom: '#e8f7c9', grass: '#6fbf4a', grassDark: '#54a336', accent: '#ffd23e' },
  { name: 'Autumn', short: 'AUT', skyTop: '#e8a35c', skyBottom: '#f7e3b0', grass: '#a8a04b', grassDark: '#8d8440', accent: '#e2703a' },
  { name: 'Winter', short: 'WIN', skyTop: '#a9bcd6', skyBottom: '#eef3f8', grass: '#c9d6c2', grassDark: '#a9bfa4', accent: '#7fb3e8' },
];

// The festival goal: earn this many coins by the end of Summer (day 56).
export const GOAL_COINS = 500;
export const GOAL_DAY = 56;

// The watering can holds this many pours; the pond refills it for free.
export const CAN_CAPACITY = 10;
// Coins the gardener starts with, and seeds in the starting pouch.
export const START_COINS = 40;

// The gardener's stamina: every job costs a little, sleep restores it all.
export const ENERGY_MAX = 100;
export const ENERGY_COSTS = { till: 2, plant: 1, water: 1, harvest: 1, clear: 1 };

// Six crops. growDays is the number of watered days seed -> ready.
// seasonBonus: 1.5 where the crop thrives, 1.0 neutral, 0.5 where it
// struggles, 0 where it cannot grow at all (too cold / too hot).
export const CROPS = {
  radish: {
    name: 'Radish', seedPrice: 2, sellPrice: 6, growDays: 2,
    colour: '#e2455a', leaf: '#3f9e4d', seed: 'Radish seed',
    blurb: 'Fast & cheap',
    seasonBonus: { Spring: 1.5, Summer: 1.0, Autumn: 1.5, Winter: 0.5 },
  },
  lettuce: {
    name: 'Lettuce', seedPrice: 3, sellPrice: 9, growDays: 3,
    colour: '#7ed957', leaf: '#4c9a3f', seed: 'Lettuce seed',
    blurb: 'Cool-weather leaf',
    seasonBonus: { Spring: 1.5, Summer: 0.5, Autumn: 1.5, Winter: 0.5 },
  },
  carrot: {
    name: 'Carrot', seedPrice: 4, sellPrice: 12, growDays: 4,
    colour: '#ff8c2e', leaf: '#3e8e41', seed: 'Carrot seed',
    blurb: 'Steady earner',
    seasonBonus: { Spring: 1.5, Summer: 1.0, Autumn: 1.5, Winter: 0.5 },
  },
  sunflower: {
    name: 'Sunflower', seedPrice: 5, sellPrice: 16, growDays: 5,
    colour: '#ffc93c', leaf: '#4c8a3a', seed: 'Sunflower seed',
    blurb: 'Summer showpiece',
    seasonBonus: { Spring: 1.0, Summer: 1.5, Autumn: 0.5, Winter: 0 },
  },
  tomato: {
    name: 'Tomato', seedPrice: 6, sellPrice: 20, growDays: 6,
    colour: '#e5322d', leaf: '#3f7d33', seed: 'Tomato seed',
    blurb: 'Summer favourite',
    seasonBonus: { Spring: 1.0, Summer: 1.5, Autumn: 0.5, Winter: 0 },
  },
  pumpkin: {
    name: 'Pumpkin', seedPrice: 10, sellPrice: 35, growDays: 9,
    colour: '#ff7a1a', leaf: '#2f7a2e', seed: 'Pumpkin seed',
    blurb: 'Slow but rich',
    seasonBonus: { Spring: 0.5, Summer: 1.5, Autumn: 1.5, Winter: 0 },
  },
};
export const CROP_ORDER = ['radish', 'lettuce', 'carrot', 'sunflower', 'tomato', 'pumpkin'];

// Growth stages shown on the beds: 0 sprout, 1 growing, 2 nearly there,
// 3 ready to harvest.
export const STAGE_NAMES = ['Sprout', 'Growing', 'Almost ready', 'Ready!'];

// Tools on the bottom toolbar, in order. Keys 1-5 select them.
export const TOOLS = [
  { id: 'hoe', key: '1', label: 'Hoe', hint: 'Till soil' },
  { id: 'plant', key: '2', label: 'Plant', hint: 'Sow seed' },
  { id: 'water', key: '3', label: 'Water', hint: 'Water bed' },
  { id: 'harvest', key: '4', label: 'Harvest', hint: 'Pick crop' },
  { id: 'sleep', key: '5', label: 'Sleep', hint: 'End the day' },
];

// Weather: chance each night of rain tomorrow; rain waters every bed.
export const RAIN_CHANCE = 0.22;
// Chance a tilled empty bed sprouts a weed overnight; chance a growing
// crop gets aphids overnight (only from day 3 on, so day 1 stays clean).
export const WEED_CHANCE = 0.12;
export const PEST_CHANCE = 0.08;

// The pond the can is refilled from (top strip, above the seed shop).
export const POND = { x: 55, y: 345, w: 280, h: 150 };

// Where the gardener starts, on the path below the beds.
export const PLAYER_START = { x: 560, y: 662 };
// The path the gardener walks on (below the beds, above the toolbar).
export const PATH_Y = 570;
export const PATH_H = 10;
export const WALK = { xMin: 120, xMax: 1150, yMin: 615, yMax: 700 };
