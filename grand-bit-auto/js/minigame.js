// Grand Bit Auto VI :: "KEY CLONER" hijack mini-game for locked vehicles
// Redesigned to be sequential (one row at a time) with clear feedback.

import {
  CANVAS_WIDTH, CANVAS_HEIGHT, KEY_CLONER_TIME_LIMIT, KEY_CLONER_ZONE_WIDTH,
  KEY_CLONER_SOLVE_BONUS, KEY_CLONER_MISS_PENALTY,
} from './constants.js';
import { Dir } from './input.js';
import { clamp, randRange } from './utils.js';
import { playClick, playTone, playPickup, playError } from './audio.js';

// Fixed sequence, shown as "1. [W]  2. [A]  3. [S]  4. [D]"
const DIR_ORDER = [Dir.UP, Dir.LEFT, Dir.DOWN, Dir.RIGHT];
const DIR_GLYPH = { [Dir.UP]: 'W', [Dir.DOWN]: 'S', [Dir.LEFT]: 'A', [Dir.RIGHT]: 'D' };

// Physical key -> direction, keyed off e.code so it's unaffected by OS
// keyboard layout (Cyrillic, etc.) or CapsLock, which e.key is not.
const CODE_TO_DIR = {
  KeyW: Dir.UP, ArrowUp: Dir.UP,
  KeyA: Dir.LEFT, ArrowLeft: Dir.LEFT,
  KeyS: Dir.DOWN, ArrowDown: Dir.DOWN,
  KeyD: Dir.RIGHT, ArrowRight: Dir.RIGHT,
};

function playMissThud() {
  playTone(140, 0.12, 'sawtooth', 0.12);
}

export class KeyClonerGame {
  constructor(vehicleName, hacker = null) {
    this.vehicleName = vehicleName;
    // Jason's tech perk widens every green zone and adds flat time -- other
    // drivers (Lucia, a passed-in null) get the base, unmodified rules.
    const def = hacker && hacker.def ? hacker.def : {};
    const zoneMult = def.keyClonerZoneMultiplier ?? 1;
    const timeBonus = def.keyClonerTimeBonus ?? 0;
    this.zoneWidth = KEY_CLONER_ZONE_WIDTH * zoneMult;
    this.timeLimit = KEY_CLONER_TIME_LIMIT + timeBonus;
    this.timeRemaining = this.timeLimit;
    this.finished = false;
    this.success = false;
    this.activeIndex = 0;
    this.lastCode = null;
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onTouch = this._onTouch.bind(this);
    this.bars = DIR_ORDER.map((dir, i) => ({
      dir,
      speed: randRange(1.6, 2.4),
      phase: randRange(0, Math.PI * 2),
      pos: 0,
      zoneCenter: randRange(0.3, 0.7),
      solved: false,
      t: 0,
      flashTimer: 0,
      missTimer: 0,
      missCooldown: 0,
      pressFlash: 0,
    }));
  }

  get activeBar() {
    return this.bars[this.activeIndex];
  }

