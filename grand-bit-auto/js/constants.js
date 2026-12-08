// Grand Bit Auto VI :: Phase 1
// Shared tuning constants, scene keys, world/grid sizing, and data tables.

export const CANVAS_WIDTH = 1200;
export const CANVAS_HEIGHT = 750;

export const SceneState = Object.freeze({
  BOOT: 'BOOT',
  TITLE: 'TITLE',
  CHAR_SELECT: 'CHAR_SELECT',
  PLAYING: 'PLAYING',
  KEY_CLONER: 'KEY_CLONER',
});

// ---------------------------------------------------------------------
// City grid sizing -- 7x6 blocks (~50% larger than the original 5x5)
// ---------------------------------------------------------------------
export const GRID_COLS = 7;
export const GRID_ROWS = 6;
export const BLOCK_SIZE = 320;
export const ROAD_WIDTH = 64;
export const SIDEWALK_WIDTH = 16;
export const BUILDING_SIZE = BLOCK_SIZE - ROAD_WIDTH - SIDEWALK_WIDTH * 2;

export const CITY_WIDTH = GRID_COLS * BLOCK_SIZE;
export const CITY_HEIGHT = GRID_ROWS * BLOCK_SIZE;

// North perimeter -- row 0's road sits flush against world y = 0, so
// map.js paints a sidewalk + low city/beach edge trim strip above it
// (world y < 0) instead of leaving a bare void there. CAMERA_NORTH_MARGIN
// is how far past y = 0 the camera's own vertical clamp (camera.js) is
// allowed to scroll to actually reveal that strip instead of hard-cutting
// the view at the road's center line; kept a little smaller than the
// border's own depth so the camera never scrolls past painted ground.
export const NORTH_BORDER_HEIGHT = 100;
export const CAMERA_NORTH_MARGIN = 90;

// ---------------------------------------------------------------------
// Coastline -- Ocean Drive boulevard + beach + animated ocean along the
// entire eastern edge of the map
// ---------------------------------------------------------------------
export const OCEAN_DRIVE_WIDTH = 72;
export const BOARDWALK_WIDTH = 40;
export const BEACH_SAND_WIDTH = 170;
// Wide open navigable bay -- roughly 6-7 city-block-columns of water so boats
// have real open water to run in, not a thin coastal strip.
export const OCEAN_WIDTH = 1300;
export const BEACH_ZONE_WIDTH = OCEAN_DRIVE_WIDTH + BOARDWALK_WIDTH + BEACH_SAND_WIDTH + OCEAN_WIDTH;

export const WORLD_WIDTH = CITY_WIDTH + BEACH_ZONE_WIDTH;

// The bay also wraps a little around the south-eastern corner of the city
// grid: extra open water south of the last row of blocks, so the coastline
// reads as a bay curling around the corner rather than a hard straight edge.
export const SOUTH_BAY_HEIGHT = 300;
export const WORLD_HEIGHT = CITY_HEIGHT + SOUTH_BAY_HEIGHT;

// X coordinate of the shoreline -- the hard collision boundary where the
// golden sand ends and the ocean begins. Nothing (on foot or on wheels) may
// cross past this line.
export const WATER_EDGE_X = CITY_WIDTH + OCEAN_DRIVE_WIDTH / 2 + BOARDWALK_WIDTH + BEACH_SAND_WIDTH;

// Vehicles may drive Ocean Drive and across the sand, but stop at the water's edge.
export const VEHICLE_MAX_X = WATER_EDGE_X;

// x-offsets of each coastline band, measured from the city's eastern edge --
// shared by map.js (rendering) and characters.js (pedestrian zone bounds).
export const OCEAN_DRIVE_X = CITY_WIDTH;
export const BOARDWALK_X = OCEAN_DRIVE_X + OCEAN_DRIVE_WIDTH / 2;
export const SAND_X = BOARDWALK_X + BOARDWALK_WIDTH;

// ---------------------------------------------------------------------
// Viceport Docks -- a district carved out of the southern stretch of the
// coastline, south of the sandy Ocean Beach, where sand gives way to
// concrete quay, piers, and moored boats.
// ---------------------------------------------------------------------
export const DOCKS_ZONE_HEIGHT = 620;
export const DOCKS_Y_START = CITY_HEIGHT - DOCKS_ZONE_HEIGHT;

export const DOCK_BUILDINGS = [
  { id: 'viceportCargo', name: 'Viceport Cargo', icon: 'crate', color: '#ffae00', x: 2326, y: 1320, w: 150, h: 120 },
  { id: 'marinaPier', name: 'Marina Pier', icon: 'anchor', color: '#00eaff', x: 2341, y: 1535, w: 120, h: 90 },
  { id: 'baitFuel', name: 'Bait & Fuel', icon: 'fuel', color: '#2bff8f', x: 2361, y: 1747, w: 80, h: 65 },
];

// Wooden/concrete piers poking out past the shoreline into the bay --
// walkable for people, a hard obstacle for boats, invisible to land cars
// (who never reach the water's edge where they start). Each pier's west
// edge overlaps ~20px into the quay so it reads as a seamless continuation
// of the land, not a separate walkable island with a seam at the shore.
const PIER_LAND_OVERLAP = 30;
const PIER_LENGTH = 190;
export const PIERS = [
  { x: WATER_EDGE_X - PIER_LAND_OVERLAP, y: 1442, w: PIER_LENGTH, h: 36 },
  { x: WATER_EDGE_X - PIER_LAND_OVERLAP, y: 1632, w: PIER_LENGTH, h: 36 },
  { x: WATER_EDGE_X - PIER_LAND_OVERLAP, y: 1842, w: PIER_LENGTH, h: 36 },
];

