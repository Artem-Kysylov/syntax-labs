// Grand Bit Auto VI :: GTA6-inspired Easter eggs -- Cal Hampton fishing off
// the Viceport Docks pier, and Brian's crop-duster flyover high above the
// city. Self-contained module: Game only needs to call resetEasterEggs()
// (on initWorld), updateCalHampton()/updatePlaneFlyover() (every playing
// frame), and drawCalHampton()/drawPlaneFlyover() (inside renderWorld's
// camera-transformed world block).

import { CITY_WIDTH, CITY_HEIGHT, PIERS } from './constants.js';
import { dist, randRange, randChoice } from './utils.js';
import { drawCropDuster, drawCropDusterShadow } from './sprites.js';

// ---------------------------------------------------------------------
// Cal Hampton -- seated fisherman, folding chair, bobber + ripples, and a
// rotating conspiracy-theory speech bubble
// ---------------------------------------------------------------------

const CAL_SHEET_PATH = './assets/char_cal_sheet.png';

// Pier 0 (the northernmost of the 3 Viceport Docks piers) -- Mission 2's
// boat/start marker lives on pier 1 (see js/missions.js MISSION2_PIER), so
// Cal sits a full pier-spacing (~190px) away from it and can never overlap
// that mission's geometry.
const CAL_PIER = PIERS[0];
export const CAL_POS = {
  x: CAL_PIER.x + CAL_PIER.w - 55,
  y: CAL_PIER.y + CAL_PIER.h / 2,
};

// Solid collision around Cal's folding chair -- merged into the shared
// `rects` obstacle list every characters/vehicles already push out of.
const CAL_SOLID_RECT = { x: CAL_POS.x - 15, y: CAL_POS.y - 13, w: 30, h: 26 };

// Rod tip sits up and to Cal's right in the source art -- the bobber floats
// a little further out past it, clear of the pier's own tip, in open water.
const BOBBER_OFFSET = { x: 108, y: -32 };

const CAL_DRAW_H = 92; // on-screen height of the whole (mostly-empty-margin) sheet frame
const CAL_FRAME_PERIOD = 0.45; // half of the ~0.9s idle<->rod-lift loop
const CAL_TRIGGER_RANGE = 95;
const CAL_LINE_HOLD_TIME = 4.5;

const CAL_LINES = [
  'VCPD DRONES ARE LISTENING TO THIS PIER...',
  'I SWEAR THAT PELICAN IS A FED',
  'NEVER TRUST SMART KEYS, STICK TO ANALOG',
  'BIG GATOR NEAR BEACH 3... STAY SHARP',
];

let calImg = null;
let calSheetCanvas = null;
let calSheetReady = false;
let calSheetFailed = false;
let calFrameW = 0;
let calFrameH = 0;

// Flood-fills in from the image's 4 edges, stripping any near-white pixel
// connected to the border -- the sheet's solid white backdrop -- to alpha 0,
// while leaving interior near-white pixels (teeth, stray highlights) alone
// since they're never touched by the fill.
function stripWhiteBackground(img) {
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0);

  const imgData = octx.getImageData(0, 0, off.width, off.height);
  const { data, width, height } = imgData;
  const visited = new Uint8Array(width * height);
  const isNearWhite = (i) => data[i] > 233 && data[i + 1] > 233 && data[i + 2] > 233;

  const stack = [];
  for (let x = 0; x < width; x++) {
    stack.push(x, 0);
    stack.push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    stack.push(0, y);
    stack.push(width - 1, y);
  }

  while (stack.length) {
    const y = stack.pop();
    const x = stack.pop();
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const idx = y * width + x;
    if (visited[idx]) continue;
    visited[idx] = 1;
    const i = idx * 4;
    if (!isNearWhite(i)) continue;
    data[i + 3] = 0;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }

  octx.putImageData(imgData, 0, 0);
  return off;
}

function loadCalSheet() {
  calImg = new Image();
  calImg.onload = () => {
    try {
      calSheetCanvas = stripWhiteBackground(calImg);
      calFrameW = Math.floor(calImg.width / 2);
      calFrameH = calImg.height;
      calSheetReady = true;
    } catch (e) {
      // Canvas pixel readback blocked (e.g. strict local file:// CORS) --
      // fall back to the procedural fisherman below instead of crashing.
      calSheetFailed = true;
    }
  };
  calImg.onerror = () => {
    calSheetFailed = true;
  };
  calImg.src = CAL_SHEET_PATH;
}
loadCalSheet();

let calWasNear = false;
let calSpeechIndex = 0;
let calSpeechTimer = 0;

export function getCalSolidRect() {
  return CAL_SOLID_RECT;
}

