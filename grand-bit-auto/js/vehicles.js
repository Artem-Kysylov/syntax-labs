// Grand Bit Auto VI :: vehicle pool, arcade drift physics, and rendering

import {
  VEHICLE_TYPES, VEHICLE_SPAWNS, VEHICLE_MAX_X, CITY_HEIGHT,
  BOAT_TYPES, BOAT_SPAWNS, WATER_EDGE_X, WORLD_WIDTH, WORLD_HEIGHT,
  GRID_COLS, GRID_ROWS, BLOCK_SIZE, ROAD_WIDTH, OCEAN_DRIVE_WIDTH,
  TRAFFIC_COUNT, TRAFFIC_VEHICLE_TYPE_IDS, TRAFFIC_CRUISE_MIN, TRAFFIC_CRUISE_MAX,
  TRAFFIC_RECYCLE_DIST, TRAFFIC_BRAKE_LOOKAHEAD, TRAFFIC_BRAKE_CONE_SPREAD, TRAFFIC_TURN_SLOWDOWN_DIST,
  TRAFFIC_INTERSECTION_HOLD_DIST, TRAFFIC_INTERSECTION_RADIUS,
  TRAFFIC_STUCK_SPEED, TRAFFIC_STUCK_TIME, TRAFFIC_UNSTUCK_DURATION,
  TRAFFIC_UNSTUCK_REVERSE_FACTOR, TRAFFIC_UNSTUCK_STEER_OFFSET,
  CRUISER_COUNT, CRUISER_ENGAGE_DIST, CRUISER_CHASE_THROTTLE, CRUISER_SIREN_MIN_STARS,
  CRUISER_DISABLED_TIME,
  VEHICLE_DEFAULT_HP, CRASH_SPEED_THRESHOLD, CRASH_DAMAGE_SCALE, RESPRAY_COLORS,
  ROADBLOCK_BODY_FRICTION, ROADBLOCK_RAM_IMPULSE_SCALE, ROADBLOCK_CRUISER_MASS, ROADBLOCK_RAM_SPIN_SCALE,
  VEHICLE_SMOKE_HP_FRACTION, VEHICLE_BURN_HP_FRACTION, VEHICLE_BURN_DRAIN_TIME, VEHICLE_WRECK_EMBER_TIME,
} from './constants.js';
import { clamp, lerp, resolveCircleVsRects, drawGlow, smoothFollow, randRange, randChoice, dist } from './utils.js';

function getTypeDef(id) {
  return VEHICLE_TYPES.find((t) => t.id === id);
}

function getBoatTypeDef(id) {
  return BOAT_TYPES.find((t) => t.id === id);
}

