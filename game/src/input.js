// Sunnybrook Garden — input.js
// Keyboard and mouse: WASD / arrows walk the gardener, 1-5 pick a tool,
// Q cycles the seed, Enter sleeps, X sells the basket, R refills the can.
// Clicking a bed (or the pond, shop and buttons) acts on it; the mouse
// position is translated back into canvas coordinates for the renderer.

import { BED_QUADS, CROP_ORDER, TOOLS } from './config.js';

export const ACTION_SLEEP = 1;
export const ACTION_SELL = 2;
export const ACTION_REFILL = 4;
export const ACTION_CYCLE_SEED = 8;
export const ACTION_PAUSE = 16;
export const ACTION_TOGGLE_SOUND = 32;
export const ACTION_DELIVER = 64;
export const ACTION_MENU = 128;

/** Which painted bed a canvas point falls on, or null. The quads are
 * listed front-to-back, so the front bed wins where they overlap. */
export function bedAtPoint(x, y) {
  for (let i = 0; i < BED_QUADS.length; i += 1) {
    const q = BED_QUADS[i];
    let inside = false;
    for (let a = 0, b = q.length - 1; a < q.length; b = a, a += 1) {
      const [ax, ay] = q[a];
      const [bx, by] = q[b];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) return { index: i };
  }
  return null;
}

/** Create the input state bound to a canvas. */
export function createInput(canvas) {
  const keys = new Set();
  const clicks = [];
  let actions = 0;
  let mouse = { x: 0, y: 0, inside: false };

  /** The canvas is letterboxed; map a client point to game pixels. */
  function toGame(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width / 1280;
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  }

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === 'enter') actions |= ACTION_SLEEP;
    else if (key === 'x') actions |= ACTION_SELL;
    else if (key === 'r') actions |= ACTION_REFILL;
    else if (key === 'q') actions |= ACTION_CYCLE_SEED;
    else if (key === 'p' || key === 'escape') actions |= ACTION_PAUSE;
    else if (key === 'm') actions |= ACTION_TOGGLE_SOUND;
    else if (key === 'c') actions |= ACTION_DELIVER;
    else if (key === 'i') actions |= ACTION_MENU;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onMouseMove(event) {
    mouse = { ...toGame(event.clientX, event.clientY), inside: true };
  }

  function onMouseDown(event) {
    clicks.push(toGame(event.clientX, event.clientY));
  }

  function onBlur() {
    keys.clear();
  }

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    /** Held movement direction, -1/0/1 on each axis. */
    direction() {
      let dx = 0;
      let dy = 0;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (keys.has('w') || keys.has('arrowup')) dy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dy += 1;
      return { dx, dy };
    },
    /** A tool key (1-5) pressed since the last read, or null. */
    readToolKey() {
      for (let i = 0; i < TOOLS.length; i += 1) {
        if (keys.has(String(i + 1))) {
          keys.delete(String(i + 1));
          return TOOLS[i].id;
        }
      }
      return null;
    },
    /** One-shot actions pressed since the last read. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Mouse clicks since the last read, as game coordinates. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    /** Current mouse position in game coordinates. */
    mousePosition() {
      return mouse;
    },
    /** Cycle the selected seed to the next crop. */
    cycleSeed(state) {
      const index = CROP_ORDER.indexOf(state.selectedCrop);
      state.selectedCrop = CROP_ORDER[(index + 1) % CROP_ORDER.length];
    },
  };
}
