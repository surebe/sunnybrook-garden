// Sunnybrook Garden — main.js
// Boot and the one loop: input every frame, the gardener walks the path,
// clicks work the beds, Enter sleeps and the day rolls over cleanly.
// ?shot=cover|spring|harvest|rain (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__sunnybrook exposes the
// live world for playtesting.

import { CROPS, PLAYER_START, WALK } from './config.js';
import {
  buySeed, contractReady, deliverContract, ensureContracts, goalReached,
  sellHarvest, setMessage,
} from './state.js';
import {
  advanceDay, applyTool, bedAt, createWorld, refillCan,
} from './world.js';
import {
  ACTION_CYCLE_SEED, ACTION_DELIVER, ACTION_MENU, ACTION_PAUSE, ACTION_REFILL, ACTION_SELL,
  ACTION_SLEEP, ACTION_TOGGLE_SOUND, createInput,
} from './input.js';
import {
  createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SLEEP,
  SCREEN_TITLE, SCREEN_WIN, clickTarget,
} from './render.js';
import { createAudio } from './audio.js';
import { isShotName, stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio(() => world.state.muted);

const PLAYER_SPEED = 260;

function announce(message) {
  status.textContent = message;
}

/** Play the sound for a tool result, or the error blip when it failed. */
function playResult(result) {
  if (!result || !result.sound) return;
  if (result.sound === 'till') audio.till();
  else if (result.sound === 'plant') audio.plant();
  else if (result.sound === 'water') audio.water();
  else if (result.sound === 'harvest') audio.harvest();
  else if (result.sound === 'weed') audio.weed();
}

function runShot(name) {
  const scene = stageShot(isShotName(name) ? name : 'cover', world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  // Wait for the painted sprites before the shutter, but never hang a
  // screenshot on a missing image: three seconds at most.
  const ready = window.__sbSpritesReady || Promise.resolve();
  const timeout = new Promise((resolve) => { setTimeout(resolve, 3000); });
  Promise.race([ready, timeout]).then(() => requestAnimationFrame(paint));
}

function runGame() {
  const input = createInput(canvas);
  const { state } = world;
  let screen = SCREEN_TITLE;
  let festivalCelebrated = false;

  world.player.x = PLAYER_START.x;
  world.player.y = PLAYER_START.y;

  /** End the day: grow overnight, show the morning summary. */
  function sleep() {
    if (screen !== SCREEN_PLAY) return;
    advanceDay(world);
    audio.morning();
    screen = SCREEN_SLEEP;
    announce(`Day ${state.day}. ${state.sleepSummary[0]}`);
  }

  /** Wake from the sleep summary into the new day. */
  function wake() {
    state.sleepSummary = null;
    if (goalReached(state) && !festivalCelebrated) {
      festivalCelebrated = true;
      state.festivalWon = true;
      audio.fanfare();
      screen = SCREEN_WIN;
      announce('Harvest Festival — you did it!');
      return;
    }
    screen = SCREEN_PLAY;
    announce(`Day ${state.day}.`);
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Till a bed with the Hoe, then plant a seed.');
  }

  /** Sell the whole basket at the market. */
  function sell() {
    const value = sellHarvest(state);
    if (value > 0) {
      audio.coin();
      setMessage(state, `Sold the basket for ${value} coins! Festival total: ${state.earnedTotal}.`);
      if (goalReached(state) && !festivalCelebrated) {
        festivalCelebrated = true;
        state.festivalWon = true;
        audio.fanfare();
        screen = SCREEN_WIN;
      }
    } else {
      audio.error();
      setMessage(state, 'Basket is empty — harvest a ready crop first (4).');
    }
  }

  /** Deliver one contract by index (click or the C key for the first ready one). */
  function deliver(index) {
    const contract = state.contracts[index];
    if (!contract) return;
    const reward = deliverContract(state, index);
    if (reward > 0) {
      audio.coin();
      setMessage(state, `Contract delivered! +${reward} coins. Festival total: ${state.earnedTotal}.`);
      ensureContracts(state, world.random);
      if (goalReached(state) && !festivalCelebrated) {
        festivalCelebrated = true;
        state.festivalWon = true;
        audio.fanfare();
        screen = SCREEN_WIN;
      }
    } else {
      audio.error();
      const need = contract.qty - state.harvest[contract.crop];
      setMessage(state, `Contract needs ${need} more ${CROPS[contract.crop].name} in the basket.`);
    }
  }

  /** Act on one click: bed, pond, shop row, toolbar or button. */
  function handleClick(point) {
    audio.unlock();
    if (screen === SCREEN_TITLE) {
      startGame();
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
      if (result.message) setMessage(state, result.message);
      if (result.ok) {
        playResult(result);
        if (state.tool === 'water') world.player.watering = 0.5;
      } else if (result.message) audio.error();
      announce(result.message);
    } else if (target.type === 'menu') {
      state.panelOpen = !state.panelOpen;
      audio.click();
      setMessage(state, state.panelOpen ? 'Shop, contracts and basket open (I or MENU to close).' : 'Menu closed — the garden is the whole screen (I or MENU to open).');
    } else if (target.type === 'pond') {
      const message = refillCan(state);
      setMessage(state, message);
      audio.water();
      announce(message);
    } else if (target.type === 'sell') {
      sell();
    } else if (target.type === 'contract') {
      deliver(target.index);
    } else if (target.type === 'sleep') {
      sleep();
    } else if (target.type === 'tool') {
      state.tool = target.tool;
      audio.click();
      if (target.tool === 'sleep') sleep();
      else setMessage(state, `${TOOLS.find((t) => t.id === target.tool).label} selected — click a bed.`);
    } else if (target.type === 'shop') {
      state.selectedCrop = target.crop;
      state.tool = 'plant';
      const bought = buySeed(state, target.crop);
      if (bought) {
        audio.coin();
        setMessage(state, `Bought 1 ${target.crop} seed. Plant it with the Plant tool (2).`);
      } else {
        audio.error();
        setMessage(state, 'Not enough coins for that seed — sell some harvest first.');
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_TOGGLE_SOUND) {
      state.muted = !state.muted;
      setMessage(state, state.muted ? 'Sound off (M to turn back on).' : 'Sound on.');
    }
    if (actions & ACTION_CYCLE_SEED) {
      input.cycleSeed(state);
      state.tool = 'plant';
      audio.click();
      setMessage(state, `Selected ${state.selectedCrop} seed.`);
    }
    if (actions & ACTION_MENU) {
      state.panelOpen = !state.panelOpen;
      audio.click();
    }
    if (actions & ACTION_SELL) sell();
    if (actions & ACTION_DELIVER) {
      const index = state.contracts.findIndex((c) => contractReady(state, c));
      if (index >= 0) deliver(index);
      else if (state.contracts.length > 0) deliver(0);
    }
    if (actions & ACTION_REFILL) {
      const message = refillCan(state);
      setMessage(state, message);
      audio.water();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_SLEEP) {
      audio.unlock();
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_SLEEP) wake();
      else if (screen === SCREEN_WIN) screen = SCREEN_TITLE;
      else if (screen === SCREEN_PLAY) sleep();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
  }

  function handleToolKeys() {
    const tool = input.readToolKey();
    if (!tool) return;
    if (tool === 'sleep') {
      sleep();
      return;
    }
    state.tool = tool;
    audio.click();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
    frame.last = now;

    handleActions();
    handleToolKeys();

    // Walk the gardener along the path (clamped to the garden).
    if (screen === SCREEN_PLAY) {
      const dir = input.direction();
      const moving = dir.dx !== 0 || dir.dy !== 0;
      if (moving) {
        world.player.x = Math.max(WALK.xMin, Math.min(WALK.xMax, world.player.x + dir.dx * PLAYER_SPEED * dt));
        world.player.y = Math.max(WALK.yMin, Math.min(WALK.yMax, world.player.y + dir.dy * PLAYER_SPEED * dt));
        if (dir.dx !== 0) world.player.facing = dir.dx;
        world.player.walking += dt;
      } else {
        world.player.walking = 0;
      }
      if (world.player.watering > 0) world.player.watering = Math.max(0, world.player.watering - dt);
      state.messageAge += dt;
    }

    for (const point of input.takeClicks()) handleClick(point);
    renderer.draw(world, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunnybrook Garden. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

// Playtesting hook: the live world, so a script can drive the real rules.
window.__sunnybrook = {
  world,
  state: world.state,
  applyTool: (bed) => applyTool(world, bed),
  bedAt: (index) => bedAt(world.state, index),
  advanceDay: () => advanceDay(world),
  sellHarvest: () => sellHarvest(world.state),
  buySeed: (crop) => buySeed(world.state, crop),
  refillCan: () => refillCan(world.state),
};

if (shot) runShot(shot);
else runGame();
