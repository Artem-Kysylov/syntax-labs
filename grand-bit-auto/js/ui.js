// Grand Bit Auto VI :: title screen, character select, and HUD overlays

import { CANVAS_WIDTH, CANVAS_HEIGHT, CHARACTERS } from './constants.js';
import { drawGlow } from './utils.js';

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
  ctx.fillText('CHOOSE YOUR DRIVER', CANVAS_WIDTH / 2, 90);
  ctx.restore();

  const defs = [CHARACTERS.jason, CHARACTERS.lucia];
  const positions = [CANVAS_WIDTH / 2 - 160, CANVAS_WIDTH / 2 + 160];

  defs.forEach((def, i) => {
    const x = positions[i];
    const y = CANVAS_HEIGHT / 2 - 10;
    const isSelected = i === selectedIndex;
    const pulse = isSelected ? 0.6 + Math.sin(time * 4) * 0.4 : 0;

    if (isSelected) {
      drawGlow(ctx, x, y, 140, `rgba(0,234,255,${0.25 + pulse * 0.15})`);
      ctx.save();
      ctx.strokeStyle = '#00eaff';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 90, y - 110, 180, 230);
      ctx.restore();
    }

    drawPortrait(ctx, def, x, y, 1.4);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '14px "Press Start 2P", monospace';
    ctx.fillStyle = isSelected ? '#ffcc00' : '#766f94';
    ctx.fillText(def.name, x, y + 110);
    ctx.restore();
  });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '9px "Press Start 2P", monospace';
  ctx.fillStyle = '#cfcfe0';
  ctx.fillText('[A/D] OR [ARROWS] TO CHOOSE   --   [ENTER] TO CONFIRM', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 60);
  const other = defs[1 - selectedIndex];
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText(`${other.name} WILL RIDE SHOTGUN AS YOUR AI PARTNER`, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 36);
  ctx.restore();
}

export function drawHUD(ctx, game) {
  const active = game.characters[game.activeIndex];
  const other = game.characters[1 - game.activeIndex];

  ctx.save();
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fillRect(10, 10, 230, 46);
  ctx.strokeStyle = '#00eaff';
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 10, 230, 46);

  ctx.fillStyle = '#00eaff';
  ctx.fillText(`DRIVING: ${active.name}`, 18, 26);
  ctx.fillStyle = '#9a8fc0';
  ctx.fillText(`PARTNER: ${other.name}`, 18, 42);
  ctx.fillStyle = '#ffcc00';
  ctx.fillText('[Q] SWITCH CHARACTER', 18, 52);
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
