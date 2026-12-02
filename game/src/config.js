// Sunnybrook Garden — shared constants: view, beds, seasons, crops, tools.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// Seven playable beds as trapezoids over the painted beds of the scene
// painting. Corners are [TL, TR, BR, BL]; the list runs front-to-back,
// so bed 0 is the big bed at the bottom of the picture.
export const BED_QUADS = [
  [[325, 602], [665, 665], [760, 718], [340, 718]],
  [[500, 480], [690, 445], [820, 590], [585, 560]],
  [[688, 428], [908, 386], [1016, 478], [798, 498]],
  [[398, 292], [540, 310], [580, 352], [448, 336]],
  [[342, 242], [468, 252], [492, 288], [368, 280]],
  [[478, 232], [642, 224], [668, 264], [516, 274]],
  [[680, 234], [795, 216], [832, 258], [710, 268]],
];

export const DAYS_PER_SEASON = 28;

export const SEASONS = [
  { name: 'Spring', short: 'SPR', skyTop: '#8ec9ee', skyBottom: '#dff3d8', grass: '#79c25e', grassDark: '#5da744', accent: '#ff8fb3' },
  { name: 'Summer', short: 'SUM', skyTop: '#5fb2f0', skyBottom: '#e8f7c9', grass: '#6fbf4a', grassDark: '#54a336', accent: '#ffd23e' },
  { name: 'Autumn', short: 'AUT', skyTop: '#e8a35c', skyBottom: '#f7e3b0', grass: '#a8a04b', grassDark: '#8d8440', accent: '#e2703a' },
  { name: 'Winter', short: 'WIN', skyTop: '#a9bcd6', skyBottom: '#eef3f8', grass: '#c9d6c2', grassDark: '#a9bfa4', accent: '#7fb3e8' },
];

export const GOAL_COINS = 500;
export const GOAL_DAY = 56; // the Harvest Festival is judged at the end of Summer
export const CAN_CAPACITY = 10;
export const START_COINS = 40;

export const ENERGY_MAX = 100;
export const ENERGY_COSTS = { till: 2, plant: 1, water: 1, harvest: 1, clear: 1 };

// seasonBonus maps a season name to a growth multiplier: 1.5 thrives,
// 1 normal, 0.5 slow, 0 cannot grow at all that season.
export const CROPS = {
  radish: {
    name: 'Radish', seedPrice: 2, sellPrice: 6, growDays: 2,
    colour: '#e2455a', leaf: '#3f9e4d', seedName: 'Radish seed', blurb: 'Fast & cheap',
    seasonBonus: { Spring: 1.5, Summer: 1, Autumn: 1.5, Winter: 0.5 },
  },
  lettuce: {
    name: 'Lettuce', seedPrice: 3, sellPrice: 9, growDays: 3,
    colour: '#7ed957', leaf: '#4c9a3f', seedName: 'Lettuce seed', blurb: 'Cool-weather leaf',
    seasonBonus: { Spring: 1.5, Summer: 0.5, Autumn: 1.5, Winter: 0.5 },
  },
  carrot: {
    name: 'Carrot', seedPrice: 4, sellPrice: 12, growDays: 4,
    colour: '#ff8c2e', leaf: '#3e8e41', seedName: 'Carrot seed', blurb: 'Steady earner',
    seasonBonus: { Spring: 1.5, Summer: 1, Autumn: 1.5, Winter: 0.5 },
  },
  sunflower: {
    name: 'Sunflower', seedPrice: 5, sellPrice: 16, growDays: 5,
    colour: '#ffc93c', leaf: '#4c8a3a', seedName: 'Sunflower seed', blurb: 'Summer showpiece',
    seasonBonus: { Spring: 1, Summer: 1.5, Autumn: 0.5, Winter: 0 },
  },
  tomato: {
    name: 'Tomato', seedPrice: 6, sellPrice: 20, growDays: 6,
    colour: '#e5322d', leaf: '#3f7d33', seedName: 'Tomato seed', blurb: 'Summer favourite',
    seasonBonus: { Spring: 1, Summer: 1.5, Autumn: 0.5, Winter: 0 },
  },
  pumpkin: {
    name: 'Pumpkin', seedPrice: 10, sellPrice: 35, growDays: 9,
    colour: '#ff7a1a', leaf: '#2f7a2e', seedName: 'Pumpkin seed', blurb: 'Slow but rich',
    seasonBonus: { Spring: 0.5, Summer: 1.5, Autumn: 1.5, Winter: 0 },
  },
};

export const CROP_ORDER = ['radish', 'lettuce', 'carrot', 'sunflower', 'tomato', 'pumpkin'];

export const STAGE_NAMES = ['Sprout', 'Growing', 'Almost ready', 'Ready!'];

export const TOOLS = [
  { id: 'hoe', key: '1', label: 'Hoe', hint: 'Till soil' },
  { id: 'plant', key: '2', label: 'Plant', hint: 'Sow seed' },
  { id: 'water', key: '3', label: 'Water', hint: 'Water bed' },
  { id: 'harvest', key: '4', label: 'Harvest', hint: 'Pick crop' },
  { id: 'sleep', key: '5', label: 'Sleep', hint: 'End the day' },
];

export const RAIN_CHANCE = 0.22;
export const WEED_CHANCE = 0.12;
export const PEST_CHANCE = 0.08;

// The painted pond on the left of the scene: clicking it refills the can.
export const POND = { x: 55, y: 345, w: 280, h: 150 };

export const PLAYER_START = { x: 560, y: 662 };
export const PATH_Y = 570;
export const PATH_H = 10;

// Where the gardener may walk: the dirt path along the bottom of the scene.
export const WALK = { xMin: 120, xMax: 1150, yMin: 615, yMax: 700 };
