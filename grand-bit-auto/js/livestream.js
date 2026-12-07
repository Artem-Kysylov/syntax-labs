// Grand Bit Auto VI :: retro "LIVE" smartphone stream reaction widget
//
// A GTA6-style gag overlay: whenever something chaotic happens near the
// player (a VCPD cruiser blows up, the Wanted Level hits 3 stars, an
// alligator/drive-by/beach-chaos moment kicks off), a stranger's phone is
// supposedly livestreaming it -- an 8-bit vertical phone card pops onto the
// right side of the HUD with a pulsing LIVE badge, a climbing viewer count,
// an auto-scrolling pixel chat feed, and rising reaction emoji. Purely
// cosmetic, entirely self-contained (one module-level singleton, same
// pattern as js/audio.js): Game just calls triggerLiveStream(category) from
// wherever the chaos happens and updateLiveStream/drawLiveStream every frame.

import { CANVAS_WIDTH } from './constants.js';
import { randRange, randChoice } from './utils.js';
import { playNotify } from './audio.js';

// ---------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------

const STREAM_LIFETIME = 7; // seconds visible before auto-dismiss
const DISMISS_DURATION = 0.5; // slide/fade-out duration
const COOLDOWN = 12; // seconds between one stream ending and the next starting
const CHAT_INTERVAL = [0.9, 1.4]; // new chat line every this-many seconds
const EMOJI_INTERVAL = [0.35, 0.65]; // new floating reaction every this-many seconds
const MAX_EMOJIS = 14;
const VISIBLE_CHAT_LINES = 4;

const PHONE_W = 210;
const PHONE_H = 245;
// Right-side column, clear of the top-right Wanted/Weapon/minimap HUD
// cluster (which bottoms out well above this) and far above the bottom
// edge -- see js/ui.js (stars/weapon boxes) and js/map.js#drawMinimap.
const PHONE_X = CANVAS_WIDTH - PHONE_W - 18;
const PHONE_Y = 240;

const HANDLES = ['@vice_witness', '@leonida_clips', '@beach_cam_vc'];

const CHAT_NAME_POOL = [
  { name: 'xXvice_fanXx', color: '#ff2bd6' },
  { name: 'ClipFarmer99', color: '#00eaff' },
  { name: 'LeonidaLurker', color: '#ffcc00' },
  { name: 'SunCoastSim', color: '#2bff8f' },
  { name: '808_BeachBum', color: '#ff8a1e' },
  { name: 'ViceTeaSpiller', color: '#ff5050' },
  { name: 'mod_clownshoes', color: '#9ad9ff' },
  { name: 'NotARealCop', color: '#c792ff' },
];

const CATEGORIES = {
  cruiser: {
    headlines: ['VCPD CRUISER WRECKED?!', 'COP CAR GOES BOOM!!'],
    chat: [
      'NO WAY THEY JUST BLEW UP A COP CAR',
      'ONLY IN LEONIDA \u{1F480}',
      'WASTED BUDGET LOL',
      'VCPD NEEDS BACKUP RN',
      'THAT CRUISER IS TOAST',
      'INSURANCE CLAIM OF THE CENTURY',
    ],
  },
  wanted3: {
    headlines: ['3-STAR MANHUNT LIVE', 'VCPD FULL PURSUIT!!'],
    chat: [
      'COPS EVERYWHERE RN',
      'RUN RUN RUN',
      'THIS IS LITERALLY A MOVIE SCENE',
      'CHOPPER INCOMING???',
      '3 STARS ALREADY LMAO',
      'VCPD CANT CATCH THEM',
    ],
  },
  chaos: {
    headlines: ['NORMAL DAY IN VICE CITY', 'LEONIDA BEING LEONIDA'],
    chat: [
      'GATOR SZN IS WILD',
      'ONLY IN VICE BEACH',
      'BRO GOT CHOMPED LMAOO',
      'TOURIST TRAP FR FR',
      'DRIVE-BY ON MAIN STREET??',
      'THIS CITY IS UNHINGED',
    ],
  },
};

// ---------------------------------------------------------------------
// Module state -- one stream at a time, same singleton pattern as audio.js.
// ---------------------------------------------------------------------

let active = null;
let cooldownRemaining = 0;

