// Sunnybrook Garden — render.js
// The garden itself is ONE painting: the full scene (beds, pond,
// greenhouse, scarecrow, fence and trees) is a single painted image, and
// the game lives on top of it — each bed is a state overlay on one of the
// painting's own beds, the gardener walks its path, and the shop panel
// opens over it only when the player asks (I / MENU). Everything else —
// the season calendar, the overlays, the rain — is drawn in code.

import {
  BED_QUADS,
  CROPS, CROP_ORDER, DAYS_PER_SEASON, GOAL_COINS, GOAL_DAY, POND,
  SEASONS, STAGE_NAMES, TOOLS, VIEW_WIDTH, VIEW_HEIGHT, ENERGY_MAX,
} from './config.js';
import {
  basketValue, contractReady, dayOfSeason, goalProgress, seasonForDay,
} from './state.js';
import { bedAt, growthStage, isReady, seasonMultiplier, stageCounts } from './world.js';
import { bedAtPoint } from './input.js';

// The painted scene itself, plus the few sprites that move or change:
// the gardener, the young growth stages and a full bed of crops.
const SPRITE_FILES = {
  scene: './sprites/scene.webp',
  farmer: './sprites/farmer.webp',
  bedcrops: './sprites/bedcrops.webp',
  sprout: './sprites/sprout.webp',
  growing: './sprites/growing.webp',
};
const SPRITES = {};
let spritePending = 0;
let spriteResolve = null;
const spritesReadyPromise = new Promise((resolve) => { spriteResolve = resolve; });
for (const [name, src] of Object.entries(SPRITE_FILES)) {
  const img = new Image();
  spritePending += 1;
  img.onload = img.onerror = () => {
    spritePending -= 1;
    if (spritePending === 0 && spriteResolve) spriteResolve();
  };
  img.src = src;
  SPRITES[name] = img;
}
if (typeof window !== 'undefined') window.__sbSpritesReady = spritesReadyPromise;

