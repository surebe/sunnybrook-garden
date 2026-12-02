// Sunnybrook Garden — canvas renderer. The whole garden is one painted
// scene; the renderer lays bed state, the gardener, the HUD, the toolbar
// and the on-demand shop panel over that painting.

import {
  BED_QUADS, CROPS, CROP_ORDER, GOAL_COINS, GOAL_DAY, POND, SEASONS,
  STAGE_NAMES, TOOLS, VIEW_HEIGHT, VIEW_WIDTH,
} from './config.js';
import { basketValue, dayOfSeason, goalProgress, seasonForDay } from './state.js';
import { growthStage, isReady, seasonMultiplier, stageCounts } from './world.js';
import { bedAtPoint } from './input.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_SLEEP = 'sleep';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

// ---------------------------------------------------------------- sprites

const SPRITE_FILES = {
  scene: 'sprites/scene.webp',
  farmer: 'sprites/farmer.webp',
  bedcrops: 'sprites/bedcrops.webp',
  sprout: 'sprites/sprout.webp',
  growing: 'sprites/growing.webp',
};

const SPRITES = {};
window.__sbSpritesReady = new Promise((resolve) => {
  const names = Object.keys(SPRITE_FILES);
  let pending = names.length;
  if (pending === 0) resolve();
  for (const name of names) {
    const img = new Image();
    SPRITES[name] = img;
    const done = () => {
      pending -= 1;
      if (pending === 0) resolve();
    };
    img.onload = done;
    img.onerror = done;
    img.src = SPRITE_FILES[name];
  }
});
window.__sprites = SPRITES;

function spriteOk(name) {
  const img = SPRITES[name];
  return !!img && img.complete && img.naturalWidth > 0;
}

// ---------------------------------------------------------------- geometry

export const PANEL_X = 920;
export const PANEL_W = 336;
export const TOOLBAR_Y = 612;
export const SELL_BUTTON = { x: 1024, y: 540, w: 216, h: 36 };
export const MENU_BUTTON = { x: 1156, y: 74, w: 100, h: 30 };
export const SLEEP_BUTTON = { x: 1156, y: 10, w: 110, h: 44 };

export function toolRect(i) {
  return { x: 24 + i * 118, y: TOOLBAR_Y + 8, w: 110, h: 56 };
}

export function shopRowRect(i) {
  return { x: PANEL_X + 8, y: 184 + i * 31, w: PANEL_W - 16, h: 27 };
}

export function contractRowRect(i) {
  return { x: PANEL_X + 8, y: 390 + i * 27, w: PANEL_W - 16, h: 24 };
}

function centroid(quad) {
  let x = 0;
  let y = 0;
  for (const point of quad) {
    x += point[0];
    y += point[1];
  }
  return [x / quad.length, y / quad.length];
}

function bboxOf(quad) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const point of quad) {
    left = Math.min(left, point[0]);
    right = Math.max(right, point[0]);
    top = Math.min(top, point[1]);
    bottom = Math.max(bottom, point[1]);
  }
  return { left, top, right, bottom, w: right - left, h: bottom - top };
}

/** The bed quad pulled slightly toward its centre: the soil patch itself,
 *  inset a touch more vertically (0.90) than horizontally (0.94) so the
 *  overlay lies flat in the painting's perspective. */
function innerQuad(quad) {
  const c = centroid(quad);
  return quad.map(([x, y]) => [c[0] + (x - c[0]) * 0.94, c[1] + (y - c[1]) * 0.9]);
}

function quadPath(ctx, quad) {
  ctx.beginPath();
  ctx.moveTo(quad[0][0], quad[0][1]);
  for (let i = 1; i < quad.length; i += 1) ctx.lineTo(quad[i][0], quad[i][1]);
  ctx.closePath();
}

function inRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function text(ctx, value, x, y, font, colour, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function shadowText(ctx, value, x, y, font) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10, 24, 8, 0.75)';
  ctx.fillText(value, x + 1, y + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(value, x, y);
}