// ---------------------------------------------------------------------
// Palette -- neon evening Vice-City vibe, dry asphalt, no rain
// ---------------------------------------------------------------------
export const PALETTE = {
  sky: '#120a22',
  asphalt: '#2a2a33',
  asphaltLine: '#4a4a55',
  sidewalk: '#3b3a46',
  sidewalkLine: '#4d4c58',
  crosswalk: '#c7c3d6',
  // Low grassy trim capping the map's northern edge, past the sidewalk.
  cityEdgeTrim: '#2a3a2c',
  cityEdgeTrimDark: '#1f2c21',
  buildingBase: ['#241b33', '#2c2140', '#1f1a30', '#2a2038'],
  windowLit: '#ffd27a',
  windowDark: '#140f22',
  palmTrunk: '#5a4332',
  palmTrunkShade: '#3d2d21',
  palmLeaf: '#1d6b55',
  palmLeafMid: '#249873',
  palmLeafLight: '#39c28f',
  ambientOverlay: 'rgba(10, 8, 30, 0.42)',
  vignette: 'rgba(5, 2, 15, 0.65)',

  oceanDriveAsphalt: '#34293f',
  oceanDriveLine: '#ffcc00',
  boardwalk: '#9c7a4f',
  boardwalkLine: '#7a5d3a',
  sand: '#e8c37a',
  sandDark: '#d9ad5c',
  sandSpeckle: '#c99a48',
  ocean: '#0f8f94',
  oceanMid: '#15a6ab',
  oceanShallow: '#2fd0cf',
  oceanFoam: 'rgba(255,255,255,0.65)',
  umbrellaColors: ['#ff2bd6', '#00eaff', '#ffcc00'],
  towelColors: ['#ff6b6b', '#6bd4ff', '#ffe36b', '#b388ff'],
  lifeguardWhite: '#f0ede0',
  lifeguardRed: '#ff3b3b',

  quay: '#6b7078',
  quayDark: '#565a61',
  quayLine: '#4a4d53',
  pier: '#8a6a4e',
  pierDark: '#6b4f38',
  pierPost: '#3d2e22',
  containerColors: ['#ff6b35', '#2bb3c0', '#ffcc00', '#ff2bd6', '#4caf50'],
  buoyRed: '#ff3b3b',
  buoyWhite: '#f0ede0',
};

export const LANDMARKS = [
  { id: 'payNSpray', name: "Pay 'n' Spray", col: 0, row: 0, color: '#00eaff', icon: 'spray' },
  { id: 'viceBites', name: 'Vice Bites', col: 3, row: 0, color: '#ffae00', icon: 'burger' },
  { id: 'oceanMotel', name: 'Ocean View Motel', col: 6, row: 1, color: '#ff2bd6', icon: 'bed' },
  { id: 'hospital', name: 'Vice General Hospital', col: 0, row: 2, color: '#ff3b3b', icon: 'cross' },
  { id: 'police', name: 'VCPD Police Station', col: 6, row: 3, color: '#2b6bff', icon: 'star' },
  { id: 'pawnShop', name: 'Pawn & Gun Shop', col: 1, row: 4, color: '#b14bff', icon: 'gun' },
  { id: 'gasStation', name: 'Gas Station', col: 3, row: 3, color: '#2bff8f', icon: 'fuel' },
  { id: 'nightClub', name: 'Neon Night Club', col: 4, row: 5, color: '#ff00aa', icon: 'note' },
];

// ---------------------------------------------------------------------
// Characters -- render fallback colors (used until the sprite sheet loads,
// and by anything that still draws procedurally, like pedestrians) plus the
// full gameplay profile: stat pips, perk callouts, and the real multipliers
// characters.js / vehicles.js / minigame.js apply for each driver.
// ---------------------------------------------------------------------
export const CHARACTERS = {
  jason: {
    id: 'jason',
    name: 'JASON',
    tagline: 'WHEELMAN & TECH',
    skin: '#e3a373',
    hair: '#2b2118',
    shirt: '#2f7dd6',
    pants: '#2b3a52',
    stats: { DRIVING: 5, HACKING: 5, SPEED: 3, COMBAT: 3 },
    perks: ['+15% Vehicle Speed & Grip', '+35% Key Cloner Zone & +3s Timer'],
    maxHP: 100,
    moveSpeedMultiplier: 1.0,
    combatMultiplier: 1.0,
    vehicleSpeedMultiplier: 1.15,
    vehicleGripBonus: 0.05,
    keyClonerZoneMultiplier: 1.35,
    keyClonerTimeBonus: 3.0,
  },
  lucia: {
    id: 'lucia',
    name: 'LUCIA',
    tagline: 'SPRINTER & BRAWLER',
    skin: '#e8b48c',
    hair: '#ffd84d',
    shirt: '#ff4fb0',
    pants: '#3a2142',
    stats: { DRIVING: 3, HACKING: 3, SPEED: 5, COMBAT: 5 },
    perks: ['+20% Foot & Sprint Speed', '125 Max HP & +25% Fire Rate'],
    maxHP: 125,
    moveSpeedMultiplier: 1.20,
    combatMultiplier: 1.25,
    vehicleSpeedMultiplier: 1.0,
    vehicleGripBonus: 0,
    keyClonerZoneMultiplier: 1.0,
    keyClonerTimeBonus: 0,
  },
};