/** True once a sprite image has actually arrived and can be drawn. */
function spriteOk(name) {
  const img = SPRITES[name];
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_SLEEP = 'sleep';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

// Fixed layout rectangles, shared with main.js for click handling.
export const PANEL_X = 920;
export const PANEL_W = 336;
export const TOOLBAR_Y = 612;
export const TOOLBAR_H = 56;
export const SELL_BUTTON = { x: 1024, y: 540, w: 216, h: 36 };
export const SLEEP_BUTTON = { x: 1160, y: 12, w: 104, h: 40 };
export const MENU_BUTTON = { x: 1156, y: 74, w: 100, h: 30 };

function toolRect(index) {
  return { x: 24 + index * 118, y: TOOLBAR_Y, w: 108, h: TOOLBAR_H };
}

function shopRowRect(index) {
  return { x: PANEL_X + 8, y: 184 + index * 31, w: PANEL_W - 16, h: 27 };
}

function contractRowRect(index) {
  return { x: PANEL_X + 8, y: 390 + index * 27, w: PANEL_W - 16, h: 24 };
}

/** What a click at game coordinates hits: bed, pond, shop row, button... */
export function clickTarget(x, y, state) {
  if (x >= MENU_BUTTON.x && x <= MENU_BUTTON.x + MENU_BUTTON.w && y >= MENU_BUTTON.y && y <= MENU_BUTTON.y + MENU_BUTTON.h) return { type: 'menu' };
  if (x >= SLEEP_BUTTON.x && x <= SLEEP_BUTTON.x + SLEEP_BUTTON.w && y >= SLEEP_BUTTON.y && y <= SLEEP_BUTTON.y + SLEEP_BUTTON.h) return { type: 'sleep' };
  if (x >= POND.x && x <= POND.x + POND.w && y >= POND.y && y <= POND.y + POND.h) return { type: 'pond' };
  for (let i = 0; i < TOOLS.length; i += 1) {
    const r = toolRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { type: 'tool', tool: TOOLS[i].id };
  }
  const bed = bedAtPoint(x, y);
  if (bed) return { type: 'bed', ...bed };
  if (state && state.panelOpen) {
    if (x >= SELL_BUTTON.x && x <= SELL_BUTTON.x + SELL_BUTTON.w && y >= SELL_BUTTON.y && y <= SELL_BUTTON.y + SELL_BUTTON.h) return { type: 'sell' };
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const r = shopRowRect(i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { type: 'shop', crop: CROP_ORDER[i] };
    }
    const contracts = Array.isArray(state.contracts) ? state.contracts : [];
    for (let j = 0; j < contracts.length; j += 1) {
      const r = contractRowRect(j);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { type: 'contract', index: j };
    }
  }
  return { type: 'none' };
}

/** Round-rect path helper. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let rainTick = 0;

  function text(str, x, y, size, colour, align = 'left', bold = true) {
    ctx.fillStyle = colour;
    ctx.font = `${bold ? '700' : '400'} ${size}px Verdana, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawSky(state) {
    const season = seasonForDay(state.day);
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
    grad.addColorStop(0, season.skyTop);
    grad.addColorStop(0.55, season.skyBottom);
    grad.addColorStop(1, season.grass);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    // The painting IS the garden: one full scene — beds, pond, greenhouse,
    // scarecrow, fence and trees — drawn edge to edge.
    if (spriteOk('scene')) {
      ctx.drawImage(SPRITES.scene, 0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      // A whisper of season tint + sunlight wash (cool when it rains), so
      // the calendar still reads on the same painting all year.
      const tint = {
        Spring: 'rgba(255,214,140,0.04)',
        Summer: 'rgba(255,186,92,0.05)',
        Autumn: 'rgba(255,132,52,0.10)',
        Winter: 'rgba(168,196,255,0.14)',
      }[season.name] ?? 'rgba(255,186,92,0.05)';
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const wash = ctx.createLinearGradient(0, 0, VIEW_WIDTH * 0.7, VIEW_HEIGHT);
      if (state.weather === 'rainy') {
        wash.addColorStop(0, 'rgba(120,150,190,0.12)');
        wash.addColorStop(0.6, 'rgba(120,150,190,0.02)');
      } else {
        wash.addColorStop(0, 'rgba(255,186,92,0.07)');
        wash.addColorStop(0.55, 'rgba(255,186,92,0.02)');
      }
      wash.addColorStop(1, 'rgba(24,44,10,0.06)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
    // Sun (or a pale winter sun) — only in the flat fallback scene; the
    // painting has its own sky.
    if (spriteOk('scene')) return;
    ctx.fillStyle = state.weather === 'rainy' ? '#cfd8dc' : '#ffd94d';
    ctx.beginPath();
    ctx.arc(945, 88, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = state.weather === 'rainy' ? '#b0bec5' : '#f5b800';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(945 + Math.cos(a) * 28, 88 + Math.sin(a) * 28);
      ctx.lineTo(945 + Math.cos(a) * 37, 88 + Math.sin(a) * 37);
      ctx.stroke();
    }
  }

  /** The top HUD: title, coins, season calendar, weather, water, goal. */
  function drawHud(state) {
    ctx.fillStyle = 'rgba(24, 64, 32, 0.78)';
    ctx.fillRect(0, 0, VIEW_WIDTH, 64);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(0, 64, VIEW_WIDTH, 4);
    text('SUNNYBROOK GARDEN', 16, 32, 24, '#fffbe8');
    // Coins.
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(336, 32, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('C', 336, 33, 15, '#7a5200', 'center');
    text(`${state.coins} coins`, 356, 32, 20, '#fffbe8');
    // Season calendar strip: four season tabs + 28 day dots of this season.
    const season = seasonForDay(state.day);
    const day = dayOfSeason(state.day);
    let cx = 470;
    for (let i = 0; i < SEASONS.length; i += 1) {
      const s = SEASONS[i];
      const current = s.name === season.name;
      ctx.fillStyle = current ? s.accent : 'rgba(255,255,255,0.18)';
      roundRect(ctx, cx, 14, 52, 36, 6);
      ctx.fill();
      text(s.short, cx + 26, 33, 14, current ? '#243018' : '#dfe8d8', 'center');
      cx += 58;
    }
    text(`${season.name}  Day ${day} / ${DAYS_PER_SEASON}`, 712, 20, 15, '#cfe8c0');
    for (let d = 1; d <= DAYS_PER_SEASON; d += 1) {
      const dx = 712 + (d - 1) * 9.4;
      ctx.fillStyle = d === day ? '#ffd23e' : d < day ? '#8fd07a' : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(dx, 42, d === day ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Weather + water can (right block; the Sleep button sits at x1160+).
    text(state.weather === 'rainy' ? 'Rain — beds watered!' : 'Sunny', 990, 18, 14, '#cfe8c0', 'left');
    drawWaterCan(990, 34, 1, state.water, 10, true);
    text(`Water ${state.water}/10`, 1024, 38, 15, '#fffbe8');
  }

  /** A watering can, drawn at (x, y); scale for HUD vs in-hand. */
  function drawWaterCan(x, y, scale, water, capacity, small) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#3f8fd2';
    roundRect(ctx, 0, -6, 26, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#2f6fb0';
    ctx.fillRect(24, -2, 14, 5); // spout
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(44, 4);
    ctx.lineTo(38, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2f6fb0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(2, 2, 8, Math.PI * 0.6, Math.PI * 1.6);
    ctx.stroke();
    void water;
    void capacity;
    ctx.restore();
  }

  /** One crop plant, drawn at (cx, baseY) at the given growth stage. */
  function drawPlant(cropId, stage, cx, baseY, scale) {
    const crop = CROPS[cropId];
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);
    // Painted stage strips for the two young stages.
    if (stage === 0 && spriteOk('sprout')) {
      const img = SPRITES.sprout;
      const h = 30;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, 2 - h, w, h);
      ctx.restore();
      return;
    }
    if (stage === 1 && spriteOk('growing')) {
      const img = SPRITES.growing;
      const h = 44;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, 2 - h, w, h);
      ctx.restore();
      return;
    }
    if (stage === 2 && spriteOk('growing')) {
      const img = SPRITES.growing;
      const h = 62;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, 2 - h, w, h);
      ctx.restore();
      return;
    }
    ctx.strokeStyle = crop.leaf;
    ctx.fillStyle = crop.leaf;
    ctx.lineWidth = 3;
    if (stage === 0) {
      // Sprout: two small leaves.
      ctx.beginPath();
      ctx.ellipse(-6, -6, 7, 4, -0.5, 0, Math.PI * 2);
      ctx.ellipse(6, -6, 7, 4, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2f7a2e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -8);
      ctx.stroke();
    } else if (stage === 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -18);
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 9, -12, 10, 5, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * 6, -20, 7, 4, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage === 2) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -24);
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 11, -14, 12, 6, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.arc(0, -26, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ready: the crop's unmistakable fruit / flower.
      if (cropId === 'sunflower') {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -34);
        ctx.stroke();
        ctx.fillStyle = '#ffc93c';
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 13, -36 + Math.sin(a) * 13, 7, 4, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#7a4a12';
        ctx.beginPath();
        ctx.arc(0, -36, 9, 0, Math.PI * 2);
        ctx.fill();
      } else if (cropId === 'pumpkin') {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -16);
        ctx.stroke();
        ctx.fillStyle = crop.colour;
        ctx.beginPath();
        ctx.ellipse(0, -8, 20, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d35400';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, -19);
        ctx.quadraticCurveTo(-10, -6, -8, 3);
        ctx.moveTo(8, -19);
        ctx.quadraticCurveTo(10, -6, 8, 3);
        ctx.stroke();
      } else if (cropId === 'lettuce') {
        ctx.fillStyle = '#8fdd6a';
        ctx.beginPath();
        ctx.arc(0, -12, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5da744';
        ctx.beginPath();
        ctx.arc(0, -16, 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (cropId === 'radish') {
        ctx.fillStyle = crop.colour;
        ctx.beginPath();
        ctx.arc(0, -6, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-4, -9, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = crop.leaf;
        ctx.beginPath();
        ctx.ellipse(-5, -20, 8, 4, -0.6, 0, Math.PI * 2);
        ctx.ellipse(5, -20, 8, 4, 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (cropId === 'carrot') {
        ctx.fillStyle = crop.leaf;
        for (const s of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * 6, -22, 5, 9, s * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = crop.colour;
        ctx.beginPath();
        ctx.moveTo(-8, -12);
        ctx.lineTo(8, -12);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
      } else {
        // Tomato: bushy plant with red fruits.
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * 10, -14, 11, 6, s * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = crop.colour;
        for (const [fx, fy] of [[-8, -8], [8, -10], [0, -4]]) {
          ctx.beginPath();
          ctx.arc(fx, fy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /** Trace a bed quad as the current path. */
  function quadPath(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  /** One bed: a state overlay fitted to one of the painting's own beds —
   * a trapezoid tint that follows the bed's perspective, never a box. */
  function drawBed(bed, state) {
    const quad = BED_QUADS[bed.index];
    const cx = (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) / 4;
    const cy = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4;
    // Inset the quad a touch toward its centre so tints sit inside the frame.
    const inner = quad.map(([px, py]) => [cx + (px - cx) * 0.94, cy + (py - cy) * 0.9]);
    bed._quad = inner;
    const xs = quad.map((p) => p[0]);
    const ys = quad.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const BED_W = Math.max(...xs) - x;
    const BED_H = Math.max(...ys) - y;
    const baseY = (quad[2][1] + quad[3][1]) / 2 - 6;
    if (isReady(bed)) {
      ctx.fillStyle = 'rgba(255, 210, 62, 0.18)';
      quadPath(inner);
      ctx.fill();
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      quadPath(inner);
      ctx.stroke();
    }
    if (!bed.tilled) {
      ctx.fillStyle = 'rgba(43,60,26,0.45)';
      quadPath(inner);
      ctx.fill();
      text('untilled', cx, cy, 13, 'rgba(255,255,255,0.8)', 'center', false);
    } else if (!bed.crop) {
      ctx.fillStyle = 'rgba(59,42,26,0.50)';
      quadPath(inner);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(59,42,26,0.20)';
      quadPath(inner);
      ctx.fill();
    }
    if (bed.wet && bed.tilled) {
      ctx.fillStyle = 'rgba(80,160,255,0.13)';
      quadPath(inner);
      ctx.fill();
    }
    if (bed.crop) {
      if (isReady(bed) && spriteOk('bedcrops')) {
        const img = SPRITES.bedcrops;
        ctx.save();
        quadPath(bed._quad);
        ctx.clip();
        ctx.drawImage(img, x, y, BED_W, BED_H);
        ctx.restore();
      } else {
        drawPlant(bed.crop, growthStage(bed), cx, baseY, BED_W / 170);
      }
      const label = isReady(bed) ? 'READY!' : STAGE_NAMES[growthStage(bed)];
      text(label, cx, y + 16, 12, isReady(bed) ? '#ffd23e' : '#fff', 'center');
      if (bed.pest) {
        ctx.fillStyle = '#e5322d';
        ctx.beginPath();
        ctx.arc(x + BED_W - 16, y + 18, 11, 0, Math.PI * 2);
        ctx.fill();
        text('!', x + BED_W - 16, y + 19, 14, '#fff', 'center');
        text('aphids!', cx, baseY - 44, 12, '#ffd23e', 'center');
      }
    }
    if (bed.weed) {
      ctx.strokeStyle = '#2f7a2e';
      ctx.lineWidth = 3;
      for (const s of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, baseY);
        ctx.quadraticCurveTo(cx + s * 14, baseY - 26, cx + s * 6, baseY - 34);
        ctx.stroke();
      }
      text('weed — click to pull', cx, y + 16, 12, '#c8f0b0', 'center', false);
    }
    if (bed.tilled && !bed.crop && !bed.weed) {
      text('empty bed', cx, y + BED_H / 2, 12, 'rgba(255,255,255,0.6)', 'center', false);
    }
  }

  /** The pond the can is refilled from (small, in the top strip). */
  /** The painting's own stone pond, marked so players know it refills
   *  the can: a soft ring on the water and a small chip above it. */
  function drawPond() {
    const cx = POND.x + POND.w / 2;
    const cy = POND.y + POND.h / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 80, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(16,36,18,0.78)';
    roundRect(ctx, cx - 88, POND.y - 28, 176, 22, 8);
    ctx.fill();
    text('POND · click to refill', cx, POND.y - 17, 11, '#dff1ff', 'center', false);
  }

  /** The MENU chip: the shop panel stays closed so the painting fills
   *  the screen, and opens only when the player asks. */
  function drawMenuChip(state) {
    ctx.fillStyle = 'rgba(16,36,18,0.82)';
    roundRect(ctx, MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.w, MENU_BUTTON.h, 8);
    ctx.fill();
    text(state.panelOpen ? 'CLOSE (I)' : 'MENU (I)', MENU_BUTTON.x + MENU_BUTTON.w / 2, MENU_BUTTON.y + MENU_BUTTON.h / 2, 13, '#fffbe8', 'center');
  }

  /** Right-hand panel: seed shop on top, harvest basket below. */
  function drawPanel(state) {
    ctx.fillStyle = 'rgba(24, 64, 32, 0.92)';
    roundRect(ctx, PANEL_X, 118, PANEL_W, 478, 12);
    ctx.fill();
    // Energy: the gardener's stamina for the day (sleep restores it).
    const energy = typeof state.energy === 'number' ? state.energy : ENERGY_MAX;
    text('ENERGY', PANEL_X + 16, 134, 13, '#ffd23e');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, PANEL_X + 82, 127, 168, 14, 7);
    ctx.fill();
    ctx.fillStyle = energy > 50 ? '#8fd07a' : energy > 25 ? '#ffd23e' : '#ff8a80';
    if (energy > 0) {
      roundRect(ctx, PANEL_X + 82, 127, Math.max(14, (168 * energy) / ENERGY_MAX), 14, 7);
      ctx.fill();
    }
    text(`${energy}/${ENERGY_MAX}`, PANEL_X + 258, 134, 13, '#fffbe8');
    text('SEED SHOP  (click a row to buy 1)', PANEL_X + 16, 160, 15, '#ffd23e');
    text('Q cycles seed  •  click row = select + buy', PANEL_X + 16, 176, 11, '#cfe8c0', 'left', false);
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const id = CROP_ORDER[i];
      const crop = CROPS[id];
      const r = shopRowRect(i);
      const selected = state.selectedCrop === id;
      const bonus = seasonMultiplier(state, id);
      ctx.fillStyle = selected ? 'rgba(255,210,62,0.28)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.fill();
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.arc(r.x + 16, r.y + 14, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${crop.name}  ${crop.growDays}d`, r.x + 30, r.y + 14, 14, '#fffbe8');
      const tag = bonus === 0 ? 'NO GROW' : bonus >= 1.5 ? 'THRIVES!' : bonus <= 0.5 ? 'slow' : `→ ${crop.sellPrice}c`;
      text(tag, r.x + 150, r.y + 14, 12, bonus === 0 ? '#ff8a80' : bonus >= 1.5 ? '#ffd23e' : '#cfe8c0', 'left');
      text(`seed ${crop.seedPrice}c × ${state.seeds[id]}`, r.x + r.w - 8, r.y + 14, 13, '#fffbe8', 'right');
    }
    // Delivery contracts: fill the order from the basket for a premium.
    text('DELIVERY CONTRACTS  (click / C)', PANEL_X + 16, 380, 14, '#ffd23e');
    const contracts = Array.isArray(state.contracts) ? state.contracts : [];
    if (contracts.length === 0) {
      text('No orders right now.', PANEL_X + 16, 402, 12, '#cfe8c0', 'left', false);
    }
    contracts.forEach((contract, j) => {
      const r = contractRowRect(j);
      const ready = contractReady(state, contract);
      ctx.fillStyle = ready ? 'rgba(255,210,62,0.32)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.fill();
      ctx.fillStyle = CROPS[contract.crop].colour;
      ctx.beginPath();
      ctx.arc(r.x + 14, r.y + 12, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${CROPS[contract.crop].name} × ${contract.qty}  (have ${state.harvest[contract.crop]})`, r.x + 28, r.y + 12, 13, '#fffbe8');
      const left = contract.deadline - state.day;
      text(ready ? `DELIVER → ${contract.reward}c` : `→ ${contract.reward}c · ${left}d left`, r.x + r.w - 8, r.y + 12, 12, ready ? '#ffd23e' : '#cfe8c0', 'right');
    });
    // Harvest basket, two columns so all six crops fit.
    const by = 458;
    text('HARVEST BASKET', PANEL_X + 16, by, 15, '#ffd23e');
    text(`value ${basketValue(state)}c`, PANEL_X + PANEL_W - 16, by, 13, '#fffbe8', 'right');
    const basketItems = CROP_ORDER.filter((id) => state.harvest[id] > 0);
    if (basketItems.length === 0) {
      text('Empty — harvest a ready crop (4).', PANEL_X + 16, by + 20, 12, '#cfe8c0', 'left', false);
    }
    basketItems.forEach((id, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ix = PANEL_X + 16 + col * 160;
      const iy = by + 20 + row * 19;
      ctx.fillStyle = CROPS[id].colour;
      ctx.beginPath();
      ctx.arc(ix + 8, iy, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${CROPS[id].name} × ${state.harvest[id]} = ${state.harvest[id] * CROPS[id].sellPrice}c`, ix + 20, iy, 12, '#fffbe8');
    });
    ctx.fillStyle = basketValue(state) > 0 ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    roundRect(ctx, SELL_BUTTON.x, SELL_BUTTON.y, SELL_BUTTON.w, SELL_BUTTON.h, 8);
    ctx.fill();
    text('SELL HARVEST  (X)', SELL_BUTTON.x + SELL_BUTTON.w / 2, SELL_BUTTON.y + 18, 15, '#243018', 'center');
    text(`Harvested: ${state.harvestedTotal}  •  Planted: ${state.plantedTotal}`, PANEL_X + 16, 588, 11, '#cfe8c0', 'left', false);
  }

  /** Bottom toolbar: the five tools, the message bar and the hints. */
  function drawToolbar(state) {
    // No full-width band: the painting runs to the bottom edge. The tool
    // chips carry their own fill, and one small plate backs the text block.
    ctx.fillStyle = 'rgba(24, 64, 32, 0.72)';
    roundRect(ctx, 606, TOOLBAR_Y + 2, 666, 68, 8);
    ctx.fill();
    for (let i = 0; i < TOOLS.length; i += 1) {
      const tool = TOOLS[i];
      const r = toolRect(i);
      const active = state.tool === tool.id;
      ctx.fillStyle = active ? '#ffd23e' : 'rgba(16,36,18,0.55)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      text(`${tool.key}  ${tool.label}`, r.x + r.w / 2, r.y + 20, 17, active ? '#243018' : '#fffbe8', 'center');
      text(tool.hint, r.x + r.w / 2, r.y + 42, 11, active ? '#5a4a00' : '#cfe8c0', 'center', false);
    }
    const counts = stageCounts(state);
    text(
      `Beds: ${counts[0]} sprout · ${counts[1]} growing · ${counts[2]} almost · ${counts[3]} READY`,
      620, TOOLBAR_Y + 16, 14, '#fffbe8',
    );
    text(state.message, 620, TOOLBAR_Y + 40, 13, '#ffd23e', 'left', false);
    text('Move WASD / arrows  •  Click a bed to use the tool  •  Enter: sleep  •  M: sound', 620, TOOLBAR_Y + 56, 11, '#cfe8c0', 'left', false);
    // Festival goal block, bottom-right of the toolbar.
    text(`Festival ${state.earnedTotal}/${GOAL_COINS} by Day ${GOAL_DAY}`, 1264, TOOLBAR_Y + 14, 13, '#fffbe8', 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(1120, TOOLBAR_Y + 30, 140, 10);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(1120, TOOLBAR_Y + 30, 140 * goalProgress(state), 10);
  }

  /** The gardener, standing on the path, watering can in hand. */
  function drawPlayer(world) {
    const { player } = world;
    const bob = player.walking > 0 ? Math.sin(player.walking * 10) * 2 : 0;
    ctx.save();
    ctx.translate(player.x, player.y + bob);
    // Shadow.
    ctx.fillStyle = 'rgba(22,42,10,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 22, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // The painted farmer sprite, watering can already in his hand.
    if (spriteOk('farmer')) {
      const img = SPRITES.farmer;
      const h = 86;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, 24 - h, w, h);
      if (player.watering > 0) {
        ctx.fillStyle = 'rgba(90,180,255,0.9)';
        for (let i = 0; i < 5; i += 1) {
          ctx.beginPath();
          ctx.arc(20 + i * 3, 30 + i * 6, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }
    // Body: green overalls, straw hat, smiling face.
    ctx.fillStyle = '#3f7d33';
    roundRect(ctx, -13, -6, 26, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(0, -16, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.ellipse(0, -22, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.arc(0, -24, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#243018';
    ctx.beginPath();
    ctx.arc(-4, -17, 1.6, 0, Math.PI * 2);
    ctx.arc(4, -17, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#243018';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -13, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // Watering can in the right hand, always visible.
    drawWaterCan(12, -4, 1, world.state.water, 10, false);
    if (player.watering > 0) {
      ctx.fillStyle = 'rgba(90,180,255,0.9)';
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.arc(56 + i * 3, 14 + i * 7, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawRain() {
    rainTick += 1;
    ctx.strokeStyle = 'rgba(174, 214, 241, 0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 60; i += 1) {
      const x = ((i * 173 + rainTick * 9) % 1300) - 10;
      const y = ((i * 97 + rainTick * 14) % 760) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 18);
      ctx.stroke();
    }
  }

  function drawSleepButton() {
    ctx.fillStyle = '#ffd23e';
    roundRect(ctx, SLEEP_BUTTON.x, SLEEP_BUTTON.y, SLEEP_BUTTON.w, SLEEP_BUTTON.h, 8);
    ctx.fill();
    text('SLEEP (Enter)', SLEEP_BUTTON.x + SLEEP_BUTTON.w / 2, SLEEP_BUTTON.y + 21, 14, '#243018', 'center');
  }

  function drawGarden(world) {
    const { state } = world;
    drawSky(state);
    drawHud(state);
    // Beds back-to-front, so the front beds' overlays paint over the back.
    for (let i = state.beds.length - 1; i >= 0; i -= 1) drawBed(state.beds[i], state);
    drawPond();
    if (state.panelOpen) drawPanel(state);
    drawMenuChip(state);
    drawToolbar(state);
    drawPlayer(world);
    drawSleepButton();
    if (state.weather === 'rainy') drawRain();
  }

  function drawOverlayBox(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 30, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const w = 640;
    const h = 130 + lines.length * 30;
    const x = (VIEW_WIDTH - w) / 2;
    const y = (VIEW_HEIGHT - h) / 2;
    ctx.fillStyle = '#fffbe8';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, w, 8);
    text(title, VIEW_WIDTH / 2, y + 42, 28, '#243018', 'center');
    lines.forEach((line, i) => {
      text(line, VIEW_WIDTH / 2, y + 86 + i * 30, 16, '#243018', 'center', false);
    });
  }

  function drawTitle(world) {
    drawGarden(world);
    ctx.fillStyle = 'rgba(10, 30, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const w = 760;
    const h = 420;
    const x = (VIEW_WIDTH - w) / 2;
    const y = (VIEW_HEIGHT - h) / 2;
    ctx.fillStyle = '#fffbe8';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    text('SUNNYBROOK GARDEN', VIEW_WIDTH / 2, y + 52, 40, '#2f7a2e', 'center');
    text('Grow a garden through four seasons — and win the Harvest Festival!', VIEW_WIDTH / 2, y + 96, 17, '#243018', 'center', false);
    const how = [
      '1  Hoe (1) to till a bed, Plant (2) to sow a seed, Water (3) to help it grow.',
      '2  Crops grow overnight — watered beds grow fastest. Rain waters for free.',
      '3  Harvest ready crops (4), sell the basket (X), buy more seeds in the shop.',
      '4  Each crop loves a season: plant Sunflowers and Tomatoes in Summer!',
      `GOAL: earn ${GOAL_COINS} coins by the end of Summer (Day ${GOAL_DAY}).`,
      'Watch out for weeds and aphids — click a bed to clear them.',
    ];
    how.forEach((line, i) => text(line, VIEW_WIDTH / 2, y + 140 + i * 32, 15, '#243018', 'center', false));
    text('Press Enter or click to start  •  WASD / arrows to walk  •  Mouse to work the beds', VIEW_WIDTH / 2, y + 372, 15, '#2f7a2e', 'center');
  }

  return {
    draw(world, screen) {
      ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const { state } = world;
      if (screen === SCREEN_TITLE) {
        drawTitle(world);
        return;
      }
      drawGarden(world);
      if (screen === SCREEN_SLEEP && state.sleepSummary) {
        drawOverlayBox(`Day ${state.day} — ${seasonForDay(state.day).name}`, state.sleepSummary, '#ffd23e');
        text('Press Enter to start the new day', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 60 + state.sleepSummary.length * 15, 15, '#243018', 'center');
      } else if (screen === SCREEN_PAUSED) {
        drawOverlayBox('Paused', ['Take a breather — the garden will wait.', 'Press P or Enter to keep gardening.'], '#7fb3e8');
      } else if (screen === SCREEN_WIN) {
        drawOverlayBox('HARVEST FESTIVAL — YOU DID IT!', [
          `You earned ${state.earnedTotal} coins — the festival is yours!`,
          'Keep gardening, or press Enter to start a new year.',
        ], '#ffd23e');
      }
    },
  };
}
