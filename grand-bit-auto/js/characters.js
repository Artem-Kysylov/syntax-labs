// Grand Bit Auto VI :: on-foot characters, player control, and companion AI

import {
  CHARACTERS, WALK_SPEED, SPRINT_SPEED, CITY_WIDTH, CITY_HEIGHT, WATER_EDGE_X, COMPANION_FOLLOW_DIST,
  SIDEWALK_WIDTH, BOARDWALK_X, SAND_X, DOCKS_Y_START, PIERS,
  PED_RADIUS, PED_COUNT, PED_WALK_SPEED, PED_SPRINT_SPEED, PED_PANIC_DURATION, PED_OUTFITS, PED_CROSSING_CHANCE,
} from './constants.js';
import { dist, resolveCircleVsRects, clampToShore, randRange, randChoice, clamp } from './utils.js';
import { SPRITE_FRAMES, drawSpriteFrame, isSheetReady } from './sprites.js';

export const CHAR_RADIUS = 9;

// On-screen height (world px) a sprite frame is scaled to -- width follows
// from each frame's own aspect ratio so poses with wider silhouettes (a
// driving lean, a ragdoll sprint) don't get squashed to a fixed box.
const SPRITE_DRAW_HEIGHT = 32;

// Buckets a facing vector into one of the four cardinal sprite directions.
function pickDirection(facing) {
  if (Math.abs(facing.y) >= Math.abs(facing.x)) {
    return facing.y >= 0 ? 'south' : 'north';
  }
  return facing.x >= 0 ? 'east' : 'west';
}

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
    // Gameplay profile -- defaults keep non-roster characters (pedestrians,
    // bailed-out drivers) at the original neutral values.
    this.moveSpeedMultiplier = def.moveSpeedMultiplier ?? 1;
    this.combatMultiplier = def.combatMultiplier ?? 1;
    this.maxHP = def.maxHP ?? 100;
    this.hp = this.maxHP;
  }

  updateOnFoot(dt, dirX, dirY, sprint, buildingRects, pierRects = []) {
    const len = Math.hypot(dirX, dirY);
    this.moving = len > 0.001;
    this.sprinting = sprint && this.moving;
    if (this.moving) {
      const nx = dirX / len;
      const ny = dirY / len;
      this.facing = { x: nx, y: ny };
      const speed = (this.sprinting ? SPRINT_SPEED : WALK_SPEED) * this.moveSpeedMultiplier;
      this.x += nx * speed * dt;
      this.y += ny * speed * dt;
    }
    const shore = clampToShore(this.x, this.y, CHAR_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
    this.animTimer += dt * (this.sprinting ? 10 : 6);
  }

  updateCompanion(dt, target, buildingRects, pierRects = []) {
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const d = Math.hypot(dx, dy);
    this.moving = d > 4;
    if (this.moving) {
      // Rubber-band catch-up: if the companion falls far behind or gets
      // stuck off-screen behind geometry, close the gap much faster.
      // If it falls absurdly far behind (hard-stuck), just snap to target.
      if (d > COMPANION_TELEPORT_DIST) {
        const shore = clampToShore(target.x, target.y, CHAR_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
        this.x = shore.x;
        this.y = shore.y;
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
      speed *= this.moveSpeedMultiplier;

      const step = Math.min(d, speed * dt);
      this.x += nx * step;
      this.y += ny * step;
    }
    const shore = clampToShore(this.x, this.y, CHAR_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, CHAR_RADIUS, buildingRects);
    this.animTimer += dt * (this.moving ? 7 : 2);
  }

  beginBoardingApproach(vehicle, seat) {
    this.vehicleTarget = vehicle;
    this.boardSeat = seat;
  }

  // Walks the character up to a vehicle's seat position; returns true once
  // they've arrived and been seated.
  updateBoardingApproach(dt, buildingRects, pierRects = []) {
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
    const shore = clampToShore(this.x, this.y, CHAR_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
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

  // Picks the sprite-sheet frame for this instant (idle/walk/sprint x
  // facing direction) -- null if this character has no sheet (pedestrians)
  // or it hasn't finished loading yet, so the caller can fall back.
  pickSpriteFrame() {
    const frameSet = SPRITE_FRAMES[this.id];
    if (!frameSet || !isSheetReady(this.id)) return null;
    const dir = pickDirection(this.facing);
    if (!this.moving) {
      return { frame: { south: frameSet.idle.front, north: frameSet.idle.back, east: frameSet.idle.right, west: frameSet.idle.left }[dir], flip: false };
    }
    if (this.sprinting) {
      return { frame: frameSet.sprint, flip: dir === 'west' };
    }
    const cycle = { south: frameSet.walkSouth, north: frameSet.walkNorth, east: frameSet.walkEast, west: frameSet.walkWest }[dir];
    const idx = Math.floor(this.animTimer) % cycle.length;
    return { frame: cycle[idx], flip: false };
  }

  drawSprite(ctx, isActive) {
    const picked = this.pickSpriteFrame();
    if (!picked || !picked.frame) return false;
    const { frame, flip } = picked;
    const drawH = SPRITE_DRAW_HEIGHT;
    const drawW = drawH * (frame.w / frame.h);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (flip) ctx.scale(-1, 1);
    const drawn = drawSpriteFrame(ctx, this.id, frame, -drawW / 2, -drawH + 5, drawW, drawH);
    if (flip) ctx.scale(-1, 1); // undo so anything drawn after (the ring) isn't mirrored

    if (isActive) {
      ctx.strokeStyle = '#00eaff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -4, 15, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
    return drawn;
  }

  draw(ctx, isActive) {
    if (this.drawSprite(ctx, isActive)) return;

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

// ---------------------------------------------------------------------
// Pedestrians -- wandering civilians with zone-appropriate outfits and
// panic/flee AI. Not player-controlled: Pedestrian reuses Character's
// rendering but drives its own wander/patrol/panic state each frame.
// ---------------------------------------------------------------------
const PED_IDLE_MIN = 0.4;
const PED_IDLE_MAX = 1.8;
const PED_ARRIVE_DIST = 10;
const PED_KNOCKBACK_SPEED = 300;
const PED_KNOCKBACK_DECAY = 6;

// How far outside its own building's footprint a calm pedestrian's sidewalk
// ring sits. Must clear PED_RADIUS so the building-collision safety net
// never fires during ordinary edge-following (a constant 1px overlap there
// would otherwise nudge the pedestrian off-axis every frame) -- a small
// margin past the radius keeps it inside the sidewalk strip, not the road.
const RING_OFFSET = Math.min(PED_RADIUS + 1, SIDEWALK_WIDTH);

// Corner indices: 0=TL, 1=TR, 2=BL, 3=BR. The ring must be walked in
// perimeter order -- TL->TR->BR->BL->TL -- never TR->BL or BL->TR, which
// are the rectangle's diagonals and would cut straight across the block.
const RING_NEXT = { 0: 1, 1: 3, 3: 2, 2: 0 };

// For each corner, the orthogonal neighbor(s) whose matching corner sits at
// the same intersection -- i.e. a straight, non-diagonal crosswalk crossing.
// (dcol, drow) locates the neighbor block; `mirror` is which of its own
// corners coincides with this one.
const CORNER_CROSSINGS = {
  0: [{ dcol: -1, drow: 0, mirror: 1 }, { dcol: 0, drow: -1, mirror: 2 }],
  1: [{ dcol: 1, drow: 0, mirror: 0 }, { dcol: 0, drow: -1, mirror: 3 }],
  2: [{ dcol: -1, drow: 0, mirror: 3 }, { dcol: 0, drow: 1, mirror: 0 }],
  3: [{ dcol: 1, drow: 0, mirror: 2 }, { dcol: 0, drow: 1, mirror: 1 }],
};

function cornerPoint(b, idx) {
  const o = RING_OFFSET;
  switch (idx) {
    case 0: return { x: b.x - o, y: b.y - o };
    case 1: return { x: b.x + b.w + o, y: b.y - o };
    case 2: return { x: b.x - o, y: b.y + b.h + o };
    default: return { x: b.x + b.w + o, y: b.y + b.h + o };
  }
}

// Valid straight-crosswalk crossings available from `building`'s corner
// `cornerIndex`, keyed off the shared buildingsByKey lookup -- empty at the
// outer edge of the grid where there's no neighbor on that side.
function crossingsFor(building, cornerIndex, buildingsByKey) {
  const out = [];
  for (const c of CORNER_CROSSINGS[cornerIndex]) {
    const nb = buildingsByKey.get(`${building.col + c.dcol},${building.row + c.drow}`);
    if (!nb) continue;
    out.push({ building: nb, cornerIndex: c.mirror, point: cornerPoint(nb, c.mirror) });
  }
  return out;
}

export class Pedestrian extends Character {
  constructor(outfit, x, y, zone, bounds) {
    super(outfit, x, y);
    this.zone = zone;
    this.bounds = bounds;
    this.target = { x, y };
    this.building = null;
    this.cornerIndex = -1;
    this.pendingBuilding = null;
    this.pendingCornerIndex = -1;
    this.idleTimer = randRange(0, PED_IDLE_MAX);
    this.panicTimer = 0;
    this.panicDirX = 0;
    this.panicDirY = 0;
    this.kbVx = 0;
    this.kbVy = 0;
    this.ttl = null;
  }

  pickNewTarget() {
    const b = this.bounds;
    if (b.type === 'city') {
      // Commit whichever corner we just arrived at (ring step or crosswalk
      // crossing) before deciding the next leg from there.
      if (this.pendingBuilding) {
        this.building = this.pendingBuilding;
        this.cornerIndex = this.pendingCornerIndex;
        this.pendingBuilding = null;
      }
      const crossings = crossingsFor(this.building, this.cornerIndex, b.buildingsByKey);
      if (crossings.length && Math.random() < PED_CROSSING_CHANCE) {
        const choice = randChoice(crossings);
        this.target = choice.point;
        this.pendingBuilding = choice.building;
        this.pendingCornerIndex = choice.cornerIndex;
      } else {
        const nextIndex = RING_NEXT[this.cornerIndex];
        this.target = cornerPoint(this.building, nextIndex);
        this.pendingBuilding = this.building;
        this.pendingCornerIndex = nextIndex;
      }
    } else if (b.type === 'dock' && b.piers && Math.random() < 0.35) {
      const pier = randChoice(b.piers);
      this.target = {
        x: randRange(pier.x + PED_RADIUS + 2, pier.x + pier.w - PED_RADIUS - 2),
        y: randRange(pier.y + PED_RADIUS + 2, pier.y + pier.h - PED_RADIUS - 2),
      };
    } else {
      this.target = { x: randRange(b.minX, b.maxX), y: randRange(b.minY, b.maxY) };
    }
  }

  // Startled away from (fromX, fromY): sprints off in the opposite
  // direction, with an instant arcade knockback shove if it was a direct hit.
  // Panicking is the ONLY state allowed to leave the sidewalk/crosswalk
  // network -- a fleeing pedestrian may cut straight across a road.
  panic(fromX, fromY, knockback) {
    let dx = this.x - fromX;
    let dy = this.y - fromY;
    let len = Math.hypot(dx, dy);
    if (len < 0.01) {
      dx = Math.random() * 2 - 1;
      dy = Math.random() * 2 - 1;
      len = Math.hypot(dx, dy) || 1;
    }
    this.panicDirX = dx / len;
    this.panicDirY = dy / len;
    this.panicTimer = Math.max(this.panicTimer, PED_PANIC_DURATION);
    if (knockback) {
      this.kbVx = this.panicDirX * PED_KNOCKBACK_SPEED;
      this.kbVy = this.panicDirY * PED_KNOCKBACK_SPEED;
    }
  }

  update(dt, buildingRects, pierRects) {
    const onSidewalkNetwork = this.bounds.type === 'city';

    if (this.panicTimer > 0) {
      this.panicTimer -= dt;
      this.moving = true;
      this.sprinting = true;
      this.facing = { x: this.panicDirX, y: this.panicDirY };
      this.x += this.panicDirX * PED_SPRINT_SPEED * dt + this.kbVx * dt;
      this.y += this.panicDirY * PED_SPRINT_SPEED * dt + this.kbVy * dt;
      const decay = Math.max(0, 1 - dt * PED_KNOCKBACK_DECAY);
      this.kbVx *= decay;
      this.kbVy *= decay;
      this.animTimer += dt * 10;
    } else if (this.idleTimer > 0) {
      this.idleTimer -= dt;
      this.moving = false;
      this.animTimer += dt * 1.5;
    } else {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < PED_ARRIVE_DIST) {
        if (onSidewalkNetwork) {
          // Snap exactly onto the waypoint just reached -- "close enough"
          // (within PED_ARRIVE_DIST) would otherwise leave a small residual
          // offset that the next leg walks off at an angle instead of
          // starting the next axis-aligned segment clean.
          this.x = this.target.x;
          this.y = this.target.y;
        }
        this.pickNewTarget();
        this.idleTimer = randRange(PED_IDLE_MIN, PED_IDLE_MAX);
        this.moving = false;
      } else {
        let nx = dx / d;
        let ny = dy / d;
        // City-zone waypoints are always along a sidewalk edge or straight
        // through a crosswalk, so the direct line is already clear -- no
        // obstacle steering, which could otherwise deflect a calm
        // pedestrian off that line and out into the road.
        if (!onSidewalkNetwork) {
          const steered = steerAroundObstacles(this.x, this.y, nx, ny, buildingRects);
          nx = steered.x;
          ny = steered.y;
        }
        this.facing = { x: nx, y: ny };
        this.moving = true;
        this.sprinting = false;
        this.x += nx * PED_WALK_SPEED * dt;
        this.y += ny * PED_WALK_SPEED * dt;
      }
      this.animTimer += dt * (this.moving ? 6 : 1.5);
    }

    const shore = clampToShore(this.x, this.y, PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, PED_RADIUS, buildingRects);
  }

  draw(ctx) {
    super.draw(ctx, false);
    if (this.zone === 'dock') {
      // A hi-vis stripe across the torso, reading as a safety vest.
      const bob = this.moving ? Math.abs(Math.sin(this.animTimer)) * 2 : 0;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.fillStyle = 'rgba(255, 220, 90, 0.85)';
      ctx.fillRect(-6, -7 - bob, 12, 2.5);
      ctx.restore();
    }
  }
}

// Spreads PED_COUNT pedestrians across the three outdoor zones: casual
// sidewalk strollers patrolling city block rings, swimwear beachgoers on
// the sand, and vested dock workers around the Viceport quay/piers.
export function createPedestrians(map) {
  const peds = [];
  const buildings = map.buildings;
  const buildingsByKey = new Map(buildings.map((b) => [`${b.col},${b.row}`, b]));

  const cityCount = Math.round(PED_COUNT * 0.6);
  const beachCount = Math.round(PED_COUNT * 0.27);
  const dockCount = Math.max(0, PED_COUNT - cityCount - beachCount);

  const cityBounds = { type: 'city', buildingsByKey };
  for (let i = 0; i < cityCount; i++) {
    const building = randChoice(buildings);
    const spawnIndex = (Math.random() * 4) | 0;
    const spawn = cornerPoint(building, spawnIndex);
    const outfit = randChoice(PED_OUTFITS.city);
    const ped = new Pedestrian(outfit, spawn.x, spawn.y, 'city', cityBounds);
    ped.building = building;
    ped.cornerIndex = spawnIndex;
    peds.push(ped);
  }

  const beachBox = { type: 'beach', minX: SAND_X + 16, maxX: WATER_EDGE_X - 16, minY: 16, maxY: DOCKS_Y_START - 16 };
  for (let i = 0; i < beachCount; i++) {
    const x = randRange(beachBox.minX, beachBox.maxX);
    const y = randRange(beachBox.minY, beachBox.maxY);
    const outfit = randChoice(PED_OUTFITS.beach);
    peds.push(new Pedestrian(outfit, x, y, 'beach', beachBox));
  }

  const dockBox = {
    type: 'dock',
    minX: BOARDWALK_X + 16, maxX: WATER_EDGE_X - 10,
    minY: DOCKS_Y_START + 16, maxY: CITY_HEIGHT - 16,
    piers: PIERS,
  };
  for (let i = 0; i < dockCount; i++) {
    const x = randRange(dockBox.minX, dockBox.maxX);
    const y = randRange(dockBox.minY, dockBox.maxY);
    const outfit = randChoice(PED_OUTFITS.dock);
    peds.push(new Pedestrian(outfit, x, y, 'dock', dockBox));
  }

  return peds;
}

// A civilian driver bailing out of a just-hijacked traffic car: spawned at
// the car's position already mid-panic, sprinting off along `angle` away
// from the player, and aged out after a while rather than joining the
// permanent pedestrian population.
export function createBailoutPedestrian(x, y, angle) {
  const outfit = randChoice(PED_OUTFITS.city);
  const ped = new Pedestrian(outfit, x, y, 'city', { type: 'box', minX: 0, maxX: CITY_WIDTH, minY: 0, maxY: CITY_HEIGHT });
  ped.ttl = 10;
  const behindX = x - Math.cos(angle) * 40;
  const behindY = y - Math.sin(angle) * 40;
  ped.panic(behindX, behindY, true);
  return ped;
}