// True for any VCPD cruiser body -- the patrol PoliceCruiser pool and a live
// Roadblock's RoadblockCruiser units alike (both get built off the same
// 'policeCruiser' VEHICLE_TYPES def, see createPoliceCruisers/
// Game#spawnRoadblock) -- lets Game tell a cop-car explosion from an
// ordinary civilian one for the LIVE stream widget (js/livestream.js)
// without needing an instanceof check per cruiser class.
export function isPoliceCruiser(vehicle) {
  return !!(vehicle && vehicle.def && vehicle.def.id === 'policeCruiser');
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

    // Durability -- chipped away by hard crashes (see #update), cruiser/
    // roadblock rams, bullets, and blast damage (all routed through
    // #takeDamage); a Pay 'n' Spray respray is the only thing that fully
    // restores it. Per-type default (75 standard / 110 Pickup+Van / 90 VCPD
    // cruiser / 85 boat) -- see each def's own maxHp in constants.js,
    // falling back to VEHICLE_DEFAULT_HP for anything that doesn't set one.
    this.maxHp = def.maxHp ?? VEHICLE_DEFAULT_HP;
    this.hp = this.maxHp;

    // Progressive damage feedback + 8-bit explosion/wreck state -- ticked
    // every frame by #updateDamageState (driven by game.js, which owns the
    // actual explosion fx/blast-damage/camera-shake once it returns true).
    // `smoking` (light gray hood smoke) kicks in first, well before
    // `burning` (heavy dark smoke + flame + the fast HP burn-down).
    this.smoking = false;
    this.burning = false;
    this.burnTimer = 0;
    this.exploded = false;
    this.wreckTimer = 0;
    this.angularVelocity = 0;
  }

  get radius() {
    return Math.max(this.def.length, this.def.width) * 0.52;
  }

  // Generic damage entry point -- bullets, a crash, a ram, blast damage,
  // all funnel through here. Doesn't itself trigger burning/exploding
  // (see #updateDamageState, ticked every frame regardless of whether a
  // hit just landed, so a wreck already below the burn threshold keeps
  // draining even between hits).
  takeDamage(dmg) {
    if (this.exploded) return;
    this.hp = Math.max(0, this.hp - dmg);
  }

  // Per-frame damage-feedback/exploding tick. A light gray smoke wisp kicks
  // in at VEHICLE_SMOKE_HP_FRACTION as an early warning; at the lower
  // VEHICLE_BURN_HP_FRACTION it gives way to heavy dark smoke + flickering
  // flame and the remaining HP bleeds out on its own over VEHICLE_BURN_
  // DRAIN_TIME seconds -- a fast arcade burn-down, not a long grace window.
  // Returns true the exact frame hp first reaches 0, so the caller (game.js)
  // can spawn the explosion fx/blast damage/camera shake exactly once
  // instead of every frame the wreck sits there afterward.
  updateDamageState(dt) {
    if (this.exploded) {
      this.wreckTimer += dt;
      return false;
    }
    if (this.hp <= 0) {
      this.exploded = true;
      this.wreckTimer = 0;
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
      return true;
    }
    if (!this.smoking && this.hp <= this.maxHp * VEHICLE_SMOKE_HP_FRACTION) {
      this.smoking = true;
    }
    if (!this.burning && this.hp <= this.maxHp * VEHICLE_BURN_HP_FRACTION) {
      this.burning = true;
      this.burnTimer = 0;
    }
    if (this.burning) {
      this.burnTimer += dt;
      const drainPerSec = (this.maxHp * VEHICLE_BURN_HP_FRACTION) / VEHICLE_BURN_DRAIN_TIME;
      this.hp = Math.max(0, this.hp - drainPerSec * dt);
    }
    return false;
  }

  update(dt, throttle, steer, buildingRects) {
    this.headlightPulse += dt;
    // A charred wreck ignores throttle/steer/braking entirely and stays put
    // until it despawns off-screen -- #updateDamageState already zeroed
    // speed/vx/vy/angularVelocity the instant it exploded, this just keeps
    // them there every frame after.
    if (this.exploded || this.hp <= 0) {
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
      this.braking = false;
      return;
    }
    if (!this.driver) {
      this.speed *= Math.max(0, 1 - dt * 3);
      this.vx *= Math.max(0, 1 - dt * 3);
      this.vy *= Math.max(0, 1 - dt * 3);
      this.braking = false;
      return;
    }

    // A driver's profile (e.g. Jason's wheelman perk) can boost top speed/
    // accel and tighten grip on land vehicles -- defaults keep every other
    // driver (Lucia, a hijacked civilian, etc.) at the vehicle's own stats.
    const driverDef = this.driver.def || {};
    const speedMult = driverDef.vehicleSpeedMultiplier ?? 1;
    const gripBonus = driverDef.vehicleGripBonus ?? 0;
    const accel = this.def.accel * speedMult;
    const maxSpeed = this.def.maxSpeed * speedMult;
    const turnRate = this.def.turnRate;
    const grip = clamp(this.def.grip + gripBonus, 0, 0.99);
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
    this.y = clamp(this.y, this.radius, CITY_HEIGHT - this.radius);

    const preX = this.x;
    const preY = this.y;
    resolveCircleVsRects(this, this.radius, buildingRects);
    // A hard crash into a building at speed chips durability and scrubs
    // speed -- only triggers on buildings the collision resolver actually
    // had to push it out of, not everyday low-speed nudging.
    if ((this.x !== preX || this.y !== preY) && Math.abs(this.speed) > CRASH_SPEED_THRESHOLD) {
      this.takeDamage((Math.abs(this.speed) - CRASH_SPEED_THRESHOLD) * CRASH_DAMAGE_SCALE);
      this.speed *= 0.5;
    }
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
    if (this.exploded) {
      this.drawWreck(ctx);
      return;
    }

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
    // Heavy dark smoke + flame fully replaces the lighter pre-burn wisp
    // once #updateDamageState promotes this vehicle past VEHICLE_BURN_
    // HP_FRACTION -- never both at once.
    if (this.burning) this.drawBurningFX(ctx);
    else if (this.smoking) this.drawSmokeFX(ctx);
  }

  // Light gray hood-smoke wisp -- the first, purely cosmetic warning stage
  // (VEHICLE_SMOKE_HP_FRACTION) before real burning/flame kicks in. Reuses
  // headlightPulse as a free-running clock since burnTimer only starts once
  // #updateDamageState promotes this vehicle to the heavier burning state.
  drawSmokeFX(ctx) {
    const { length } = this.def;
    const hoodX = this.x + Math.cos(this.angle) * length * 0.38;
    const hoodY = this.y + Math.sin(this.angle) * length * 0.38;

    ctx.save();
    for (let i = 0; i < 2; i++) {
      const phase = this.headlightPulse * 0.9 + i * 1.1;
      const rise = phase % 1.6;
      const sx = hoodX + Math.sin(phase * 1.6) * 3;
      const sy = hoodY - rise * 14;
      const a = clamp(1 - rise / 1.6, 0, 1) * 0.22;
      ctx.fillStyle = `rgba(190,190,196,${a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 3 + rise * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Rising dark smoke + a flickering 8-bit fire flame from the hood --
  // the visual warning that this vehicle's about to blow (see
  // #updateDamageState). Drawn in world space, outside the rotated
  // save/restore block above, so the smoke puffs drift straight up
  // regardless of which way the car's facing.
  drawBurningFX(ctx) {
    const { length } = this.def;
    const hoodX = this.x + Math.cos(this.angle) * length * 0.38;
    const hoodY = this.y + Math.sin(this.angle) * length * 0.38;

    ctx.save();
    for (let i = 0; i < 3; i++) {
      const phase = this.burnTimer * 1.3 + i * 1.7;
      const rise = phase % 1.4;
      const sx = hoodX + Math.sin(phase * 2) * 4;
      const sy = hoodY - rise * 18;
      const a = clamp(1 - rise / 1.4, 0, 1) * 0.35;
      ctx.fillStyle = `rgba(28,26,30,${a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 5 + rise * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const flick = Math.sin(this.burnTimer * 18) > 0;
    ctx.fillStyle = flick ? '#ff7a1e' : '#ffcf4d';
    ctx.beginPath();
    ctx.moveTo(hoodX, hoodY - 10);
    ctx.lineTo(hoodX - 4, hoodY);
    ctx.lineTo(hoodX + 4, hoodY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawGlow(ctx, hoodX, hoodY - 4, 30, 'rgba(255, 140, 40, 0.4)');
  }

  // Darkened, charred husk left behind once hp hits 0 -- no headlights,
  // no lightbar, no engine note, just a scorched silhouette with a few
  // flickering embers that cool off over VEHICLE_WRECK_EMBER_TIME.
  drawWreck(ctx) {
    const { length, width } = this.def;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 1, length * 0.52, width * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    const r = Math.min(width, 6);
    ctx.fillStyle = '#201e22';
    roundRect(ctx, -length / 2, -width / 2, length, width, r);
    ctx.fill();
    ctx.fillStyle = 'rgba(10,9,11,0.7)';
    ctx.fillRect(-length * 0.2, -width / 2, length * 0.4, width);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    roundRect(ctx, -length / 2, -width / 2, length, width, r);
    ctx.stroke();
    ctx.restore();

    const emberLife = clamp(1 - this.wreckTimer / VEHICLE_WRECK_EMBER_TIME, 0, 1);
    if (emberLife > 0.01) {
      for (let i = 0; i < 3; i++) {
        const a = this.x * 0.3 + this.y * 0.7 + i * 2.1;
        const flick = 0.4 + Math.sin(this.wreckTimer * 9 + i * 2) * 0.3;
        drawGlow(
          ctx,
          this.x + Math.cos(a) * length * 0.2,
          this.y + Math.sin(a) * width * 0.3,
          18 * emberLife,
          `rgba(255, 120, 40, ${0.3 * flick * emberLife})`
        );
      }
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
      case 'speedboat':
        ctx.fillStyle = trim;
        ctx.beginPath();
        ctx.moveTo(length * 0.5, 0);
        ctx.lineTo(length * 0.12, -width * 0.42);
        ctx.lineTo(length * 0.12, width * 0.42);
        ctx.closePath();
        ctx.fill();
        break;
      case 'cabinCruiser':
        ctx.fillStyle = trim;
        ctx.fillRect(-length * 0.15, -width * 0.4, length * 0.5, width * 0.8);
        break;
      case 'harborUtility':
        ctx.fillStyle = trim;
        ctx.fillRect(-length * 0.32, -width * 0.5, length * 0.26, width);
        break;
      default:
        break;
    }

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-length * 0.36, -width / 2 + 1, 3, width - 2);
    ctx.fillRect(length * 0.26, -width / 2 + 1, 3, width - 2);
  }
}

const WAKE_LIFETIME = 0.9;

export class Boat extends Vehicle {
  constructor(def, x, y, angle) {
    super(def, x, y, angle);
    this.domain = 'water';
    this.wake = [];
  }

  // Water physics: same arcade model as Vehicle.update, but bounded to the
  // bay instead of the roads, blocked by piers instead of buildings, and
  // trailing a fading wake while underway.
  update(dt, throttle, steer, pierRects) {
    this.headlightPulse += dt;
    // A wrecked boat ignores throttle/steer entirely and drifts to a dead
    // stop -- same immobilized-wreck contract as the base Vehicle#update.
    if (this.exploded || this.hp <= 0) {
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
      this.braking = false;
      this.ageWake(dt);
      return;
    }
    if (!this.driver) {
      this.speed *= Math.max(0, 1 - dt * 2);
      this.vx *= Math.max(0, 1 - dt * 2);
      this.vy *= Math.max(0, 1 - dt * 2);
      this.braking = false;
      this.ageWake(dt);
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

    // Stay in the bay: a small overlap west of the shoreline lets the hull
    // nestle against the quay/pier when docking, but it can never climb onto
    // sand, road, or piers (those block it like any other solid obstacle).
    this.x = clamp(this.x, WATER_EDGE_X - 24, WORLD_WIDTH - this.radius);
    this.y = clamp(this.y, this.radius, WORLD_HEIGHT - this.radius);
    resolveCircleVsRects(this, this.radius, pierRects);

    this.ageWake(dt);
  }

  ageWake(dt) {
    for (const w of this.wake) w.age += dt;
    while (this.wake.length && this.wake[0].age > WAKE_LIFETIME) this.wake.shift();
    if (Math.abs(this.speed) > 20) {
      const backX = this.x - Math.cos(this.angle) * this.def.length * 0.45;
      const backY = this.y - Math.sin(this.angle) * this.def.length * 0.45;
      this.wake.push({ x: backX, y: backY, age: 0 });
    }
  }

  draw(ctx) {
    this.drawWake(ctx);
    super.draw(ctx);
  }

  drawWake(ctx) {
    for (const w of this.wake) {
      const t = 1 - w.age / WAKE_LIFETIME;
      ctx.save();
      ctx.globalAlpha = 0.4 * t;
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, 4 + (1 - t) * 11, 2 + (1 - t) * 5, this.angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------
// Civilian road traffic
// ---------------------------------------------------------------------
// Road graph: an intersection node sits at every (col, row) of the 7x6 city
// grid (plus its outer edge), col in [0, GRID_COLS], row in [0, GRID_ROWS].
// Traffic cars travel edge-to-edge between adjacent nodes, offset into the
// right-hand lane for whichever direction they're currently driving.

function nodePos(node) {
  return { x: node.col * BLOCK_SIZE, y: node.row * BLOCK_SIZE };
}

function nodeNeighbors(node) {
  const out = [];
  if (node.col > 0) out.push({ col: node.col - 1, row: node.row });
  if (node.col < GRID_COLS) out.push({ col: node.col + 1, row: node.row });
  if (node.row > 0) out.push({ col: node.col, row: node.row - 1 });
  if (node.row < GRID_ROWS) out.push({ col: node.col, row: node.row + 1 });
  return out;
}

function sameNode(a, b) {
  return a.col === b.col && a.row === b.row;
}

// Half the road's drivable width -- the lane centerline sits this far to the
// right of the road's own centerline. Vertical edges along the easternmost
// column run along Ocean Drive, which is wider than an interior street.
function laneOffsetFor(fromNode, toNode) {
  const vertical = fromNode.col === toNode.col;
  if (vertical && fromNode.col === GRID_COLS) return OCEAN_DRIVE_WIDTH / 4;
  return ROAD_WIDTH / 4;
}

function randomNode() {
  return { col: (Math.random() * (GRID_COLS + 1)) | 0, row: (Math.random() * (GRID_ROWS + 1)) | 0 };
}

function getTrafficTypeDef() {
  return getTypeDef(randChoice(TRAFFIC_VEHICLE_TYPE_IDS));
}

// Stable ids for right-of-way tie-breaking -- see TrafficCar#yieldsAt.
let nextTrafficId = 0;

export class TrafficCar extends Vehicle {
  constructor(def, fromNode, toNode, travel) {
    super(def, 0, 0, 0);
    this._id = nextTrafficId++;
    this.isTraffic = true;
    this.bailedOut = false;
    this.fromNode = fromNode;
    this.toNode = toNode;
    this.travel = travel;
    this.offsetX = 0;
    this.offsetY = 0;
    this.cruiseFactor = randRange(TRAFFIC_CRUISE_MIN, TRAFFIC_CRUISE_MAX);
    this.panicBrakeTimer = 0;
    this.stuckTimer = 0;
    // Deadlock-recovery reverse/steer-clear maneuver -- see the stuck check
    // near the end of #driveAI. unstuckSteerSign picks a side (once, when
    // the maneuver starts) so the reverse arc actually clears away from
    // whatever's blocking instead of backing straight into it again.
    this.unstuckTimer = 0;
    this.unstuckSteerSign = 1;
    this.syncToPath(true);
  }

  // Places the car at its current progress along the from->to edge, with
  // the lane offset applied immediately (no smoothing) -- used on spawn/
  // recycle so a car never appears mid-blend from a stale offset.
  syncToPath(snap = false) {
    const from = nodePos(this.fromNode);
    const to = nodePos(this.toNode);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const segLen = Math.hypot(dx, dy) || 1;
    const dirX = dx / segLen;
    const dirY = dy / segLen;
    const laneOff = laneOffsetFor(this.fromNode, this.toNode);
    const offX = -dirY * laneOff;
    const offY = dirX * laneOff;
    if (snap) {
      this.offsetX = offX;
      this.offsetY = offY;
    }
    this.x = from.x + dirX * this.travel + this.offsetX;
    this.y = from.y + dirY * this.travel + this.offsetY;
    this.angle = Math.atan2(dirY, dirX);
    return { dirX, dirY, segLen, offX, offY };
  }

  // Startled by a nearby horn: brakes hard for a moment, same arcade read as
  // a car screeching to a stop for a pedestrian crossing.
  startle() {
    this.panicBrakeTimer = Math.max(this.panicBrakeTimer, 0.8);
  }

  // AI driving: follows the current lane edge, slows for the upcoming turn,
  // for anything ahead (other traffic, pedestrians, the player), and for
  // perpendicular traffic already in the next intersection, then picks a
  // new edge once it arrives. Only called when nobody's driving it and it
  // hasn't been abandoned mid-hijack.
  driveAI(dt, obstacles, trafficPeers, buildingRects) {
    this.headlightPulse += dt;
    // A wrecked traffic car ignores its own AI entirely instead of
    // continuing to navigate the road graph as a charred husk.
    if (this.exploded || this.hp <= 0) {
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
      this.braking = false;
      return;
    }
    const { dirX, dirY, segLen, offX, offY } = this.syncToPath(false);
    const rightX = -dirY;
    const rightY = dirX;

    // While the unstuck maneuver below is reversing this car out of a jam,
    // bias the lane-follow offset sideways (toward unstuckSteerSign) too, so
    // it actually steers clear of whatever it backed away from instead of
    // retracing the exact same line it got wedged on.
    const unstuckLateral = this.unstuckTimer > 0 ? TRAFFIC_UNSTUCK_STEER_OFFSET * this.unstuckSteerSign : 0;
    this.offsetX = smoothFollow(this.offsetX, offX + rightX * unstuckLateral, dt, 6);
    this.offsetY = smoothFollow(this.offsetY, offY + rightY * unstuckLateral, dt, 6);

    let targetSpeed = this.def.maxSpeed * this.cruiseFactor;

    const distToNode = segLen - this.travel;
    if (distToNode < TRAFFIC_TURN_SLOWDOWN_DIST) {
      targetSpeed = Math.min(targetSpeed, this.def.maxSpeed * 0.32);
    }

    // Widened forward detection cone: looks further ahead (TRAFFIC_BRAKE_
    // LOOKAHEAD, plus more at speed), and the lane tolerance widens the
    // further out it looks, so a slow/stopped car ahead is caught well
    // before bumpers touch instead of right on top of it.
    const brakeDist = TRAFFIC_BRAKE_LOOKAHEAD + Math.max(this.speed, 0) * 0.45;
    for (const ob of obstacles) {
      if (ob === this) continue;
      const ox = ob.x - this.x;
      const oy = ob.y - this.y;
      const fwd = ox * dirX + oy * dirY;
      if (fwd <= 0 || fwd > brakeDist) continue;
      const coneHalfWidth = this.def.width * 0.75 + fwd * TRAFFIC_BRAKE_CONE_SPREAD;
      const lat = Math.abs(ox * rightX + oy * rightY);
      if (lat > (ob.radius || 10) + coneHalfWidth) continue;
      const closeness = clamp(1 - fwd / brakeDist, 0, 1);
      targetSpeed = Math.min(targetSpeed, this.def.maxSpeed * (1 - closeness));
    }

    // Intersection right-of-way: hold at the crosswalk line if a
    // perpendicular car already has (or is closer to) the intersection.
    const nodeAhead = nodePos(this.toNode);
    const distToNodeActual = dist(this.x, this.y, nodeAhead.x, nodeAhead.y);
    if (distToNodeActual < TRAFFIC_INTERSECTION_HOLD_DIST
      && this.yieldsAt(trafficPeers, nodeAhead, distToNodeActual)) {
      targetSpeed = 0;
    }

    if (this.panicBrakeTimer > 0) {
      this.panicBrakeTimer -= dt;
      targetSpeed = 0;
    }

    // Deadlock recovery: stopped-or-near-stopped for too long (queued
    // traffic, a mutual yield, two cars wedged bumper-to-bumper) briefly
    // reverses and steers clear regardless of the above -- even a panic
    // brake -- so a jam never stays wedged there permanently. Once
    // stuckTimer crosses TRAFFIC_STUCK_TIME, unstuckTimer takes over and
    // overrides targetSpeed every frame of the maneuver; when it runs out,
    // normal path-following resumes and stuckTimer starts counting fresh.
    // A car still stuck but far enough off-screen gets recycled instead
    // (see Game#maybeRecycleTraffic) rather than visibly three-point-
    // turning out of a jam nobody's watching.
    if (this.unstuckTimer > 0) {
      this.unstuckTimer -= dt;
      targetSpeed = -this.def.maxSpeed * TRAFFIC_UNSTUCK_REVERSE_FACTOR;
    } else if (Math.abs(this.speed) < TRAFFIC_STUCK_SPEED) {
      this.stuckTimer += dt;
      if (this.stuckTimer > TRAFFIC_STUCK_TIME) {
        this.unstuckTimer = TRAFFIC_UNSTUCK_DURATION;
        this.unstuckSteerSign = Math.random() < 0.5 ? -1 : 1;
        this.stuckTimer = 0;
        targetSpeed = -this.def.maxSpeed * TRAFFIC_UNSTUCK_REVERSE_FACTOR;
      }
    } else {
      this.stuckTimer = 0;
    }

    // Only the unstuck maneuver ever asks for negative targetSpeed, so the
    // floor below only actually opens up while it's running -- every other
    // path still can't go below a dead stop, same as before.
    const speedFloor = this.unstuckTimer > 0 ? -this.def.maxSpeed : 0;
    this.speed = smoothFollow(this.speed, Math.max(targetSpeed, speedFloor), dt, targetSpeed < this.speed ? 5 : 2.2);
    this.braking = targetSpeed < this.speed - 8;

    this.travel += this.speed * dt;
    if (this.travel >= segLen) {
      // Carry the overshoot onto the new edge instead of snapping to 0, so
      // speed reads continuously through the turn instead of stuttering.
      this.advanceToNextEdge(this.travel - segLen);
    }
    this.syncToPath(false);
    resolveCircleVsRects(this, this.radius, buildingRects);
  }

  // True if a perpendicular ("crossing") traffic car already occupies, or
  // is closer to, the intersection node this car is approaching. Right of
  // way goes to whichever car is nearer that shared point, tie-broken by a
  // stable id, so exactly one car in any pair ever yields -- never both
  // (an instant deadlock) and never neither (a collision).
  yieldsAt(trafficPeers, node, myDist) {
    const myAxis = this.fromNode.col === this.toNode.col ? 'v' : 'h';
    for (const other of trafficPeers) {
      if (other === this || other.driver) continue;
      const otherAxis = other.fromNode.col === other.toNode.col ? 'v' : 'h';
      if (otherAxis === myAxis) continue;
      const otherDist = dist(other.x, other.y, node.x, node.y);
      if (otherDist > TRAFFIC_INTERSECTION_RADIUS) continue;
      if (otherDist < myDist - 0.01) return true;
      if (Math.abs(otherDist - myDist) <= 0.01 && other._id < this._id) return true;
    }
    return false;
  }

  advanceToNextEdge(overshoot = 0) {
    const prevFrom = this.fromNode;
    const cur = this.toNode;
    const neighbors = nodeNeighbors(cur).filter((n) => !sameNode(n, prevFrom));
    const candidates = neighbors.length ? neighbors : nodeNeighbors(cur);

    const straightCol = cur.col + (cur.col - prevFrom.col);
    const straightRow = cur.row + (cur.row - prevFrom.row);
    const straight = candidates.find((n) => n.col === straightCol && n.row === straightRow);

    const next = (straight && Math.random() < 0.65) ? straight : randChoice(candidates);

    this.fromNode = cur;
    this.toNode = next;
    this.travel = overshoot;
  }
}

// ---------------------------------------------------------------------
// VCPD police cruisers -- patrol the same road graph as civilian traffic
// (TrafficCar#driveAI, inherited unchanged) until game.js reports a live
// Wanted Level and the player falls inside this cruiser's detection
// radius, at which point it breaks off the graph entirely and drives
// straight at them with real arcade physics (Vehicle#update) instead of
// lane-following -- a 1-star "moderate follow, park up" or a 2-5 star
// "floor it and ram" depending on starLevel.
// ---------------------------------------------------------------------
export const CruiserState = Object.freeze({
  PATROL: 'patrol',
  PURSUIT: 'pursuit',
  PARKED: 'parked',
  DISABLED: 'disabled',
});

export class PoliceCruiser extends TrafficCar {
  constructor(def, fromNode, toNode, travel) {
    super(def, fromNode, toNode, travel);
    this.cruiserState = CruiserState.PATROL;
    this.sirenPhase = Math.random() * Math.PI * 2;
    this.dismounted = false;
    this.ramCooldown = 0;
    this.disabledTimer = 0;
    // Crew-disembark state -- see Game#deployCruiserCrew/#reboardCruiserCrew.
    // `crewDeployed` gates a single dismount per stop (never re-spawns a
    // fresh crew while the current one is still out); `deployedOfficers` is
    // Game's own list of the VCPDCop instances this cruiser is responsible
    // for, so it can pull exactly those back out of the cops pool again.
    this.crewDeployed = false;
    this.deployedOfficers = [];
  }

  // Bullet damage from the player/companion's drive-by fire, or the fast
  // burn-down drain once #updateDamageState has pushed this cruiser into
  // the heavy-burning state -- enough of either pulls it out of the chase
  // entirely for a while instead of it soaking fire forever. Overrides the
  // base Vehicle#takeDamage: this is "disabled, then recalled fresh as a
  // reinforcement" rather than a lingering wreck that respawns off-screen
  // like an ordinary vehicle -- keeps the Wanted System's bounded cruiser
  // pool intact. Still marks `exploded` on the way down purely for the
  // charred-wreck look (Vehicle#draw) while it sits there disabled; returns
  // true the exact call that brings it down, so game.js knows to play the
  // explosion fx/blast damage/camera shake exactly once.
  takeDamage(dmg) {
    if (this.cruiserState === CruiserState.DISABLED) return false;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.cruiserState = CruiserState.DISABLED;
      this.disabledTimer = CRUISER_DISABLED_TIME;
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.braking = true;
      this.exploded = true;
      return true;
    }
    return false;
  }

  // Progressive smoke/fire tick, mirroring Vehicle#updateDamageState's
  // thresholds/timing -- but a disabled cruiser is pulled from the fight
  // (see #takeDamage) rather than left sitting as a wreck, so this never
  // runs once CruiserState.DISABLED. Returns true the instant the burn-
  // down drain itself finishes the cruiser off, same "just detonated"
  // signal #takeDamage gives a direct killing shot.
  updateDamageState(dt) {
    if (this.cruiserState === CruiserState.DISABLED) return false;
    if (!this.smoking && this.hp <= this.maxHp * VEHICLE_SMOKE_HP_FRACTION) {
      this.smoking = true;
    }
    if (!this.burning && this.hp <= this.maxHp * VEHICLE_BURN_HP_FRACTION) {
      this.burning = true;
      this.burnTimer = 0;
    }
    if (!this.burning) return false;
    this.burnTimer += dt;
    const drainPerSec = (this.maxHp * VEHICLE_BURN_HP_FRACTION) / VEHICLE_BURN_DRAIN_TIME;
    return this.takeDamage(drainPerSec * dt);
  }

  // obstacles/trafficPeers/buildingRects: same shared collections game.js
  // builds each frame for ordinary traffic (so cruisers still brake for
  // peds/cars and respect intersections while on PATROL). playerPos is the
  // live point to close in on; detectRadius is 0 while the Wanted Level is
  // clear, which keeps every cruiser on its normal patrol loop.
  updateCruiser(dt, obstacles, trafficPeers, buildingRects, playerPos, detectRadius, starLevel) {
    this.sirenPhase += dt * 9;
    if (this.ramCooldown > 0) this.ramCooldown -= dt;

    if (this.cruiserState === CruiserState.DISABLED) {
      this.disabledTimer -= dt;
      if (this.disabledTimer <= 0) recallCruiserAsReinforcement(this, { x: this.x, y: this.y });
      return;
    }

    // Crew's already out fighting on foot (see Game#deployCruiserCrew) --
    // the cruiser itself just idles at the curb with lights flashing (no
    // driving, no re-ram) until Game's own reboard check (player beyond
    // CRUISER_REBOARD_DIST, or the Wanted Level clearing) pulls the
    // officers back in and frees it to patrol/pursue again.
    if (this.crewDeployed) {
      const decay = Math.max(0, 1 - dt * 4);
      this.speed *= decay;
      this.vx *= decay;
      this.vy *= decay;
      resolveCircleVsRects(this, this.radius, buildingRects);
      return;
    }

    const d = dist(this.x, this.y, playerPos.x, playerPos.y);
    const inRange = detectRadius > 0 && d <= detectRadius;

    if (!inRange) {
      if (this.cruiserState !== CruiserState.PATROL) {
        this.cruiserState = CruiserState.PATROL;
        this.dismounted = false;
        this.syncToPath(true);
      }
      this.driveAI(dt, obstacles, trafficPeers, buildingRects);
      return;
    }

    this.starLevel = starLevel;

    // Any star level: once it's closed to within engagement range, brake to
    // a stop with sirens still flashing instead of ramming forever -- this
    // is the moment Game#deployCruiserCrew lets 1-2 officers actually climb
    // out and pursue/engage on foot, rather than the cruiser just sitting
    // there "parked" with nobody home.
    if (d <= CRUISER_ENGAGE_DIST) {
      this.cruiserState = CruiserState.PARKED;
      this.dismounted = true;
      const decay = Math.max(0, 1 - dt * 4);
      this.speed *= decay;
      this.vx *= decay;
      this.vy *= decay;
      resolveCircleVsRects(this, this.radius, buildingRects);
      return;
    }

    this.cruiserState = CruiserState.PURSUIT;
    const desiredAngle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
    let diff = ((desiredAngle - this.angle + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    const steer = clamp(diff / (this.def.turnRate * 0.35), -1, 1);
    const throttle = CRUISER_CHASE_THROTTLE[starLevel] ?? 1;

    // Bypasses TrafficCar's road-graph lane following entirely -- straight
    // arcade driving at the player, same physics the player's own car uses.
    Vehicle.prototype.update.call(this, dt, throttle, steer, buildingRects);
  }

  draw(ctx) {
    super.draw(ctx);
    // Flashing lightbar + additive glow only kicks in at 2+ stars, per the
    // escalation spec -- a 1-star cruiser just follows/parks on headlights.
    // Stays lit through PARKED too (braking to engage, or crew already out
    // and fighting), not just while actively PURSUIT-ramming.
    const engaging = this.cruiserState === CruiserState.PURSUIT || this.cruiserState === CruiserState.PARKED;
    if (engaging && this.starLevel >= CRUISER_SIREN_MIN_STARS) {
      this.drawLightbar(ctx);
    }
  }

  drawLightbar(ctx) {
    drawPulsingLightbar(ctx, this.x, this.y, this.sirenPhase);
  }
}

// Flashing red/blue emergency-lightbar dot + additive glow, shared by any
// pursuing cruiser (PoliceCruiser) and any parked roadblock cruiser
// (RoadblockCruiser) alike.
function drawPulsingLightbar(ctx, x, y, sirenPhase) {
  const blinkOn = Math.sin(sirenPhase) > 0;
  const color = blinkOn ? 'rgba(255,40,40,0.95)' : 'rgba(50,120,255,0.95)';
  const glow = blinkOn ? 'rgba(255,40,40,0.5)' : 'rgba(50,120,255,0.5)';
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGlow(ctx, x, y, 52, glow);
}

export function createPoliceCruisers() {
  const cruisers = [];
  for (let i = 0; i < CRUISER_COUNT; i++) {
    const fromNode = randomNode();
    const toNode = randChoice(nodeNeighbors(fromNode));
    const segLen = Math.hypot(
      (toNode.col - fromNode.col) * BLOCK_SIZE,
      (toNode.row - fromNode.row) * BLOCK_SIZE
    );
    cruisers.push(new PoliceCruiser(getTypeDef('policeCruiser'), fromNode, toNode, randRange(0, segLen)));
  }
  return cruisers;
}

// Reinforcement call-in: repositions an idle (patrolling) cruiser onto a
// fresh road edge near the player -- off-camera, but close enough that its
// very next PURSUIT check immediately picks the chase back up -- instead of
// growing the pool as Wanted Levels rise.
export function recallCruiserAsReinforcement(cruiser, playerPos) {
  const baseCol = clamp(Math.round(playerPos.x / BLOCK_SIZE), 0, GRID_COLS);
  const baseRow = clamp(Math.round(playerPos.y / BLOCK_SIZE), 0, GRID_ROWS);
  const angle = Math.random() * Math.PI * 2;
  const fromNode = {
    col: clamp(baseCol + Math.round(Math.cos(angle) * 2), 0, GRID_COLS),
    row: clamp(baseRow + Math.round(Math.sin(angle) * 2), 0, GRID_ROWS),
  };
  const neighbors = nodeNeighbors(fromNode);
  const toNode = neighbors.length ? randChoice(neighbors) : fromNode;
  const segLen = Math.hypot(
    (toNode.col - fromNode.col) * BLOCK_SIZE,
    (toNode.row - fromNode.row) * BLOCK_SIZE
  ) || 1;
  cruiser.fromNode = fromNode;
  cruiser.toNode = toNode;
  cruiser.travel = randRange(0, segLen);
  cruiser.speed = 0;
  cruiser.vx = 0;
  cruiser.vy = 0;
  cruiser.braking = false;
  cruiser.cruiserState = CruiserState.PATROL;
  cruiser.dismounted = false;
  // Defensive reset -- Game#reboardCruiserCrew already clears these the
  // instant this cruiser explodes (see Game#updateCruisers), well before
  // its disabledTimer ever gets here, but a stale crew reference lingering
  // on a cruiser that's about to patrol fresh elsewhere would otherwise be
  // a silent leak in the cops pool.
  cruiser.crewDeployed = false;
  cruiser.deployedOfficers = [];
  cruiser.ramCooldown = 0;
  cruiser.hp = cruiser.maxHp;
  cruiser.disabledTimer = 0;
  cruiser.smoking = false;
  cruiser.burning = false;
  cruiser.burnTimer = 0;
  cruiser.exploded = false;
  cruiser.wreckTimer = 0;
  cruiser.syncToPath(true);
}

// ---------------------------------------------------------------------
// 4-Star VCPD Roadblocks -- parked cruisers + barricades thrown across the
// road ahead of a fleeing player. Unlike every other parked vehicle in the
// game (which never needs to move, so Vehicle#update's no-driver branch
// just decays speed and returns), these are dynamic bodies: a ram shoves
// and spins them aside via #applyRamImpulse instead of behaving like a
// static building wall.
// ---------------------------------------------------------------------
export class RoadblockCruiser extends Vehicle {
  constructor(def, x, y, angle) {
    super(def, x, y, angle);
    this.sirenPhase = Math.random() * Math.PI * 2;
  }

  update(dt, buildingRects) {
    this.headlightPulse += dt;
    // A wrecked roadblock cruiser stays put -- no more siren/friction
    // movement, just the charred husk from Vehicle#draw.
    if (this.exploded || this.hp <= 0) {
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
      this.braking = false;
      return;
    }
    this.sirenPhase += dt * 9;
    const decay = Math.max(0, 1 - dt * ROADBLOCK_BODY_FRICTION);
    this.speed *= decay;
    this.vx *= decay;
    this.vy *= decay;
    this.angularVelocity = (this.angularVelocity || 0) * decay;
    this.braking = false;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.angularVelocity * dt;

    this.x = clamp(this.x, this.radius, VEHICLE_MAX_X - this.radius);
    this.y = clamp(this.y, this.radius, CITY_HEIGHT - this.radius);
    resolveCircleVsRects(this, this.radius, buildingRects);
  }

  // A ram's impulse: shoves this cruiser away from the hit along (dirX,
  // dirY) and kicks off a visible spin, scaled by impact speed and this
  // cruiser's own mass -- a stiffer shove than a feather-light barricade,
  // but still never a dead stop for whoever hit it.
  applyRamImpulse(dirX, dirY, speed) {
    const push = (speed * ROADBLOCK_RAM_IMPULSE_SCALE) / ROADBLOCK_CRUISER_MASS;
    this.vx += dirX * push;
    this.vy += dirY * push;
    this.speed = Math.hypot(this.vx, this.vy);
    this.angularVelocity = (this.angularVelocity || 0) + (Math.random() < 0.5 ? -1 : 1) * speed * ROADBLOCK_RAM_SPIN_SCALE;
  }

  draw(ctx) {
    super.draw(ctx);
    // A wrecked cruiser's emergency lights are dead along with everything
    // else -- base Vehicle#draw already swapped to the charred-wreck
    // silhouette above, so just skip the (otherwise still-flashing) bar.
    if (!this.exploded) drawPulsingLightbar(ctx, this.x, this.y, this.sirenPhase);
  }
}

const BARRICADE_RADIUS = 13;

// Pixel-art orange/white sawhorse barricade flanking the roadblock
// cruisers -- a far lighter dynamic body than a cruiser, so it gets
// shoved aside (and can tumble) by almost any hit.
export class RoadblockBarricade {
  constructor(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.angularVelocity = 0;
    this.knocked = false;
  }

  get radius() {
    return BARRICADE_RADIUS;
  }

  update(dt) {
    const decay = Math.max(0, 1 - dt * ROADBLOCK_BODY_FRICTION);
    this.vx *= decay;
    this.vy *= decay;
    this.angularVelocity *= decay;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.angularVelocity * dt;
  }

  applyRamImpulse(dirX, dirY, speed) {
    this.knocked = true;
    const push = Math.max(speed * 0.9, 40);
    this.vx += dirX * push;
    this.vy += dirY * push;
    this.angularVelocity += (Math.random() < 0.5 ? -1 : 1) * speed * 0.012;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Two A-frame legs plus a horizontal diagonal-striped crossbar -- the
    // classic sawhorse "POLICE LINE" barricade silhouette.
    ctx.strokeStyle = '#2a2a33';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-11, 8); ctx.lineTo(-4, -6);
    ctx.moveTo(11, 8); ctx.lineTo(4, -6);
    ctx.stroke();

    const barW = 24;
    const barH = 7;
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(-barW / 2 - 1, -barH / 2 - 7, barW + 2, barH + 2);
    const stripes = 5;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ff8a1e' : '#f0ede0';
      const sx = -barW / 2 + (i * barW) / stripes;
      ctx.fillRect(sx, -barH / 2 - 6, barW / stripes, barH);
    }

    ctx.restore();
  }
}

// Builds the initial roaming traffic pool, scattered across random edges of
// the grid with randomized progress so they aren't all bunched at intersections.
export function createTraffic() {
  const cars = [];
  for (let i = 0; i < TRAFFIC_COUNT; i++) {
    const car = spawnFreshTrafficCar();
    cars.push(car);
  }
  return cars;
}

function spawnFreshTrafficCar() {
  const fromNode = randomNode();
  const neighbors = nodeNeighbors(fromNode);
  const toNode = randChoice(neighbors);
  const segLen = Math.hypot(
    (toNode.col - fromNode.col) * BLOCK_SIZE,
    (toNode.row - fromNode.row) * BLOCK_SIZE
  );
  return new TrafficCar(getTrafficTypeDef(), fromNode, toNode, randRange(0, segLen));
}

// Respawns an abandoned/far-off car as a fresh civilian vehicle elsewhere in
// the grid -- keeps traffic density steady without the player ever seeing
// cars pop in nearby.
export function respawnTrafficCar(car, playerPos) {
  let fromNode = randomNode();
  let toNode = randChoice(nodeNeighbors(fromNode));
  for (let attempt = 0; attempt < 6; attempt++) {
    const p = nodePos(fromNode);
    if (dist(p.x, p.y, playerPos.x, playerPos.y) > TRAFFIC_RECYCLE_DIST * 0.6) break;
    fromNode = randomNode();
    toNode = randChoice(nodeNeighbors(fromNode));
  }
  const segLen = Math.hypot(
    (toNode.col - fromNode.col) * BLOCK_SIZE,
    (toNode.row - fromNode.row) * BLOCK_SIZE
  );
  car.def = getTrafficTypeDef();
  car.fromNode = fromNode;
  car.toNode = toNode;
  car.travel = randRange(0, segLen);
  car.speed = 0;
  car.vx = 0;
  car.vy = 0;
  car.braking = false;
  car.bailedOut = false;
  car.panicBrakeTimer = 0;
  car.stuckTimer = 0;
  car.unstuckTimer = 0;
  car.locked = car.def.locked;
  car.driver = null;
  car.passenger = null;
  car.maxHp = car.def.maxHp ?? VEHICLE_DEFAULT_HP;
  car.hp = car.maxHp;
  car.smoking = false;
  car.burning = false;
  car.burnTimer = 0;
  car.exploded = false;
  car.wreckTimer = 0;
  car.syncToPath(true);
}

// Pairwise separation: if two traffic cars' circles overlap (wedged
// together by a jam, a tight turn, or the deadlock creep), gently push them
// apart along the line between their centers instead of letting them sit
// stacked on top of each other. Cars currently under player control are
// left alone -- only the AI-driven/parked pool gets nudged.
export function separateTrafficCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.driver) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.driver) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (d >= minDist) continue;
      const push = (minDist - d) / 2;
      const nx = d > 0.0001 ? dx / d : 1;
      const ny = d > 0.0001 ? dy / d : 0;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

// The horn's actual sound (sustained while [H] is held) lives in
// js/audio.js#startHorn/stopHorn now -- this module only owns the startle
// gameplay effect, see Game#triggerHorn in js/game.js.

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Pay 'n' Spray: repaints the vehicle a fresh color/trim pair (never the
// one it's already wearing) and restores full durability. `def` is shared
// by every instance of that vehicle type (TrafficCar pool included), so
// this clones it rather than mutating the shared VEHICLE_TYPES entry --
// otherwise every sedan in the city would repaint along with this one.
export function resprayVehicle(vehicle) {
  const choices = RESPRAY_COLORS.filter((p) => p.color !== vehicle.def.color);
  const paint = randChoice(choices.length ? choices : RESPRAY_COLORS);
  vehicle.def = { ...vehicle.def, color: paint.color, trim: paint.trim };
  vehicle.hp = vehicle.maxHp;
  vehicle.smoking = false;
  vehicle.burning = false;
  vehicle.burnTimer = 0;
  vehicle.exploded = false;
  vehicle.wreckTimer = 0;
}

// Each story vehicle remembers its own original spawn point/heading so a
// wrecked one can be reset back to it once its charred husk drifts
// off-screen (see game.js#respawnStoryVehicle) -- there's no recycling
// pool for this fixed handful of cars the way there is for civilian traffic.
export function createVehicles() {
  return VEHICLE_SPAWNS.map((s) => {
    const v = new Vehicle(getTypeDef(s.type), s.x, s.y, s.angle);
    v.spawn = { x: s.x, y: s.y, angle: s.angle };
    return v;
  });
}

export function createBoats() {
  return BOAT_SPAWNS.map((s) => new Boat(getBoatTypeDef(s.type), s.x, s.y, s.angle));
}
