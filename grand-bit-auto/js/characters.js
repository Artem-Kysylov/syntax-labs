// Grand Bit Auto VI :: on-foot characters, player control, and companion AI

import {
  CHARACTERS, WALK_SPEED, SPRINT_SPEED, CITY_WIDTH, CITY_HEIGHT, WATER_EDGE_X, COMPANION_FOLLOW_DIST,
  SIDEWALK_WIDTH, BOARDWALK_X, SAND_X, DOCKS_Y_START, PIERS,
  PED_RADIUS, PED_COUNT, PED_HP, PED_WALK_SPEED, PED_SPRINT_SPEED, PED_PANIC_DURATION, PED_OUTFITS, PED_CROSSING_CHANCE,
  COP_FOOT_COUNT, COP_SPRINT_SPEED, COP_ARREST_RANGE, COP_ARREST_HOLD_TIME,
  WEAPONS, WEAPON_ORDER, MUZZLE_FLASH_TIME,
  COP_HP, COP_PISTOL_MIN_STARS, COP_SMG_MIN_STARS, COP_COMBAT_RANGE, COP_STRAFE_SPEED,
  COP_DOWNED_TIME, COP_DOWNED_FADE_TIME, KEVLAR_MAX,
  HIT_FLASH_TIME, HIT_KNOCKBACK_DIST,
  ROADBLOCK_OFFICER_ENGAGE_RADIUS,
  GATOR_COUNT_BEACH, GATOR_COUNT_DOCKS, GATOR_RADIUS, GATOR_HP, GATOR_BASK_SPEED, GATOR_LUNGE_SPEED,
  GATOR_AGGRO_RADIUS, GATOR_BITE_RANGE, GATOR_BITE_DAMAGE, GATOR_BITE_COOLDOWN, GATOR_RESPAWN_TIME,
  GATOR_IDLE_MIN, GATOR_IDLE_MAX,
} from './constants.js';
import { dist, resolveCircleVsRects, resolveCircleVsVehicles, clampToShore, randRange, randChoice, clamp } from './utils.js';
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

    // Weapons -- every Character (playable roster, VCPD officers alike)
    // shares this loadout/fire-control mixin; pedestrians simply never touch
    // it. aimFacing overrides `facing` for sprite-direction + bullet-angle
    // purposes whenever armed (set by whoever is driving this character:
    // mouse aim for the player, target-tracking for cop/companion AI).
    // aimOverrideTimer gates how long the player's own mouse-aim override
    // stays live after Left Click stops being held (see game.js
    // #updatePlayerAim) -- irrelevant for AI-driven facing (cops/companion),
    // which set aimFacing directly whenever they mean to hold it.
    this.weapon = 'unarmed';
    this.ammo = {};
    this.fireCooldown = 0;
    this.muzzleFlashTimer = 0;
    this.aimFacing = null;
    this.aimOverrideTimer = 0;
    // Brief on-hit feedback (see #applyHitFeedback) -- a short sprite flash
    // timer that #drawSprite/#draw read to tint the character on every
    // bullet hit, VCPD officers included.
    this.hitFlashTimer = 0;

    // Kevlar armor (Pawn & Gun Shop) -- absorbs incoming damage before HP;
    // the Shotgun stays locked (setWeapon/cycleWeapon skip it) until a shop
    // visit sets shotgunUnlocked.
    this.armor = 0;
    this.maxArmor = KEVLAR_MAX;
    this.shotgunUnlocked = false;
  }

  get weaponDef() {
    return WEAPONS[this.weapon] || WEAPONS.unarmed;
  }

  setWeapon(id) {
    if (!WEAPONS[id]) return;
    if (id === 'shotgun' && !this.shotgunUnlocked) return;
    this.weapon = id;
    if (!WEAPONS[id].infiniteAmmo && !(id in this.ammo)) this.ammo[id] = WEAPONS[id].startAmmo;
  }

  cycleWeapon() {
    const order = WEAPON_ORDER.filter((id) => id !== 'shotgun' || this.shotgunUnlocked);
    const idx = order.indexOf(this.weapon);
    this.setWeapon(order[(idx + 1) % order.length]);
  }

  // Armor absorbs damage before HP does -- used for bullets, cruiser rams,
  // and alligator bites alike. VCPDCop/PoliceCruiser/Alligator each define
  // their own takeDamage instead (no armor, plus their own "downed" state).
  takeDamage(amount) {
    let remaining = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, remaining);
      this.armor -= absorbed;
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);
  }

  canFire() {
    const w = this.weaponDef;
    if (w.id === 'unarmed') return false;
    if (this.fireCooldown > 0) return false;
    if (!w.infiniteAmmo && (this.ammo[w.id] ?? 0) <= 0) return false;
    return true;
  }

  // Books the shot: sets the next-shot cooldown off this weapon's fireRate
  // scaled by this character's own combatMultiplier (Lucia's +25% applies
  // here), starts the muzzle-flash timer, and burns one round of ammo
  // (pistol's infinite reserve never depletes).
  consumeShot() {
    const w = this.weaponDef;
    const rate = w.fireRate * (this.combatMultiplier || 1);
    this.fireCooldown = 1 / rate;
    this.muzzleFlashTimer = MUZZLE_FLASH_TIME;
    if (!w.infiniteAmmo) this.ammo[w.id] = Math.max(0, (this.ammo[w.id] ?? w.startAmmo) - 1);
  }

  updateCombat(dt) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= dt;
    if (this.aimOverrideTimer > 0) this.aimOverrideTimer -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
  }

  // Instant arcade "knocked back by the shot" nudge plus a brief sprite
  // flash -- a positional shove rather than a persistent decaying
  // velocity, so it reads correctly no matter which movement state
  // (patrol/chase/combat-strafe/arrest/roadblock-cover) the character's
  // AI is currently driving every frame, with no extra plumbing needed.
  applyHitFeedback(dirX, dirY) {
    this.hitFlashTimer = HIT_FLASH_TIME;
    this.x += dirX * HIT_KNOCKBACK_DIST;
    this.y += dirY * HIT_KNOCKBACK_DIST;
  }

  updateOnFoot(dt, dirX, dirY, sprint, buildingRects, pierRects = [], vehicles = []) {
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
    resolveCircleVsVehicles(this, CHAR_RADIUS, vehicles);
    this.animTimer += dt * (this.sprinting ? 10 : 6);
  }

  updateCompanion(dt, target, buildingRects, pierRects = [], vehicles = []) {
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
        resolveCircleVsVehicles(this, CHAR_RADIUS, vehicles);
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
    resolveCircleVsVehicles(this, CHAR_RADIUS, vehicles);
    this.animTimer += dt * (this.moving ? 7 : 2);
  }

  beginBoardingApproach(vehicle, seat) {
    this.vehicleTarget = vehicle;
    this.boardSeat = seat;
  }

  // Walks the character up to a vehicle's seat position; returns true once
  // they've arrived and been seated. Collides normally against every other
  // vehicle in the world, but skips `vehicleTarget` itself -- the one seat
  // position it's walking into necessarily sits inside that vehicle's own
  // footprint.
  updateBoardingApproach(dt, buildingRects, pierRects = [], vehicles = []) {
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
    resolveCircleVsVehicles(this, CHAR_RADIUS, vehicles, vehicle);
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

    // Armed: always shows the directional weapon-aim pose (there's no
    // walk-cycle variant for it, same as the source sheets' "AIM & FIRE"
    // row) facing wherever this character is currently aiming.
    if (this.weapon !== 'unarmed' && frameSet[this.weapon]) {
      const poseSet = frameSet[this.weapon];
      const dir = pickDirection(this.aimFacing || this.facing);
      return { frame: { south: poseSet.front, north: poseSet.back, east: poseSet.right, west: poseSet.left }[dir], flip: false };
    }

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

    if (drawn && this.hitFlashTimer > 0) {
      // Tints only the pixels the sprite just drew (source-atop), so the
      // flash reads as the character itself lighting up on a hit rather
      // than a flat rectangle stamped over them.
      const flashAlpha = clamp(this.hitFlashTimer / HIT_FLASH_TIME, 0, 1) * 0.85;
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
      ctx.fillRect(-drawW / 2, -drawH + 5, drawW, drawH);
      ctx.restore();
    }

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

    if (this.hitFlashTimer > 0) {
      const flashAlpha = clamp(this.hitFlashTimer / HIT_FLASH_TIME, 0, 1) * 0.85;
      ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
      ctx.beginPath();
      ctx.arc(0, -10 - bob, 10, 0, Math.PI * 2);
      ctx.fill();
    }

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
    // Plain civilians run at PED_HP -- a VCPD officer (VCPDCop extends this
    // with its own COP_HP-bearing def) keeps the maxHP its def already set.
    if (outfit.maxHP == null) {
      this.maxHP = PED_HP;
      this.hp = this.maxHP;
    }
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

  update(dt, buildingRects, pierRects, vehicles = []) {
    // Ticks hitFlashTimer/fireCooldown/muzzleFlashTimer/aimOverrideTimer
    // back down every frame -- without this, a pedestrian that's ever taken
    // a hit keeps #draw's white hit-flash overlay stuck on its head/body
    // forever (hitFlashTimer never decrementing past HIT_FLASH_TIME).
    this.updateCombat(dt);

    // Defeated (hp <= 0): freeze right where they fell instead of still
    // sprinting off on whatever panic/idle/walk leg was in progress -- a
    // knocked-down body on the ground, not a "dead" civilian still running
    // around with a stuck hit-flash. #draw reads this to lie them down;
    // game.js's ttl countdown (set the instant hp hits 0) fades them out.
    if (this.hp <= 0) {
      this.moving = false;
      this.sprinting = false;
      return;
    }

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
    resolveCircleVsVehicles(this, PED_RADIUS, vehicles);
  }

  draw(ctx) {
    // Knocked down: lie the body flat on the ground (over its own blood
    // splatter decal) instead of the standing idle pose -- civilians have
    // no VCPDCop-style "knocked" sprite frame to fall back on, so this is
    // the procedural stand-in.
    if (this.hp <= 0) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-this.x, -this.y);
      super.draw(ctx, false);
      ctx.restore();
      return;
    }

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

