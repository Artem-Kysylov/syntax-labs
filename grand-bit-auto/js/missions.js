// Grand Bit Auto VI :: Mission Framework (Phase 4)
//
// A small, reusable sequential-stage mission system: IDLE -> ACTIVE ->
// COMPLETED / FAILED. MissionManager cycles through a fixed sequence of
// mission objects (Mission 1 "UNWANTED ATTENTION", Mission 2 "BAYSIDE DROP",
// Mission 3 "VICEPORT HEIST"); completing one advances to the next, and
// completing the last loops back to the first, so the whole campaign stays
// replayable.
//
// Every world object a mission needs (Mission 1's Imponte Phoenix + 2 VCPD
// guards, Mission 2's dock speedboat + VCPD patrol boats, Mission 3's 4
// warehouse guards) is built from the game's own existing classes (Vehicle,
// Boat, VCPDCop) and pushed straight into Game's own pools (game.vehicles/
// game.boats/game.cops), so every other system -- rendering, collision, the
// Key Cloner hijack flow, the Wanted System, cop AI/combat -- already
// treats them exactly like any other vehicle/boat/officer with zero extra
// plumbing.

import {
  CITY_WIDTH, CITY_HEIGHT, CANVAS_WIDTH, WORLD_WIDTH, WORLD_HEIGHT, PIERS, BOAT_TYPES,
} from './constants.js';
import { Vehicle, Boat } from './vehicles.js';
import { VCPDCop, CopState } from './characters.js';
import { dist, drawGlow, clamp } from './utils.js';
import { playClick, playMissionPassed, playMissionFailed, playPickup } from './audio.js';

export const MissionState = Object.freeze({
  IDLE: 'IDLE',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
});

const M1_STAGE = Object.freeze({
  TRAVEL_TO_LOT: 'TRAVEL_TO_LOT',
  STEAL_CAR: 'STEAL_CAR',
  ESCAPE_AND_DELIVER: 'ESCAPE_AND_DELIVER',
});

// Glowing start marker -- a short walk/drive from the player's spawn point
// (CITY_WIDTH/2, CITY_HEIGHT/2, see Game#initWorld), out on the open street
// so it's reachable immediately on foot or in a vehicle.
const START_MARKER = { x: CITY_WIDTH / 2 + 90, y: CITY_HEIGHT / 2 };
const START_CHECKPOINT_RADIUS = 60;

// VCPD Impound Lot -- the quiet service road running along the south side
// of the police station block (col 6, row 3), clear of every building
// footprint, both intersections it sits between, and every fixed vehicle
// spawn point in VEHICLE_SPAWNS/BOAT_SPAWNS.
const IMPOUND_LOT = { x: 2080, y: 1280 };
const LOT_CHECKPOINT_RADIUS = 90;

const MISSION1_REWARD = 5000;
const BANNER_DURATION = 3.4;

const IMPONTE_PHOENIX_DEF = {
  id: 'impontePhoenix',
  name: 'Imponte Phoenix',
  locked: true,
  color: '#ff1a2b',
  trim: '#1a0606',
  length: 29,
  width: 15,
  maxSpeed: 295,
  accel: 205,
  turnRate: 3.1,
  grip: 0.81,
  maxHp: 75,
};

// ---------------------------------------------------------------------
// Mission 2 -- "BAYSIDE DROP" world geometry. The middle Viceport Docks
// pier (see PIERS in constants.js) so the start marker sits on real
// walkable pier geometry, with the mission's own speedboat docked just off
// its north edge -- clear of the existing cabinCruiser story boat already
// docked off this same pier's south edge (see BOAT_SPAWNS).
// ---------------------------------------------------------------------
// The existing cabinCruiser story boat already docks off this same pier's
// south edge (see BOAT_SPAWNS), so the start marker sits right at the
// pier's north edge instead of its center -- close enough to this
// mission's own speedboat (docked further north) to board with [E], but
// outside INTERACT_RANGE of that cabinCruiser, so the player always grabs
// the right boat.
const MISSION2_PIER = PIERS[1];
const PIER_START = { x: MISSION2_PIER.x + MISSION2_PIER.w / 2, y: MISSION2_PIER.y + 2 };
const DOCK_BOAT_SPAWN = { x: PIER_START.x, y: MISSION2_PIER.y - 34, angle: Math.PI / 2 };
const SPEEDBOAT_DEF = BOAT_TYPES.find((t) => t.id === 'speedboat');

