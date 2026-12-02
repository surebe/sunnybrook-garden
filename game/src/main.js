// Sunnybrook Garden — boot, the frame loop, click handling, and the
// playtest hook. Screens: title → play ⇄ sleep / paused / win.

import { CROPS, TOOLS, WALK } from './config.js';
import {
  buySeed, deliverContract, ensureContracts, goalReached, sellHarvest,
  setMessage,
} from './state.js';
import { advanceDay, applyTool, bedAt, createWorld, refillCan } from './world.js';
import {
  ACTION_CYCLE_SEED, ACTION_DELIVER, ACTION_MENU, ACTION_PAUSE,
  ACTION_REFILL, ACTION_SELL, ACTION_SLEEP, ACTION_TOGGLE_SOUND,
  createInput,
} from './input.js';
import {
  SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SLEEP, SCREEN_TITLE, SCREEN_WIN,
  clickTarget, createRenderer,
} from './render.js';
import { createAudio } from './audio.js';
import { isShotName, stageShot } from './shots.js';

const PLAYER_SPEED = 260;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null && Number.isFinite(parseInt(seedParam, 10))
  ? parseInt(seedParam, 10)
  : (Math.random() * 4294967296) >>> 0;

const world = createWorld(seed);
const state = world.state;
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio(() => state.muted);

let screen = SCREEN_TITLE;

function announce(message) {
  if (status) status.textContent = message;
}
announce('Sunnybrook Garden — a gardening game. Press Enter or click to start.');

// The playtest hook: always present, in shot mode and in the game alike.
window.__sunnybrook = {
  world,
  state,
  applyTool: (bed) => applyTool(world, bed),
  bedAt: (index) => bedAt(state, index),
  advanceDay: () => advanceDay(world),
  sellHarvest: () => sellHarvest(state),
  buySeed: (crop) => buySeed(state, crop),
  refillCan: () => refillCan(state),
};

function checkWin() {
  if (goalReached(state) && !state.festivalShown) {
    state.festivalWon = true;
    state.festivalShown = true;
    audio.fanfare();
    screen = SCREEN_WIN;
    announce(`Harvest Festival! You earned ${state.earnedTotal} coins.`);
    return true;
  }
  return false;
}

function sleep() {
  if (screen !== SCREEN_PLAY) return;
  advanceDay(world);
  audio.morning();
  screen = SCREEN_SLEEP;
  const first = state.sleepSummary && state.sleepSummary[0] ? state.sleepSummary[0] : '';
  announce(`Day ${state.day}. ${first}`);
}

function wake() {
  state.sleepSummary = null;
  if (!checkWin()) screen = SCREEN_PLAY;
}

function sell() {
  const value = sellHarvest(state);
  if (value > 0) {
    audio.coin();
    setMessage(state, `Sold the basket for ${value} coins! Festival total: ${state.earnedTotal}.`);
    checkWin();
  } else {
    audio.error();
    setMessage(state, 'Basket is empty — harvest a ready crop first (4).');
  }
}

function deliver(index) {
  const contract = state.contracts[index];
  if (!contract) {
    audio.error();
    setMessage(state, 'No contract on that row.');
    return;
  }
  const reward = deliverContract(state, index);
  if (reward > 0) {
    audio.coin();
    setMessage(state, `Contract delivered! +${reward} coins. Festival total: ${state.earnedTotal}.`);
    ensureContracts(state, world.random);
    checkWin();
  } else {
    audio.error();
    const need = contract.qty - (state.harvest[contract.crop] || 0);
    setMessage(state, `Contract needs ${need} more ${CROPS[contract.crop].name} in the basket.`);
  }
}

function playResult(result) {
  if (result.ok) {
    if (result.sound && typeof audio[result.sound] === 'function') audio[result.sound]();
  } else {
    audio.error();
  }
}