// ---------------------------------------------------------------------
// VCPD foot patrols -- reuses Pedestrian's sidewalk ring-wander AI as the
// calm "patrolling the city" state, with an alert/chase/arrest layer on top
// that only ever engages once game.js reports a live Wanted Level and the
// player has wandered inside this cop's detection radius.
// ---------------------------------------------------------------------
export const CopState = Object.freeze({
  PATROL: 'patrol',
  CHASE: 'chase',
  ARREST: 'arrest',
  COMBAT: 'combat',
  DOWNED: 'downed',
});

const VCPD_COP_DEF = {
  id: 'vcpdCop',
  name: 'VCPD',
  skin: '#c98a5b',
  hair: '#161013',
  shirt: '#1b2a44',
  pants: '#12161f',
  maxHP: COP_HP,
};

export class VCPDCop extends Pedestrian {
  constructor(x, y, bounds) {
    super(VCPD_COP_DEF, x, y, 'city', bounds);
    this.copState = CopState.PATROL;
    this.arrestTimer = 0;
    this.downedTimer = 0;
    this.burstRemaining = 0;
    this._strafeDir = Math.random() < 0.5 ? 1 : -1;
    this._strafeFlipTimer = randRange(1, 2.5);
  }

  // playerPos is the live point to close in on -- the active character's
  // feet, or their vehicle's position while they're driving. detectRadius
  // is 0 whenever the Wanted Level is clear, which always keeps this cop on
  // its normal patrol. playerOnFoot gates the ARREST state: a cruiser's
  // officer or foot patrol can only slap the cuffs on someone standing,
  // never through a car window. wantedStars picks this officer's weapon
  // (and so its whole engagement style): unarmed/melee below 2 stars,
  // Pistol at 2-3, SMG at 4-5 -- see COP_PISTOL_MIN_STARS/COP_SMG_MIN_STARS.
  updatePatrolOrChase(dt, buildingRects, pierRects, playerPos, detectRadius, playerOnFoot, wantedStars = 0, vehicles = []) {
    if (this.copState === CopState.DOWNED) {
      this.updateCombat(dt);
      this.downedTimer -= dt;
      if (this.downedTimer <= 0) this.revive(playerPos);
      return;
    }

    const d = dist(this.x, this.y, playerPos.x, playerPos.y);
    const inRange = detectRadius > 0 && d <= detectRadius;

    if (!inRange) {
      this.copState = CopState.PATROL;
      this.arrestTimer = 0;
      this.weapon = 'unarmed';
      // Pedestrian#update ticks updateCombat itself -- don't double it here.
      super.update(dt, buildingRects, pierRects, vehicles);
      return;
    }

    this.updateCombat(dt);

    // 2+ stars: officers draw and engage at range instead of closing for a
    // melee arrest -- busting someone only still happens at 1 star.
    const armedWith = wantedStars >= COP_SMG_MIN_STARS ? 'smg' : wantedStars >= COP_PISTOL_MIN_STARS ? 'pistol' : 'unarmed';
    this.setWeapon(armedWith);

    if (armedWith !== 'unarmed') {
      this.copState = CopState.COMBAT;
      this.engageCombat(dt, playerPos, buildingRects, pierRects, vehicles);
      return;
    }

    if (this.copState === CopState.ARREST) {
      if (!inRange || !playerOnFoot || d > COP_ARREST_RANGE * 1.5) {
        this.copState = CopState.CHASE;
        this.arrestTimer = 0;
      }
    } else {
      this.copState = (playerOnFoot && d <= COP_ARREST_RANGE) ? CopState.ARREST : CopState.CHASE;
    }

    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const len = Math.hypot(dx, dy) || 1;
    this.facing = { x: dx / len, y: dy / len };

    if (this.copState === CopState.ARREST) {
      this.moving = false;
      this.sprinting = false;
      this.arrestTimer += dt;
      this.animTimer += dt * 1.5;
    } else {
      const steered = steerAroundObstacles(this.x, this.y, dx / len, dy / len, buildingRects);
      this.moving = true;
      this.sprinting = true;
      this.x += steered.x * COP_SPRINT_SPEED * dt;
      this.y += steered.y * COP_SPRINT_SPEED * dt;
      this.animTimer += dt * 10;
    }

    const shore = clampToShore(this.x, this.y, PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, PED_RADIUS, buildingRects);
    resolveCircleVsVehicles(this, PED_RADIUS, vehicles);
  }