export const WALK_SPEED = 95;
export const SPRINT_SPEED = 165;
export const COMPANION_FOLLOW_DIST = 46;
export const INTERACT_RANGE = 48;

// ---------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------
// maxHp: 75 for standard cars, 110 for the Pickup Truck/Van (beefier
// hulls), 90 for the VCPD Cruiser -- tuned low for snappy 8-bit arcade
// gunfights rather than realistic durability. See Vehicle's constructor in
// vehicles.js, which reads this per-type instead of one flat default; the
// Police Cruiser def here is the single source of truth for every spawn
// site (patrol pool in #createPoliceCruisers, roadblock cruisers in
// game.js#spawnRoadblock) -- neither overrides it with a higher value.
export const VEHICLE_TYPES = [
  { id: 'sedan', name: 'Sedan', locked: false, color: '#6b7b8c', trim: '#2b313a', length: 30, width: 16, maxSpeed: 215, accel: 150, turnRate: 2.6, grip: 0.90, maxHp: 75 },
  { id: 'pickupTruck', name: 'Pickup Truck', locked: false, color: '#8a6a4e', trim: '#3d2e22', length: 34, width: 18, maxSpeed: 195, accel: 130, turnRate: 2.3, grip: 0.92, maxHp: 110 },
  { id: 'van', name: 'Van', locked: false, color: '#d8d2c2', trim: '#8f8a7a', length: 34, width: 18, maxSpeed: 180, accel: 110, turnRate: 2.1, grip: 0.94, maxHp: 110 },
  { id: 'muscleCar', name: 'Muscle Car', locked: false, color: '#cc2b2b', trim: '#140707', length: 30, width: 16, maxSpeed: 250, accel: 175, turnRate: 2.8, grip: 0.85, maxHp: 75 },
  { id: 'sportsCar', name: 'Sports Car', locked: true, color: '#ffcc00', trim: '#1a1a1a', length: 28, width: 15, maxSpeed: 300, accel: 205, turnRate: 3.1, grip: 0.80, maxHp: 75 },
  { id: 'policeCruiser', name: 'Police Cruiser', locked: true, color: '#1b3b8f', trim: '#ffffff', length: 31, width: 16, maxSpeed: 260, accel: 182, turnRate: 2.9, grip: 0.88, maxHp: 90 },
  { id: 'convertible', name: 'Convertible', locked: true, color: '#ff5fae', trim: '#2a1020', length: 29, width: 15, maxSpeed: 270, accel: 192, turnRate: 3.0, grip: 0.82, maxHp: 75 },
  { id: 'supercar', name: 'Supercar', locked: true, color: '#00e5ff', trim: '#062a30', length: 27, width: 14, maxSpeed: 330, accel: 225, turnRate: 3.3, grip: 0.78, maxHp: 75 },
];

export const VEHICLE_SPAWNS = [
  { type: 'sedan', x: 338, y: 160, angle: Math.PI / 2 },
  { type: 'pickupTruck', x: 622, y: 480, angle: -Math.PI / 2 },
  { type: 'van', x: 1280, y: 800, angle: Math.PI / 2 },
  { type: 'muscleCar', x: 1920, y: 1120, angle: -Math.PI / 2 },
  { type: 'sportsCar', x: 160, y: 1600, angle: 0 },
  { type: 'policeCruiser', x: 1760, y: 640, angle: Math.PI },
  { type: 'convertible', x: 960, y: 1760, angle: 0 },
  { type: 'supercar', x: 1600, y: 338, angle: Math.PI },
];

// ---------------------------------------------------------------------
// Boats -- moored at the Viceport Docks piers. Lower turnRate than any car
// gives them a visibly wider turning circle; lower grip means velocity
// changes settle in more slowly, reading as smooth, drifty water momentum.
// ---------------------------------------------------------------------
export const BOAT_TYPES = [
  { id: 'speedboat', name: 'Speedboat', locked: false, color: '#ff2b6b', trim: '#ffffff', length: 34, width: 14, maxSpeed: 260, accel: 140, turnRate: 1.3, grip: 0.55, maxHp: 85 },
  { id: 'cabinCruiser', name: 'Cabin Cruiser', locked: false, color: '#f4ede0', trim: '#2b4a6b', length: 40, width: 18, maxSpeed: 190, accel: 95, turnRate: 1.0, grip: 0.5, maxHp: 85 },
  { id: 'harborUtility', name: 'Harbor Utility Boat', locked: false, color: '#3a5f3a', trim: '#ffcc00', length: 32, width: 17, maxSpeed: 150, accel: 85, turnRate: 1.1, grip: 0.6, maxHp: 85 },
];

export const BOAT_SPAWNS = [
  { type: 'speedboat', x: 2560, y: 1494, angle: 0 },
  { type: 'cabinCruiser', x: 2560, y: 1684, angle: 0 },
  { type: 'harborUtility', x: 2560, y: 1894, angle: 0 },
];

export const KEY_CLONER_TIME_LIMIT = 9;
export const KEY_CLONER_ZONE_WIDTH = 0.18;
export const KEY_CLONER_SOLVE_BONUS = 0.6;
export const KEY_CLONER_MISS_PENALTY = 0.35;

