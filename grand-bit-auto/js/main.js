// Grand Bit Auto VI :: Phase 1 entry point

import { CANVAS_WIDTH, CANVAS_HEIGHT } from './constants.js';
import { Game } from './game.js';
import { isTouchDevice, setUpTouchControls } from './touch.js';

const ASPECT = CANVAS_WIDTH / CANVAS_HEIGHT;

// The canvas's internal (logical) resolution stays fixed at CANVAS_WIDTH x
// CANVAS_HEIGHT -- all game/camera/HUD math assumes that coordinate space.
// This only scales how large it's *displayed*, via CSS, so it fills ~90% of
// the browser window (edge-to-edge on a touch device, see style.css's
// html.touch-active rules for the decorative frame that drops) while
// preserving the 16:10 aspect ratio. image-rendering: pixelated (in
// style.css) keeps the upscale crisp instead of blurry.
function fitCanvas(canvas) {
  const fillFactor = isTouchDevice() ? 1 : 0.9;
  const maxW = window.innerWidth * fillFactor;
  const maxH = window.innerHeight * fillFactor;
  let w = maxW;
  let h = w / ASPECT;
  if (h > maxH) {
    h = maxH;
    w = h * ASPECT;
  }
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
}

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  fitCanvas(canvas);
  window.addEventListener('resize', () => fitCanvas(canvas));
  window.addEventListener('orientationchange', () => fitCanvas(canvas));

  canvas.addEventListener('click', () => canvas.focus());
  canvas.focus();

  const game = new Game(canvas, ctx);
  setUpTouchControls(game);
  game.start();
});
