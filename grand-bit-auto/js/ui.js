// Grand Bit Auto VI :: title screen, character select, and HUD overlays

import { CANVAS_WIDTH, CANVAS_HEIGHT, CHARACTERS } from './constants.js';
import { drawGlow } from './utils.js';
import { SPRITE_FRAMES, drawSpriteFrame, isSheetReady } from './sprites.js';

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

export function drawTitleScreen(ctx, time) {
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
    ctx.fillText('PRESS START', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.72);
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText('[ENTER] OR [SPACE]', CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.72 + 26);
  ctx.fillText('VICE DISTRICT -- PHASE 1', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 24);
  ctx.restore();
}

export function drawCharSelect(ctx, selectedIndex, time) {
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
  ctx.fillText('[A/D] OR [ARROWS] TO CHOOSE   --   [ENTER] TO CONFIRM', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 36);
  const other = defs[1 - selectedIndex];
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText(`${other.name} WILL RIDE SHOTGUN AS YOUR AI PARTNER`, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 16);
  ctx.restore();
}

export function drawHUD(ctx, game) {
  const active = game.characters[game.activeIndex];
  const other = game.characters[1 - game.activeIndex];

  const boxW = 272;
  const boxH = 70;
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
    const badgeH = boxH - 22;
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
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('[Q] SWITCH CHARACTER', textX, 68);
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
}