// ---------------------------------------------------------------------
// Civilian road traffic -- AI cars that patrol the 7x6 street grid in
// right-hand lanes, braking for obstacles and recycling off-screen.
// ---------------------------------------------------------------------
export const TRAFFIC_COUNT = 15;
export const TRAFFIC_VEHICLE_TYPE_IDS = ['sedan', 'pickupTruck', 'van', 'convertible', 'sportsCar'];
export const TRAFFIC_CRUISE_MIN = 0.4;
export const TRAFFIC_CRUISE_MAX = 0.6;
export const TRAFFIC_HIJACK_MAX_SPEED = 55;
export const TRAFFIC_RECYCLE_DIST = 1100;
// Forward obstacle cone: how far ahead a car looks (base distance, before
// the speed-scaled extension), and how much the lateral tolerance widens
// per px of look-ahead distance -- a true cone, not a fixed-width lane.
export const TRAFFIC_BRAKE_LOOKAHEAD = 100;
export const TRAFFIC_BRAKE_CONE_SPREAD = 0.22;
export const TRAFFIC_TURN_SLOWDOWN_DIST = 70;
// Intersection right-of-way: a car within HOLD_DIST of its next node checks
// whether a perpendicular car already sits within RADIUS of that same node,
// and if so holds at the (approximate) crosswalk line until it clears.
export const TRAFFIC_INTERSECTION_HOLD_DIST = 46;
export const TRAFFIC_INTERSECTION_RADIUS = 40;
// Deadlock recovery: a car sitting below STUCK_SPEED for longer than
// STUCK_TIME briefly reverses, steering toward whichever side it picked when
// the maneuver started, regardless of yields/braking -- so two cars wedged
// bumper-to-bumper (a mutual yield, a head-on queue, a nose-to-tail shove)
// never freeze there permanently. A car this stuck that's also far enough
// from the player to be off-screen gets recycled instead (see
// Game#maybeRecycleTraffic) rather than visibly three-point-turning out of
// a jam nobody's watching.
export const TRAFFIC_STUCK_SPEED = 15;
export const TRAFFIC_STUCK_TIME = 2.2;
export const TRAFFIC_UNSTUCK_DURATION = 0.9;
export const TRAFFIC_UNSTUCK_REVERSE_FACTOR = 0.35;
export const TRAFFIC_UNSTUCK_STEER_OFFSET = 26;
export const HONK_RADIUS = 260;

// ---------------------------------------------------------------------
// Pedestrians -- wandering civilians, zone-appropriate outfits, panic/flee
// AI when startled by traffic, bumps, or the horn.
// ---------------------------------------------------------------------
export const PED_COUNT = 30;
export const PED_RADIUS = 8;
// Low enough that 1-2 Pistol/SMG hits reliably drop a civilian (hp <= 0)
// into their knocked-down pose instead of them soaking several hits and
// sprinting off looking unaffected.
export const PED_HP = 25;
export const PED_WALK_SPEED = 62;
export const PED_SPRINT_SPEED = 180;
export const PED_PANIC_DURATION = 2.2;
export const PED_BUMP_SPEED = 20;
export const PED_SCARE_SPEED = 130;
export const PED_SCARE_RADIUS = 80;
// Chance, each time a calm city pedestrian arrives at a sidewalk corner, that
// it crosses to the matching corner of an orthogonal neighbor instead of
// continuing its own block's ring -- always a straight crosswalk crossing,
// never a diagonal cut through the intersection.
export const PED_CROSSING_CHANCE = 0.25;

// ---------------------------------------------------------------------
// VCPD -- 1-5 star Wanted System, foot patrols, and police cruisers
// (Phase 3A: AI chase/arrest only -- weapons/shooting land in Phase 3B)
// ---------------------------------------------------------------------
export const WANTED_MAX_STARS = 5;
// Seconds the player must stay outside every cop/cruiser's detection radius
// (while the HUD stars flash) before the Wanted Level wipes back to 0.
export const WANTED_CLEAR_TIME = 12;
// Debounce between individual star-gain events, so one continuous collision
// (ped drag, cruiser sideswipe) can't rack up multiple stars in one beat --
// repeated *separate* offenses still escalate the level over time.
export const WANTED_STAR_COOLDOWN = 1.4;
// A hijack/failed Key Cloner only counts as witnessed (+1 star) if a cop or
// pedestrian is standing within this radius of the crime.
export const CRIME_WITNESS_RADIUS = 240;

export const COP_FOOT_COUNT = 7;
export const COP_WALK_SPEED = 64;
export const COP_SPRINT_SPEED = 188;
export const COP_PATROL_LEASH = 260;
// Indexed by current star level (0..5) -- how far away a foot cop notices
// the player and breaks into a chase.
export const COP_DETECT_RADIUS = [0, 150, 170, 190, 210, 230];
export const COP_ARREST_RANGE = 15;
export const COP_ARREST_HOLD_TIME = 1.5;

