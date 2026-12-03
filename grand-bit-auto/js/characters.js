// Grand Bit Auto VI :: on-foot characters, player control, and companion AI

import { CHARACTERS, WALK_SPEED, SPRINT_SPEED, WORLD_WIDTH, WORLD_HEIGHT, WATER_EDGE_X, COMPANION_FOLLOW_DIST } from './constants.js';
import { clamp, dist, resolveCircleVsRects } from './utils.js';

export const CHAR_RADIUS = 9;

const AVOID_PROBE_DIST = 30;
const AVOID_PAD = CHAR_RADIUS + 4;
const COMPANION_CATCHUP_DIST = 140;
const COMPANION_RUBBERBAND_DIST = 420;
const COMPANION_TELEPORT_DIST = 820;
const BOARD_ARRIVE_DIST = 6;

// Light steering fix: if the companion's straight line toward its target
// would walk it straight into a building, deflect around the nearer corner
// instead of grinding along the wall.
function steerAroundObstacles(x, y, nx, ny, rects) {
  const px = x + nx * AVOID_PROBE_DIST;
  const py = y + ny * AVOID_PROBE_DIST;
  for (const rect of rects) {
    if (
      px >= rect.x - AVOID_PAD && px <= rect.x + rect.w + AVOID_PAD &&
      py >= rect.y - AVOID_PAD && py <= rect.y + rect.h + AVOID_PAD
    ) {
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const awayX = x - cx;
      const awayY = y - cy;
      const perpX = -ny;
      const perpY = nx;
      const side = (perpX * awayX + perpY * awayY) >= 0 ? 1 : -1;
      const dx = nx + perpX * side * 1.5;
      const dy = ny + perpY * side * 1.5;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
  }
  return { x: nx, y: ny };
}

export class Character {
  constructor(def, x, y) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.x = x;
    this.y = y;
    this.facing = { x: 0, y: 1 };
    this.moving = false;
    this.sprinting = false;
    this.animTimer = 0;
    this.inVehicle = null;
    this.seat = null;
    this.vehicleTarget = null;
    this.boardSeat = null;
  }

  updateOnFoot(dt, dirX, dirY, sprint, buildingRects) {
    const len = Math.hypot(dirX, dirY);
    this.moving = len > 0.001;
    this.sprinting = sprint && this.moving;
    if (this.moving) {
      const nx = dirX / len;
      const ny = dirY / len;
      this.facing = { x: nx, y: ny };
      const speed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;
      this.x += nx * speed * dt;
      this.y += ny * speed * dt;
    }
    this.x = clamp(this.x, CHAR_RADIUS, WATER_EDGE_X - CHAR_RADIUS);
    this.y = clamp(this.y, CHAR_RADIUS, WORLD_HEIGHT - CHAR_RADIUS);
    resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
    this.animTimer += dt * (this.sprinting ? 10 : 6);
  }

  updateCompanion(dt, target, buildingRects) {
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const d = Math.hypot(dx, dy);
    this.moving = d > 4;
    if (this.moving) {
      // Rubber-band catch-up: if the companion falls far behind or gets
      // stuck off-screen behind geometry, close the gap much faster.
      // If it falls absurdly far behind (hard-stuck), just snap to target.
      if (d > COMPANION_TELEPORT_DIST) {
        this.x = clamp(target.x, CHAR_RADIUS, WATER_EDGE_X - CHAR_RADIUS);
        this.y = clamp(target.y, CHAR_RADIUS, WORLD_HEIGHT - CHAR_RADIUS);
        this.moving = false;
        resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
        this.animTimer += dt * 2;
        return;
      }

      let nx = dx / d;
      let ny = dy / d;
      const steered = steerAroundObstacles(this.x, this.y, nx, ny, buildingRects);
      nx = steered.x;
      ny = steered.y;
      this.facing = { x: dx / d, y: dy / d };

      let speed;
      if (d > COMPANION_RUBBERBAND_DIST) speed = SPRINT_SPEED * 2.2;
      else if (d > COMPANION_CATCHUP_DIST) speed = SPRINT_SPEED;
      else speed = WALK_SPEED;

      const step = Math.min(d, speed * dt);
      this.x += nx * step;
      this.y += ny * step;
    }
    this.x = clamp(this.x, CHAR_RADIUS, WATER_EDGE_X - CHAR_RADIUS);
    this.y = clamp(this.y, CHAR_RADIUS, WORLD_HEIGHT - CHAR_RADIUS);
    resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
    this.animTimer += dt * (this.moving ? 7 : 2);
  }

  beginBoardingApproach(vehicle, seat) {
    this.vehicleTarget = vehicle;
    this.boardSeat = seat;
  }

  // Walks the character up to a vehicle's seat position; returns true once
  // they've arrived and been seated.
  updateBoardingApproach(dt, buildingRects) {
    const vehicle = this.vehicleTarget;
    if (!vehicle) return false;
    const seatPos = vehicle.getSeatWorldPos(this.boardSeat);
    const dx = seatPos.x - this.x;
    const dy = seatPos.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < BOARD_ARRIVE_DIST) {
      this.finalizeBoarding();
      return true;
    }
    let nx = dx / d;
    let ny = dy / d;
    const steered = steerAroundObstacles(this.x, this.y, nx, ny, buildingRects);
    this.facing = { x: nx, y: ny };
    this.moving = true;
    const step = Math.min(d, SPRINT_SPEED * dt);
    this.x += steered.x * step;
    this.y += steered.y * step;
    resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
    this.animTimer += dt * 8;
    return false;
  }

  finalizeBoarding() {
    const vehicle = this.vehicleTarget;
    const seat = this.boardSeat;
    if (!vehicle || !seat) return;
    const pos = vehicle.getSeatWorldPos(seat);
    this.x = pos.x;
    this.y = pos.y;
    this.inVehicle = vehicle;
    this.seat = seat;
    vehicle[seat] = this;
    this.vehicleTarget = null;
    this.boardSeat = null;
    this.moving = false;
  }

  cancelBoardingApproach() {
    this.vehicleTarget = null;
    this.boardSeat = null;
  }

  draw(ctx, isActive) {
    const bob = this.moving ? Math.abs(Math.sin(this.animTimer)) * 2 : 0;
    ctx.save();
    ctx.translate(this.x, this.y);

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.def.pants;
    ctx.fillRect(-5, -2 - bob, 10, 9);

    ctx.fillStyle = this.def.shirt;
    ctx.fillRect(-6, -9 - bob, 12, 9);

    ctx.fillStyle = this.def.skin;
    ctx.beginPath();
    ctx.arc(0, -13 - bob, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.def.hair;
    ctx.beginPath();
    ctx.arc(0, -15.5 - bob, 5.5, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.arc(this.facing.x * 2.4, -13 - bob, 1.4, 0, Math.PI * 2);
    ctx.fill();

    if (isActive) {
      ctx.strokeStyle = '#00eaff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -4 - bob, 15, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawNameTag(ctx, label, color) {
    ctx.save();
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(label, this.x, this.y - 28);
    ctx.restore();
  }
}

export function createCharacters(spawnX, spawnY) {
  const jason = new Character(CHARACTERS.jason, spawnX - 20, spawnY);
  const lucia = new Character(CHARACTERS.lucia, spawnX + 20, spawnY);
  return [jason, lucia];
}

export function computeCompanionTarget(leader) {
  const back = leader.facing;
  return {
    x: leader.x - back.x * COMPANION_FOLLOW_DIST,
    y: leader.y - back.y * COMPANION_FOLLOW_DIST,
  };
}

export function charsNear(a, b, range) {
  return dist(a.x, a.y, b.x, b.y) <= range;
}
