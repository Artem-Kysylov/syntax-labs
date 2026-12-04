// Grand Bit Auto VI :: vehicle pool, arcade drift physics, and rendering

import {
  VEHICLE_TYPES, VEHICLE_SPAWNS, VEHICLE_MAX_X, CITY_HEIGHT,
  BOAT_TYPES, BOAT_SPAWNS, WATER_EDGE_X, WORLD_WIDTH, WORLD_HEIGHT,
  GRID_COLS, GRID_ROWS, BLOCK_SIZE, ROAD_WIDTH, OCEAN_DRIVE_WIDTH,
  TRAFFIC_COUNT, TRAFFIC_VEHICLE_TYPE_IDS, TRAFFIC_CRUISE_MIN, TRAFFIC_CRUISE_MAX,
  TRAFFIC_RECYCLE_DIST, TRAFFIC_BRAKE_LOOKAHEAD, TRAFFIC_BRAKE_CONE_SPREAD, TRAFFIC_TURN_SLOWDOWN_DIST,
  TRAFFIC_INTERSECTION_HOLD_DIST, TRAFFIC_INTERSECTION_RADIUS,
  TRAFFIC_STUCK_SPEED, TRAFFIC_STUCK_TIME, TRAFFIC_STUCK_CREEP_FACTOR,
} from './constants.js';
import { clamp, lerp, resolveCircleVsRects, drawGlow, smoothFollow, randRange, randChoice, dist, getAudioCtx } from './utils.js';

function getTypeDef(id) {
  return VEHICLE_TYPES.find((t) => t.id === id);
}

function getBoatTypeDef(id) {
  return BOAT_TYPES.find((t) => t.id === id);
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
    const { dirX, dirY, segLen, offX, offY } = this.syncToPath(false);
    this.offsetX = smoothFollow(this.offsetX, offX, dt, 6);
    this.offsetY = smoothFollow(this.offsetY, offY, dt, 6);

    const rightX = -dirY;
    const rightY = dirX;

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
    // traffic, a mutual yield, two cars wedged together) creeps forward
    // regardless of the above, so an intersection never jams permanently.
    if (Math.abs(this.speed) < TRAFFIC_STUCK_SPEED) {
      this.stuckTimer += dt;
    } else {
      this.stuckTimer = 0;
    }
    if (this.stuckTimer > TRAFFIC_STUCK_TIME) {
      targetSpeed = Math.max(targetSpeed, this.def.maxSpeed * TRAFFIC_STUCK_CREEP_FACTOR);
    }

    this.speed = smoothFollow(this.speed, Math.max(targetSpeed, 0), dt, targetSpeed < this.speed ? 5 : 2.2);
    this.braking = targetSpeed < this.speed - 8;

    this.travel += Math.max(this.speed, 0) * dt;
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
  car.locked = car.def.locked;
  car.driver = null;
  car.passenger = null;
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

// Retro two-tone car horn -- a quick "honk-honk" square-wave blast.
export function playHorn() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  honkTone(ctx, 300, 0, 0.16);
  honkTone(ctx, 300, 0.2, 0.22);
}

function honkTone(ctx, freq, startOffset, duration) {
  const t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.22, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration);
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

export function createBoats() {
  return BOAT_SPAWNS.map((s) => new Boat(getBoatTypeDef(s.type), s.x, s.y, s.angle));
}