export const CRUISER_COUNT = 4;
export const CRUISER_DETECT_RADIUS = [0, 210, 240, 270, 300, 330];
// Once a pursuing cruiser (any star level) closes within this distance of
// the player it brakes to a stop instead of ramming forever -- the "closes
// within engagement range and slows/stops" moment that lets its crew
// actually get out and fight on foot (see PoliceCruiser#updateCruiser and
// Game#deployCruiserCrew). Sits inside the GTA-style ~200-270px band real
// VCPD units pull over at.
export const CRUISER_ENGAGE_DIST = 240;
// How far the player can get from a cruiser whose crew is already out
// before those officers hop back in and the cruiser resumes patrol/pursuit
// (see Game#updateCruiserCrew) -- comfortably past every star level's own
// CRUISER_DETECT_RADIUS so a cruiser that's lost the player via distance
// always gets a chance to reboard rather than sitting abandoned forever.
export const CRUISER_REBOARD_DIST = 500;
// 1 officer steps out for a routine 1-star stop, 2 (driver + partner) once
// the Wanted Level is serious enough to flash lights (CRUISER_SIREN_MIN_STARS).
export const CRUISER_CREW_MIN = 1;
export const CRUISER_CREW_MAX = 2;
// Lateral distance past the cruiser's own body an exiting officer lands at,
// beside the left/right door -- not on top of the car.
export const CRUISER_DOOR_OFFSET = 18;
// Indexed by star level -- 1 star follows at a moderate clip and parks up
// to let an officer out; 2-5 stars floor it and ram/block aggressively.
export const CRUISER_CHASE_THROTTLE = [0, 0.55, 0.9, 1, 1, 1];
export const CRUISER_SIREN_MIN_STARS = 2;
export const CRUISER_RAM_COOLDOWN = 1.2;
// How far the player can hear a live (non-destroyed), actively pursuing/
// lit-up VCPD cruiser's siren -- scaled smoothly to silent at this edge, see
// Game#computeSirenProximity and audio.js#updateSiren.
export const SIREN_AUDIBLE_RANGE = 580;

export const BUSTED_OVERLAY_TIME = 2.6;
export const WASTED_OVERLAY_TIME = 2.6;
// HP lost per unit of relative speed above this threshold when a vehicle
// (a ramming cruiser, any car) hits a character on foot.
export const RAM_DAMAGE_SPEED_THRESHOLD = 40;
export const RAM_DAMAGE_SCALE = 0.012;

// ---------------------------------------------------------------------
// Phase 3B -- player & VCPD weapons, shooting mechanics, bullets
// ---------------------------------------------------------------------
// fireRate is shots/sec before a shooter's own combatMultiplier (Lucia's
// +25%) scales it up; damage is per-hit before that same multiplier scales
// it up. `auto: true` keeps firing for as long as the trigger (mouse held /
// Space|F held) stays down; `auto: false` is strictly one shot per press.
// shotgun fires `pellets` separate short-range bullets per trigger pull
// (spread evenly across `spreadCone` radians, plus a little jitter), each
// consuming no extra ammo beyond the one shell Character#consumeShot burns.
export const WEAPONS = {
  unarmed: { id: 'unarmed', name: 'UNARMED', fireRate: 0, damage: 0, infiniteAmmo: true, startAmmo: 0, auto: false, spread: 0 },
  pistol: { id: 'pistol', name: 'PISTOL', fireRate: 2.6, damage: 18, infiniteAmmo: true, startAmmo: Infinity, auto: false, spread: 0.03, bulletSpeed: 820 },
  smg: { id: 'smg', name: 'SMG', fireRate: 9, damage: 9, infiniteAmmo: false, startAmmo: 90, auto: true, spread: 0.09, bulletSpeed: 900 },
  shotgun: {
    id: 'shotgun', name: 'SHOTGUN', fireRate: 1.1, damage: 11, infiniteAmmo: false, startAmmo: 24, auto: false,
    spread: 0, bulletSpeed: 700, pellets: 5, spreadCone: 0.5,
  },
};
export const SHOTGUN_PELLET_LIFETIME = 0.16;
// Every weapon is available from the start except the Shotgun, which stays
// locked (setWeapon/cycleWeapon refuse it) until Character#shotgunUnlocked
// is set by a Pawn & Gun Shop visit.
export const WEAPON_ORDER = ['unarmed', 'pistol', 'smg', 'shotgun'];
export const WEAPON_SWITCH_KEYS = { Digit1: 'unarmed', Digit2: 'pistol', Digit3: 'smg', Digit4: 'shotgun' };

// How long an on-foot character's sprite keeps facing the mouse cursor
// after Left Click stops being held -- refreshed every frame the button is
// down, so an `auto` weapon (SMG) held through a burst just keeps facing
// the cursor, while a single-shot weapon's click still gets a readable
// "aim and fire" pose instead of snapping back to movement-facing mid-recoil.
export const AIM_OVERRIDE_HOLD_TIME = 0.35;

export const BULLET_SPEED_DEFAULT = 820;
export const BULLET_LIFETIME = 0.6;
export const BULLET_RADIUS = 2.5;
export const MUZZLE_FLASH_TIME = 0.06;
export const IMPACT_SPARK_LIFETIME = 0.22;
// Pad added around a vehicle's oriented bounding box for the swept bullet-
// vs-vehicle hit test (see utils.js#segmentVehicleOBBHit) -- a bit more
// generous than BULLET_RADIUS so a fast round clearly aimed at a car's
// body never grazes past its exact rotated edge between frames.
export const VEHICLE_BULLET_HIT_PAD = 4;

