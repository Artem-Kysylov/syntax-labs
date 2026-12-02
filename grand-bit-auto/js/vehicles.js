// Grand Bit Auto VI :: vehicle pool, arcade drift physics, and rendering

import { VEHICLE_TYPES, VEHICLE_SPAWNS, VEHICLE_MAX_X, WORLD_HEIGHT } from './constants.js';
import { clamp, lerp, resolveCircleVsRects, drawGlow } from './utils.js';

function getTypeDef(id) {
  return VEHICLE_TYPES.find((t) => t.id === id);
}

export class Vehicle {
  constructor(def, x, y, angle) {
    this.def = def;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
    this.locked = def.locked;
    this.driver = null;
    this.passenger = null;
    this.braking = false;
    this.headlightPulse = 0;
  }

  get radius() {
    return Math.max(this.def.length, this.def.width) * 0.52;
  }

  update(dt, throttle, steer, buildingRects) {
    this.headlightPulse += dt;
    if (!this.driver) {
      this.speed *= Math.max(0, 1 - dt * 3);
      this.vx *= Math.max(0, 1 - dt * 3);
      this.vy *= Math.max(0, 1 - dt * 3);
      this.braking = false;
      return;
    }

    const { accel, maxSpeed, turnRate, grip } = this.def;
    this.braking = throttle < -0.1 && this.speed > 5;

    if (throttle !== 0) {
      this.speed += throttle * accel * dt;
    } else {
      const decel = accel * 0.6 * dt;
      if (this.speed > 0) this.speed = Math.max(0, this.speed - decel);
      else if (this.speed < 0) this.speed = Math.min(0, this.speed + decel);
    }
    this.speed = clamp(this.speed, -maxSpeed * 0.45, maxSpeed);

    if (Math.abs(this.speed) > 4) {
      const speedFactor = clamp(Math.abs(this.speed) / maxSpeed, 0.35, 1);
      const dirSign = this.speed >= 0 ? 1 : -1;
      this.angle += steer * turnRate * dt * speedFactor * dirSign;
    }

    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const desiredVx = forwardX * this.speed;
    const desiredVy = forwardY * this.speed;
    const blend = 1 - Math.pow(1 - grip, dt * 12);
    this.vx = lerp(this.vx, desiredVx, blend);
    this.vy = lerp(this.vy, desiredVy, blend);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.x = clamp(this.x, this.radius, VEHICLE_MAX_X - this.radius);
    this.y = clamp(this.y, this.radius, WORLD_HEIGHT - this.radius);
    resolveCircleVsRects(this, this.radius, buildingRects);
  }

  getSeatWorldPos(seat) {
    const rightX = -Math.sin(this.angle);
    const rightY = Math.cos(this.angle);
    const side = seat === 'driver' ? -0.22 : 0.22;
    return {
      x: this.x + rightX * this.def.width * side,
      y: this.y + rightY * this.def.width * side,
    };
  }

  draw(ctx) {
    const { length, width, color, trim } = this.def;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 1, length * 0.52, width * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawSilhouette(ctx, length, width, color, trim);

    ctx.fillStyle = 'rgba(180,220,255,0.55)';
    ctx.fillRect(length * 0.05, -width * 0.32, length * 0.3, width * 0.64);

    const headlightX = length / 2 - 1;
    ctx.fillStyle = '#fff8d8';
    ctx.beginPath();
    ctx.arc(headlightX, -width * 0.32, 1.6, 0, Math.PI * 2);
    ctx.arc(headlightX, width * 0.32, 1.6, 0, Math.PI * 2);
    ctx.fill();

    if (this.braking) {
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(-length / 2 + 1, -width * 0.32, 1.6, 0, Math.PI * 2);
      ctx.arc(-length / 2 + 1, width * 0.32, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.locked) {
      const pulse = 0.5 + Math.sin(this.headlightPulse * 4) * 0.5;
      ctx.strokeStyle = `rgba(255,70,70,${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-length / 2 - 2, -width / 2 - 2, length + 4, width + 4);
    }

    ctx.restore();

    const headWorldX = this.x + Math.cos(this.angle) * (length / 2 - 1);
    const headWorldY = this.y + Math.sin(this.angle) * (length / 2 - 1);
    const spreadX = -Math.sin(this.angle) * width * 0.32;
    const spreadY = Math.cos(this.angle) * width * 0.32;
    drawGlow(ctx, headWorldX + spreadX, headWorldY + spreadY, 46, 'rgba(255, 246, 200, 0.5)');
    drawGlow(ctx, headWorldX - spreadX, headWorldY - spreadY, 46, 'rgba(255, 246, 200, 0.5)');
    if (this.braking) {
      drawGlow(ctx, this.x - Math.cos(this.angle) * (length / 2), this.y - Math.sin(this.angle) * (length / 2), 30, 'rgba(255, 60, 60, 0.45)');
    }
  }

  drawSilhouette(ctx, length, width, color, trim) {
    const r = Math.min(width, 6);
    ctx.fillStyle = color;
    roundRect(ctx, -length / 2, -width / 2, length, width, r);
    ctx.fill();

    switch (this.def.id) {
      case 'pickupTruck':
        ctx.fillStyle = trim;
        ctx.fillRect(-length / 2 + 2, -width / 2 + 2, length * 0.35, width - 4);
        break;
      case 'van':
        ctx.fillStyle = trim;
        ctx.fillRect(-length * 0.1, -width / 2 + 2, length * 0.55, width - 4);
        break;
      case 'muscleCar':
        ctx.fillStyle = trim;
        ctx.fillRect(-2, -width / 2, 4, width);
        break;
      case 'policeCruiser':
        ctx.fillStyle = trim;
        ctx.fillRect(-length * 0.08, -width / 2, length * 0.16, width);
        ctx.fillStyle = '#ff2b2b';
        ctx.fillRect(-4, -width / 2 - 3, 4, 3);
        ctx.fillStyle = '#2b6bff';
        ctx.fillRect(0, -width / 2 - 3, 4, 3);
        break;
      case 'convertible':
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-length * 0.1, -width * 0.3, length * 0.3, width * 0.6);
        break;
      case 'supercar':
        ctx.fillStyle = trim;
        ctx.beginPath();
        ctx.moveTo(length * 0.1, -width / 2);
        ctx.lineTo(length * 0.4, 0);
        ctx.lineTo(length * 0.1, width / 2);
        ctx.closePath();
        ctx.fill();
        break;
      case 'sportsCar':
        ctx.fillStyle = trim;
        ctx.fillRect(-length * 0.05, -width * 0.26, length * 0.3, width * 0.52);
        break;
      default:
        break;
    }

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-length * 0.36, -width / 2 + 1, 3, width - 2);
    ctx.fillRect(length * 0.26, -width / 2 + 1, 3, width - 2);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createVehicles() {
  return VEHICLE_SPAWNS.map((s) => new Vehicle(getTypeDef(s.type), s.x, s.y, s.angle));
}