// 5 sequential drop-zone checkpoints tracing a run up the Leonida Bay
// coastline north of the docks, plus the final cove past them where the
// delivery is made.
const CP_COORDS = [
  { x: PIER_START.x + 130, y: PIER_START.y - 180 },
  { x: PIER_START.x + 190, y: PIER_START.y - 430 },
  { x: PIER_START.x + 140, y: PIER_START.y - 680 },
  { x: PIER_START.x + 60, y: PIER_START.y - 930 },
  { x: PIER_START.x + 20, y: PIER_START.y - 1180 },
];
const FINAL_COVE = { x: PIER_START.x + 90, y: PIER_START.y - 1400 };

const CHECKPOINT_RADIUS = 70;
const DROPOFF_RADIUS = 80;
const TIME_LIMIT = 75;
const MISSION2_REWARD = 10000;

const VCPD_PATROL_BOAT_DEF = {
  id: 'vcpdPatrolBoat',
  name: 'VCPD Patrol Boat',
  locked: false,
  color: '#1b3b8f',
  trim: '#ffffff',
  length: 32,
  width: 17,
  maxSpeed: 240,
  accel: 130,
  turnRate: 1.2,
  grip: 0.55,
  maxHp: 85,
};

// ---------------------------------------------------------------------
// Mission 3 -- "VICEPORT HEIST" world geometry. The warehouse yard sits in
// the open quay pavement just west of the Viceport Cargo dock building
// (see DOCK_BUILDINGS in constants.js), clear of every dock building and
// pier; the start marker sits on the open Ocean Drive/boardwalk strip
// right beside it. The safe-house drop-off is a quiet street clear across
// the city, well away from both the heist site and the Police Station, so
// the final escape leg actually covers real ground.
// ---------------------------------------------------------------------
const WAREHOUSE_YARD = { x: 2380, y: 1885 };
const YARD_BOUNDS = { minX: 2340, maxX: 2420, minY: 1860, maxY: 1910 };
// Up the open boardwalk strip from the yard -- clear of every dock
// building/pier (all sit east of x=2326) and, crucially, well outside
// GUARD_DETECT_RADIUS so accepting the mission doesn't drop the player
// into an instant 4-guard crossfire with no warning; they get a real
// approach instead.
const START_MARKER_M3 = { x: 2290, y: 1500 };
const SAFE_HOUSE = { x: 960, y: 800 };

const GUARD_COUNT = 4;
// A warehouse guard's own fixed detect radius/engagement tier -- deliberately
// ignores the real Wanted Level entirely (see WarehouseGuard below), so
// these fight the instant the player's in range regardless of stars.
const GUARD_DETECT_RADIUS = 240;
const GUARD_FORCED_WANTED = 2;
const BRIEFCASE_RADIUS = 36;
const SAFE_HOUSE_RADIUS = 80;
const MISSION3_REWARD = 25000;

const WAREHOUSE_GUARD_DEF = {
  id: 'warehouseGuard',
  name: 'GUARD',
  skin: '#c98a5b',
  hair: '#161013',
  shirt: '#3a3a2a',
  pants: '#23231c',
  maxHP: 40,
};

// A VCPDCop subclass with a swapped-in def (its own id/name/colors/HP, so
// it reads as a criminal guard, not a police officer, and uses the
// procedural-fallback render since 'warehouseGuard' has no sprite sheet)
// that reuses 100% of VCPDCop's combat AI (patrol, engage, strafe, fire,
// downed state) -- see the class comment below for the two behavior
// overrides that make it an always-hostile, permanently-eliminable guard
// instead of an ordinary Wanted-Level-gated VCPD officer.
class WarehouseGuard extends VCPDCop {
  constructor(x, y, bounds) {
    super(x, y, bounds);
    this.def = WAREHOUSE_GUARD_DEF;
    this.id = WAREHOUSE_GUARD_DEF.id;
    this.name = WAREHOUSE_GUARD_DEF.name;
    this.maxHP = WAREHOUSE_GUARD_DEF.maxHP;
    this.hp = this.maxHP;
  }

