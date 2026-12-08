// Grand Bit Auto VI :: title screen, character select, and HUD overlays

import { CANVAS_WIDTH, CANVAS_HEIGHT, CHARACTERS, WANTED_MAX_STARS, WEAPONS, RADIO_BANNER_FADE } from './constants.js';
import { drawGlow, clamp } from './utils.js';
import { SPRITE_FRAMES, drawSpriteFrame, isSheetReady } from './sprites.js';
import { isMuted } from './audio.js';

const STAT_ORDER = ['DRIVING', 'HACKING', 'SPEED', 'COMBAT'];

// Draws a character's bust portrait into a (cx, topY, boxH)-tall slot --
// the real pixel-art sprite once its sheet has loaded, the original
// procedural chibi bust as a fallback before then.
function drawCharacterBust(ctx, charId, def, cx, topY, boxH) {
  const frameSet = SPRITE_FRAMES[charId];
  if (frameSet && isSheetReady(charId)) {
    const bust = frameSet.portraitBust;
    const drawH = boxH;
    const drawW = drawH * (bust.w / bust.h);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawSpriteFrame(ctx, charId, bust, cx - drawW / 2, topY, drawW, drawH);
    ctx.restore();
    return;
  }
  const scale = boxH / 140;
  drawPortrait(ctx, def, cx, topY + boxH * 0.72, scale);
}

// Five-pip stat row: a label on the left, five filled/empty squares on the
// right rating it out of 5.
function drawStatBars(ctx, x, y, stats, color) {
  const pipSize = 11;
  const pipGap = 4;
  const rowH = 22;
  const labelW = 78;
  ctx.save();
  STAT_ORDER.forEach((key, i) => {
    const ry = y + i * rowH;
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfcfe0';
    ctx.fillText(key, x, ry + 8);
    for (let p = 0; p < 5; p++) {
      const px = x + labelW + p * (pipSize + pipGap);
      ctx.fillStyle = p < stats[key] ? color : 'rgba(255,255,255,0.14)';
      ctx.fillRect(px, ry, pipSize, pipSize);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px, ry, pipSize, pipSize);
    }
  });
  ctx.restore();
}

function drawPerkCallouts(ctx, x, y, perks) {
  ctx.save();
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcc00';
  perks.forEach((perk, i) => {
    ctx.fillText(`* ${perk}`, x, y + i * 15);
  });
  ctx.restore();
}