function formatViewers(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${Math.floor(n)}`;
}

// 8x8-ish pixel bitmaps for the three reaction icons -- drawn with filled
// squares (same crisp-pixel read as the rest of the HUD) instead of relying
// on the system emoji font inside a retro canvas widget.
const ICON_BITMAPS = {
  heart: {
    color: '#ff3b6b',
    rows: [
      '.##.##.',
      '#######',
      '#######',
      '.#####.',
      '..###..',
      '...#...',
    ],
  },
  fire: {
    color: '#ff8a1e',
    rows: [
      '..#....',
      '.###...',
      '.##.#..',
      '#####..',
      '#####..',
      '.###...',
    ],
  },
  skull: {
    color: '#e6e6f0',
    rows: [
      '.####..',
      '######.',
      '##..##.',
      '######.',
      '.##.#..',
      '..##...',
    ],
  },
};
const ICON_KEYS = Object.keys(ICON_BITMAPS);

function drawIcon(ctx, key, x, y, px) {
  const bmp = ICON_BITMAPS[key];
  ctx.fillStyle = bmp.color;
  for (let r = 0; r < bmp.rows.length; r++) {
    const row = bmp.rows[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') ctx.fillRect(x + c * px, y + r * px, px, px);
    }
  }
}

// ---------------------------------------------------------------------
// Trigger / lifecycle
// ---------------------------------------------------------------------

// Starts a new stream for `category` ('cruiser' | 'wanted3' | 'chaos') if
// nothing's currently live and the cooldown (zero right at game start, so
// the very first big event always fires immediately) has elapsed. Returns
// whether it actually started one.
export function triggerLiveStream(category) {
  if (active || cooldownRemaining > 0) return false;
  const def = CATEGORIES[category];
  if (!def) return false;

  active = {
    category,
    headline: randChoice(def.headlines),
    handle: randChoice(HANDLES),
    age: 0,
    dismissing: false,
    dismissStart: 0,
    viewers: randRange(800, 1800),
    viewerTarget: randRange(12000, 19500),
    chatPool: def.chat,
    chat: [],
    chatTimer: randRange(CHAT_INTERVAL[0], CHAT_INTERVAL[1]),
    emojis: [],
    emojiTimer: 0,
  };
  pushChatLine(active);
  try {
    playNotify();
  } catch (e) {
    // AudioManager unavailable -- the widget still works silently.
  }
  return true;
}

function pushChatLine(stream) {
  const entry = randChoice(CHAT_NAME_POOL);
  stream.chat.push({ name: entry.name, color: entry.color, text: randChoice(stream.chatPool) });
  if (stream.chat.length > VISIBLE_CHAT_LINES + 2) stream.chat.shift();
}

export function resetLiveStream() {
  active = null;
  cooldownRemaining = 0;
}

export function isLiveStreamActive() {
  return !!active;
}

// ---------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------

export function updateLiveStream(dt) {
  if (cooldownRemaining > 0) cooldownRemaining -= dt;
  if (!active) return;

  active.age += dt;

  // Viewer count climbs fast early, settling as the clip "goes viral".
  const lifeFrac = Math.min(active.age / STREAM_LIFETIME, 1);
  const eased = 1 - (1 - lifeFrac) * (1 - lifeFrac);
  active.viewers = randRange(800, 1800) * (1 - eased) + active.viewerTarget * eased
    + Math.sin(active.age * 11) * 18; // a little live tick-jitter

  if (!active.dismissing) {
    active.chatTimer -= dt;
    if (active.chatTimer <= 0) {
      pushChatLine(active);
      active.chatTimer = randRange(CHAT_INTERVAL[0], CHAT_INTERVAL[1]);
    }

    active.emojiTimer -= dt;
    if (active.emojiTimer <= 0 && active.emojis.length < MAX_EMOJIS) {
      active.emojis.push({
        key: randChoice(ICON_KEYS),
        x: randRange(0.1, 0.9),
        y: 1,
        drift: randRange(-0.12, 0.12),
        speed: randRange(0.35, 0.55),
        life: 1,
      });
      active.emojiTimer = randRange(EMOJI_INTERVAL[0], EMOJI_INTERVAL[1]);
    }
  }

  for (let i = active.emojis.length - 1; i >= 0; i--) {
    const e = active.emojis[i];
    e.y -= e.speed * dt;
    e.x += e.drift * dt;
    e.life -= dt * 0.7;
    if (e.y < -0.1 || e.life <= 0) active.emojis.splice(i, 1);
  }

  if (!active.dismissing && active.age >= STREAM_LIFETIME) {
    active.dismissing = true;
    active.dismissStart = active.age;
  }

  if (active.dismissing && active.age - active.dismissStart >= DISMISS_DURATION) {
    active = null;
    cooldownRemaining = COOLDOWN;
  }
}

// ---------------------------------------------------------------------
// Draw
// ---------------------------------------------------------------------

export function drawLiveStream(ctx) {
  if (!active) return;

  // Slide-in from the right on spawn, slide back out on dismiss -- both
  // eased the same way, just mirrored.
  const dismissT = active.dismissing ? clamp01((active.age - active.dismissStart) / DISMISS_DURATION) : 0;
  const introT = clamp01(active.age / 0.35);
  const slide = (1 - introT) * 40 + dismissT * 60;
  const alpha = active.dismissing ? 1 - dismissT : Math.min(introT * 1.4, 1);

  const x = PHONE_X + slide;
  const y = PHONE_Y;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Frame
  ctx.fillStyle = '#0d0818';
  ctx.fillRect(x, y, PHONE_W, PHONE_H);
  ctx.strokeStyle = '#ff2bd6';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, PHONE_W, PHONE_H);
  ctx.strokeStyle = 'rgba(0,234,255,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 3, PHONE_W - 6, PHONE_H - 6);

  // Screen notch
  ctx.fillStyle = '#05030c';
  ctx.fillRect(x + PHONE_W / 2 - 14, y + 5, 28, 4);

  const padX = 10;
  let cy = y + 16;

  // LIVE badge + viewer count
  const pulse = 0.55 + Math.sin(active.age * 9) * 0.45;
  ctx.fillStyle = `rgba(255,43,43,${0.6 + pulse * 0.4})`;
  ctx.beginPath();
  ctx.arc(x + padX + 4, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff2b2b';
  ctx.fillText('LIVE', x + padX + 12, cy + 3);

  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(`${formatViewers(active.viewers)} WATCHING`, x + PHONE_W - padX, cy + 3);

  // Handle
  cy += 16;
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9ad9ff';
  ctx.fillText(active.handle, x + padX, cy);

  // Headline banner
  cy += 14;
  const headlineH = 28;
  ctx.fillStyle = 'rgba(255,43,214,0.18)';
  ctx.fillRect(x + padX - 2, cy - 11, PHONE_W - (padX - 2) * 2, headlineH);
  ctx.strokeStyle = 'rgba(255,43,214,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + padX - 2, cy - 11, PHONE_W - (padX - 2) * 2, headlineH);
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffcc00';
  wrapText(ctx, active.headline, x + padX, cy, PHONE_W - padX * 2, 10);

  // "Video" viewport -- a dark rectangle with the rising reaction emoji
  // along its right edge, standing in for the actual stream footage.
  const viewportY = cy + headlineH + 4;
  const viewportH = 78;
  ctx.fillStyle = '#140d24';
  ctx.fillRect(x + padX - 2, viewportY, PHONE_W - (padX - 2) * 2, viewportH);
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.strokeRect(x + padX - 2, viewportY, PHONE_W - (padX - 2) * 2, viewportH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + padX - 2, viewportY, PHONE_W - (padX - 2) * 2, viewportH);
  ctx.clip();
  for (const e of active.emojis) {
    const ex = x + padX - 2 + e.x * (PHONE_W - (padX - 2) * 2);
    const ey = viewportY + viewportH - e.y * (viewportH + 20);
    ctx.save();
    ctx.globalAlpha = alpha * clamp01(e.life);
    drawIcon(ctx, e.key, ex - 5, ey - 5, 1.6);
    ctx.restore();
  }
  ctx.restore();

  // Chat feed -- newest line at the bottom, older ones fade upward.
  const chatY = viewportY + viewportH + 12;
  const chatLines = active.chat.slice(-VISIBLE_CHAT_LINES);
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  chatLines.forEach((line, i) => {
    const ly = chatY + i * 14;
    ctx.save();
    ctx.globalAlpha = alpha * (0.45 + (i / Math.max(1, chatLines.length - 1)) * 0.55);
    ctx.fillStyle = line.color;
    ctx.fillText(line.name, x + padX, ly);
    ctx.fillStyle = '#e6e6f0';
    const nameW = ctx.measureText(`${line.name} `).width;
    ctx.fillText(truncate(ctx, line.text, PHONE_W - padX * 2 - nameW), x + padX + nameW, ly);
    ctx.restore();
  });

  ctx.restore();
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function truncate(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}..`).width > maxWidth) out = out.slice(0, -1);
  return `${out}..`;
}

// Simple greedy word-wrap for the headline banner, up to 2 lines.
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let lineY = y;
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
      lines += 1;
      if (lines >= 2) return;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, lineY);
}