  // Overrides both the incoming detectRadius and wantedStars with fixed
  // constants -- a warehouse guard doesn't care how many stars the player
  // actually has (game.js#updateCops always passes the real Wanted Level,
  // which is 0 for most of this mission), and never lets a downed guard
  // revive (VCPDCop's own behavior for an ordinary officer): once down, it
  // just fades out and stays gone, so "4 guards eliminated" is permanent.
  updatePatrolOrChase(dt, buildingRects, pierRects, playerPos, detectRadius, playerOnFoot, wantedStars, vehicles) {
    if (this.copState === CopState.DOWNED) {
      this.updateCombat(dt);
      if (this.downedTimer > -999) this.downedTimer -= dt;
      return;
    }
    super.updatePatrolOrChase(
      dt, buildingRects, pierRects, playerPos, GUARD_DETECT_RADIUS, playerOnFoot, GUARD_FORCED_WANTED, vehicles,
    );
  }
}

const M3_STAGE = Object.freeze({
  CLEAR_GUARDS: 'CLEAR_GUARDS',
  GRAB_CASH: 'GRAB_CASH',
  ESCAPE_AND_DELIVER: 'ESCAPE_AND_DELIVER',
});

// ---------------------------------------------------------------------
// Mission 3 -- "VICEPORT HEIST"
// ---------------------------------------------------------------------
class Mission3 {
  constructor() {
    this.title = 'VICEPORT HEIST';
    this.startMarker = START_MARKER_M3;
    this.stage = M3_STAGE.CLEAR_GUARDS;
    this.guards = [];
    this.briefcase = null;
    this.nagTimer = 0;
  }

  reset(game) {
    this.teardown(game);
    this.stage = M3_STAGE.CLEAR_GUARDS;
    this.briefcase = null;
    this.nagTimer = 0;

    const corners = [
      { x: YARD_BOUNDS.minX + 10, y: YARD_BOUNDS.minY + 10 },
      { x: YARD_BOUNDS.maxX - 10, y: YARD_BOUNDS.minY + 10 },
      { x: YARD_BOUNDS.minX + 10, y: YARD_BOUNDS.maxY - 10 },
      { x: YARD_BOUNDS.maxX - 10, y: YARD_BOUNDS.maxY - 10 },
    ];
    this.guards = corners.slice(0, GUARD_COUNT).map((c) => {
      const guard = new WarehouseGuard(c.x, c.y, YARD_BOUNDS);
      game.cops.push(guard);
      return guard;
    });
  }

  // Removes this run's guards from the world -- called on every fresh
  // start (defensively) and the instant the mission resolves either way,
  // so a completed/failed run never leaves stragglers behind.
  teardown(game) {
    for (const g of this.guards) {
      const idx = game.cops.indexOf(g);
      if (idx !== -1) game.cops.splice(idx, 1);
    }
    this.guards = [];
  }

  get guardsRemaining() {
    return this.guards.filter((g) => g.copState !== CopState.DOWNED).length;
  }

  stageText(wantedStars) {
    switch (this.stage) {
      case M3_STAGE.CLEAR_GUARDS: return `ELIMINATE GUARDS (${this.guardsRemaining} LEFT)`;
      case M3_STAGE.GRAB_CASH: return 'GRAB THE CASH BRIEFCASE';
      case M3_STAGE.ESCAPE_AND_DELIVER:
        return wantedStars > 0 ? 'LOSE THE COPS!' : 'DELIVER THE CASH TO THE SAFE HOUSE';
      default: return '';
    }
  }

  targetPoint() {
    if (this.stage === M3_STAGE.CLEAR_GUARDS) return WAREHOUSE_YARD;
    if (this.stage === M3_STAGE.GRAB_CASH) return this.briefcase;
    return SAFE_HOUSE;
  }

  update(dt, game, mm) {
    switch (this.stage) {
      case M3_STAGE.CLEAR_GUARDS: this.updateClearGuards(game); break;
      case M3_STAGE.GRAB_CASH: this.updateGrabCash(game); break;
      case M3_STAGE.ESCAPE_AND_DELIVER: this.updateEscape(dt, game, mm); break;
      default: break;
    }
  }