export function isCalSpeaking() {
  return calWasNear;
}

// Proximity/speech-bubble bookkeeping -- call once per playing frame.
// `playerPos` is whatever point the player currently controls (on foot or
// driving, see Game#playerTrackPoint) so walking OR driving within range
// both count.
export function updateCalHampton(dt, playerPos) {
  const d = dist(playerPos.x, playerPos.y, CAL_POS.x, CAL_POS.y);
  const near = d <= CAL_TRIGGER_RANGE;

  if (near) {
    if (!calWasNear) {
      calSpeechIndex = Math.floor(Math.random() * CAL_LINES.length);
      calSpeechTimer = CAL_LINE_HOLD_TIME;
    } else {
      calSpeechTimer -= dt;
      if (calSpeechTimer <= 0) {
        calSpeechIndex = (calSpeechIndex + 1) % CAL_LINES.length;
        calSpeechTimer = CAL_LINE_HOLD_TIME;
      }
    }
  }
  calWasNear = near;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Pixel speech bubble above Cal's head -- same dark-box/neon-green-border
// read as js/ui.js's HUD toast, word-wrapped across however many lines the
// current line needs.
function drawCalSpeechBubble(ctx, anchorX, anchorY) {
  ctx.save();
  ctx.font = '6px "Press Start 2P", monospace';
  const lines = wrapText(ctx, CAL_LINES[calSpeechIndex], 120);
  const lineHeight = 10;
  const padX = 8;
  const padY = 7;
  let maxW = 0;
  for (const line of lines) maxW = Math.max(maxW, ctx.measureText(line).width);
  const boxW = maxW + padX * 2;
  const boxH = lines.length * lineHeight + padY * 2;
  const boxX = anchorX - boxW / 2;
  const boxY = anchorY - boxH;

  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#2bff8f';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  ctx.beginPath();
  ctx.moveTo(anchorX - 6, anchorY);
  ctx.lineTo(anchorX + 6, anchorY);
  ctx.lineTo(anchorX, anchorY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2bff8f';
  ctx.beginPath();
  ctx.moveTo(anchorX - 6, anchorY);
  ctx.lineTo(anchorX, anchorY + 8);
  ctx.lineTo(anchorX + 6, anchorY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#eafff2';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorX, boxY + padY + lineHeight * i + lineHeight - 2);
  }
  ctx.restore();
}

// Expanding red/white ripple rings + the bobber itself, floating off the
// tip of Cal's rod -- purely a function of `time` so it needs no extra
// per-frame state.
function drawBobberAndRipples(ctx, time) {
  const bx = CAL_POS.x + BOBBER_OFFSET.x;
  const by = CAL_POS.y + BOBBER_OFFSET.y;
  const bob = Math.sin(time * 2.4) * 1.6;

  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = ((time * 0.6 + i * 0.5) % 1.5) / 1.5;
    const r = 3 + phase * 13;
    const alpha = (1 - phase) * 0.35;
    if (alpha <= 0) continue;
    ctx.strokeStyle = `rgba(230,250,255,${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(bx, by + bob, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#ff3b3b';
  ctx.beginPath();
  ctx.arc(bx, by + bob - 1.5, 3, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#f0ede0';
  ctx.beginPath();
  ctx.arc(bx, by + bob + 1.5, 3, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(bx - 0.5, by + bob - 4.5, 1, 3);
  ctx.restore();
}

// Simple procedural 8-bit fallback fisherman -- used only if the sheet
// fails to load/decode, so Cal is never just a hole in the world.
function drawCalProcedural(ctx, frame) {
  const { x, y } = CAL_POS;
  ctx.save();
  ctx.translate(x, y);

  // Folding chair.
  ctx.fillStyle = '#2f6b3f';
  ctx.fillRect(-11, -4, 22, 16);
  ctx.strokeStyle = '#1f4a2a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-11, 12); ctx.lineTo(-15, 20);
  ctx.moveTo(11, 12); ctx.lineTo(15, 20);
  ctx.moveTo(-9, -4); ctx.lineTo(-9, -16);
  ctx.moveTo(9, -4); ctx.lineTo(9, -16);
  ctx.stroke();

  // Legs + shorts.
  ctx.fillStyle = '#e3a373';
  ctx.fillRect(-7, 4, 6, 10);
  ctx.fillRect(2, 4, 6, 10);
  ctx.fillStyle = '#8a6a4e';
  ctx.fillRect(-9, -3, 18, 9);

  // Torso + head.
  ctx.fillStyle = '#2f8f6b';
  ctx.fillRect(-9, -16, 18, 14);
  ctx.fillStyle = '#e3a373';
  ctx.beginPath();
  ctx.arc(0, -21, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9b183';
  ctx.fillRect(-8, -29, 16, 6);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(-6, -23, 12, 2.5);

  // Fishing rod, angled up toward the bobber -- frame 1 lifts it a touch.
  const lift = frame === 1 ? -4 : 0;
  ctx.strokeStyle = '#4a3222';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(6, -14 + lift * 0.3);
  ctx.lineTo(BOBBER_OFFSET.x - 4, BOBBER_OFFSET.y + 4 + lift);
  ctx.stroke();

  ctx.restore();
}

export function drawCalHampton(ctx, time) {
  const frame = Math.floor(time / CAL_FRAME_PERIOD) % 2;

  drawBobberAndRipples(ctx, time);

  if (calSheetReady && calSheetCanvas) {
    const { x, y } = CAL_POS;
    const drawH = CAL_DRAW_H;
    const drawW = drawH * (calFrameW / calFrameH);
    ctx.drawImage(
      calSheetCanvas,
      frame * calFrameW, 0, calFrameW, calFrameH,
      x - drawW * 0.34, y - drawH * 0.78, drawW, drawH
    );
  } else if (calSheetFailed) {
    drawCalProcedural(ctx, frame);
  }

  if (calWasNear) {
    drawCalSpeechBubble(ctx, CAL_POS.x, CAL_POS.y - CAL_DRAW_H * 0.72);
  }
}

// ---------------------------------------------------------------------
// Brian's crop duster -- a rare, slow diagonal flyover high above the city
// ---------------------------------------------------------------------

const PLANE_FIRST_DELAY = 22;
const PLANE_INTERVAL_MIN = 110;
const PLANE_INTERVAL_MAX = 130;
const PLANE_SPEED = 150;
const PLANE_MARGIN = 220;
const PLANE_SHADOW_OFFSET = { x: 58, y: 55 };

let plane = null;
let planeElapsed = 0;
let nextPlaneAt = PLANE_FIRST_DELAY;

function spawnPlane() {
  const diagonals = [
    { from: { x: -PLANE_MARGIN, y: -PLANE_MARGIN }, to: { x: CITY_WIDTH + PLANE_MARGIN, y: CITY_HEIGHT + PLANE_MARGIN } },
    { from: { x: CITY_WIDTH + PLANE_MARGIN, y: -PLANE_MARGIN }, to: { x: -PLANE_MARGIN, y: CITY_HEIGHT + PLANE_MARGIN } },
  ];
  const path = randChoice(diagonals);
  const dx = path.to.x - path.from.x;
  const dy = path.to.y - path.from.y;
  const totalDist = Math.hypot(dx, dy);
  plane = {
    x: path.from.x,
    y: path.from.y,
    vx: (dx / totalDist) * PLANE_SPEED,
    vy: (dy / totalDist) * PLANE_SPEED,
    angle: Math.atan2(dy, dx),
    totalDist,
    traveled: 0,
  };
}

export function updatePlaneFlyover(dt) {
  planeElapsed += dt;
  if (!plane && planeElapsed >= nextPlaneAt) {
    spawnPlane();
    nextPlaneAt = planeElapsed + randRange(PLANE_INTERVAL_MIN, PLANE_INTERVAL_MAX);
  }
  if (plane) {
    const step = Math.hypot(plane.vx, plane.vy) * dt;
    plane.x += plane.vx * dt;
    plane.y += plane.vy * dt;
    plane.traveled += step;
    if (plane.traveled >= plane.totalDist) plane = null;
  }
}

// True while the plane is live, for the audio layer's distance-based prop
// hum (see Game#computePlaneProximity / audio.js#updatePlaneHum).
export function getPlanePosition() {
  return plane ? { x: plane.x, y: plane.y } : null;
}

export function drawPlaneFlyover(ctx, time) {
  if (!plane) return;
  drawCropDusterShadow(ctx, plane.x + PLANE_SHADOW_OFFSET.x, plane.y + PLANE_SHADOW_OFFSET.y, plane.angle, time);
  drawCropDuster(ctx, plane.x, plane.y, plane.angle, time);
}

// ---------------------------------------------------------------------
// Shared lifecycle
// ---------------------------------------------------------------------

// Called from Game#initWorld -- resets both eggs' scheduling/state for a
// fresh game (new run after Busted/Wasted, or picking a driver again).
export function resetEasterEggs() {
  plane = null;
  planeElapsed = 0;
  nextPlaneAt = PLANE_FIRST_DELAY;
  calWasNear = false;
  calSpeechIndex = 0;
  calSpeechTimer = 0;
}

export function updateEasterEggs(dt, playerPos) {
  updateCalHampton(dt, playerPos);
  updatePlaneFlyover(dt);
}