// ---------------------------------------------------------------- renderer

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let tick = 0;

  function drawScene(state) {
    const season = seasonForDay(state.day);
    if (spriteOk('scene')) {
      ctx.drawImage(SPRITES.scene, 0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
      sky.addColorStop(0, season.skyTop);
      sky.addColorStop(0.45, season.skyBottom);
      sky.addColorStop(0.46, season.grass);
      sky.addColorStop(1, season.grassDark);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
    // A whisper of the season's own colour over the painting.
    const [r, g, b] = hexToRgb(season.accent);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.05)`;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    // Warm sunlight washing in from the top-left.
    const light = ctx.createLinearGradient(0, 0, VIEW_WIDTH * 0.7, VIEW_HEIGHT);
    light.addColorStop(0, 'rgba(255, 186, 92, 0.10)');
    light.addColorStop(0.6, 'rgba(255, 186, 92, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    if (state.weather === 'rainy') {
      ctx.fillStyle = 'rgba(120, 150, 190, 0.13)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }

  function drawPondMarker() {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(195, 432, 80, 22, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const label = 'POND · click to refill';
    ctx.font = 'bold 11px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    roundRect(ctx, 195 - w / 2, 302, w, 20, 9);
    ctx.fillStyle = 'rgba(16, 36, 18, 0.72)';
    ctx.fill();
    text(ctx, label, 195, 316, 'bold 11px system-ui, sans-serif', '#ffffff', 'center');
    ctx.restore();
  }

  function drawPlant(cropId, stage, cx, baseY, scale) {
    const crop = CROPS[cropId];
    const strip = stage === 0 ? 'sprout' : stage === 1 || stage === 2 ? 'growing' : null;
    const stripH = stage === 0 ? 30 : stage === 1 ? 44 : 62;
    if (strip && spriteOk(strip)) {
      const img = SPRITES[strip];
      const w = (stripH * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, cx - w / 2, baseY + 2 - stripH, w, stripH);
      return;
    }
    // Code-drawn fallback plant: stem, leaves, and fruit from stage 2 up.
    const s = scale;
    const tall = cropId === 'sunflower';
    const height = (stage === 0 ? 10 : stage === 1 ? 18 : stage === 2 ? 28 : 36) * s * (tall ? 1.5 : 1);
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx, baseY - height);
    ctx.stroke();
    ctx.fillStyle = crop.leaf;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + side * 5 * s, baseY - height * 0.55, 6 * s, 3 * s, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + side * 3 * s, baseY - height * 0.8, 5 * s, 2.5 * s, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (cropId === 'sunflower') {
      if (stage >= 2) {
        ctx.fillStyle = '#ffc93c';
        ctx.beginPath();
        ctx.arc(cx, baseY - height - 4 * s, 7 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6b4a1f';
        ctx.beginPath();
        ctx.arc(cx, baseY - height - 4 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (stage >= 2) {
      ctx.fillStyle = crop.colour;
      if (cropId === 'pumpkin') {
        ctx.beginPath();
        ctx.ellipse(cx, baseY - 4 * s, 10 * s, 6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (cropId === 'carrot') {
        ctx.beginPath();
        ctx.moveTo(cx - 3 * s, baseY);
        ctx.lineTo(cx + 3 * s, baseY);
        ctx.lineTo(cx, baseY + 5 * s);
        ctx.closePath();
        ctx.fill();
      } else if (cropId === 'tomato') {
        for (const [dx, dy] of [[-6, 0.45], [5, 0.65], [0, 0.85]]) {
          ctx.beginPath();
          ctx.arc(cx + dx * s, baseY - height * dy, 3.4 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.arc(cx, baseY - height, 4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawBed(bed, state) {
    const quad = BED_QUADS[bed.index];
    const inner = innerQuad(quad);
    const bb = bboxOf(quad);
    const innerBb = bboxOf(inner);
    const [cx, cy] = centroid(quad);
    const stage = growthStage(bed);
    const ready = isReady(bed);
    const bottomMidX = (quad[2][0] + quad[3][0]) / 2;
    const bottomMidY = (quad[2][1] + quad[3][1]) / 2;

    quadPath(ctx, inner);
    if (ready) {
      ctx.fillStyle = 'rgba(255, 210, 62, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (!bed.tilled) {
      ctx.fillStyle = 'rgba(43, 60, 26, 0.45)';
      ctx.fill();
    } else if (!bed.crop) {
      ctx.fillStyle = 'rgba(59, 42, 26, 0.50)';
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(59, 42, 26, 0.20)';
      ctx.fill();
    }
    if (bed.wet && bed.tilled) {
      quadPath(ctx, inner);
      ctx.fillStyle = 'rgba(80, 160, 255, 0.13)';
      ctx.fill();
    }

    if (bed.crop) {
      if (ready && spriteOk('bedcrops')) {
        ctx.save();
        quadPath(ctx, inner);
        ctx.clip();
        ctx.drawImage(SPRITES.bedcrops, innerBb.left, innerBb.top, innerBb.w, innerBb.h);
        ctx.restore();
      } else {
        drawPlant(bed.crop, stage, cx, bottomMidY - 6, bb.w / 170);
      }
    }

    if (bed.weed) {
      ctx.strokeStyle = '#3f9e4d';
      ctx.lineWidth = 2;
      for (const dx of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.moveTo(bottomMidX + dx, bottomMidY - 2);
        ctx.quadraticCurveTo(bottomMidX + dx + 4, bottomMidY - 12, bottomMidX + dx + 8, bottomMidY - 16);
        ctx.stroke();
      }
      shadowText(ctx, 'weed — click to pull', cx, bb.top + 16, 'bold 12px system-ui, sans-serif');
    } else if (bed.crop) {
      shadowText(ctx, ready ? 'READY!' : STAGE_NAMES[stage], cx, bb.top + 16, 'bold 13px system-ui, sans-serif');
    } else if (!bed.tilled) {
      shadowText(ctx, 'untilled', cx, cy + 4, 'bold 12px system-ui, sans-serif');
    } else {
      shadowText(ctx, 'empty bed', cx, cy + 4, 'bold 12px system-ui, sans-serif');
    }

    if (bed.pest) {
      ctx.fillStyle = '#ff8c2e';
      ctx.beginPath();
      ctx.arc(bb.right - 16, bb.top + 18, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a3c00';
      ctx.beginPath();
      ctx.arc(bb.right - 16, bb.top + 18, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(world) {
    const player = world.player;
    const bob = player.walking > 0 ? Math.sin(player.walking * 10) * 2 : 0;
    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.beginPath();
    ctx.ellipse(0, 22, 20, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(22, 42, 10, 0.42)';
    ctx.fill();
    if (spriteOk('farmer')) {
      const img = SPRITES.farmer;
      const h = 86;
      const w = (h * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, -w / 2, 24 - h, w, h);
    } else {
      // Fallback gardener: overalls, face, straw hat, watering can in hand.
      ctx.fillStyle = '#3e6b34';
      ctx.fillRect(-9, -18, 18, 30);
      ctx.fillStyle = '#f2c79b';
      ctx.beginPath();
      ctx.arc(0, -28, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c96a';
      ctx.beginPath();
      ctx.ellipse(0, -34, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-5, -40, 10, 6);
      ctx.fillStyle = '#8a8f96';
      ctx.fillRect(12, -8, 12, 10);
      ctx.beginPath();
      ctx.moveTo(24, -4);
      ctx.lineTo(31, 1);
      ctx.lineTo(24, 2);
      ctx.closePath();
      ctx.fill();
    }
    if (player.watering > 0) {
      ctx.fillStyle = 'rgba(90, 170, 255, 0.85)';
      for (let i = 0; i < 5; i += 1) {
        const t = i / 4;
        const dx = player.facing * (26 + t * 22);
        const dy = -2 + t * t * 26;
        ctx.beginPath();
        ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawHud(state) {
    const season = seasonForDay(state.day);
    const dos = dayOfSeason(state.day);
    ctx.fillStyle = 'rgba(24, 64, 32, 0.78)';
    ctx.fillRect(0, 0, VIEW_WIDTH, 64);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(0, 64, VIEW_WIDTH, 3);

    text(ctx, 'SUNNYBROOK GARDEN', 16, 42, 'bold 26px system-ui, sans-serif', '#ffffff');

    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(330, 32, 11, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'C', 330, 37, 'bold 12px system-ui, sans-serif', '#7a5200', 'center');
    text(ctx, `${state.coins} coins`, 348, 40, 'bold 17px system-ui, sans-serif', '#ffffff');

    SEASONS.forEach((s, i) => {
      const x = 470 + i * 58;
      const active = s.name === season.name;
      roundRect(ctx, x, 17, 52, 30, 7);
      ctx.fillStyle = active ? s.accent : 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      text(ctx, s.short, x + 26, 38, 'bold 12px system-ui, sans-serif', active ? '#20301c' : '#ffffff', 'center');
    });

    text(ctx, `${season.name} Day ${dos} / 28`, 712, 30, 'bold 15px system-ui, sans-serif', '#ffffff');
    for (let d = 1; d <= 28; d += 1) {
      const x = 716 + (d - 1) * 9;
      ctx.beginPath();
      ctx.arc(x, 48, 3, 0, Math.PI * 2);
      ctx.fillStyle = d === dos ? '#ffd23e' : d < dos ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.25)';
      ctx.fill();
    }

    text(ctx, state.weather === 'rainy' ? 'Rain — beds watered!' : 'Sunny', 1146, 24, 'bold 13px system-ui, sans-serif', '#ffffff', 'right');
    roundRect(ctx, 986, 34, 120, 9, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
    if (state.water > 0) {
      roundRect(ctx, 986, 34, 120 * (state.water / 10), 9, 4);
      ctx.fillStyle = '#5aaaff';
      ctx.fill();
    }
    text(ctx, `Water ${state.water}/10`, 1146, 44, 'bold 12px system-ui, sans-serif', '#cfe6ff', 'right');

    roundRect(ctx, SLEEP_BUTTON.x, SLEEP_BUTTON.y, SLEEP_BUTTON.w, SLEEP_BUTTON.h, 9);
    ctx.fillStyle = '#ffd23e';
    ctx.fill();
    text(ctx, 'SLEEP (Enter)', SLEEP_BUTTON.x + SLEEP_BUTTON.w / 2, 38, 'bold 12px system-ui, sans-serif', '#4a3600', 'center');

    roundRect(ctx, MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.w, MENU_BUTTON.h, 8);
    ctx.fillStyle = 'rgba(16, 36, 18, 0.72)';
    ctx.fill();
    text(ctx, state.panelOpen ? 'CLOSE (I)' : 'MENU (I)', MENU_BUTTON.x + MENU_BUTTON.w / 2, 93, 'bold 12px system-ui, sans-serif', '#ffffff', 'center');
  }

  function drawToolbar(state) {
    TOOLS.forEach((tool, i) => {
      const rect = toolRect(i);
      const active = state.tool === tool.id;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 9);
      ctx.fillStyle = active ? '#ffd23e' : 'rgba(16, 36, 18, 0.55)';
      ctx.fill();
      const colour = active ? '#20301c' : '#ffffff';
      text(ctx, `${tool.key}  ${tool.label}`, rect.x + rect.w / 2, rect.y + 24, 'bold 15px system-ui, sans-serif', colour, 'center');
      text(ctx, tool.hint, rect.x + rect.w / 2, rect.y + 44, '11px system-ui, sans-serif', colour, 'center');
    });

    roundRect(ctx, 606, TOOLBAR_Y + 2, 666, 68, 10);
    ctx.fillStyle = 'rgba(24, 64, 32, 0.72)';
    ctx.fill();
    const counts = stageCounts(state);
    text(ctx, `Beds: ${counts[0]} sprout · ${counts[1]} growing · ${counts[2]} almost · ${counts[3]} READY`, 620, TOOLBAR_Y + 16, '14px system-ui, sans-serif', '#ffffff');
    text(ctx, state.message, 620, TOOLBAR_Y + 40, '13px system-ui, sans-serif', '#ffd23e');
    text(ctx, 'Move WASD / arrows  •  Click a bed to use the tool  •  Enter: sleep  •  M: sound', 620, TOOLBAR_Y + 56, '11px system-ui, sans-serif', 'rgba(255, 255, 255, 0.8)');

    text(ctx, `Festival ${state.earnedTotal}/${GOAL_COINS} by Day ${GOAL_DAY}`, 1264, TOOLBAR_Y + 14, 'bold 13px system-ui, sans-serif', '#ffffff', 'right');
    roundRect(ctx, 1120, TOOLBAR_Y + 30, 140, 10, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
    const progress = goalProgress(state);
    if (progress > 0) {
      roundRect(ctx, 1120, TOOLBAR_Y + 30, 140 * progress, 10, 5);
      ctx.fillStyle = '#ffd23e';
      ctx.fill();
    }
  }

  function drawPanel(state) {
    roundRect(ctx, PANEL_X, 118, PANEL_W, 478, 10);
    ctx.fillStyle = 'rgba(18, 46, 24, 0.92)';
    ctx.fill();

    text(ctx, 'ENERGY', 936, 140, 'bold 13px system-ui, sans-serif', '#ffd23e');
    roundRect(ctx, 1010, 128, 168, 12, 6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    const energyColour = state.energy > 50 ? '#7ed957' : state.energy > 25 ? '#ffd23e' : '#e2455a';
    if (state.energy > 0) {
      roundRect(ctx, 1010, 128, (168 * state.energy) / 100, 12, 6);
      ctx.fillStyle = energyColour;
      ctx.fill();
    }
    text(ctx, `${state.energy}/100`, 1248, 140, 'bold 12px system-ui, sans-serif', '#ffffff', 'right');

    text(ctx, 'SEED SHOP  (click a row to buy 1)', 936, 166, 'bold 13px system-ui, sans-serif', '#ffd23e');
    text(ctx, 'Q cycles seed • click row = select + buy', 936, 180, '10px system-ui, sans-serif', 'rgba(255, 255, 255, 0.75)');

    CROP_ORDER.forEach((cropId, i) => {
      const crop = CROPS[cropId];
      const rect = shopRowRect(i);
      const selected = state.selectedCrop === cropId;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fillStyle = selected ? 'rgba(255, 210, 62, 0.28)' : 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.arc(rect.x + 14, rect.y + 14, 6, 0, Math.PI * 2);
      ctx.fill();
      const mult = seasonMultiplier(state, cropId);
      const note = mult >= 1.5 ? 'THRIVES!' : mult === 1 ? `→ ${crop.sellPrice}c` : mult === 0.5 ? 'slow' : 'cannot grow';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(`${crop.name} ${crop.growDays}d`, rect.x + 28, rect.y + 18);
      const nameW = ctx.measureText(`${crop.name} ${crop.growDays}d`).width;
      text(ctx, note, rect.x + 34 + nameW, rect.y + 18, 'bold 11px system-ui, sans-serif', mult >= 1.5 ? '#ffd23e' : 'rgba(255, 255, 255, 0.7)');
      text(ctx, `seed ${crop.seedPrice}c × ${state.seeds[cropId]}`, rect.x + rect.w - 8, rect.y + 18, '12px system-ui, sans-serif', '#ffffff', 'right');
    });

    text(ctx, 'DELIVERY CONTRACTS  (click / C)', 936, 380, 'bold 13px system-ui, sans-serif', '#ffd23e');
    state.contracts.forEach((contract, i) => {
      const crop = CROPS[contract.crop];
      const rect = contractRowRect(i);
      const have = state.harvest[contract.crop] || 0;
      const ready = have >= contract.qty;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fillStyle = ready ? 'rgba(255, 210, 62, 0.25)' : 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.arc(rect.x + 12, rect.y + 12, 5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, `${crop.name} × ${contract.qty} (have ${have})`, rect.x + 24, rect.y + 16, '12px system-ui, sans-serif', '#ffffff');
      const right = ready ? `DELIVER → ${contract.reward}c` : `→ ${contract.reward}c · ${contract.deadline - state.day + 1}d left`;
      text(ctx, right, rect.x + rect.w - 8, rect.y + 16, ready ? 'bold 12px system-ui, sans-serif' : '12px system-ui, sans-serif', ready ? '#ffd23e' : 'rgba(255, 255, 255, 0.75)', 'right');
    });

    text(ctx, 'HARVEST BASKET', 936, 466, 'bold 13px system-ui, sans-serif', '#ffd23e');
    text(ctx, `value ${basketValue(state)}c`, 1248, 466, 'bold 12px system-ui, sans-serif', '#ffffff', 'right');
    const items = CROP_ORDER.filter((id) => (state.harvest[id] || 0) > 0);
    if (items.length === 0) {
      text(ctx, 'Empty — harvest a ready crop (4).', 936, 497, '12px system-ui, sans-serif', 'rgba(255, 255, 255, 0.75)');
    } else {
      items.forEach((cropId, i) => {
        const colX = i % 2 === 0 ? 936 : 1096;
        const rowY = 497 + Math.floor(i / 2) * 19;
        text(ctx, `${CROPS[cropId].name} × ${state.harvest[cropId]}`, colX, rowY, '12px system-ui, sans-serif', '#ffffff');
      });
    }

    const value = basketValue(state);
    roundRect(ctx, SELL_BUTTON.x, SELL_BUTTON.y, SELL_BUTTON.w, SELL_BUTTON.h, 8);
    ctx.fillStyle = value > 0 ? '#ffd23e' : 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
    text(ctx, 'SELL HARVEST (X)', SELL_BUTTON.x + SELL_BUTTON.w / 2, SELL_BUTTON.y + 23, 'bold 13px system-ui, sans-serif', value > 0 ? '#4a3600' : '#dddddd', 'center');

    text(ctx, `Harvested: ${state.harvestedTotal} • Planted: ${state.plantedTotal}`, 936, 588, '11px system-ui, sans-serif', 'rgba(255, 255, 255, 0.8)');
  }

  function drawRain(state) {
    ctx.strokeStyle = 'rgba(200, 225, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173 + 41) % VIEW_WIDTH;
      const y = (i * 97 + tick * 14) % VIEW_HEIGHT;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 12);
    }
    ctx.stroke();
  }

  function veil(alpha) {
    ctx.fillStyle = `rgba(10, 26, 14, ${alpha})`;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  }

  function drawOverlay(world, screen) {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      veil(0.55);
      text(ctx, 'SUNNYBROOK GARDEN', VIEW_WIDTH / 2, 300, 'bold 64px system-ui, sans-serif', '#ffffff', 'center');
      text(ctx, 'Grow a garden through four seasons — and win the Harvest Festival!', VIEW_WIDTH / 2, 348, '20px system-ui, sans-serif', '#ffe9a8', 'center');
      text(ctx, 'Click or press Enter to start', VIEW_WIDTH / 2, 420, 'bold 18px system-ui, sans-serif', '#ffffff', 'center');
    } else if (screen === SCREEN_SLEEP) {
      veil(0.45);
      roundRect(ctx, 340, 180, 600, 360, 14);
      ctx.fillStyle = 'rgba(18, 46, 24, 0.95)';
      ctx.fill();
      text(ctx, `Day ${state.day}`, 640, 232, 'bold 30px system-ui, sans-serif', '#ffd23e', 'center');
      const lines = state.sleepSummary || [];
      lines.forEach((line, i) => {
        text(ctx, line, 640, 276 + i * 26, '16px system-ui, sans-serif', '#ffffff', 'center');
      });
      text(ctx, 'Click or press Enter to wake', 640, 500, 'bold 15px system-ui, sans-serif', '#ffe9a8', 'center');
    } else if (screen === SCREEN_PAUSED) {
      veil(0.4);
      text(ctx, 'Paused', VIEW_WIDTH / 2, 360, 'bold 44px system-ui, sans-serif', '#ffffff', 'center');
      text(ctx, 'Press P to keep gardening', VIEW_WIDTH / 2, 398, '16px system-ui, sans-serif', '#ffe9a8', 'center');
    } else if (screen === SCREEN_WIN) {
      veil(0.45);
      roundRect(ctx, 340, 200, 600, 300, 14);
      ctx.fillStyle = 'rgba(18, 46, 24, 0.95)';
      ctx.fill();
      text(ctx, 'Harvest Festival!', 640, 280, 'bold 42px system-ui, sans-serif', '#ffd23e', 'center');
      text(ctx, `You earned ${state.earnedTotal} coins by Day ${GOAL_DAY}!`, 640, 330, '19px system-ui, sans-serif', '#ffffff', 'center');
      text(ctx, 'The judges hang a gold ribbon on the garden gate.', 640, 362, '15px system-ui, sans-serif', '#ffe9a8', 'center');
      text(ctx, 'Click to play again', 640, 440, 'bold 16px system-ui, sans-serif', '#ffffff', 'center');
    }
  }

  function draw(world, screen) {
    tick += 1;
    const state = world.state;
    drawScene(state);
    drawPondMarker();
    for (let index = BED_QUADS.length - 1; index >= 0; index -= 1) {
      drawBed(state.beds[index], state);
    }
    drawPlayer(world);
    drawHud(state);
    drawToolbar(state);
    if (state.panelOpen) drawPanel(state);
    if (state.weather === 'rainy') drawRain(state);
    drawOverlay(world, screen);
  }

  return { draw, canvas };
}

/** What a click at (x, y) means, given the state: a UI target or a bed. */
export function clickTarget(x, y, state) {
  if (inRect(x, y, MENU_BUTTON)) return { type: 'menu' };
  if (inRect(x, y, SLEEP_BUTTON)) return { type: 'sleep' };
  if (state.panelOpen) {
    if (inRect(x, y, SELL_BUTTON)) return { type: 'sell' };
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      if (inRect(x, y, shopRowRect(i))) return { type: 'shop', crop: CROP_ORDER[i] };
    }
    for (let i = 0; i < state.contracts.length; i += 1) {
      if (inRect(x, y, contractRowRect(i))) return { type: 'contract', index: i };
    }
  }
  if (inRect(x, y, POND)) return { type: 'pond' };
  for (let i = 0; i < TOOLS.length; i += 1) {
    if (inRect(x, y, toolRect(i))) return { type: 'tool', tool: TOOLS[i].id };
  }
  const bed = bedAtPoint(x, y);
  if (bed) return { type: 'bed', index: bed.index };
  return { type: 'none' };
}