  updateClearGuards(game) {
    if (this.guardsRemaining > 0) return;
    this.briefcase = { x: WAREHOUSE_YARD.x, y: WAREHOUSE_YARD.y };
    this.stage = M3_STAGE.GRAB_CASH;
    game.showToast('COMPOUND CLEAR -- GRAB THE CASH!');
  }

  updateGrabCash(game) {
    if (!this.briefcase) return;
    const p = game.playerTrackPoint();
    if (dist(p.x, p.y, this.briefcase.x, this.briefcase.y) > BRIEFCASE_RADIUS) return;
    this.briefcase = null;
    playPickup();
    game.ensureMinWantedStars(3);
    this.stage = M3_STAGE.ESCAPE_AND_DELIVER;
    game.showToast('3-STAR WANTED! GET TO THE SAFE HOUSE!');
  }

  // Same wanted/pursuit-evasion gate as Mission 1's dropoff: the safe house
  // only accepts the delivery once the Wanted Level has actually cleared.
  updateEscape(dt, game, mm) {
    if (this.nagTimer > 0) this.nagTimer -= dt;
    const p = game.playerTrackPoint();
    if (dist(p.x, p.y, SAFE_HOUSE.x, SAFE_HOUSE.y) > SAFE_HOUSE_RADIUS) return;

    if (game.wantedStars === 0) {
      mm.completeMission(game, MISSION3_REWARD);
    } else if (this.nagTimer <= 0) {
      this.nagTimer = 4;
      game.showToast('STILL WANTED -- LOSE THE COPS FIRST!');
    }
  }
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeAngle(a) {
  let n = a;
  while (n > Math.PI) n -= Math.PI * 2;
  while (n < -Math.PI) n += Math.PI * 2;
  return n;
}

function pointInZone(x, y, zone) {
  return !!zone && x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// A pulsing neon ground ring + a bouncing diamond marker overhead -- the
// GTA-style "go here" checkpoint, shared by the start marker and whichever
// stage target is currently live.
function drawMissionMarker(ctx, x, y, t, color) {
  const pulse = 0.5 + Math.sin(t * 3) * 0.5;
  drawGlow(ctx, x, y, 64, hexToRgba(color, 0.25 + pulse * 0.15));

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 4, 32 + pulse * 5, 14 + pulse * 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.35 + pulse * 0.25;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 4, 19, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const bob = Math.sin(t * 2.4) * 6;
  ctx.save();
  ctx.translate(x, y - 46 + bob);
  ctx.rotate(Math.PI / 4);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = color;
  ctx.fillRect(-7, -7, 14, 14);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(-7, -7, 14, 14);
  ctx.restore();
}

// Mirrors the exact projection js/map.js#drawMinimap uses (same max box,
// margin, and topInset) so this blip lands in register with the minimap
// drawn just before it -- a dedicated bright yellow (mission available) or
// magenta (mission active) blip, independent of the minimap's own dots.
const MINIMAP_MAX_W = 170;
const MINIMAP_MAX_H = 126;
const MINIMAP_MARGIN = 14;

export function drawMissionMinimapBlip(ctx, missions, topInset) {
  const target = missions.getMinimapTarget();
  if (!target) return;
  const scale = Math.min(MINIMAP_MAX_W / WORLD_WIDTH, MINIMAP_MAX_H / WORLD_HEIGHT);
  const sizeW = WORLD_WIDTH * scale;
  const ox = CANVAS_WIDTH - sizeW - MINIMAP_MARGIN;
  const oy = MINIMAP_MARGIN + topInset;
  const sx = ox + target.x * scale;
  const sy = oy + target.y * scale;
  const pulse = 0.5 + Math.sin(missions.localTime * 5) * 0.5;

  ctx.save();
  ctx.fillStyle = target.color;
  ctx.beginPath();
  ctx.arc(sx, sy, 3 + pulse * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------
// Mission 1 -- "UNWANTED ATTENTION" (Impound Car Boost)
// ---------------------------------------------------------------------
class Mission1 {
  constructor() {
    this.title = 'UNWANTED ATTENTION';
    this.startMarker = START_MARKER;
    this.stage = M1_STAGE.TRAVEL_TO_LOT;
    this.car = null;
    this.dropoffZone = null;
    this.nagTimer = 0;
  }

  // `game` is only used for the Pay 'n' Spray dropoff zone lookup -- safe to
  // call any time MissionManager starts (or restarts) this mission.
  reset(game) {
    this.stage = M1_STAGE.TRAVEL_TO_LOT;
    this.car = null;
    this.dropoffZone = game.map.getPayNSprayZone();
    this.nagTimer = 0;
  }

  stageText(wantedStars) {
    switch (this.stage) {
      case M1_STAGE.TRAVEL_TO_LOT: return 'REACH THE VCPD IMPOUND LOT';
      case M1_STAGE.STEAL_CAR: return 'HOTWIRE THE IMPONTE PHOENIX';
      case M1_STAGE.ESCAPE_AND_DELIVER:
        return wantedStars > 0 ? 'LOSE THE COPS!' : "DELIVER IT TO PAY 'N' SPRAY";
      default: return '';
    }
  }

  targetPoint() {
    if (this.stage === M1_STAGE.ESCAPE_AND_DELIVER) {
      if (!this.dropoffZone) return null;
      return { x: this.dropoffZone.x + this.dropoffZone.w / 2, y: this.dropoffZone.y + this.dropoffZone.h / 2 };
    }
    return { x: IMPOUND_LOT.x, y: IMPOUND_LOT.y };
  }

  update(dt, game, mm) {
    if (this.car && (this.car.exploded || this.car.hp <= 0)) {
      mm.failMission(game, 'THE PHOENIX WAS DESTROYED');
      return;
    }
    switch (this.stage) {
      case M1_STAGE.TRAVEL_TO_LOT: this.updateTravel(game); break;
      case M1_STAGE.STEAL_CAR: this.updateSteal(game); break;
      case M1_STAGE.ESCAPE_AND_DELIVER: this.updateEscape(dt, game, mm); break;
      default: break;
    }
  }

  updateTravel(game) {
    const p = game.playerTrackPoint();
    if (dist(p.x, p.y, IMPOUND_LOT.x, IMPOUND_LOT.y) <= LOT_CHECKPOINT_RADIUS) {
      this.spawnCarAndGuards(game);
      this.stage = M1_STAGE.STEAL_CAR;
      game.showToast('IMPOUND LOT FOUND -- HOTWIRE THE PHOENIX!');
    }
  }

  // Parks the locked Imponte Phoenix in the lot and posts 2 VCPD officers
  // on patrol right around it -- pushed straight into game.vehicles/
  // game.cops, so the existing hotwire-on-[E], render, collision, and cop
  // AI systems pick them up with no mission-specific code of their own.
  spawnCarAndGuards(game) {
    this.car = new Vehicle(IMPONTE_PHOENIX_DEF, IMPOUND_LOT.x, IMPOUND_LOT.y - 8, 0);
    game.vehicles.push(this.car);

    const bounds = {
      minX: IMPOUND_LOT.x - 36, maxX: IMPOUND_LOT.x + 36,
      minY: IMPOUND_LOT.y - 10, maxY: IMPOUND_LOT.y + 30,
    };
    game.cops.push(
      new VCPDCop(IMPOUND_LOT.x - 24, IMPOUND_LOT.y + 20, bounds),
      new VCPDCop(IMPOUND_LOT.x + 24, IMPOUND_LOT.y + 20, bounds),
    );
  }

  // The existing Key Cloner flow (see game.js#updateKeyCloner) auto-unlocks
  // and boards the vehicle on a successful hack -- this just watches for
  // that transition to escalate the Wanted Level and advance the stage.
  updateSteal(game) {
    if (!this.car.locked) {
      game.ensureMinWantedStars(2);
      this.stage = M1_STAGE.ESCAPE_AND_DELIVER;
      game.showToast('2-STAR WANTED! LOSE THE COPS, THEN DELIVER IT!');
    }
  }

  updateEscape(dt, game, mm) {
    if (!this.dropoffZone) return;
    if (this.nagTimer > 0) this.nagTimer -= dt;
    if (game.active.inVehicle !== this.car) return;
    if (!pointInZone(this.car.x, this.car.y, this.dropoffZone)) return;

    if (game.wantedStars === 0) {
      mm.completeMission(game, MISSION1_REWARD);
    } else if (this.nagTimer <= 0) {
      this.nagTimer = 4;
      game.showToast("STILL WANTED -- LOSE THE COPS FIRST!");
    }
  }
}

const M2_STAGE = Object.freeze({
  CHECKPOINT_RUN: 'CHECKPOINT_RUN',
  FINAL_DROPOFF: 'FINAL_DROPOFF',
});

// ---------------------------------------------------------------------
// Mission 2 -- "BAYSIDE DROP" (Coastal Smuggling Boat Run)
// ---------------------------------------------------------------------
class Mission2 {
  constructor() {
    this.title = 'BAYSIDE DROP';
    this.startMarker = PIER_START;
    // The dock speedboat is persistent -- spawned once via #ensureSetup the
    // moment this mission becomes current (even before it's triggered) so
    // the player always has immediate boat access, and auto-repaired/
    // respawned any time it's missing or wrecked, including between replays.
    this.boat = null;
    this.stage = M2_STAGE.CHECKPOINT_RUN;
    this.checkpoints = [];
    this.nextCheckpointIndex = 0;
    this.timeRemaining = TIME_LIMIT;
    this.activeBoat = null;
    this.patrolBoats = [];
  }

  reset(game) {
    this.teardown(game);
    this.stage = M2_STAGE.CHECKPOINT_RUN;
    this.checkpoints = CP_COORDS.map((c) => ({ x: c.x, y: c.y }));
    this.nextCheckpointIndex = 0;
    this.timeRemaining = TIME_LIMIT;
    this.activeBoat = null;
  }

  // Removes this run's VCPD patrol boats from the world -- called on every
  // fresh start (defensively) and the instant the mission resolves either
  // way, so a completed/failed run never leaves pursuers behind.
  teardown(game) {
    for (const b of this.patrolBoats) {
      const idx = game.boats.indexOf(b);
      if (idx !== -1) game.boats.splice(idx, 1);
    }
    this.patrolBoats = [];
  }

  // Keeps the dock speedboat alive in game.boats regardless of mission
  // state -- runs every tick while this mission is current (see
  // MissionManager#update), so it's there from the moment Mission 1 hands
  // off to Mission 2, and a wrecked one quietly gets a fresh replacement.
  ensureSetup(game) {
    if (this.boat && !this.boat.exploded && this.boat.hp > 0) return;
    if (this.boat) {
      const idx = game.boats.indexOf(this.boat);
      if (idx !== -1) game.boats.splice(idx, 1);
    }
    this.boat = new Boat(SPEEDBOAT_DEF, DOCK_BOAT_SPAWN.x, DOCK_BOAT_SPAWN.y, DOCK_BOAT_SPAWN.angle);
    this.boat.spawn = { ...DOCK_BOAT_SPAWN };
    game.boats.push(this.boat);
  }

  stageText() {
    if (this.stage === M2_STAGE.CHECKPOINT_RUN) {
      return `SECURE CRATE ${this.nextCheckpointIndex + 1}/5 AT THE BUOY`;
    }
    return 'REACH THE DROP-OFF COVE!';
  }

  targetPoint() {
    if (this.stage === M2_STAGE.FINAL_DROPOFF) return FINAL_COVE;
    return this.checkpoints[this.nextCheckpointIndex] || FINAL_COVE;
  }

  // Faint pulsing rings for every checkpoint still ahead of the current
  // (brightly-marked) target -- reads as the whole planned run, not just
  // the next buoy.
  drawExtra(ctx, t) {
    if (this.stage !== M2_STAGE.CHECKPOINT_RUN) return;
    for (let i = this.nextCheckpointIndex + 1; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      const pulse = 0.4 + Math.sin(t * 2 + i) * 0.2;
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.2;
      ctx.strokeStyle = '#00eaff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cp.x, cp.y, 20, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  update(dt, game, mm) {
    const current = game.active.inVehicle;
    if (current && current.domain === 'water') this.activeBoat = current;

    if (this.activeBoat && (this.activeBoat.exploded || this.activeBoat.hp <= 0)) {
      mm.failMission(game, 'THE SPEEDBOAT WAS DESTROYED');
      return;
    }

    this.timeRemaining -= dt;
    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      mm.failMission(game, 'TIME RAN OUT');
      return;
    }

    if (this.stage === M2_STAGE.CHECKPOINT_RUN) this.updateCheckpoints(game);
    else this.updateDropoff(game, mm);
  }

  updateCheckpoints(game) {
    const boat = game.active.inVehicle;
    if (!boat || boat.domain !== 'water') return;
    const cp = this.checkpoints[this.nextCheckpointIndex];
    if (!cp || dist(boat.x, boat.y, cp.x, cp.y) > CHECKPOINT_RADIUS) return;

    playPickup();
    this.nextCheckpointIndex += 1;

    if (this.nextCheckpointIndex === 3) {
      game.ensureMinWantedStars(2);
      this.spawnPatrolBoats(game, boat);
    }

    if (this.nextCheckpointIndex >= this.checkpoints.length) {
      this.stage = M2_STAGE.FINAL_DROPOFF;
      game.showToast('CRATES SECURED -- HEAD TO THE DROP-OFF COVE!');
    } else {
      game.showToast(`CRATE ${this.nextCheckpointIndex}/5 SECURED`);
    }
  }

  updateDropoff(game, mm) {
    const boat = game.active.inVehicle;
    if (!boat || boat.domain !== 'water') return;
    if (dist(boat.x, boat.y, FINAL_COVE.x, FINAL_COVE.y) <= DROPOFF_RADIUS) {
      mm.completeMission(game, MISSION2_REWARD);
    }
  }

  // Spawns 2 VCPD patrol boats behind the player's boat with a `driveAI`
  // hook game.js's own boat fleet update calls instead of idling them (see
  // Game#updateFleets) -- everything else (rendering, boat-vs-boat ramming
  // collision, being shot down) comes for free from the normal game.boats
  // pool, same reuse pattern as Mission 1's guards/car.
  spawnPatrolBoats(game, playerBoat) {
    const behind = playerBoat.angle + Math.PI;
    const perp = behind + Math.PI / 2;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const x = playerBoat.x + Math.cos(behind) * 140 + Math.cos(perp) * 40 * side;
      const y = playerBoat.y + Math.sin(behind) * 140 + Math.sin(perp) * 40 * side;
      const boat = new Boat(VCPD_PATROL_BOAT_DEF, x, y, playerBoat.angle);
      boat.driver = {};
      boat.driveAI = (dt, piers) => this.steerPatrolBoat(boat, dt, piers);
      game.boats.push(boat);
      this.patrolBoats.push(boat);
    }
    game.showToast('VCPD PATROL BOATS INBOUND!');
  }

  steerPatrolBoat(boat, dt, piers) {
    const target = this.activeBoat;
    if (!target || target.exploded) {
      boat.update(dt, 0, 0, piers);
      return;
    }
    const desiredAngle = Math.atan2(target.y - boat.y, target.x - boat.x);
    const steer = clamp(normalizeAngle(desiredAngle - boat.angle) * 2, -1, 1);
    boat.update(dt, 1, steer, piers);
  }
}

// ---------------------------------------------------------------------
// MissionManager -- sequential mission stages, start-checkpoint trigger,
// HUD objective/cash readout, and the PASSED/FAILED retro banner.
// ---------------------------------------------------------------------
export class MissionManager {
  constructor() {
    this.state = MissionState.IDLE;
    this.cash = 0;
    // Fixed replayable sequence: completing one mission advances the index;
    // completing the last loops back to the first (see #updateBanner).
    this.missions = [new Mission1(), new Mission2(), new Mission3()];
    this.missionIndex = 0;
    this.banner = null;
    this.localTime = 0;
    this.wantedStars = 0;
  }

  get mission() {
    return this.missions[this.missionIndex];
  }

  update(dt, game) {
    this.localTime += dt;
    this.wantedStars = game.wantedStars;
    this.updateBanner(dt);
    this.mission.ensureSetup?.(game);

    if (this.state === MissionState.ACTIVE) {
      if (game.endState) {
        this.failMission(game, game.endState === 'BUSTED' ? 'YOU GOT BUSTED' : 'YOU GOT WASTED');
        return;
      }
      this.mission.update(dt, game, this);
    } else if (this.state === MissionState.IDLE) {
      this.updateStartTrigger(game);
    }
  }

  updateStartTrigger(game) {
    const marker = this.mission.startMarker;
    const p = game.playerTrackPoint();
    if (dist(p.x, p.y, marker.x, marker.y) > START_CHECKPOINT_RADIUS) return;
    game.prompt = `[E] START MISSION: ${this.mission.title}`;
    if (game.input.wasPressed('KeyE')) this.beginMission(game);
  }

  beginMission(game) {
    this.state = MissionState.ACTIVE;
    this.mission.reset(game);
    playClick(880);
    game.showToast(`MISSION: ${this.mission.title}`);
  }

  completeMission(game, reward) {
    this.cash += reward;
    this.state = MissionState.COMPLETED;
    this.mission.teardown?.(game);
    this.showBanner(`MISSION PASSED! +$${reward.toLocaleString('en-US')}`, null, '#2bff8f');
    playMissionPassed();
  }

  failMission(game, reason) {
    if (this.state !== MissionState.ACTIVE) return;
    this.state = MissionState.FAILED;
    this.mission.teardown?.(game);
    this.showBanner('MISSION FAILED', reason, '#ff3b3b');
    playMissionFailed();
  }

  showBanner(title, sub, color) {
    this.banner = { title, sub, color, timer: BANNER_DURATION, total: BANNER_DURATION };
  }

  updateBanner(dt) {
    if (!this.banner) return;
    this.banner.timer -= dt;
    if (this.banner.timer <= 0) {
      this.banner = null;
      // Resets back to IDLE once the banner's cleared either way, so the
      // player can walk back to a start marker and playtest again without
      // reloading the page. A completed mission also advances the sequence
      // (wrapping back to Mission 1 after the last one); a failed mission
      // just retries the same one.
      if (this.state === MissionState.COMPLETED) {
        this.missionIndex = (this.missionIndex + 1) % this.missions.length;
        this.state = MissionState.IDLE;
      } else if (this.state === MissionState.FAILED) {
        this.state = MissionState.IDLE;
      }
    }
  }

  getObjectiveText() {
    if (this.state !== MissionState.ACTIVE) return null;
    return `${this.mission.title} -- ${this.mission.stageText(this.wantedStars)}`;
  }

  // Non-null only while a mission with its own countdown (Mission 2's
  // CHECKPOINT_RUN/FINAL_DROPOFF) is active -- see js/ui.js#drawMissionHUD.
  getTimerText() {
    if (this.state !== MissionState.ACTIVE) return null;
    if (typeof this.mission.timeRemaining !== 'number') return null;
    return formatTime(this.mission.timeRemaining);
  }

  isTimerUrgent() {
    return this.state === MissionState.ACTIVE
      && typeof this.mission.timeRemaining === 'number'
      && this.mission.timeRemaining <= 10;
  }

  getMinimapTarget() {
    if (this.state === MissionState.IDLE) {
      const marker = this.mission.startMarker;
      return { x: marker.x, y: marker.y, color: '#ffcc00' };
    }
    if (this.state !== MissionState.ACTIVE) return null;
    const pt = this.mission.targetPoint();
    return pt ? { x: pt.x, y: pt.y, color: '#ff2bd6' } : null;
  }

  drawWorld(ctx) {
    if (this.state === MissionState.IDLE) {
      const marker = this.mission.startMarker;
      drawMissionMarker(ctx, marker.x, marker.y, this.localTime, '#ffcc00');
    } else if (this.state === MissionState.ACTIVE) {
      const pt = this.mission.targetPoint();
      if (pt) drawMissionMarker(ctx, pt.x, pt.y, this.localTime, '#ff2bd6');
      this.mission.drawExtra?.(ctx, this.localTime);
    }
  }
}
