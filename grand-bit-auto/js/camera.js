// Grand Bit Auto VI :: smooth-follow world camera

import { CANVAS_WIDTH, CANVAS_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, CITY_WIDTH, CITY_HEIGHT, CAMERA_NORTH_MARGIN } from './constants.js';
import { clamp, smoothFollow } from './utils.js';

export class Camera {
  constructor() {
    this.x = CITY_WIDTH / 2;
    this.y = CITY_HEIGHT / 2;

    // Screen shake -- a subtle jitter layered on top of the normal
    // follow/clamp above, decaying linearly over shakeDuration. Several
    // triggers (e.g. a chain of vehicle explosions) just raise the
    // magnitude/remaining time rather than stacking offsets.
    this.shakeMagnitude = 0;
    this.shakeDuration = 0;
    this.shakeTimeRemaining = 0;
  }

  update(dt, targetX, targetY) {
    this.x = smoothFollow(this.x, targetX, dt, 4.5);
    this.y = smoothFollow(this.y, targetY, dt, 4.5);
    this.x = clamp(this.x, CANVAS_WIDTH / 2, Math.max(CANVAS_WIDTH / 2, WORLD_WIDTH - CANVAS_WIDTH / 2));
    // The lower bound backs off by CAMERA_NORTH_MARGIN so the view can creep
    // past world y = 0 -- otherwise row 0's road (and the sidewalk/trim strip
    // map.js paints above it) never scrolls into view at all, no matter how
    // close to the top edge the player gets, and the HUD bar sits flush
    // against the road's cut-off edge instead of clear ground.
    const minY = CANVAS_HEIGHT / 2 - CAMERA_NORTH_MARGIN;
    this.y = clamp(this.y, minY, Math.max(minY, WORLD_HEIGHT - CANVAS_HEIGHT / 2));
    if (this.shakeTimeRemaining > 0) this.shakeTimeRemaining = Math.max(0, this.shakeTimeRemaining - dt);
  }

  shake(magnitude, duration) {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTimeRemaining = Math.max(this.shakeTimeRemaining, duration);
  }

  applyTransform(ctx) {
    let ox = 0;
    let oy = 0;
    if (this.shakeTimeRemaining > 0) {
      const mag = this.shakeMagnitude * (this.shakeTimeRemaining / this.shakeDuration);
      ox = (Math.random() * 2 - 1) * mag;
      oy = (Math.random() * 2 - 1) * mag;
    }
    ctx.translate(Math.round(CANVAS_WIDTH / 2 - this.x + ox), Math.round(CANVAS_HEIGHT / 2 - this.y + oy));
  }

  screenToWorld(sx, sy) {
    return {
      x: sx + this.x - CANVAS_WIDTH / 2,
      y: sy + this.y - CANVAS_HEIGHT / 2,
    };
  }
}