// Firing a weapon within this radius of a cop/pedestrian is "witnessed" --
// same concept CRIME_WITNESS_RADIUS covers for hijacking/Key Cloner.
export const SHOOT_WITNESS_RADIUS = 240;
// Hitting a VCPD officer (but not downing them) floors the Wanted Level at
// 2; actually downing one floors it at 3 -- "at least 2-3 stars" per spec.
export const COP_HIT_MIN_STARS = 2;
export const COP_DOWN_MIN_STARS = 3;

// Generous swept-hit radius for bullet-vs-character checks (tested along
// the bullet's whole path this frame, not just its post-move point -- see
// utils.js#segmentCircleHit) -- separate from CHAR_RADIUS/PED_RADIUS, which
// are the tighter *physical* walking-collision radii. A wider hitbox here
// just makes gunfights feel snappy/responsive and stops fast rounds (SMG,
// pistol) from ever tunneling through a small on-foot target between frames.
export const BULLET_HIT_RADIUS = 18;
// Wider still for an on-foot VCPD officer specifically -- a 4-star
// roadblock (or any cop standing beside a parked cruiser) puts a much
// bigger vehicle hitbox right next to a small, easy-to-graze target; this
// extra margin makes a shot aimed at the exposed officer register on them
// instead of grazing past into the car's own outer hit margin.
export const COP_BULLET_HIT_RADIUS = 22;

// Brief on-hit feedback shared by every on-foot character that can take a
// bullet -- an instant positional shove (arcade "knocked back by the shot")
// plus a short sprite flash, applied in Character#applyHitFeedback.
export const HIT_FLASH_TIME = 0.15;
export const HIT_KNOCKBACK_DIST = 8;

// VCPD combat escalation -- unarmed/melee-only below 2 stars (handled by
// the existing Phase 3A CHASE/ARREST states), Pistol at 2-3, SMG at 4-5.
export const COP_PISTOL_MIN_STARS = 2;
export const COP_SMG_MIN_STARS = 4;
// Low enough for snappy combat: 2 Pistol shots or 2-3 SMG rounds reliably
// drop an officer (1-2 with Lucia's +25% combat multiplier).
export const COP_HP = 32;
export const COP_DOWNED_TIME = 3;
// The last stretch of COP_DOWNED_TIME fades the knocked sprite out instead
// of it just vanishing the instant the officer revives elsewhere.
export const COP_DOWNED_FADE_TIME = 0.6;

// A downed officer always drops a small SMG ammo pickup -- a bobbing
// clip/box on the ground any on-foot character can walk over to collect.
export const PICKUP_RADIUS = 10;
export const PICKUP_SMG_AMMO_AMOUNT = 30;
// Combat stance: keeps this far from the player per equipped weapon
// (closes in if farther, backs off if closer) while strafing sideways.
export const COP_COMBAT_RANGE = { pistol: 220, smg: 260 };
export const COP_STRAFE_SPEED = 95;
export const SMG_BURST_COUNT = 3;
// Extra pause tacked onto the cooldown after a burst's last round, on top
// of the SMG's own per-shot fireRate cooldown (which paces the 3 rounds
// within the burst).
export const SMG_BURST_PAUSE = 0.7;

export const CRUISER_DISABLED_TIME = 5;

// Companion passenger drive-by -- how far the AI companion riding shotgun
// will engage a pursuing cop/cruiser from.
export const DRIVE_BY_RANGE = 280;

// ---------------------------------------------------------------------
// Phase 3C -- Pay 'n' Spray, Pawn & Gun Shop, coastal alligators
// ---------------------------------------------------------------------
export const RESPRAY_DURATION = 1.5;
export const RESPRAY_ZONE_W = 90;
export const RESPRAY_ZONE_H = 60;
// Entering the bay and stopping (speed under this) auto-triggers the
// respray, same as pressing [E] does explicitly.
export const RESPRAY_STOP_SPEED = 12;
export const RESPRAY_COLORS = [
  { color: '#ff2bd6', trim: '#1a0a16' },
  { color: '#00eaff', trim: '#07262b' },
  { color: '#ffcc00', trim: '#2b2206' },
  { color: '#2bff8f', trim: '#0b2b1c' },
  { color: '#b14bff', trim: '#1f0f33' },
  { color: '#ff6b35', trim: '#331708' },
  { color: '#5fd4ff', trim: '#0b2733' },
  { color: '#ff8fd1', trim: '#330f24' },
];

// Vehicle durability -- a light crash-damage model that gives the Pay 'n'
// Spray's "restores full vehicle durability" something real to restore.
// Rammed by a pursuing cruiser, or slamming into a building hard enough,
// chips away at it; nothing currently repairs it except a respray.
export const VEHICLE_DEFAULT_HP = 75;
export const CRASH_SPEED_THRESHOLD = 90;
export const CRASH_DAMAGE_SCALE = 0.1;
export const RAM_VEHICLE_DAMAGE = 10;

// Solid vehicle-vs-vehicle collisions -- every pair of active vehicles gets
// an OBB-vs-OBB SAT push-apart every physics step (see utils.js#obbMTV and
// Game#resolveVehiclePair). BOUNCE/DAMP shape the momentum-transfer "feel"
// (a quick kick apart along the contact normal, then both vehicles' own
// speed scrubbed down); DAMAGE_THRESHOLD/SCALE and FX_COOLDOWN gate the
// "high-speed collision" case (damage + sparks + a thud) separately from
// the always-on positional/speed response, so a slow fender-bender just
// nudges two cars apart in silence.
export const VEHICLE_COLLISION_BOUNCE = 0.5;
export const VEHICLE_COLLISION_DAMP = 0.003;
export const VEHICLE_COLLISION_DAMAGE_THRESHOLD = 70;
export const VEHICLE_COLLISION_DAMAGE_SCALE = 0.09;
export const VEHICLE_COLLISION_FX_COOLDOWN = 0.35;

