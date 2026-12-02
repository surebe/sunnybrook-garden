// Sunnybrook Garden — simulation rules: beds, tools, weather, the day roll.

import {
  BED_QUADS, CAN_CAPACITY, CROPS, ENERGY_COSTS, GOAL_COINS, GOAL_DAY,
  GREENHOUSE_BEDS, PEST_CHANCE, PLAYER_START, RAIN_CHANCE, SEASONS,
  STAGE_NAMES, WALK, WEED_CHANCE,
} from './config.js';
import {
  createGameState, ensureContracts, initBeds, seasonForDay,
} from './state.js';

/** mulberry32: a tiny deterministic PRNG, seeded per game. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(seed) {
  const state = createGameState();
  initBeds(state);
  const random = createRandom(seed);
  const world = {
    state,
    random,
    player: {
      x: PLAYER_START.x,
      y: PLAYER_START.y,
      facing: 1,
      walking: 0,
      watering: 0,
    },
    raindrops: [],
  };
  ensureContracts(state, random);
  return world;
}

export function bedAt(state, index) {
  if (!state || !Array.isArray(state.beds)) return null;
  if (index < 0 || index >= state.beds.length) return null;
  return state.beds[index];
}

/** Ray-casting point-in-polygon — the same test the click handler uses. */
function pointInPolygon(x, y, quad) {
  let inside = false;
  for (let i = 0, j = quad.length - 1; i < quad.length; j = i, i += 1) {
    const xi = quad[i][0];
    const yi = quad[i][1];
    const xj = quad[j][0];
    const yj = quad[j][1];
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** True when the point lands on any bed — soil and vegetables alike. */
export function pointInBed(x, y) {
  for (const quad of BED_QUADS) {
    if (pointInPolygon(x, y, quad)) return true;
  }
  return false;
}

/**
 * Safety net: if the gardener's point somehow ended up inside a bed
 * (a staged position, a state set from outside), push him out along
 * the smallest penetration, to just past the nearest edge of that bed.
 */
function pushOutOfBeds(player) {
  for (const quad of BED_QUADS) {
    if (!pointInPolygon(player.x, player.y, quad)) continue;
    let best = null;
    for (let i = 0, j = quad.length - 1; i < quad.length; j = i, i += 1) {
      const ax = quad[j][0];
      const ay = quad[j][1];
      const abx = quad[i][0] - ax;
      const aby = quad[i][1] - ay;
      const len2 = abx * abx + aby * aby || 1;
      let t = ((player.x - ax) * abx + (player.y - ay) * aby) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = cx - player.x;
      const dy = cy - player.y;
      const d2 = dx * dx + dy * dy;
      if (!best || d2 < best.d2) best = { cx, cy, dx, dy, d2 };
    }
    if (!best) continue;
    const d = Math.sqrt(best.d2);
    if (d > 0.0001) {
      player.x = best.cx + (best.dx / d) * 0.5;
      player.y = best.cy + (best.dy / d) * 0.5;
    } else {
      player.y = best.cy + 0.5;
    }
  }
}

/**
 * Move the gardener by (dx, dy) for one frame, keeping him off the
 * beds. Each axis is applied on its own and cancelled when its landing
 * point would put him on a bed, so he slides along bed edges instead
 * of trampling the vegetables. The WALK clamp still applies, and the
 * push-out runs last so a point set inside a bed self-corrects on the
 * next frame — walking or watering, he never stands on a crop.
 */
export function movePlayer(world, dx, dy) {
  const player = world.player;
  if (dx !== 0) {
    const nx = Math.max(WALK.xMin, Math.min(WALK.xMax, player.x + dx));
    if (!pointInBed(nx, player.y)) player.x = nx;
  }
  if (dy !== 0) {
    const ny = Math.max(WALK.yMin, Math.min(WALK.yMax, player.y + dy));
    if (!pointInBed(player.x, ny)) player.y = ny;
  }
  pushOutOfBeds(player);
}

/** -1 for an empty bed, else 0..3 by how far the crop has grown. */
export function growthStage(bed) {
  if (!bed || !bed.crop) return -1;
  const crop = CROPS[bed.crop];
  const fraction = Math.min(1, bed.growth / crop.growDays);
  if (fraction >= 1) return 3;
  if (fraction >= 0.66) return 2;
  if (fraction >= 0.33) return 1;
  return 0;
}

export function isReady(bed) {
  return !!bed && !!bed.crop && growthStage(bed) === 3;
}

/** The growth multiplier a crop gets in the state's current season. */
export function seasonMultiplier(state, cropId) {
  const crop = CROPS[cropId];
  if (!crop) return 0;
  return crop.seasonBonus[seasonForDay(state.day).name];
}

/**
 * The multiplier a crop actually grows with in a given bed. Greenhouse
 * beds ignore the season entirely — always 1, never 0 — so anything
 * planted in them grows all year and never withers in the cold.
 */
export function bedMultiplier(state, bed, cropId) {
  if (bed && GREENHOUSE_BEDS.includes(bed.index)) return 1;
  return seasonMultiplier(state, cropId);
}

export function tillBed(state, bed) {
  if (bed.tilled) return 'That bed is already tilled.';
  bed.tilled = true;
  return 'Tilled the soil. Now plant a seed (2).';
}

export function plantBed(state, bed) {
  const cropId = state.selectedCrop;
  const crop = CROPS[cropId];
  if (!bed.tilled) return 'Till the bed first with the Hoe (1).';
  if (bed.crop) return 'Something is already growing in that bed.';
  if (bed.weed) return 'Pull the weed first — click the bed to clear it.';
  if ((state.seeds[cropId] || 0) <= 0) {
    return `No ${crop.name} seeds left — open the panel (I) and buy more.`;
  }
  const mult = bedMultiplier(state, bed, cropId);
  if (mult === 0) {
    return `${crop.name} cannot grow in ${seasonForDay(state.day).name}.`;
  }
  state.seeds[cropId] -= 1;
  bed.crop = cropId;
  bed.growth = 0;
  bed.pest = false;
  state.plantedTotal += 1;
  let tip = '';
  if (mult >= 1.5) tip = ' It loves this season!';
  else if (mult <= 0.5) tip = ' It grows slowly this season.';
  return `Planted ${crop.name}.${tip}`;
}

export function waterBed(state, bed) {
  if (!bed.tilled) return 'Nothing to water — till and plant the bed first.';
  if (state.water <= 0) return 'The can is empty — click the pond to refill it.';
  if (bed.wet && bed.crop) return 'That bed is already watered.';
  state.water -= 1;
  bed.wet = true;
  return 'Watered. The crop will grow overnight.';
}

export function harvestBed(state, bed) {
  if (!bed.crop) return 'Nothing to harvest — plant something first.';
  const crop = CROPS[bed.crop];
  if (!isReady(bed)) {
    return `${crop.name} is not ready yet — it is only ${STAGE_NAMES[growthStage(bed)]}.`;
  }
  state.harvest[bed.crop] = (state.harvest[bed.crop] || 0) + 1;
  state.harvestedTotal += 1;
  bed.crop = null;
  bed.growth = 0;
  bed.wet = false;
  bed.pest = false;
  return `Harvested ${crop.name}! Sell the basket at market (X).`;
}

/** Clear a weed or an aphid infestation. Null when there is nothing to clear. */
export function clearBed(state, bed) {
  if (bed.weed) {
    bed.weed = false;
    return 'Weed pulled. The bed is clear again.';
  }
  if (bed.pest) {
    bed.pest = false;
    return 'Aphids shooed away! The crop can breathe again.';
  }
  return null;
}

const TOOL_COST_KEY = { hoe: 'till', plant: 'plant', water: 'water', harvest: 'harvest' };
const TOOL_SOUND = { hoe: 'till', plant: 'plant', water: 'water', harvest: 'harvest' };

/**
 * Use the selected tool on a bed. Weeds and aphids are cleared first by
 * any tool. Energy is charged only when the action actually changed
 * something, so a failed swing never tires the gardener.
 */
export function applyTool(world, bed) {
  const state = world.state;
  if (!bed) return { ok: false, message: 'No bed there.' };

  if (bed.weed || bed.pest) {
    const cost = ENERGY_COSTS.clear;
    if (state.energy < cost) {
      return { ok: false, message: 'Too tired! Sleep (Enter) to rest and restore energy.' };
    }
    const cleared = clearBed(state, bed);
    if (cleared) {
      state.energy -= cost;
      return { ok: true, message: cleared, sound: 'weed' };
    }
  }

  const tool = state.tool;
  if (tool === 'sleep') {
    return { ok: false, message: 'Use Enter or the SLEEP button to end the day.' };
  }
  const costKey = TOOL_COST_KEY[tool];
  if (!costKey) return { ok: false, message: 'Pick a tool first (keys 1–4).' };
  const cost = ENERGY_COSTS[costKey];
  if (state.energy < cost) {
    return { ok: false, message: 'Too tired! Sleep (Enter) to rest and restore energy.' };
  }

  const wasTilled = bed.tilled;
  const plantedBefore = state.plantedTotal;
  const waterBefore = state.water;
  const harvestedBefore = state.harvestedTotal;
  let message;
  if (tool === 'hoe') message = tillBed(state, bed);
  else if (tool === 'plant') message = plantBed(state, bed);
  else if (tool === 'water') message = waterBed(state, bed);
  else message = harvestBed(state, bed);

  let changed = false;
  if (tool === 'hoe') changed = bed.tilled && !wasTilled;
  else if (tool === 'plant') changed = state.plantedTotal > plantedBefore;
  else if (tool === 'water') changed = state.water < waterBefore;
  else if (tool === 'harvest') changed = state.harvestedTotal > harvestedBefore;

  if (changed) state.energy -= cost;
  const result = { ok: changed, message };
  if (changed && TOOL_SOUND[tool]) result.sound = TOOL_SOUND[tool];
  return result;
}

export function refillCan(state) {
  if (state.water >= CAN_CAPACITY) return 'The can is already full.';
  state.water = CAN_CAPACITY;
  return 'Can refilled at the pond. 10 pours ready.';
}

/**
 * Roll the garden overnight: weather, growth, weeds, aphids, withering,
 * the calendar, contract expiries. Returns the morning summary lines
 * (also stored on state.sleepSummary).
 */
export function advanceDay(world) {
  const state = world.state;
  const random = world.random;
  const seasonBefore = seasonForDay(state.day);
  const lines = [];

  const rainy = random() < RAIN_CHANCE;
  state.weather = rainy ? 'rainy' : 'sunny';
  if (rainy) {
    // The greenhouse roof keeps its beds dry: rain waters only open beds.
    for (const bed of state.beds) {
      if (bed.tilled && !GREENHOUSE_BEDS.includes(bed.index)) bed.wet = true;
    }
    lines.push('Rain fell overnight — every bed is watered!');
  }

  let grew = 0;
  let ready = 0;
  let withered = 0;
  for (const bed of state.beds) {
    if (!bed.crop) {
      if (bed.tilled && !bed.weed && random() < WEED_CHANCE) {
        bed.weed = true;
        lines.push('A weed sprouted in an empty bed.');
      }
      bed.wet = false;
      continue;
    }
    const mult = bedMultiplier(state, bed, bed.crop);
    if (mult === 0) {
      bed.crop = null;
      bed.growth = 0;
      bed.pest = false;
      bed.wet = false;
      withered += 1;
      continue;
    }
    const before = bed.growth;
    bed.growth += (bed.wet ? 1 : 0.25) * mult;
    bed.wet = false;
    if (bed.growth > before) grew += 1;
    if (isReady(bed)) ready += 1;
    else if (!bed.pest && state.day >= 3 && random() < PEST_CHANCE) {
      bed.pest = true;
      lines.push(`Aphids on the ${CROPS[bed.crop].name}! Click the bed to shoo them.`);
    }
  }

  state.day += 1;
  state.water = CAN_CAPACITY;
  state.energy = 100;

  let expired = 0;
  state.contracts = state.contracts.filter((contract) => {
    if (contract.deadline < state.day) {
      expired += 1;
      return false;
    }
    return true;
  });
  if (expired > 0) lines.push('A delivery contract expired unfilled.');
  ensureContracts(state, random);

  if (withered > 0) lines.unshift(`${withered} crop${withered === 1 ? '' : 's'} withered in the cold.`);
  if (ready > 0) lines.unshift(`${ready} crop${ready === 1 ? ' is' : 's are'} ready to harvest!`);
  if (grew > 0) lines.unshift(`${grew} crop${grew === 1 ? '' : 's'} grew overnight.`);
  const seasonAfter = seasonForDay(state.day);
  if (seasonAfter.name !== seasonBefore.name) {
    lines.unshift(`A new season begins: ${seasonAfter.name}!`);
  }
  if (lines.length === 0) lines.push('A quiet night. The garden waits for morning.');
  if (state.day === GOAL_DAY + 1 && state.earnedTotal < GOAL_COINS) {
    lines.push('Summer is over — the Harvest Festival has passed.');
  }

  state.sleepSummary = lines;
  state.messageAge = 0;
  return lines;
}

/** How many beds hold a crop at each growth stage: [sprout, growing, almost, ready]. */
export function stageCounts(state) {
  const counts = [0, 0, 0, 0];
  for (const bed of state.beds) {
    const stage = growthStage(bed);
    if (stage >= 0) counts[stage] += 1;
  }
  return counts;
}

export function seasonNames() {
  return SEASONS.map((season) => season.name);
}
