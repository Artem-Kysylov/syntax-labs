// Grand Bit Auto VI :: Phase 1
// Shared tuning constants, scene keys, world/grid sizing, and data tables.

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 600;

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
export const OCEAN_WIDTH = 170;
export const BEACH_ZONE_WIDTH = OCEAN_DRIVE_WIDTH + BOARDWALK_WIDTH + BEACH_SAND_WIDTH + OCEAN_WIDTH;

export const WORLD_WIDTH = CITY_WIDTH + BEACH_ZONE_WIDTH;
export const WORLD_HEIGHT = CITY_HEIGHT;

// X coordinate of the shoreline -- the hard collision boundary where the
// golden sand ends and the ocean begins. Nothing (on foot or on wheels) may
// cross past this line.
export const WATER_EDGE_X = CITY_WIDTH + OCEAN_DRIVE_WIDTH / 2 + BOARDWALK_WIDTH + BEACH_SAND_WIDTH;

// Vehicles may drive Ocean Drive and across the sand, but stop at the water's edge.
export const VEHICLE_MAX_X = WATER_EDGE_X;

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
// Characters
// ---------------------------------------------------------------------
export const CHARACTERS = {
  jason: {
    id: 'jason',
    name: 'JASON',
    skin: '#e3a373',
    hair: '#2b2118',
    shirt: '#2f7dd6',
    pants: '#2b3a52',
  },
  lucia: {
    id: 'lucia',
    name: 'LUCIA',
    skin: '#e8b48c',
    hair: '#ffd84d',
    shirt: '#ff4fb0',
    pants: '#3a2142',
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

export const KEY_CLONER_TIME_LIMIT = 9;
export const KEY_CLONER_ZONE_WIDTH = 0.18;
export const KEY_CLONER_SOLVE_BONUS = 0.6;
export const KEY_CLONER_MISS_PENALTY = 0.35;