function handleClick(point) {
  audio.unlock();
  if (screen === SCREEN_TITLE) {
    screen = SCREEN_PLAY;
    audio.click();
    return;
  }
  if (screen === SCREEN_SLEEP) {
    wake();
    return;
  }
  if (screen === SCREEN_WIN) {
    screen = SCREEN_TITLE;
    return;
  }
  if (screen !== SCREEN_PLAY) return;

  const target = clickTarget(point.x, point.y, state);
  if (target.type === 'bed') {
    const bed = bedAt(state, target.index);
    const result = applyTool(world, bed);
    setMessage(state, result.message);
    playResult(result);
    if (result.ok && state.tool === 'water') world.player.watering = 0.5;
  } else if (target.type === 'menu') {
    state.panelOpen = !state.panelOpen;
    audio.click();
    setMessage(state, state.panelOpen ? 'Shop and contracts open. Click a row, or press I to close.' : 'Panel closed.');
  } else if (target.type === 'pond') {
    const before = state.water;
    setMessage(state, refillCan(state));
    if (state.water > before) audio.water();
    else audio.click();
  } else if (target.type === 'sell') {
    sell();
  } else if (target.type === 'contract') {
    deliver(target.index);
  } else if (target.type === 'sleep') {
    sleep();
  } else if (target.type === 'tool') {
    if (target.tool === 'sleep') {
      sleep();
      return;
    }
    state.tool = target.tool;
    const tool = TOOLS.find((t) => t.id === target.tool);
    audio.click();
    setMessage(state, `${tool ? tool.label : target.tool} selected — click a bed.`);
  } else if (target.type === 'shop') {
    state.selectedCrop = target.crop;
    state.tool = 'plant';
    if (buySeed(state, target.crop)) {
      audio.coin();
      setMessage(state, `Bought 1 ${CROPS[target.crop].name} seed. Plant it with the Plant tool (2).`);
    } else {
      audio.error();
      setMessage(state, 'Not enough coins for that seed — sell some harvest first.');
    }
  }
}

function handleActions(actions) {
  if (actions & ACTION_TOGGLE_SOUND) {
    state.muted = !state.muted;
    if (screen === SCREEN_PLAY) {
      setMessage(state, state.muted ? 'Sound off. Press M for sound.' : 'Sound on.');
    }
  }
  if (actions & ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  }
  if (screen === SCREEN_PAUSED) return;

  if (actions & ACTION_SLEEP) {
    if (screen === SCREEN_TITLE) screen = SCREEN_PLAY;
    else if (screen === SCREEN_SLEEP) wake();
    else if (screen === SCREEN_WIN) screen = SCREEN_TITLE;
    else if (screen === SCREEN_PLAY) sleep();
    return; // Enter is spent; the rest of the keys wait for the new screen
  }
  if (screen !== SCREEN_PLAY) return;

  if (actions & ACTION_CYCLE_SEED) {
    input.cycleSeed(state);
    state.tool = 'plant';
    audio.click();
    setMessage(state, `Selected ${CROPS[state.selectedCrop].name} seed.`);
  }
  if (actions & ACTION_MENU) {
    state.panelOpen = !state.panelOpen;
    audio.click();
  }
  if (actions & ACTION_SELL) sell();
  if (actions & ACTION_DELIVER) {
    const readyIndex = state.contracts.findIndex(
      (contract) => (state.harvest[contract.crop] || 0) >= contract.qty,
    );
    if (readyIndex >= 0) deliver(readyIndex);
    else if (state.contracts.length > 0) deliver(0);
    else setMessage(state, 'No contracts on the board right now.');
  }
  if (actions & ACTION_REFILL) {
    const before = state.water;
    setMessage(state, refillCan(state));
    if (state.water > before) audio.water();
  }
}

function step(dt) {
  handleActions(input.takeActions());
  for (const click of input.takeClicks()) handleClick(click);
  if (screen !== SCREEN_PLAY) return;

  const toolKey = input.readToolKey();
  if (toolKey) {
    if (toolKey === 'sleep') {
      sleep();
      return;
    }
    state.tool = toolKey;
    const tool = TOOLS.find((t) => t.id === toolKey);
    setMessage(state, `${tool ? tool.label : toolKey} selected — click a bed.`);
  }

  const dir = input.direction();
  const player = world.player;
  if (dir.dx !== 0 || dir.dy !== 0) {
    const length = Math.hypot(dir.dx, dir.dy) || 1;
    player.x += (dir.dx / length) * PLAYER_SPEED * dt;
    player.y += (dir.dy / length) * PLAYER_SPEED * dt;
    player.x = Math.max(WALK.xMin, Math.min(WALK.xMax, player.x));
    player.y = Math.max(WALK.yMin, Math.min(WALK.yMax, player.y));
    if (dir.dx !== 0) player.facing = dir.dx < 0 ? -1 : 1;
    player.walking += dt;
  } else {
    player.walking = 0;
  }
  player.watering = Math.max(0, player.watering - dt);
  state.messageAge += dt;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
});

const shotName = params.get('shot');
if (shotName !== null && isShotName(shotName)) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  renderer.draw(world, screen);
  const spritesDone = Promise.race([
    window.__sbSpritesReady,
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
  spritesDone.then(() => {
    requestAnimationFrame(() => {
      renderer.draw(world, screen);
      requestAnimationFrame(() => {
        renderer.draw(world, screen);
        window.__shotReady = true;
      });
    });
  });
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    renderer.draw(world, screen);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