  // Ranged engagement: aims at the player, keeps this weapon's preferred
  // distance (backs off if the player's closed in, closes in if they're too
  // far to hit), and strafes sideways the rest of the time, flipping strafe
  // direction every couple of seconds so officers don't walk a dead-straight
  // line across the player's crosshair. Firing itself is driven by game.js
  // (it owns the bullet pool), which only needs copState === COMBAT.
  engageCombat(dt, playerPos, buildingRects, pierRects, vehicles = []) {
    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    this.facing = { x: nx, y: ny };
    this.aimFacing = { x: nx, y: ny };

    this._strafeFlipTimer -= dt;
    if (this._strafeFlipTimer <= 0) {
      this._strafeDir *= -1;
      this._strafeFlipTimer = randRange(1, 2.5);
    }

    const range = COP_COMBAT_RANGE[this.weapon] || 220;
    let moveX = -ny * this._strafeDir;
    let moveY = nx * this._strafeDir;
    if (d < range * 0.7) {
      moveX -= nx * 0.8;
      moveY -= ny * 0.8;
    } else if (d > range * 1.3) {
      moveX += nx * 0.8;
      moveY += ny * 0.8;
    }
    const moveLen = Math.hypot(moveX, moveY);

    if (moveLen > 0.01) {
      const steered = steerAroundObstacles(this.x, this.y, moveX / moveLen, moveY / moveLen, buildingRects);
      this.moving = true;
      this.sprinting = false;
      this.x += steered.x * COP_STRAFE_SPEED * dt;
      this.y += steered.y * COP_STRAFE_SPEED * dt;
      this.animTimer += dt * 7;
    } else {
      this.moving = false;
    }

    const shore = clampToShore(this.x, this.y, PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, PED_RADIUS, buildingRects);
    resolveCircleVsVehicles(this, PED_RADIUS, vehicles);
  }