function drawPortrait(ctx, def, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 46, 26, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = def.pants;
  ctx.fillRect(-14, 10, 28, 30);
  ctx.fillStyle = def.shirt;
  ctx.fillRect(-17, -22, 34, 32);
  ctx.fillStyle = def.skin;
  ctx.beginPath();
  ctx.arc(0, -38, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = def.hair;
  ctx.beginPath();
  ctx.arc(0, -44, 16, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  ctx.arc(-5, -38, 2.4, 0, Math.PI * 2);
  ctx.arc(5, -38, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawTitleScreen(ctx, time, isTouch = false) {
  ctx.fillStyle = '#0c0718';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const gridColor = 'rgba(255, 0, 170, 0.18)';
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const y = CANVAS_HEIGHT * 0.6 + i * 14;
    const spread = (y - CANVAS_HEIGHT * 0.6) * 1.4;
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH / 2 - spread, y);
    ctx.lineTo(CANVAS_WIDTH / 2 + spread, y);
    ctx.stroke();
  }

  drawGlow(ctx, CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.32, 260, 'rgba(255,0,170,0.25)');
  drawGlow(ctx, CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.32, 160, 'rgba(0,234,255,0.2)');

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '40px "Press Start 2P", monospace';
  const bounce = Math.sin(time * 1.5) * 3;
  ctx.fillStyle = '#ff2bd6';
  ctx.fillText('GRAND BIT', CANVAS_WIDTH / 2 + 2, CANVAS_HEIGHT * 0.3 + 2 + bounce);
  ctx.fillStyle = '#00eaff';
  ctx.fillText('GRAND BIT', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.3 + bounce);
  ctx.fillStyle = '#ffcc00';
  ctx.font = '40px "Press Start 2P", monospace';
  ctx.fillText('AUTO VI', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.3 + 52 + bounce);
  ctx.restore();

  if (Math.sin(time * 4) > -0.2) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(isTouch ? 'TAP TO START' : 'PRESS START', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.72);
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.fillStyle = '#9a8fc0';
  if (!isTouch) ctx.fillText('[ENTER] OR [SPACE]', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.72 + 26);
  ctx.fillText('VICE DISTRICT -- PHASE 1', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 24);
  ctx.restore();
}

export function drawCharSelect(ctx, selectedIndex, time, isTouch = false) {
  ctx.fillStyle = '#0c0718';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '20px "Press Start 2P", monospace';
  ctx.fillStyle = '#00eaff';
  ctx.fillText('CHOOSE YOUR DRIVER', CANVAS_WIDTH / 2, 50);
  ctx.restore();

  const defs = [CHARACTERS.jason, CHARACTERS.lucia];
  const panelW = 480;
  const panelH = 580;
  const panelY = 68;
  const panelXs = [CANVAS_WIDTH / 2 - panelW - 20, CANVAS_WIDTH / 2 + 20];

  defs.forEach((def, i) => {
    const px = panelXs[i];
    const cx = px + panelW / 2;
    const isSelected = i === selectedIndex;
    const pulse = isSelected ? 0.6 + Math.sin(time * 4) * 0.4 : 0;
    const accent = isSelected ? '#00eaff' : '#5a5570';

    if (isSelected) drawGlow(ctx, cx, panelY + panelH / 2, 260, `rgba(0,234,255,${0.18 + pulse * 0.1})`);

    ctx.save();
    ctx.fillStyle = 'rgba(12,9,24,0.78)';
    ctx.fillRect(px, panelY, panelW, panelH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = isSelected ? 3 : 1.4;
    ctx.strokeRect(px, panelY, panelW, panelH);
    ctx.restore();

    drawCharacterBust(ctx, def.id, def, cx, panelY + 16, 184);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.fillStyle = isSelected ? '#ffcc00' : '#9a8fc0';
    ctx.fillText(def.name, cx, panelY + 232);
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.fillStyle = '#9a8fc0';
    ctx.fillText(def.tagline, cx, panelY + 250);
    ctx.restore();

    const statsX = px + 48;
    drawStatBars(ctx, statsX, panelY + 284, def.stats, isSelected ? '#00eaff' : '#7a7490');
    drawPerkCallouts(ctx, px + 30, panelY + 420, def.perks);

    if (isSelected) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.fillStyle = `rgba(0,234,255,${0.6 + pulse * 0.4})`;
      ctx.fillText('SELECTED', cx, panelY + panelH - 16);
      ctx.restore();
    }
  });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '9px "Press Start 2P", monospace';
  ctx.fillStyle = '#cfcfe0';
  ctx.fillText(
    isTouch ? 'TAP A DRIVER TO START' : '[A/D] OR [ARROWS] TO CHOOSE   --   [ENTER] TO CONFIRM',
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT - 36
  );
  const other = defs[1 - selectedIndex];
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText(`${other.name} WILL RIDE SHOTGUN AS YOUR AI PARTNER`, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 16);
  ctx.restore();
}

// A single 5-point star path centered at (x, y) with "radius" s.
function drawStarIcon(ctx, x, y, s, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const a2 = a + Math.PI / 5;
    const ox = x + Math.cos(a) * s;
    const oy = y + Math.sin(a) * s;
    const ix = x + Math.cos(a2) * s * 0.42;
    const iy = y + Math.sin(a2) * s * 0.42;
    if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Top-right Wanted Level HUD: WANTED_MAX_STARS pips, dimmed gray at 0,
// glowing gold per active star -- and once the player's slipped every
// cop/cruiser's detection radius (game.wantedClearTimer > 0), every lit
// star blinks for the rest of the ~12s escape window instead of glowing
// steady, so the player can see the cooldown is live.
function drawWantedStars(ctx, game) {
  const stars = game.wantedStars || 0;
  const size = 15;
  const gap = 5;
  const totalW = WANTED_MAX_STARS * size + (WANTED_MAX_STARS - 1) * gap;
  const padX = 12;
  const padY = 8;
  const boxW = totalW + padX * 2;
  const boxH = size + padY * 2;
  const x0 = CANVAS_WIDTH - boxW - 10;
  const y0 = 10;

  ctx.save();
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(x0, y0, boxW, boxH);
  ctx.strokeStyle = stars > 0 ? '#ffcc00' : '#4a4660';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, y0, boxW, boxH);

  const escaping = game.wantedClearTimer > 0;
  const blinkOn = !escaping || Math.floor(game.time * 6) % 2 === 0;

  for (let i = 0; i < WANTED_MAX_STARS; i++) {
    const sx = x0 + padX + i * (size + gap) + size / 2;
    const sy = y0 + boxH / 2;
    const active = i < stars;
    let color = 'rgba(255,255,255,0.14)';
    if (active) color = blinkOn ? '#ffcc00' : 'rgba(255,204,0,0.2)';
    drawStarIcon(ctx, sx, sy, size * 0.52, color);
    if (active && blinkOn) drawGlow(ctx, sx, sy, 16, 'rgba(255,204,0,0.4)');
  }
  ctx.restore();
}

// A tiny 8-bit silhouette for the active weapon -- a fist for unarmed, a
// stubby pistol, a longer SMG with a stick-down magazine, or a wide-barreled
// pump shotgun with a visible foregrip.
function drawWeaponIcon(ctx, id, x, y, s, color) {
  ctx.save();
  ctx.fillStyle = color;
  switch (id) {
    case 'pistol':
      ctx.fillRect(x - s * 0.45, y - s * 0.12, s * 0.75, s * 0.24);
      ctx.fillRect(x - s * 0.08, y - s * 0.12, s * 0.22, s * 0.46);
      break;
    case 'smg':
      ctx.fillRect(x - s * 0.5, y - s * 0.12, s, s * 0.22);
      ctx.fillRect(x - s * 0.1, y - s * 0.12, s * 0.2, s * 0.48);
      ctx.fillRect(x + s * 0.28, y - s * 0.3, s * 0.2, s * 0.18);
      break;
    case 'shotgun':
      ctx.fillRect(x - s * 0.55, y - s * 0.16, s * 1.05, s * 0.3);
      ctx.fillRect(x - s * 0.2, y - s * 0.16, s * 0.3, s * 0.5);
      ctx.fillRect(x - s * 0.5, y + s * 0.02, s * 0.3, s * 0.18);
      break;
    default:
      ctx.beginPath();
      ctx.arc(x, y, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

// Weapon + ammo readout -- stacks directly beneath the Wanted Stars box
// (same width/x-offset), showing the active character's current loadout
// and how much ammo is left (infinity glyph for the Pistol's reserve).
function drawWeaponHUD(ctx, game) {
  const active = game.characters[game.activeIndex];
  const w = WEAPONS[active.weapon] || WEAPONS.unarmed;

  const starSize = 15;
  const starGap = 5;
  const totalW = WANTED_MAX_STARS * starSize + (WANTED_MAX_STARS - 1) * starGap;
  const padX = 12;
  const boxW = totalW + padX * 2;
  const boxH = 36;
  const x0 = CANVAS_WIDTH - boxW - 10;
  const wantedBoxH = starSize + 8 * 2;
  const y0 = 10 + wantedBoxH + 6;

  ctx.save();
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(x0, y0, boxW, boxH);
  ctx.strokeStyle = '#00eaff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, y0, boxW, boxH);

  drawWeaponIcon(ctx, active.weapon, x0 + 20, y0 + boxH / 2, 20, '#ffffff');

  ctx.textAlign = 'left';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(w.name, x0 + 42, y0 + 16);

  let ammoText = '';
  if (w.id === 'smg') ammoText = `AMMO ${active.ammo.smg ?? w.startAmmo}`;
  else if (w.id === 'shotgun') ammoText = `AMMO ${active.ammo.shotgun ?? w.startAmmo}`;
  else if (w.id === 'pistol') ammoText = 'AMMO INF';
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffcc00';
  ctx.fillText(ammoText, x0 + 42, y0 + 28);
  ctx.restore();
}

// Top-center clickable SFX mute toggle -- geometry exported so Game can hit-
// test a click against the exact same rect this draws into (HUD is drawn in
// plain screen space, same coordinate space as the InputManager's mouseX/Y).
export const SFX_TOGGLE_RECT = { x: CANVAS_WIDTH / 2 - 62, y: 10, w: 124, h: 24 };

function drawSfxToggle(ctx, muted) {
  const { x, y, w, h } = SFX_TOGGLE_RECT;
  const color = muted ? '#5a5570' : '#2bff8f';
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  // Tiny 8-bit speaker glyph: a square body, a triangular cone, then either
  // a slash (muted) or a radiating arc (on) past the cone's tip.
  const ix = x + 14;
  const iy = y + h / 2;
  ctx.fillStyle = color;
  ctx.fillRect(ix - 7, iy - 4, 4, 8);
  ctx.beginPath();
  ctx.moveTo(ix - 3, iy - 4);
  ctx.lineTo(ix + 5, iy - 9);
  ctx.lineTo(ix + 5, iy + 9);
  ctx.lineTo(ix - 3, iy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = muted ? 2 : 1.4;
  ctx.beginPath();
  if (muted) {
    ctx.moveTo(ix - 9, iy - 8);
    ctx.lineTo(ix + 10, iy + 8);
  } else {
    ctx.arc(ix + 7, iy, 6, -0.6, 0.6);
  }
  ctx.stroke();

  ctx.font = '7px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(muted ? 'SFX MUTE' : 'SFX ON', x + 28, y + h / 2 + 3);
  ctx.restore();
}

// Classic retro "BUSTED" / "WASTED" banner, shown full-screen while
// game.endState freezes the world for a beat before the respawn.
function drawEndStateOverlay(ctx, game) {
  const busted = game.endState === 'BUSTED';
  const label = busted ? 'BUSTED!' : 'WASTED!';
  const color = busted ? '#2b6bff' : '#ff2b2b';
  const sub = busted ? 'TAKEN TO VCPD...' : 'RUSHED TO VICE GENERAL...';

  ctx.save();
  ctx.fillStyle = 'rgba(4,2,10,0.7)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.textAlign = 'center';
  ctx.font = '34px "Press Start 2P", monospace';
  ctx.fillStyle = color;
  ctx.fillText(label, CANVAS_WIDTH / 2 + 3, CANVAS_HEIGHT / 2 + 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);

  ctx.font = '9px "Press Start 2P", monospace';
  ctx.fillStyle = '#cfcfe0';
  ctx.fillText(sub, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 36);
  ctx.restore();
}

// Full-screen "PAUSED" overlay -- shown while game.paused is true (toggled
// by the touch PAUSE button; see js/touch.js and js/game.js#togglePause).
export function drawPauseOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,2,10,0.75)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.textAlign = 'center';
  ctx.font = '28px "Press Start 2P", monospace';
  ctx.fillStyle = '#ff2bd6';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2 + 2, CANVAS_HEIGHT / 2 + 2);
  ctx.fillStyle = '#00eaff';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);

  ctx.font = '9px "Press Start 2P", monospace';
  ctx.fillStyle = '#cfcfe0';
  ctx.fillText('TAP THE PAUSE BUTTON TO RESUME', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 34);
  ctx.restore();
}

// Brief confirmation banner -- "VEHICLE RESPRAYED!", "GEARED UP!" -- fading
// out over its last half-second.
function drawToast(ctx, game) {
  if (!game.toast) return;
  const alpha = clamp(game.toastTimer / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = '11px "Press Start 2P", monospace';
  const w = ctx.measureText(game.toast).width + 32;
  const y = 130;
  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  ctx.fillRect(CANVAS_WIDTH / 2 - w / 2, y, w, 30);
  ctx.strokeStyle = '#2bff8f';
  ctx.lineWidth = 2;
  ctx.strokeRect(CANVAS_WIDTH / 2 - w / 2, y, w, 30);
  ctx.fillStyle = '#2bff8f';
  ctx.fillText(game.toast, CANVAS_WIDTH / 2, y + 20);
  ctx.restore();
}

// Top-center Vice City-style neon radio banner -- shown for
// RADIO_BANNER_DURATION seconds (game.radioBannerTimer, ticked down in
// Game#updateRadioBanner) whenever [R] switches stations or a vehicle is
// boarded with the radio active. Station names get the same layered
// cyan/magenta drop-shadow treatment as the title screen logo; RADIO OFF
// reads in a single muted grey instead. Fades out over its last
// RADIO_BANNER_FADE seconds.
function drawRadioBanner(ctx, game) {
  if (!game.radioBannerText || game.radioBannerTimer <= 0) return;
  const text = game.radioBannerText;
  const isOff = text === 'RADIO OFF';
  const alpha = clamp(game.radioBannerTimer / RADIO_BANNER_FADE, 0, 1);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = '13px "Press Start 2P", monospace';
  const w = ctx.measureText(text).width + 56;
  const h = 34;
  const x0 = CANVAS_WIDTH / 2 - w / 2;
  const y0 = 46;

  ctx.fillStyle = 'rgba(10,8,20,0.82)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = isOff ? '#5a5570' : '#00eaff';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, y0, w, h);

  const textY = y0 + h / 2 + 5;
  if (isOff) {
    ctx.fillStyle = '#8a86a0';
    ctx.fillText(text, CANVAS_WIDTH / 2, textY);
  } else {
    ctx.fillStyle = '#ff2bd6';
    ctx.fillText(text, CANVAS_WIDTH / 2 + 2, textY + 2);
    ctx.fillStyle = '#00eaff';
    ctx.fillText(text, CANVAS_WIDTH / 2, textY);
  }
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = isOff ? '#5a5570' : '#ffcc00';
  ctx.fillText(isOff ? '-- SILENCE --' : '>> ON AIR <<', CANVAS_WIDTH / 2, y0 + h + 11);
  ctx.restore();
}

// Concise top-left mission objective line + cash counter, stacked just
// below the character/HP HUD box -- both size themselves to their own text
// (same "measure then box" pattern as the bottom prompt/toast) rather than
// fighting the HP box's fixed width.
function drawMissionHUD(ctx, missions) {
  const y0 = 10 + 108 + 6;
  ctx.save();
  ctx.textAlign = 'left';

  const cashText = `$${(missions.cash || 0).toLocaleString('en-US')}`;
  ctx.font = '8px "Press Start 2P", monospace';
  const cashW = ctx.measureText(cashText).width + 24;
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(10, y0, cashW, 24);
  ctx.strokeStyle = '#ffcc00';
  ctx.lineWidth = 1;
  ctx.strokeRect(10, y0, cashW, 24);
  ctx.fillStyle = '#ffcc00';
  ctx.fillText(cashText, 22, y0 + 16);

  // Mission countdown (e.g. Mission 2's 75s bay run) -- stacks beside the
  // cash box on the same row, only shown while the current mission exposes
  // a timeRemaining field (see js/missions.js#MissionManager.getTimerText).
  const timerText = missions.getTimerText();
  if (timerText) {
    const timerX = 10 + cashW + 8;
    const label = `TIME: ${timerText}`;
    const urgent = missions.isTimerUrgent();
    const color = urgent ? '#ff3b3b' : '#00eaff';
    ctx.font = '8px "Press Start 2P", monospace';
    const timerW = ctx.measureText(label).width + 24;
    ctx.fillStyle = 'rgba(10,8,20,0.7)';
    ctx.fillRect(timerX, y0, timerW, 24);
    ctx.strokeStyle = color;
    ctx.strokeRect(timerX, y0, timerW, 24);
    ctx.fillStyle = color;
    ctx.fillText(label, timerX + 12, y0 + 16);
  }

  const objective = missions.getObjectiveText();
  if (objective) {
    const objY = y0 + 24 + 6;
    ctx.font = '7px "Press Start 2P", monospace';
    const objW = ctx.measureText(objective).width + 20;
    ctx.fillStyle = 'rgba(10,8,20,0.7)';
    ctx.fillRect(10, objY, objW, 22);
    ctx.strokeStyle = '#ff2bd6';
    ctx.strokeRect(10, objY, objW, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(objective, 18, objY + 15);
  }
  ctx.restore();
}

// Retro "MISSION PASSED! +$X" / "MISSION FAILED" banner -- shown full-screen
// while missions.banner is live (see js/missions.js#MissionManager.showBanner),
// fading in and out over its edges rather than popping in solid. Sits in the
// lower third of the screen (rather than dead-center) so a FAILED banner
// triggered by a bust/wasted stacks cleanly below that overlay's own
// dead-center "BUSTED!"/"WASTED!" text (see drawEndStateOverlay) instead of
// overlapping it illegibly.
function drawMissionBanner(ctx, missions) {
  const b = missions.banner;
  if (!b) return;
  const alpha = Math.max(0, Math.min(1, Math.min(b.timer, b.total - b.timer) / 0.4));
  const y = CANVAS_HEIGHT * 0.72;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(4,2,10,0.6)';
  ctx.fillRect(0, y - 30, CANVAS_WIDTH, b.sub ? 76 : 56);

  ctx.textAlign = 'center';
  ctx.font = '16px "Press Start 2P", monospace';
  ctx.fillStyle = b.color;
  ctx.fillText(b.title, CANVAS_WIDTH / 2 + 2, y + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(b.title, CANVAS_WIDTH / 2, y);

  if (b.sub) {
    ctx.font = '9px "Press Start 2P", monospace';
    ctx.fillStyle = '#cfcfe0';
    ctx.fillText(b.sub, CANVAS_WIDTH / 2, y + 26);
  }
  ctx.restore();
}

export function drawHUD(ctx, game) {
  const active = game.characters[game.activeIndex];
  const other = game.characters[1 - game.activeIndex];

  const boxW = 272;
  const boxH = 108;
  ctx.save();
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(10, 10, boxW, boxH);
  ctx.strokeStyle = '#00eaff';
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 10, boxW, boxH);

  // Active character's mini-portrait badge, updating live on [Q] switch.
  const badgeFrames = SPRITE_FRAMES[active.id];
  if (badgeFrames && isSheetReady(active.id)) {
    const bust = badgeFrames.portraitBust;
    const badgeH = boxH - 44;
    const badgeW = badgeH * (bust.w / bust.h);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawSpriteFrame(ctx, active.id, bust, 16, 16, badgeW, badgeH);
    ctx.restore();
  }

  const textX = 76;
  ctx.fillStyle = '#00eaff';
  ctx.fillText(`DRIVING: ${active.name}`, textX, 26);
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText(`PARTNER: ${other.name}`, textX, 40);
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffcc00';
  ctx.fillText(active.def.perks[0], textX, 52);
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('[Q]SWITCH [TAB]WEAPON [R]RADIO', textX, 68);

  // HP bar -- green above half, amber under half, red critical.
  const barX = 16;
  const barY = 80;
  const barW = boxW - 12;
  const barH = 11;
  const hpFrac = clamp(active.hp / active.maxHP, 0, 1);
  const hpColor = hpFrac > 0.5 ? '#2bff8f' : hpFrac > 0.25 ? '#ffcc00' : '#ff3b3b';
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.fillStyle = hpColor;
  ctx.fillRect(barX, barY, barW * hpFrac, barH);
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${Math.ceil(active.hp)}/${active.maxHP}`, barX + barW / 2, barY + barH - 2);
  ctx.textAlign = 'left';

  // Kevlar armor bar -- absorbs incoming damage before HP (Pawn & Gun Shop).
  const armorY = barY + barH + 3;
  const armorFrac = clamp(active.armor / active.maxArmor, 0, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.strokeRect(barX, armorY, barW, barH);
  ctx.fillStyle = '#5fa8ff';
  ctx.fillRect(barX, armorY, barW * armorFrac, barH);
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`ARMOR ${Math.ceil(active.armor)}/${active.maxArmor}`, barX + barW / 2, armorY + barH - 2);
  ctx.textAlign = 'left';
  ctx.restore();

  if (game.prompt) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '9px "Press Start 2P", monospace';
    const w = ctx.measureText(game.prompt).width + 28;
    ctx.fillStyle = 'rgba(10,8,20,0.8)';
    ctx.fillRect(CANVAS_WIDTH / 2 - w / 2, CANVAS_HEIGHT - 70, w, 26);
    ctx.strokeStyle = '#ffcc00';
    ctx.strokeRect(CANVAS_WIDTH / 2 - w / 2, CANVAS_HEIGHT - 70, w, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(game.prompt, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 57);
    ctx.restore();
  }

  drawWantedStars(ctx, game);
  drawWeaponHUD(ctx, game);
  drawMissionHUD(ctx, game.missions);
  drawToast(ctx, game);
  drawRadioBanner(ctx, game);
  drawSfxToggle(ctx, isMuted());
  if (game.endState) drawEndStateOverlay(ctx, game);
  drawMissionBanner(ctx, game.missions);
}