// Extra push-apart beyond the exact MTV depth, so two OBBs that were only
// just touching (near-zero overlap) don't land back inside each other's
// hitbox next frame and immediately re-trigger a fresh collision response.
export const VEHICLE_COLLISION_SEPARATION_SLOP = 1.5;
// Bounce/damp/damage/FX only fire when the pair is actually closing (driving
// into each other) faster than this, in px/s -- two vehicles separating, or
// just grazing past each other parallel to the contact normal, still get
// pushed apart above but shouldn't bounce, lose speed, spark, or take damage
// every single frame they happen to still overlap by a hair.
export const VEHICLE_COLLISION_CLOSING_SPEED_MIN = 15;

// Progressive damage feedback, both purely cosmetic until VEHICLE_BURN_
// HP_FRACTION: a light gray wisp of hood smoke kicks in first, as an early
// "you're hurting it" read, well before the real warning stage.
export const VEHICLE_SMOKE_HP_FRACTION = 0.65;
// Burning warning: once a vehicle's hp drops to this fraction of its max
// (bullets, a hard crash, a ram, blast damage -- anything routed through
// Vehicle#takeDamage), the light smoke gives way to heavy dark smoke +
// flickering 8-bit flame, and its remaining HP bleeds out on its own over
// VEHICLE_BURN_DRAIN_TIME seconds -- a fast arcade burn-down into the
// explosion, not a long grace window to casually bail out.
export const VEHICLE_BURN_HP_FRACTION = 0.35;
export const VEHICLE_BURN_DRAIN_TIME = 1.2;
// How long a wreck's embers keep flickering before going fully cold (purely
// cosmetic -- the wreck itself only despawns once off-screen, see game.js).
export const VEHICLE_WRECK_EMBER_TIME = 6;

// 8-bit explosion -- multi-ring fireball, flying debris, a subtle camera
// shake, and a blast radius that damages cops/pedestrians/other vehicles
// (which can chain-react) and the player, scaled down linearly with
// distance from the blast center.
export const VEHICLE_EXPLOSION_RADIUS = 110;
export const VEHICLE_EXPLOSION_DAMAGE = 70;
export const VEHICLE_EXPLOSION_FX_TIME = 0.45;
export const VEHICLE_EXPLOSION_SHAKE_MAG = 7;
export const VEHICLE_EXPLOSION_SHAKE_TIME = 0.35;
export const VEHICLE_EXPLOSION_DEBRIS_COUNT = 10;
// Margin (world px) past the camera's own viewport before an exploded
// vehicle's charred wreck is considered safely "off-screen" and cleaned up
// (a story vehicle resets to its original spawn; a traffic car recycles
// like any other far-off car -- see game.js#cleanupWrecks).
export const VEHICLE_WRECK_DESPAWN_MARGIN = 120;

export const GUNSHOP_ZONE_W = 70;
export const GUNSHOP_ZONE_H = 60;
export const KEVLAR_MAX = 100;

export const TOAST_DURATION = 2.2;

// How long the top-center radio station HUD banner stays visible (fading
// out over its last RADIO_BANNER_FADE seconds) after [R] switches stations
// or a vehicle is boarded with the radio active -- see js/ui.js#drawRadioBanner.
export const RADIO_BANNER_DURATION = 3.0;
export const RADIO_BANNER_FADE = 0.6;

// Coastal alligators -- bask/patrol slowly within their stretch of
// sand/quay until any human (player, companion, or a pursuing cop) wanders
// inside GATOR_AGGRO_RADIUS, then lunge and bite on contact.
export const GATOR_COUNT_BEACH = 2;
export const GATOR_COUNT_DOCKS = 2;
export const GATOR_RADIUS = 14;
export const GATOR_HP = 50;
export const GATOR_BASK_SPEED = 24;
export const GATOR_LUNGE_SPEED = 150;
export const GATOR_AGGRO_RADIUS = 140;
export const GATOR_BITE_RANGE = 22;
export const GATOR_BITE_DAMAGE = 15;
export const GATOR_BITE_COOLDOWN = 1.2;
export const GATOR_RESPAWN_TIME = 6;
export const GATOR_IDLE_MIN = 1;
export const GATOR_IDLE_MAX = 3;

