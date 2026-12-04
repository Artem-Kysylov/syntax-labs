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
export const VEHICLE_TYPES = [
  { id: 'sedan', name: 'Sedan', locked: false, color: '#6b7b8c', trim: '#2b313a', length: 30, width: 16, maxSpeed: 215, accel: 150, turnRate: 2.6, grip: 0.90 },
  { id: 'pickupTruck', name: 'Pickup Truck', locked: false, color: '#8a6a4e', trim: '#3d2e22', length: 34, width: 18, maxSpeed: 195, accel: 130, turnRate: 2.3, grip: 0.92 },
  { id: 'van', name: 'Van', locked: false, color: '#d8d2c2', trim: '#8f8a7a', length: 34, width: 18, maxSpeed: 180, accel: 110, turnRate: 2.1, grip: 0.94 },
  { id: 'muscleCar', name: 'Muscle Car', locked: false, color: '#cc2b2b', trim: '#140707', length: 30, width: 16, maxSpeed: 250, accel: 175, turnRate: 2.8, grip: 0.85 },
  { id: 'sportsCar', name: 'Sports Car', locked: true, color: '#ffcc00', trim: '#1a1a1a', length: 28, width: 15, maxSpeed: 300, accel: 205, turnRate: 3.1, grip: 0.80 },
  { id: 'policeCruiser', name: 'Police Cruiser', locked: true, color: '#1b3b8f', trim: '#ffffff', length: 31, width: 16, maxSpeed: 260, accel: 182, turnRate: 2.9, grip: 0.88 },
  { id: 'convertible', name: 'Convertible', locked: true, color: '#ff5fae', trim: '#2a1020', length: 29, width: 15, maxSpeed: 270, accel: 192, turnRate: 3.0, grip: 0.82 },
  { id: 'supercar', name: 'Supercar', locked: true, color: '#00e5ff', trim: '#062a30', length: 27, width: 14, maxSpeed: 330, accel: 225, turnRate: 3.3, grip: 0.78 },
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
  { id: 'speedboat', name: 'Speedboat', locked: false, color: '#ff2b6b', trim: '#ffffff', length: 34, width: 14, maxSpeed: 260, accel: 140, turnRate: 1.3, grip: 0.55 },
  { id: 'cabinCruiser', name: 'Cabin Cruiser', locked: false, color: '#f4ede0', trim: '#2b4a6b', length: 40, width: 18, maxSpeed: 190, accel: 95, turnRate: 1.0, grip: 0.5 },
  { id: 'harborUtility', name: 'Harbor Utility Boat', locked: false, color: '#3a5f3a', trim: '#ffcc00', length: 32, width: 17, maxSpeed: 150, accel: 85, turnRate: 1.1, grip: 0.6 },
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
// STUCK_TIME creeps forward at CREEP_FACTOR of its cruise speed regardless
// of yields/braking, so queued or mutually-yielding traffic never freezes.
export const TRAFFIC_STUCK_SPEED = 6;
export const TRAFFIC_STUCK_TIME = 2.5;
export const TRAFFIC_STUCK_CREEP_FACTOR = 0.2;
export const HONK_RADIUS = 260;

// ---------------------------------------------------------------------
// Pedestrians -- wandering civilians, zone-appropriate outfits, panic/flee
// AI when startled by traffic, bumps, or the horn.
// ---------------------------------------------------------------------
export const PED_COUNT = 30;
export const PED_RADIUS = 8;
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
