// Grand Bit Auto VI :: smooth-follow world camera

import { CANVAS_WIDTH, CANVAS_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, CITY_WIDTH, CITY_HEIGHT } from './constants.js';
import { clamp, smoothFollow } from './utils.js';

export class Camera {
  constructor() {
    this.x = CITY_WIDTH / 2;
    this.y = CITY_HEIGHT / 2;
  }

  update(dt, targetX, targetY) {
    this.x = smoothFollow(this.x, targetX, dt, 4.5);
    this.y = smoothFollow(this.y, targetY, dt, 4.5);
    this.x = clamp(this.x, CANVAS_WIDTH / 2, Math.max(CANVAS_WIDTH / 2, WORLD_WIDTH - CANVAS_WIDTH / 2));
    this.y = clamp(this.y, CANVAS_HEIGHT / 2, Math.max(CANVAS_HEIGHT / 2, WORLD_HEIGHT - CANVAS_HEIGHT / 2));
  }

  applyTransform(ctx) {
    ctx.translate(Math.round(CANVAS_WIDTH / 2 - this.x), Math.round(CANVAS_HEIGHT / 2 - this.y));
  }

  screenToWorld(sx, sy) {
    return {
      x: sx + this.x - CANVAS_WIDTH / 2,
      y: sy + this.y - CANVAS_HEIGHT / 2,
    };
  }
}