// ---------------------------------------------------------------------
// 4-Star VCPD Roadblocks -- a single-active blockade of parked cruisers,
// barricades, and covering officers thrown up ahead of a fleeing player
// once the Wanted Level hits 4 stars and they're driving fast. Despawns
// once the player drives far away or drops below 4 stars, then sits on
// cooldown before another can be thrown up.
// ---------------------------------------------------------------------
export const ROADBLOCK_MIN_WANTED_STARS = 4;
export const ROADBLOCK_TRIGGER_MIN_SPEED = 70;
// ~1.5-2 city blocks ahead of the player, along their current heading.
export const ROADBLOCK_LOOKAHEAD_MIN = BLOCK_SIZE * 1.5;
export const ROADBLOCK_LOOKAHEAD_MAX = BLOCK_SIZE * 2.1;
export const ROADBLOCK_COOLDOWN = 18;
export const ROADBLOCK_DESPAWN_DIST = 1000;
export const ROADBLOCK_CRUISER_COUNT = 2;
export const ROADBLOCK_BARRICADE_COUNT_MIN = 2;
export const ROADBLOCK_BARRICADE_COUNT_MAX = 3;
export const ROADBLOCK_OFFICER_COUNT_MIN = 2;
export const ROADBLOCK_OFFICER_COUNT_MAX = 3;
// How far behind its cruiser (along the road, away from the player's
// approach) a covering officer's anchor point sits.
export const ROADBLOCK_OFFICER_COVER_OFFSET = 34;
export const ROADBLOCK_OFFICER_ENGAGE_RADIUS = 440;
export const ROADBLOCK_CRUISER_LATERAL_OFFSET = 15;
export const ROADBLOCK_CRUISER_STAGGER_ANGLE = 0.38;
export const ROADBLOCK_BARRICADE_LATERAL_OFFSET = 36;

// Ramming physics -- roadblock cruisers (and barricades) are dynamic
// bodies, unlike parked story-mode vehicles which never move: a hard hit
// shoves + spins them aside instead of dead-stopping the player's car like
// a building wall would.
export const ROADBLOCK_CRUISER_MASS = 1.4;
export const ROADBLOCK_RAM_IMPULSE_SCALE = 0.62;
export const ROADBLOCK_RAM_SPIN_SCALE = 0.0022;
export const ROADBLOCK_RAM_PLAYER_SPEED_LOSS = 0.45;
export const ROADBLOCK_RAM_PLAYER_DAMAGE_SCALE = 0.05;
export const ROADBLOCK_RAM_CRUISER_DAMAGE_SCALE = 0.18;
export const ROADBLOCK_BODY_FRICTION = 2.2;
export const ROADBLOCK_SPARK_COUNT = 6;

// ---------------------------------------------------------------------
// Retro 8-bit blood VFX -- a brief dark-red/crimson particle burst on
// every hit (bullet or a hard vehicle knockdown) plus a persistent
// ground-layer splatter decal on a knockdown/defeat, for VCPD officers
// and pedestrians alike. See game.js#spawnBloodBurst/#spawnBloodSplatter.
// ---------------------------------------------------------------------
export const BLOOD_COLORS = ['#8b0000', '#a30f1f', '#6b0000', '#c81c2e'];
export const BLOOD_BURST_MIN = 6;
export const BLOOD_BURST_MAX = 10;
export const BLOOD_PARTICLE_LIFE_MIN = 0.35;
export const BLOOD_PARTICLE_LIFE_MAX = 0.55;
// 1/s decay rate on particle velocity -- high enough that the burst
// scatters briefly, then settles rather than flying far (unlike the
// floatier vehicle-explosion debris).
export const BLOOD_PARTICLE_DRAG = 7;
// Ground splatters: capped pool (oldest recycled first) so a long fight
// never grows unbounded; each lives at full strength for most of
// BLOOD_SPLATTER_LIFETIME seconds, then fades out over the last
// BLOOD_SPLATTER_FADE_TIME of it.
export const BLOOD_SPLATTER_MAX = 45;
export const BLOOD_SPLATTER_LIFETIME = 18;
export const BLOOD_SPLATTER_FADE_TIME = 2;
// Debounce between separate vehicle-knockdown hits on the same officer --
// mirrors PED_PANIC_DURATION's role for pedestrians (gated by their own
// panicTimer instead), just time-based since cops don't idle in one state
// long enough to rely on that.
export const COP_VEHICLE_HIT_COOLDOWN = 1.5;
// How long a defeated (hp <= 0) pedestrian lingers before aging out of the
// world, same ttl mechanism createBailoutPedestrian already uses.
export const PED_DEFEATED_FADE_TIME = 2.5;

export const PED_OUTFITS = {
  city: [
    { skin: '#e3a373', hair: '#2b2118', shirt: '#5b8bd6', pants: '#2b2b36' },
    { skin: '#c98a5b', hair: '#161013', shirt: '#e0574f', pants: '#333340' },
    { skin: '#f0c9a0', hair: '#8a5a2b', shirt: '#2bb37a', pants: '#3a2f4a' },
    { skin: '#8a5a3c', hair: '#161013', shirt: '#f2c94c', pants: '#20202b' },
    { skin: '#e8b48c', hair: '#5a3a22', shirt: '#b14bff', pants: '#1a1a22' },
    { skin: '#d9a066', hair: '#2b2118', shirt: '#ff8fd1', pants: '#2a2a38' },
  ],
  beach: [
    { skin: '#e3a373', hair: '#2b2118', shirt: '#ff4fb0', pants: '#ffcc00' },
    { skin: '#f0c9a0', hair: '#ffd84d', shirt: '#00eaff', pants: '#ff5fae' },
    { skin: '#c98a5b', hair: '#161013', shirt: '#2bff8f', pants: '#2b6bff' },
    { skin: '#e8b48c', hair: '#8a5a2b', shirt: '#ffcc00', pants: '#ff2bd6' },
  ],
  dock: [
    { skin: '#8a5a3c', hair: '#161013', shirt: '#ffae00', pants: '#2b2b33' },
    { skin: '#c98a5b', hair: '#2b2118', shirt: '#f2c94c', pants: '#1f1a22' },
    { skin: '#e3a373', hair: '#161013', shirt: '#ffae00', pants: '#333340' },
  ],
};