  // Bypasses js/input.js entirely: a dedicated window-level listener owned
  // by this instance, so the Key Cloner can never be starved by frame-order
  // issues or stale held/justPressed state in the shared InputManager. The
  // touch listener rides along the same lifecycle -- on mobile there's no
  // WASD/arrows to hit the signal with, so any tap on the minigame overlay
  // acts as a direct press of whichever direction is currently active,
  // keeping locked vehicles (and Mission 1) fully completable without a
  // physical keyboard.
  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('touchstart', this._onTouch, { passive: false });
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('touchstart', this._onTouch);
  }

  _onKeyDown(e) {
    const dir = CODE_TO_DIR[e.code];
    if (!dir) return;
    e.preventDefault();
    this.lastCode = e.code;
    this.handleDirPress(dir);
  }

  _onTouch(e) {
    e.preventDefault();
    const bar = this.activeBar;
    if (!bar) return;
    this.lastCode = `TAP[${DIR_GLYPH[bar.dir]}]`;
    this.handleDirPress(bar.dir);
  }

  update(dt) {
    if (this.finished) return;
    this.timeRemaining -= dt;

    const bar = this.activeBar;
    if (bar && !bar.solved) {
      bar.t += dt;
      bar.pos = (Math.sin(bar.t * bar.speed + bar.phase) + 1) / 2;
      if (bar.flashTimer > 0) bar.flashTimer -= dt;
      if (bar.missTimer > 0) bar.missTimer -= dt;
      if (bar.missCooldown > 0) bar.missCooldown -= dt;
      if (bar.pressFlash > 0) bar.pressFlash -= dt;
    }

    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this.finish(false);
    }
  }

  handleDirPress(dir) {
    if (this.finished) return;
    const bar = this.activeBar;
    if (!bar || bar.dir !== dir) return;

    // Fires on every expected-key press, hit or miss, so the player always
    // sees that their input was registered -- independent of whether it landed.
    bar.pressFlash = 0.12;

    const dMin = bar.zoneCenter - this.zoneWidth / 2;
    const dMax = bar.zoneCenter + this.zoneWidth / 2;

    if (bar.pos >= dMin && bar.pos <= dMax) {
      bar.solved = true;
      bar.flashTimer = 0.35;
      playClick(420 + this.activeIndex * 110);
      this.timeRemaining = Math.min(this.timeLimit, this.timeRemaining + KEY_CLONER_SOLVE_BONUS);
      this.activeIndex += 1;
      if (this.activeIndex >= this.bars.length) {
        this.finish(true);
      }
    } else if (bar.missCooldown <= 0) {
      // Debounced so a frantic mash only nudges the timer once per beat,
      // rather than compounding into an unwinnable drain.
      bar.missTimer = 0.2;
      bar.missCooldown = 0.3;
      this.timeRemaining = Math.max(0, this.timeRemaining - KEY_CLONER_MISS_PENALTY);
      playMissThud();
    }
  }

  finish(success) {
    this.finished = true;
    this.success = success;
    if (success) playPickup();
    else playError();
  }

  draw(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,3,14,0.82)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const panelW = 440;
    const panelH = 300;
    const px = CANVAS_WIDTH / 2 - panelW / 2;
    const py = CANVAS_HEIGHT / 2 - panelH / 2;

    ctx.fillStyle = 'rgba(15,10,30,0.95)';
    ctx.fillRect(px, py, panelW, panelH);
    ctx.strokeStyle = '#ff2bd6';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, panelW, panelH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff2bd6';
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.fillText('KEY CLONER', CANVAS_WIDTH / 2, py + 32);

    ctx.font = '8px "Press Start 2P", monospace';
    ctx.fillStyle = '#9ad9ff';
    ctx.fillText(`HIJACKING: ${this.vehicleName.toUpperCase()}`, CANVAS_WIDTH / 2, py + 52);

    const barW = panelW - 120;
    const barX = CANVAS_WIDTH / 2 - barW / 2;
    const startY = py + 74;
    const rowH = 40;
    const barH = 18;

    this.bars.forEach((bar, i) => {
      const y = startY + i * rowH;
      const isActive = i === this.activeIndex && !this.finished;
      const isDone = bar.solved;
      const isFuture = !isActive && !isDone;

      // Step label "1.", "2.", ...
      ctx.font = '10px "Press Start 2P", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = isActive ? '#ffffff' : isDone ? '#50ffa0' : '#5a5570';
      ctx.fillText(`${i + 1}.`, barX - 34, y + barH / 2 + 4);

      // Key glyph badge
      ctx.strokeStyle = isActive ? '#00eaff' : isDone ? '#50ffa0' : '#4a4660';
      ctx.lineWidth = isActive ? 2.4 : 1.2;
      ctx.strokeRect(barX - 26, y - 3, 20, barH + 6);
      ctx.font = '11px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isActive ? '#00eaff' : isDone ? '#50ffa0' : '#5a5570';
      ctx.fillText(DIR_GLYPH[bar.dir], barX - 16, y + barH / 2 + 4);

      // Bar track
      ctx.globalAlpha = isFuture ? 0.35 : 1;
      ctx.strokeStyle = isActive ? '#00eaff' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = isActive ? 2 : 1;
      ctx.strokeRect(barX, y, barW, barH);

      // Press-registered flash: fires for any expected-key press (hit or
      // miss) so input feels acknowledged even before the hit/miss color
      // lands, independent of the per-row position.
      if (bar.pressFlash > 0) {
        const t = bar.pressFlash / 0.12;
        ctx.fillStyle = `rgba(255,255,255,${0.35 * t})`;
        ctx.fillRect(barX, y, barW, barH);
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * t})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(barX - 2, y - 2, barW + 4, barH + 4);
      }

      const zoneX = barX + (bar.zoneCenter - this.zoneWidth / 2) * barW;
      const zoneW = this.zoneWidth * barW;

      if (isDone) {
        ctx.fillStyle = bar.flashTimer > 0
          ? `rgba(80,255,160,${0.6 + Math.sin(bar.flashTimer * 40) * 0.4})`
          : 'rgba(80,255,160,0.85)';
        ctx.fillRect(barX, y, barW, barH);
      } else {
        ctx.fillStyle = isActive ? 'rgba(80,255,160,0.45)' : 'rgba(0,234,255,0.2)';
        if (bar.missTimer > 0) ctx.fillStyle = 'rgba(255,60,60,0.5)';
        ctx.fillRect(zoneX, y, zoneW, barH);

        if (isActive) {
          const markerX = barX + bar.pos * barW;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(markerX - 2, y - 4, 4, barH + 8);
        }
      }
      ctx.globalAlpha = 1;
    });

    // Active prompt
    const activeBar = this.activeBar;
    if (activeBar && !this.finished) {
      const promptPulse = 0.7 + Math.sin(Date.now() / 140) * 0.3;
      ctx.font = '9px "Press Start 2P", monospace';
      ctx.fillStyle = `rgba(255,204,0,${promptPulse})`;
      ctx.textAlign = 'center';
      ctx.fillText(
        `PRESS [${DIR_GLYPH[activeBar.dir]}] INSIDE THE GREEN ZONE`,
        CANVAS_WIDTH / 2,
        startY + this.bars.length * rowH + 10
      );
    }

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = 'rgba(154,217,255,0.65)';
    ctx.textAlign = 'center';
    ctx.fillText(`INPUT: ${this.lastCode || '--'}`, CANVAS_WIDTH / 2, py + panelH - 42);

    const timeFrac = clamp(this.timeRemaining / this.timeLimit, 0, 1);
    const ty = py + panelH - 34;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.strokeRect(barX, ty, barW, 10);
    ctx.fillStyle = timeFrac < 0.3 ? '#ff3b3b' : '#ffcc00';
    ctx.fillRect(barX, ty, barW * timeFrac, 10);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.fillStyle = '#cfcfe0';
    ctx.textAlign = 'center';
    ctx.fillText('HIT EACH SIGNAL IN ORDER WITH WASD / ARROWS', CANVAS_WIDTH / 2, py + panelH - 12);

    ctx.restore();
  }
}
