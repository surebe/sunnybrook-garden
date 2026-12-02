// Sunnybrook Garden — keyboard and mouse input, with one-shot actions.

import { BED_QUADS, CROP_ORDER, TOOLS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';

export const ACTION_SLEEP = 1;
export const ACTION_SELL = 2;
export const ACTION_REFILL = 4;
export const ACTION_CYCLE_SEED = 8;
export const ACTION_PAUSE = 16;
export const ACTION_TOGGLE_SOUND = 32;
export const ACTION_DELIVER = 64;
export const ACTION_MENU = 128;

const KEY_ACTIONS = {
  Enter: ACTION_SLEEP,
  KeyX: ACTION_SELL,
  KeyR: ACTION_REFILL,
  KeyQ: ACTION_CYCLE_SEED,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_TOGGLE_SOUND,
  KeyC: ACTION_DELIVER,
  KeyI: ACTION_MENU,
};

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

/** Which bed (front-first) holds the point, as {index}, or null. */
export function bedAtPoint(x, y) {
  for (let index = 0; index < BED_QUADS.length; index += 1) {
    if (pointInPolygon(x, y, BED_QUADS[index])) return { index };
  }
  return null;
}

export function createInput(canvas) {
  const keys = new Set();
  const clicks = [];
  let actions = 0;
  const mouse = { x: 0, y: 0 };

  function toGame(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? VIEW_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? VIEW_HEIGHT / rect.height : 1;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown'
      || event.code === 'ArrowLeft' || event.code === 'ArrowRight'
      || event.code === 'Space') {
      event.preventDefault();
    }
    keys.add(event.code);
    if (!event.repeat && KEY_ACTIONS[event.code]) actions |= KEY_ACTIONS[event.code];
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('mousedown', (event) => {
    clicks.push(toGame(event));
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = toGame(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });

  return {
    /** Held movement keys as a direction: WASD or the arrow keys. */
    direction() {
      let dx = 0;
      let dy = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
      return { dx, dy };
    },
    /** If a tool key 1–5 is held, consume it and return that tool's id. */
    readToolKey() {
      for (let i = 0; i < TOOLS.length; i += 1) {
        const code = `Digit${i + 1}`;
        if (keys.has(code)) {
          keys.delete(code);
          return TOOLS[i].id;
        }
      }
      return null;
    },
    /** Return the pending one-shot action bitmask and clear it. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Return a copy of the queued clicks and clear the queue. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    mousePosition() {
      return { x: mouse.x, y: mouse.y };
    },
    /** Advance the selected seed to the next crop in the shop order. */
    cycleSeed(state) {
      const index = CROP_ORDER.indexOf(state.selectedCrop);
      state.selectedCrop = CROP_ORDER[(index + 1) % CROP_ORDER.length];
      return state.selectedCrop;
    },
  };
}