  // Applies bullet damage; returns true the instant this shot brings the
  // officer down (so game.js can escalate the Wanted Level to its "downed"
  // floor instead of just its "hit" floor). Ignored once already downed.
  takeDamage(dmg) {
    if (this.copState === CopState.DOWNED) return false;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.copState = CopState.DOWNED;
      this.downedTimer = COP_DOWNED_TIME;
      this.moving = false;
      this.weapon = 'unarmed';
      this.burstRemaining = 0;
      return true;
    }
    return false;
  }

  // Comes back on patrol, full health, well clear of the player -- reads as
  // a replacement unit rotating in rather than the same officer bouncing
  // right back into the fight.
  revive(playerPos) {
    const angle = Math.random() * Math.PI * 2;
    const radius = randRange(900, 1300);
    const spot = clampToShore(
      playerPos.x + Math.cos(angle) * radius,
      playerPos.y + Math.sin(angle) * radius,
      PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, []
    );
    this.x = spot.x;
    this.y = spot.y;
    this.hp = this.maxHP;
    this.copState = CopState.PATROL;
    this.arrestTimer = 0;
    this.weapon = 'unarmed';
  }

  // Shows the `knocked` sprite while downed instead of the normal
  // idle/walk/weapon-pose logic -- Character#pickSpriteFrame has no concept
  // of this state.
  pickSpriteFrame() {
    if (this.copState === CopState.DOWNED) {
      const frameSet = SPRITE_FRAMES[this.id];
      if (!frameSet || !isSheetReady(this.id) || !frameSet.knocked) return null;
      return { frame: frameSet.knocked, flip: false };
    }
    return super.pickSpriteFrame();
  }

  draw(ctx) {
    if (this.copState === CopState.DOWNED) {
      // Renders the knocked sprite on the ground as normal for most of
      // COP_DOWNED_TIME, then fades it out over the final
      // COP_DOWNED_FADE_TIME seconds instead of the officer just vanishing
      // the instant #revive teleports them back out on patrol.
      const elapsed = COP_DOWNED_TIME - this.downedTimer;
      const fadeElapsed = elapsed - (COP_DOWNED_TIME - COP_DOWNED_FADE_TIME);
      const alpha = fadeElapsed > 0 ? clamp(1 - fadeElapsed / COP_DOWNED_FADE_TIME, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      super.draw(ctx);
      ctx.restore();
      return;
    }

    super.draw(ctx);
    if (this.copState !== CopState.ARREST) return;
    // A shrinking radial "cuffing" meter over the officer's head while the
    // busted timer counts down, so the player can see the arrest coming.
    const frac = 1 - clamp(this.arrestTimer / COP_ARREST_HOLD_TIME, 0, 1);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = '#2b6bff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -30, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------
// 4-Star Roadblock officers -- hold a fixed cover position just behind
// their parked cruiser instead of patrolling/chasing/arresting like an
// ordinary VCPDCop: armed and ready the instant the roadblock spawns (it
// only ever spawns at 4+ stars), they open fire the moment the player
// comes within ROADBLOCK_OFFICER_ENGAGE_RADIUS and leash back to cover if
// ever shoved off it by traffic/a stray vehicle.
// ---------------------------------------------------------------------
export class RoadblockCop extends VCPDCop {
  constructor(x, y, anchorX, anchorY) {
    super(x, y, { type: 'box', minX: 0, maxX: CITY_WIDTH, minY: 0, maxY: CITY_HEIGHT });
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    this.isRoadblockCop = true;
  }

  updatePatrolOrChase(dt, buildingRects, pierRects, playerPos, detectRadius, playerOnFoot, wantedStars = 0, vehicles = []) {
    this.updateCombat(dt);

    if (this.copState === CopState.DOWNED) {
      // Stays down -- the whole roadblock gets torn down (and this officer
      // removed) once it clears, rather than reviving mid-fight like an
      // ordinary foot cop.
      this.downedTimer -= dt;
      this.moving = false;
      return;
    }

    const armedWith = wantedStars >= COP_SMG_MIN_STARS ? 'smg' : 'pistol';
    this.setWeapon(armedWith);

    const d = dist(this.x, this.y, playerPos.x, playerPos.y);
    if (d <= ROADBLOCK_OFFICER_ENGAGE_RADIUS) {
      this.copState = CopState.COMBAT;
      const dx = playerPos.x - this.x;
      const dy = playerPos.y - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.facing = { x: dx / len, y: dy / len };
      this.aimFacing = this.facing;
    } else {
      this.copState = CopState.PATROL;
      this.weapon = 'unarmed';
    }
    this.moving = false;

    // Leash back to the cover anchor if ever nudged off it (jostled by
    // traffic, a stray ram) -- a light walk-back, not a teleport.
    const ax = this.anchorX - this.x;
    const ay = this.anchorY - this.y;
    const aDist = Math.hypot(ax, ay);
    if (aDist > 6) {
      const step = Math.min(aDist, COP_STRAFE_SPEED * dt);
      this.x += (ax / aDist) * step;
      this.y += (ay / aDist) * step;
      this.moving = true;
      this.animTimer += dt * 7;
    }

    const shore = clampToShore(this.x, this.y, PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, pierRects);
    this.x = shore.x;
    this.y = shore.y;
    resolveCircleVsRects(this, PED_RADIUS, buildingRects);
    resolveCircleVsVehicles(this, PED_RADIUS, vehicles);
  }
}

// Spreads COP_FOOT_COUNT officers across the city's sidewalk ring network --
// roughly half stationed at corners around the VCPD Police Station, the
// rest scattered patrolling sidewalks city-wide -- reusing the same
// building-corner spawn/ring-wander placement as createPedestrians.
export function createVCPDCops(map) {
  const cops = [];
  const buildings = map.buildings;
  const buildingsByKey = new Map(buildings.map((b) => [`${b.col},${b.row}`, b]));
  const cityBounds = { type: 'city', buildingsByKey };

  const station = buildings.find((b) => b.landmark && b.landmark.id === 'police');
  const nearStation = station
    ? buildings.filter((b) => Math.abs(b.col - station.col) <= 1 && Math.abs(b.row - station.row) <= 1)
    : [];

  for (let i = 0; i < COP_FOOT_COUNT; i++) {
    const stationed = i < Math.ceil(COP_FOOT_COUNT / 2) && nearStation.length;
    const building = stationed ? randChoice(nearStation) : randChoice(buildings);
    const spawnIndex = (Math.random() * 4) | 0;
    const spawn = cornerPoint(building, spawnIndex);
    const cop = new VCPDCop(spawn.x, spawn.y, cityBounds);
    cop.building = building;
    cop.cornerIndex = spawnIndex;
    cops.push(cop);
  }
  return cops;
}

// Reinforcement call-in: teleports an off-duty (patrolling) cop to just
// outside the action near the player and drops it straight into a chase, so
// rising Wanted Levels visibly summon backup without growing the pool.
export function recallCopAsReinforcement(cop, playerPos) {
  const angle = Math.random() * Math.PI * 2;
  const radius = randRange(420, 600);
  const spot = clampToShore(
    playerPos.x + Math.cos(angle) * radius,
    playerPos.y + Math.sin(angle) * radius,
    PED_RADIUS, CITY_HEIGHT, WATER_EDGE_X, []
  );
  cop.x = spot.x;
  cop.y = spot.y;
  cop.copState = CopState.CHASE;
  cop.arrestTimer = 0;
}

// ---------------------------------------------------------------------
// Coastal alligators -- bask/patrol slowly within a wander box confined to
// sand or quay (never the boardwalk/streets), lunging at the first human
// (player, companion, or a pursuing cop) that wanders inside aggro range.
// Procedurally drawn (no sprite sheet) so `draw` is fully overridden rather
// than falling through Character's human-shaped procedural fallback.
// ---------------------------------------------------------------------
const GATOR_DEF = { id: 'alligator', name: 'GATOR', maxHP: GATOR_HP };

export const GatorState = Object.freeze({
  BASK: 'bask',
  PATROL: 'patrol',
  LUNGE: 'lunge',
  DOWNED: 'downed',
});

export class Alligator extends Character {
  constructor(x, y, zone) {
    super(GATOR_DEF, x, y);
    this.zone = zone;
    this.state = GatorState.BASK;
    this.target = { x, y };
    this.idleTimer = randRange(GATOR_IDLE_MIN, GATOR_IDLE_MAX);
    this.biteCooldown = 0;
    this.downedTimer = 0;
    this.tailPhase = randRange(0, Math.PI * 2);
  }

  pickNewTarget() {
    this.target = { x: randRange(this.zone.minX, this.zone.maxX), y: randRange(this.zone.minY, this.zone.maxY) };
  }

  // humans: flat list of { x, y, takeDamage(dmg) } -- the active character,
  // the companion, and any VCPD officer currently pursuing (not just idly
  // patrolling nearby). buildingRects steers it gently around the Viceport
  // Docks buildings its quay zone overlaps. Clamped to `zone` every frame
  // regardless of state, so a lunge never drags it off the sand/quay into
  // the street.
  update(dt, humans, buildingRects = []) {
    this.tailPhase += dt * (this.state === GatorState.LUNGE ? 9 : 3);
    if (this.biteCooldown > 0) this.biteCooldown -= dt;

    if (this.state === GatorState.DOWNED) {
      this.downedTimer -= dt;
      if (this.downedTimer <= 0) this.respawn();
      return;
    }

    let nearest = null;
    let bestD = GATOR_AGGRO_RADIUS;
    for (const h of humans) {
      const d = dist(this.x, this.y, h.x, h.y);
      if (d < bestD) { bestD = d; nearest = h; }
    }

    if (nearest) {
      const dx = nearest.x - this.x;
      const dy = nearest.y - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.state = GatorState.LUNGE;
      this.facing = { x: dx / len, y: dy / len };
      this.moving = true;
      if (len > GATOR_BITE_RANGE) {
        const steered = steerAroundObstacles(this.x, this.y, dx / len, dy / len, buildingRects);
        this.x += steered.x * GATOR_LUNGE_SPEED * dt;
        this.y += steered.y * GATOR_LUNGE_SPEED * dt;
      } else if (this.biteCooldown <= 0) {
        nearest.takeDamage(GATOR_BITE_DAMAGE);
        this.biteCooldown = GATOR_BITE_COOLDOWN;
      }
    } else if (this.idleTimer > 0) {
      this.idleTimer -= dt;
      this.state = GatorState.BASK;
      this.moving = false;
    } else {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        this.pickNewTarget();
        this.idleTimer = randRange(GATOR_IDLE_MIN, GATOR_IDLE_MAX);
        this.moving = false;
      } else {
        this.state = GatorState.PATROL;
        this.facing = { x: dx / d, y: dy / d };
        this.moving = true;
        const steered = steerAroundObstacles(this.x, this.y, dx / d, dy / d, buildingRects);
        this.x += steered.x * GATOR_BASK_SPEED * dt;
        this.y += steered.y * GATOR_BASK_SPEED * dt;
      }
    }

    this.x = clamp(this.x, this.zone.minX, this.zone.maxX);
    this.y = clamp(this.y, this.zone.minY, this.zone.maxY);
  }

  // True once this gator has actually locked onto `human` and is lunging
  // for them (not just basking/patrolling nearby) -- used by Game to fire
  // the "NORMAL DAY IN VICE CITY" LIVE stream (js/livestream.js) on a real
  // alligator chase, not merely a gator sunning itself near the player.
  isChasing(human) {
    if (this.state !== GatorState.LUNGE) return false;
    return dist(this.x, this.y, human.x, human.y) <= GATOR_AGGRO_RADIUS;
  }

  // Ignores armor (gators don't care) -- goes DOWNED (sinks out of the
  // fight) for GATOR_RESPAWN_TIME, then resurfaces elsewhere in its zone.
  takeDamage(dmg) {
    if (this.state === GatorState.DOWNED) return false;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.state = GatorState.DOWNED;
      this.downedTimer = GATOR_RESPAWN_TIME;
      this.moving = false;
      return true;
    }
    return false;
  }

  respawn() {
    this.pickNewTarget();
    this.x = this.target.x;
    this.y = this.target.y;
    this.hp = this.maxHP;
    this.state = GatorState.BASK;
    this.idleTimer = randRange(GATOR_IDLE_MIN, GATOR_IDLE_MAX);
  }

  // Simple procedural 8-bit silhouette: an elongated body, a snapping jaw
  // that gapes wider mid-lunge, four stubby legs, and a tail that wags
  // side to side (faster while lunging) -- no sprite sheet needed.
  draw(ctx) {
    if (this.state === GatorState.DOWNED) return;
    const facingX = this.facing.x || 0.01;
    const facingY = this.facing.y || 0;
    const angle = Math.atan2(facingY, facingX);
    const tailWag = Math.sin(this.tailPhase) * (this.state === GatorState.LUNGE ? 0.5 : 0.25);
    const jawOpen = this.state === GatorState.LUNGE && this.biteCooldown > GATOR_BITE_COOLDOWN - 0.2 ? 0.4 : 0.12;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 3, GATOR_RADIUS * 1.3, GATOR_RADIUS * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail, wagging behind the body
    ctx.save();
    ctx.rotate(tailWag);
    ctx.fillStyle = '#1d6b45';
    ctx.beginPath();
    ctx.moveTo(-GATOR_RADIUS * 0.6, -3);
    ctx.lineTo(-GATOR_RADIUS * 1.9, 0);
    ctx.lineTo(-GATOR_RADIUS * 0.6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Body
    ctx.fillStyle = '#2d8a52';
    ctx.beginPath();
    ctx.ellipse(0, 0, GATOR_RADIUS, GATOR_RADIUS * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scute ridge down the spine
    ctx.fillStyle = '#1d6b45';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * (GATOR_RADIUS * 0.35) - 1.5, -GATOR_RADIUS * 0.55 - 1, 3, 3);
    }

    // Legs, stubby pairs either side
    ctx.fillStyle = '#226b40';
    ctx.fillRect(-GATOR_RADIUS * 0.3, -GATOR_RADIUS * 0.75, 4, 5);
    ctx.fillRect(-GATOR_RADIUS * 0.3, GATOR_RADIUS * 0.3, 4, 5);
    ctx.fillRect(GATOR_RADIUS * 0.25, -GATOR_RADIUS * 0.75, 4, 5);
    ctx.fillRect(GATOR_RADIUS * 0.25, GATOR_RADIUS * 0.3, 4, 5);

    // Snout + jaw, gaping open mid-lunge
    ctx.fillStyle = '#2d8a52';
    ctx.beginPath();
    ctx.moveTo(GATOR_RADIUS * 0.6, -GATOR_RADIUS * 0.3);
    ctx.lineTo(GATOR_RADIUS * 1.7, -GATOR_RADIUS * jawOpen);
    ctx.lineTo(GATOR_RADIUS * 0.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(GATOR_RADIUS * 0.6, GATOR_RADIUS * 0.3);
    ctx.lineTo(GATOR_RADIUS * 1.7, GATOR_RADIUS * jawOpen);
    ctx.lineTo(GATOR_RADIUS * 0.6, 0);
    ctx.closePath();
    ctx.fill();

    // Eyes, raised bumps on top of the head
    ctx.fillStyle = '#ffcc33';
    ctx.beginPath();
    ctx.arc(GATOR_RADIUS * 0.45, -GATOR_RADIUS * 0.4, 1.6, 0, Math.PI * 2);
    ctx.arc(GATOR_RADIUS * 0.45, GATOR_RADIUS * 0.4 * -0.1, 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // HP sliver above the head whenever it's taken damage -- cheap but
    // readable feedback that gunfire is actually working.
    if (this.hp < this.maxHP) {
      const frac = clamp(this.hp / this.maxHP, 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - 10, this.y - GATOR_RADIUS - 10, 20, 3);
      ctx.fillStyle = frac > 0.4 ? '#2bff8f' : '#ff3b3b';
      ctx.fillRect(this.x - 10, this.y - GATOR_RADIUS - 10, 20 * frac, 3);
      ctx.restore();
    }
  }
}

// Spreads GATOR_COUNT_BEACH gators along the southern Ocean Beach sand
// strip and GATOR_COUNT_DOCKS near the Viceport Docks piers/quay, each
// confined to its own zone box for both patrol and lunge movement.
export function createAlligators(map) {
  const zones = map.getGatorZones();
  const gators = [];
  for (let i = 0; i < GATOR_COUNT_BEACH; i++) {
    const x = randRange(zones.beach.minX, zones.beach.maxX);
    const y = randRange(zones.beach.minY, zones.beach.maxY);
    gators.push(new Alligator(x, y, zones.beach));
  }
  for (let i = 0; i < GATOR_COUNT_DOCKS; i++) {
    const x = randRange(zones.docks.minX, zones.docks.maxX);
    const y = randRange(zones.docks.minY, zones.docks.maxY);
    gators.push(new Alligator(x, y, zones.docks));
  }
  return gators;
}
