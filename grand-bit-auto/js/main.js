// Grand Bit Auto VI :: Phase 1 entry point

import { CANVAS_WIDTH, CANVAS_HEIGHT } from './constants.js';
import { Game } from './game.js';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  canvas.addEventListener('click', () => canvas.focus());
  canvas.focus();

  const game = new Game(canvas, ctx);
  game.start();
});
