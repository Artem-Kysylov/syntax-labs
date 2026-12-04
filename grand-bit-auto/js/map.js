// Grand Bit Auto VI :: 7x6 city block generation + Ocean Drive coastline +
// rendering + minimap

import {
  GRID_COLS, GRID_ROWS, BLOCK_SIZE, ROAD_WIDTH, SIDEWALK_WIDTH, BUILDING_SIZE,
  CITY_WIDTH, CITY_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, NORTH_BORDER_HEIGHT,
  OCEAN_DRIVE_WIDTH, WATER_EDGE_X,
  OCEAN_DRIVE_X, BOARDWALK_X, SAND_X,
  DOCKS_Y_START, DOCK_BUILDINGS, PIERS,
  PALETTE, LANDMARKS, CANVAS_WIDTH,
  RESPRAY_ZONE_W, RESPRAY_ZONE_H, GUNSHOP_ZONE_W, GUNSHOP_ZONE_H,
} from './constants.js';
import { drawGlow, clamp } from './utils.js';

// A landmark building's own service-zone trigger rect: centered on its
// south edge, overlapping a little sidewalk then sitting out in the road
// strip every block has there -- the "bay"/"entrance" a vehicle or
// pedestrian actually walks/drives into.
function zoneInFrontOf(building, w, h) {
  return {
    x: building.x + building.w / 2 - w / 2,
    y: building.y + building.h + 4,
    w,
    h,
  };
}

function hash2(a, b) {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function drawPixelText(ctx, text, x, y, size, color, align = 'center') {
  ctx.save();
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawIcon(ctx, icon, x, y, s, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.12);
  switch (icon) {
    case 'spray':
      ctx.fillRect(x - s * 0.15, y - s * 0.4, s * 0.3, s * 0.8);
      ctx.fillRect(x - s * 0.35, y - s * 0.1, s * 0.2, s * 0.3);
      break;
    case 'burger':
      ctx.beginPath();
      ctx.arc(x, y - s * 0.15, s * 0.4, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - s * 0.4, y, s * 0.8, s * 0.18);
      ctx.fillRect(x - s * 0.4, y + s * 0.28, s * 0.8, s * 0.18);
      break;
    case 'bed':
      ctx.fillRect(x - s * 0.45, y - s * 0.1, s * 0.9, s * 0.4);
      ctx.fillRect(x - s * 0.45, y - s * 0.3, s * 0.3, s * 0.3);
      break;
    case 'cross':
      ctx.fillRect(x - s * 0.12, y - s * 0.4, s * 0.24, s * 0.8);
      ctx.fillRect(x - s * 0.4, y - s * 0.12, s * 0.8, s * 0.24);
      break;
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        const a2 = a + Math.PI / 5;
        const ox = x + Math.cos(a) * s * 0.45;
        const oy = y + Math.sin(a) * s * 0.45;
        const ix = x + Math.cos(a2) * s * 0.2;
        const iy = y + Math.sin(a2) * s * 0.2;
        if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'gun':
      ctx.fillRect(x - s * 0.45, y - s * 0.1, s * 0.7, s * 0.2);
      ctx.fillRect(x - s * 0.05, y - s * 0.05, s * 0.2, s * 0.35);
      break;
    case 'fuel':
      ctx.fillRect(x - s * 0.3, y - s * 0.4, s * 0.5, s * 0.8);
      ctx.beginPath();
      ctx.moveTo(x + s * 0.2, y - s * 0.25);
      ctx.lineTo(x + s * 0.45, y - s * 0.05);
      ctx.lineTo(x + s * 0.3, y - s * 0.05);
      ctx.lineTo(x + s * 0.45, y + s * 0.25);
      ctx.stroke();
      break;
    case 'note':
      ctx.beginPath();
      ctx.arc(x - s * 0.2, y + s * 0.3, s * 0.15, 0, Math.PI * 2);
      ctx.arc(x + s * 0.2, y + s * 0.2, s * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - s * 0.22, y - s * 0.4, s * 0.06, s * 0.7);
      ctx.fillRect(x + s * 0.18, y - s * 0.5, s * 0.06, s * 0.7);
      ctx.fillRect(x - s * 0.22, y - s * 0.4, s * 0.46, s * 0.08);
      break;
    case 'crate':
      ctx.strokeRect(x - s * 0.4, y - s * 0.4, s * 0.8, s * 0.8);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.4, y - s * 0.4);
      ctx.lineTo(x + s * 0.4, y + s * 0.4);
      ctx.moveTo(x + s * 0.4, y - s * 0.4);
      ctx.lineTo(x - s * 0.4, y + s * 0.4);
      ctx.stroke();
      break;
    case 'anchor':
      ctx.beginPath();
      ctx.arc(x, y - s * 0.32, s * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - s * 0.06, y - s * 0.18, s * 0.12, s * 0.58);
      ctx.beginPath();
      ctx.arc(x, y + s * 0.28, s * 0.26, 0, Math.PI, true);
      ctx.moveTo(x - s * 0.32, y - s * 0.02);
      ctx.lineTo(x + s * 0.32, y - s * 0.02);
      ctx.stroke();
      break;
    default:
      break;
  }
  ctx.restore();
}

const OCEAN_X = WATER_EDGE_X;

export class CityMap {
  constructor() {
    this.buildings = [];
    this.lights = [];
    this.palms = [];

    for (let col = 0; col < GRID_COLS; col++) {
      for (let row = 0; row < GRID_ROWS; row++) {
        const x = col * BLOCK_SIZE + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
        const y = row * BLOCK_SIZE + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
        const landmark = LANDMARKS.find((l) => l.col === col && l.row === row) || null;
        const colorIdx = (col * 3 + row * 7) % PALETTE.buildingBase.length;
        const building = {
          col, row, x, y, w: BUILDING_SIZE, h: BUILDING_SIZE,
          color: PALETTE.buildingBase[colorIdx],
          landmark,
          seed: hash2(col, row),
        };
        this.buildings.push(building);

        const cornerIdx = (col + row) % 4;
        const corners = [
          [x - SIDEWALK_WIDTH / 2, y - SIDEWALK_WIDTH / 2],
          [x + BUILDING_SIZE + SIDEWALK_WIDTH / 2, y - SIDEWALK_WIDTH / 2],
          [x - SIDEWALK_WIDTH / 2, y + BUILDING_SIZE + SIDEWALK_WIDTH / 2],
          [x + BUILDING_SIZE + SIDEWALK_WIDTH / 2, y + BUILDING_SIZE + SIDEWALK_WIDTH / 2],
        ];
        const [px, py] = corners[cornerIdx];
        this.palms.push({ x: px, y: py, seed: hash2(col * 13 + 3, row * 19 + 7) });

        const lampCorner = corners[(cornerIdx + 2) % 4];
        this.lights.push({ x: lampCorner[0], y: lampCorner[1] });
      }
    }

    this.colLines = [];
    for (let i = 0; i <= GRID_COLS; i++) this.colLines.push(i * BLOCK_SIZE);
    this.rowLines = [];
    for (let i = 0; i <= GRID_ROWS; i++) this.rowLines.push(i * BLOCK_SIZE);

    // North perimeter border -- a tree-lined sidewalk + low edge trim strip
    // above row 0's road (world y < 0), see #drawNorthBorder. One palm per
    // column line, same corner-spacing idea as the in-grid ones above.
    this.northPalms = this.colLines.map((x, i) => ({
      x: clamp(x + (i % 2 === 0 ? 1 : -1) * 10, 10, CITY_WIDTH - 10),
      y: -(NORTH_BORDER_HEIGHT * 0.55),
      seed: hash2(i * 13 + 3, 97),
    }));

    this.beachProps = this.buildBeachProps();

    // Viceport Docks: buildings get a `.landmark` wrapper so the existing
    // neon-sign renderer (which draws LANDMARKS on city buildings) works on
    // them unmodified. Piers are walkable-for-people/solid-for-boats rects.
    this.dockBuildings = DOCK_BUILDINGS.map((d) => ({
      x: d.x, y: d.y, w: d.w, h: d.h,
      color: PALETTE.buildingBase[0],
      seed: hash2(d.x * 0.01, d.y * 0.01),
      id: d.id,
      landmark: { name: d.name, icon: d.icon, color: d.color },
    }));
    this.piers = PIERS;
    this.buoys = this.buildBuoys();

    const payNSpray = this.buildings.find((b) => b.landmark && b.landmark.id === 'payNSpray');
    const pawnShop = this.buildings.find((b) => b.landmark && b.landmark.id === 'pawnShop');
    this.payNSprayZone = payNSpray ? zoneInFrontOf(payNSpray, RESPRAY_ZONE_W, RESPRAY_ZONE_H) : null;
    this.pawnShopZone = pawnShop ? zoneInFrontOf(pawnShop, GUNSHOP_ZONE_W, GUNSHOP_ZONE_H) : null;

    this.gatorZones = this.buildGatorZones();
  }

  // Two wander strips alligators are confined to: a stretch of the southern
  // Ocean Beach sand (just north of where the Docks start), and the
  // Viceport Docks quay around its piers -- never the boardwalk, streets,
  // or open water.
  buildGatorZones() {
    const beach = {
      type: 'beach',
      minX: SAND_X + 14, maxX: WATER_EDGE_X - 14,
      minY: DOCKS_Y_START - 240, maxY: DOCKS_Y_START - 20,
    };
    const docks = {
      type: 'docks',
      minX: BOARDWALK_X + 14, maxX: WATER_EDGE_X - 14,
      minY: DOCKS_Y_START + 20, maxY: CITY_HEIGHT - 20,
    };
    return { beach, docks };
  }

  getPayNSprayZone() {
    return this.payNSprayZone;
  }

  getPawnShopZone() {
    return this.pawnShopZone;
  }

  getGatorZones() {
    return this.gatorZones;
  }

  // 4-Star VCPD Roadblocks -- given the player's land vehicle, looks
  // `lookAheadMin`-`lookAheadMax` px ahead along its current heading and
  // snaps the cross axis onto this vehicle's own road corridor (the
  // nearest row/col line of the grid drawn by #draw), so the roadblock
  // always lands square across a straight street instead of at an angle
  // or inside a building. Returns null if the vehicle is essentially
  // stationary (no heading to look ahead along).
  findRoadblockSpawn(vehicle, lookAheadMin, lookAheadMax) {
    const vlen = Math.hypot(vehicle.vx, vehicle.vy);
    if (vlen < 1) return null;
    const dirX = vehicle.vx / vlen;
    const dirY = vehicle.vy / vlen;
    const lookAhead = lookAheadMin + Math.random() * (lookAheadMax - lookAheadMin);
    const horizontal = Math.abs(dirX) >= Math.abs(dirY);

    const nearestLine = (v, lines) => lines.reduce(
      (best, l) => (Math.abs(l - v) < Math.abs(best - v) ? l : best),
      lines[0]
    );

    let x, y;
    if (horizontal) {
      y = nearestLine(vehicle.y, this.rowLines);
      x = clamp(vehicle.x + dirX * lookAhead, ROAD_WIDTH * 2, CITY_WIDTH - ROAD_WIDTH * 2);
    } else {
      x = nearestLine(vehicle.x, this.colLines);
      y = clamp(vehicle.y + dirY * lookAhead, ROAD_WIDTH * 2, CITY_HEIGHT - ROAD_WIDTH * 2);
    }

    return { x, y, dirX, dirY };
  }

  buildBuoys() {
    const buoys = [];
    const count = 8;
    const minX = WATER_EDGE_X + 450;
    const maxX = WORLD_WIDTH - 250;
    for (let i = 0; i < count; i++) {
      const seed = hash2(i * 11 + 3, i * 5 + 9);
      const seed2 = hash2(i * 7 + 17, i * 13 + 2);
      buoys.push({
        x: minX + seed * (maxX - minX),
        y: 80 + seed2 * (WORLD_HEIGHT - 160),
        phase: seed * Math.PI * 2,
      });
    }
    return buoys;
  }

  buildBeachProps() {
    const props = [];
    const spacing = 150;
    const count = Math.floor(DOCKS_Y_START / spacing);
    const lifeguardSlot = Math.floor(count / 2);
    for (let i = 0; i < count; i++) {
      const y = spacing * i + spacing / 2;
      const seed = hash2(i * 7 + 1, i * 3 + 5);
      if (i === lifeguardSlot) {
        props.push({ type: 'lifeguard', y, seed });
        continue;
      }
      const variant = i % 3;
      if (variant === 0) {
        props.push({ type: 'umbrella', y, seed });
      } else if (variant === 1) {
        props.push({ type: 'palm', y, seed });
      } else {
        props.push({ type: 'towel', y, seed });
      }
    }
    return props;
  }

  getBuildingRects() {
    return this.buildings.concat(this.dockBuildings);
  }

  getPierRects() {
    return this.piers;
  }

  getLandmarkAt(col, row) {
    return LANDMARKS.find((l) => l.col === col && l.row === row) || null;
  }

  draw(ctx, time) {
    // City floor
    ctx.fillStyle = PALETTE.sidewalk;
    ctx.fillRect(0, 0, CITY_WIDTH, CITY_HEIGHT);

    this.drawNorthBorder(ctx);

    // Coastline bands, west to east -- the southern stretch (Viceport Docks)
    // swaps the boardwalk/sand finish for concrete quay.
    ctx.fillStyle = PALETTE.boardwalk;
    ctx.fillRect(BOARDWALK_X, 0, SAND_X - BOARDWALK_X, DOCKS_Y_START);
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(SAND_X, 0, OCEAN_X - SAND_X, DOCKS_Y_START);
    ctx.fillStyle = PALETTE.quay;
    ctx.fillRect(BOARDWALK_X, DOCKS_Y_START, OCEAN_X - BOARDWALK_X, CITY_HEIGHT - DOCKS_Y_START);
    this.drawOcean(ctx, time);
    for (const pier of this.piers) this.drawPier(ctx, pier);

    ctx.fillStyle = PALETTE.asphalt;
    for (const line of this.rowLines) {
      ctx.fillRect(0, line - ROAD_WIDTH / 2, CITY_WIDTH, ROAD_WIDTH);
    }
    for (let i = 0; i < this.colLines.length; i++) {
      const line = this.colLines[i];
      const isCoast = i === this.colLines.length - 1;
      const w = isCoast ? OCEAN_DRIVE_WIDTH : ROAD_WIDTH;
      ctx.fillStyle = isCoast ? PALETTE.oceanDriveAsphalt : PALETTE.asphalt;
      ctx.fillRect(line - w / 2, 0, w, CITY_HEIGHT);
    }

    ctx.lineWidth = 2;
    ctx.setLineDash([14, 14]);
    ctx.strokeStyle = PALETTE.asphaltLine;
    for (const line of this.rowLines) {
      ctx.beginPath();
      ctx.moveTo(0, line);
      ctx.lineTo(CITY_WIDTH, line);
      ctx.stroke();
    }
    for (let i = 0; i < this.colLines.length - 1; i++) {
      ctx.beginPath();
      ctx.moveTo(this.colLines[i], 0);
      ctx.lineTo(this.colLines[i], CITY_HEIGHT);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Ocean Drive median + curb striping
    ctx.strokeStyle = PALETTE.oceanDriveLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(OCEAN_DRIVE_X, 0);
    ctx.lineTo(OCEAN_DRIVE_X, CITY_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 1; i < this.colLines.length - 1; i++) {
      for (let j = 1; j < this.rowLines.length - 1; j++) {
        this.drawCrosswalk(ctx, this.colLines[i], this.rowLines[j]);
      }
    }

    for (const p of this.palms) this.drawPalm(ctx, p.x, p.y, p.seed);

    for (const b of this.buildings) this.drawBuilding(ctx, b, time);
    for (const b of this.dockBuildings) this.drawDockBuilding(ctx, b, time);

    for (const light of this.lights) {
      this.drawLamp(ctx, light.x, light.y);
    }

    for (const b of this.buildings) {
      if (b.landmark) this.drawNeonSign(ctx, b, time);
    }
    for (const b of this.dockBuildings) this.drawNeonSign(ctx, b, time);

    this.drawBeachTexture(ctx);
    this.drawQuayTexture(ctx);
    for (const prop of this.beachProps) this.drawBeachProp(ctx, prop, time);

    this.drawServiceZones(ctx, time);
  }

  // Glowing interactive markers for the Pay 'n' Spray bay and the Pawn &
  // Gun Shop entrance -- a pulsing dashed outline plus an additive glow in
  // the landmark's own neon color, with its icon centered in the zone.
  drawServiceZones(ctx, time) {
    if (this.payNSprayZone) this.drawServiceZone(ctx, this.payNSprayZone, '#00eaff', 'spray', time);
    if (this.pawnShopZone) this.drawServiceZone(ctx, this.pawnShopZone, '#b14bff', 'gun', time, 0.6);
  }

  drawServiceZone(ctx, zone, color, icon, time, phaseOffset = 0) {
    const cx = zone.x + zone.w / 2;
    const cy = zone.y + zone.h / 2;
    const pulse = 0.55 + Math.sin(time * 3 + phaseOffset) * 0.45;

    drawGlow(ctx, cx, cy, Math.max(zone.w, zone.h) * 0.8, `rgba(${hexGlow(color)}, ${0.3 * pulse})`);

    ctx.save();
    ctx.globalAlpha = 0.5 + pulse * 0.3;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -time * 20;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
    ctx.setLineDash([]);
    ctx.restore();

    drawIcon(ctx, icon, cx, cy, 20, color);
  }

  drawCrosswalk(ctx, cx, cy) {
    ctx.fillStyle = PALETTE.crosswalk;
    const half = ROAD_WIDTH / 2;
    const stripeW = 6;
    const gap = 6;
    const span = half - 6;
    for (let o = -span; o < span; o += stripeW + gap) {
      ctx.fillRect(cx - half - 18, cy + o, 14, stripeW);
      ctx.fillRect(cx + half + 4, cy + o, 14, stripeW);
      ctx.fillRect(cx + o, cy - half - 18, stripeW, 14);
      ctx.fillRect(cx + o, cy + half + 4, stripeW, 14);
    }
  }

  // Caps the map's northern edge (world y < 0, just above row 0's road)
  // with real painted ground instead of a bare void: a low city/beach edge
  // trim strip, a sidewalk flush against the road, and a line of palms --
  // see the camera's own CAMERA_NORTH_MARGIN clamp (camera.js), which is
  // what actually lets this strip scroll into view at all.
  drawNorthBorder(ctx) {
    const roadEdge = -ROAD_WIDTH / 2;
    const sidewalkDepth = SIDEWALK_WIDTH * 2;
    const sidewalkTop = roadEdge - sidewalkDepth;
    const trimTop = -NORTH_BORDER_HEIGHT;

    ctx.fillStyle = PALETTE.cityEdgeTrim;
    ctx.fillRect(0, trimTop, CITY_WIDTH, sidewalkTop - trimTop);
    ctx.fillStyle = PALETTE.cityEdgeTrimDark;
    ctx.fillRect(0, trimTop, CITY_WIDTH, 3);

    ctx.fillStyle = PALETTE.sidewalk;
    ctx.fillRect(0, sidewalkTop, CITY_WIDTH, sidewalkDepth);
    ctx.fillStyle = PALETTE.sidewalkLine;
    ctx.fillRect(0, sidewalkTop, CITY_WIDTH, 2);

    for (const p of this.northPalms) this.drawPalm(ctx, p.x, p.y, p.seed);
  }

  drawPalm(ctx, x, y, seed = 0) {
    const sway = Math.sin(seed * 10) * 0.08;
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(1, 3, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk -- slightly curved, top-down "stump with lean" look
    ctx.fillStyle = PALETTE.palmTrunkShade;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.palmTrunk;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.4, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Star-shaped multi-tone fronds radiating from the crown
    const fronds = 7;
    const leafColors = [PALETTE.palmLeaf, PALETTE.palmLeafMid, PALETTE.palmLeafLight];
    for (let i = 0; i < fronds; i++) {
      const a = (Math.PI * 2 * i) / fronds + sway;
      const len = 15 + (i % 2) * 2;
      const wide = 5.5;
      const tipX = Math.cos(a) * len;
      const tipY = Math.sin(a) * len;
      const perpX = -Math.sin(a) * wide;
      const perpY = Math.cos(a) * wide;
      const midX = Math.cos(a) * (len * 0.5);
      const midY = Math.sin(a) * (len * 0.5);

      ctx.fillStyle = leafColors[i % leafColors.length];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(midX + perpX, midY + perpY, tipX, tipY);
      ctx.quadraticCurveTo(midX - perpX, midY - perpY, 0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(10,30,20,0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }

    ctx.fillStyle = PALETTE.palmLeafMid;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawLamp(ctx, x, y) {
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(x - 2, y - 26, 4, 26);
    ctx.fillStyle = '#fff2c0';
    ctx.fillRect(x - 3, y - 29, 6, 4);
    drawGlow(ctx, x, y - 27, 50, 'rgba(255, 224, 150, 0.35)');
  }

  drawBuilding(ctx, b, time) {
    ctx.fillStyle = PALETTE.sidewalkLine;
    ctx.fillRect(b.x - SIDEWALK_WIDTH * 0.5, b.y - SIDEWALK_WIDTH * 0.5, b.w + SIDEWALK_WIDTH, b.h + SIDEWALK_WIDTH);

    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(b.x, b.y + b.h - 10, b.w, 10);

    const cols = 5;
    const rows = 6;
    const padX = 18;
    const padY = 18;
    const cellW = (b.w - padX * 2) / cols;
    const cellH = (b.h - padY * 2) / rows;
    let litCount = 0;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const seed = hash2(b.col * 31 + i, b.row * 17 + j);
        const lit = seed > 0.62;
        if (lit) litCount++;
        ctx.fillStyle = lit ? PALETTE.windowLit : PALETTE.windowDark;
        ctx.fillRect(
          b.x + padX + i * cellW + 2,
          b.y + padY + j * cellH + 2,
          cellW - 4,
          cellH - 4
        );
      }
    }
    if (litCount > 4) {
      drawGlow(ctx, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.55, 'rgba(255, 200, 120, 0.06)');
    }
  }

  drawNeonSign(ctx, b, time) {
    const lm = b.landmark;
    const cx = b.x + b.w / 2;
    const signY = b.y - 6;
    const pulse = 0.75 + Math.sin(time * 2 + b.seed * 10) * 0.25;

    drawGlow(ctx, cx, signY - 6, 90, `rgba(${hexGlow(lm.color)}, ${0.35 * pulse})`);

    const w = Math.min(b.w + 20, 180);
    const h = 26;
    ctx.save();
    ctx.fillStyle = 'rgba(10,8,20,0.75)';
    ctx.fillRect(cx - w / 2, signY - h - 4, w, h + 4);
    ctx.strokeStyle = lm.color;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - w / 2, signY - h - 4, w, h + 4);
    ctx.globalAlpha = 1;
    ctx.restore();

    drawIcon(ctx, lm.icon, cx - w / 2 + 16, signY - h / 2 - 2, 16, lm.color);
    drawPixelText(ctx, lm.name.toUpperCase(), cx + 10, signY - h / 2 - 2, 7, lm.color);
  }

  drawDockBuilding(ctx, b, time) {
    ctx.fillStyle = PALETTE.quayDark;
    ctx.fillRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);

    ctx.fillStyle = b.color;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#2a2a33';
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = b.landmark.color;
    ctx.fillRect(b.x, b.y, b.w, 8);

    const cols = Math.max(2, Math.round(b.w / 28));
    const rows = Math.max(1, Math.round(b.h / 34));
    const padX = 10;
    const padY = 16;
    const cellW = (b.w - padX * 2) / cols;
    const cellH = (b.h - padY * 2) / Math.max(rows, 1);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const seed = hash2(b.x * 0.3 + i * 31, b.y * 0.3 + j * 17);
        ctx.fillStyle = seed > 0.5 ? PALETTE.windowLit : PALETTE.windowDark;
        ctx.fillRect(
          b.x + padX + i * cellW + 2,
          b.y + padY + j * cellH + 2,
          cellW - 4,
          cellH - 4
        );
      }
    }

    this.drawDockProps(ctx, b);
  }

  drawDockProps(ctx, b) {
    switch (b.id) {
      case 'viceportCargo': {
        // A scatter of colorful shipping containers and crates out front.
        const colors = PALETTE.containerColors;
        let seedBase = 0;
        for (let i = 0; i < 4; i++) {
          const seed = hash2(b.x + i * 23, b.y + i * 41);
          seedBase += seed;
          const cw = 26;
          const ch = 16;
          const cx = b.x + 8 + i * (cw + 4);
          const cy = b.y + b.h + 6 + (i % 2) * (ch + 4);
          ctx.fillStyle = colors[Math.floor(seed * colors.length) % colors.length];
          ctx.fillRect(cx, cy, cw, ch);
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx, cy, cw, ch);
          ctx.beginPath();
          ctx.moveTo(cx + cw / 2, cy);
          ctx.lineTo(cx + cw / 2, cy + ch);
          ctx.stroke();
        }
        break;
      }
      case 'marinaPier': {
        // A small coil of rope and a life-ring by the harbor office door.
        ctx.strokeStyle = PALETTE.buoyWhite;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x + b.w + 14, b.y + b.h - 10, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.buoyRed;
        ctx.beginPath();
        ctx.arc(b.x + b.w + 14, b.y + b.h - 10, 8, 0.3, 1.3);
        ctx.stroke();
        break;
      }
      case 'baitFuel': {
        // A couple of fuel barrels beside the shack.
        ctx.fillStyle = '#b14bff';
        ctx.fillRect(b.x - 16, b.y + b.h - 18, 10, 18);
        ctx.fillStyle = '#ffcc00';
        ctx.fillRect(b.x - 16, b.y + b.h - 18, 10, 4);
        ctx.fillStyle = '#2bff8f';
        ctx.fillRect(b.x - 4, b.y + b.h - 14, 10, 14);
        ctx.fillStyle = '#ffcc00';
        ctx.fillRect(b.x - 4, b.y + b.h - 14, 10, 3);
        break;
      }
      default:
        break;
    }
  }

  drawOcean(ctx, time) {
    const x = OCEAN_X;
    const w = WORLD_WIDTH - OCEAN_X;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, PALETTE.oceanShallow);
    grad.addColorStop(0.35, PALETTE.oceanMid);
    grad.addColorStop(1, PALETTE.ocean);
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, WORLD_HEIGHT);

    // The bay wraps a little around the south-eastern corner: open water
    // bulges west, beneath the coastline strip, past the last row of blocks.
    ctx.fillRect(CITY_WIDTH, CITY_HEIGHT, x - CITY_WIDTH, WORLD_HEIGHT - CITY_HEIGHT);

    // Animated turquoise wave crests, rolling north-south along the shore
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = PALETTE.oceanFoam;
    ctx.lineWidth = 2;
    const waveRows = Math.ceil(WORLD_HEIGHT / 46) + 1;
    for (let i = 0; i < waveRows; i++) {
      const baseY = i * 46 + ((time * 26) % 46);
      ctx.beginPath();
      for (let sx = x; sx <= x + w; sx += 8) {
        const t = (sx - x) / 26 + time * 1.6 + i;
        const sy = baseY + Math.sin(t) * 3;
        if (sx === x) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    // A few short crests in the wrapped bay corner too.
    const wrapRows = Math.ceil((WORLD_HEIGHT - CITY_HEIGHT) / 46) + 1;
    for (let i = 0; i < wrapRows; i++) {
      const baseY = CITY_HEIGHT + i * 46 + ((time * 26) % 46);
      ctx.beginPath();
      for (let sx = CITY_WIDTH; sx <= x; sx += 8) {
        const t = (sx - CITY_WIDTH) / 26 + time * 1.6 + i;
        const sy = baseY + Math.sin(t) * 3;
        if (sx === CITY_WIDTH) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    ctx.restore();

    for (const buoy of this.buoys) this.drawBuoy(ctx, buoy, time);
  }

  drawBuoy(ctx, buoy, time) {
    const bob = Math.sin(time * 1.8 + buoy.phase) * 2.5;
    ctx.save();
    ctx.translate(buoy.x, buoy.y + bob);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(1, 4, 6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.buoyWhite;
    ctx.fillRect(-3, -8, 6, 12);
    ctx.fillStyle = PALETTE.buoyRed;
    ctx.fillRect(-3, -8, 6, 4);
    ctx.fillRect(-3, 0, 6, 4);

    drawGlow(ctx, 0, -9, 16, 'rgba(255, 90, 90, 0.4)');
    ctx.restore();
  }

  drawPier(ctx, pier) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(pier.x + 2, pier.y + pier.h - 4, pier.w, 6);

    ctx.fillStyle = PALETTE.pier;
    ctx.fillRect(pier.x, pier.y, pier.w, pier.h);
    ctx.fillStyle = PALETTE.pierDark;
    for (let px = pier.x; px < pier.x + pier.w; px += 16) {
      ctx.fillRect(px, pier.y, 2, pier.h);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pier.x, pier.y, pier.w, pier.h);

    // Mooring posts along both edges
    ctx.fillStyle = PALETTE.pierPost;
    for (let px = pier.x + 14; px < pier.x + pier.w; px += 40) {
      ctx.fillRect(px, pier.y - 4, 5, 5);
      ctx.fillRect(px, pier.y + pier.h - 1, 5, 5);
    }
  }

  drawQuayTexture(ctx) {
    if (CITY_HEIGHT <= DOCKS_Y_START) return;
    ctx.strokeStyle = PALETTE.quayLine;
    ctx.lineWidth = 1;
    for (let y = DOCKS_Y_START; y < CITY_HEIGHT; y += 26) {
      ctx.beginPath();
      ctx.moveTo(BOARDWALK_X, y);
      ctx.lineTo(OCEAN_X, y);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.quayDark;
    ctx.fillRect(OCEAN_X - 6, DOCKS_Y_START, 6, CITY_HEIGHT - DOCKS_Y_START);
  }

  drawBeachTexture(ctx) {
    // Sparse stipple for a dry, grainy 8-bit sand texture
    ctx.fillStyle = PALETTE.sandSpeckle;
    const cols = Math.floor((OCEAN_X - SAND_X) / 14);
    const rows = Math.floor(DOCKS_Y_START / 14);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const seed = hash2(i * 5 + 2, j * 9 + 4);
        if (seed > 0.78) {
          ctx.fillRect(SAND_X + i * 14 + (seed * 6), j * 14 + ((1 - seed) * 6), 2, 2);
        }
      }
    }

    // Shoreline wash where sand meets water
    ctx.fillStyle = PALETTE.sandDark;
    ctx.fillRect(OCEAN_X - 6, 0, 6, DOCKS_Y_START);
  }

  drawBeachProp(ctx, prop, time) {
    const x = SAND_X + (OCEAN_X - SAND_X) / 2 + (prop.seed - 0.5) * 20;
    const y = prop.y;
    switch (prop.type) {
      case 'umbrella':
        this.drawUmbrella(ctx, x, y, prop.seed);
        break;
      case 'towel':
        this.drawTowel(ctx, x, y, prop.seed);
        break;
      case 'palm':
        this.drawPalm(ctx, x, y, prop.seed);
        break;
      case 'lifeguard':
        this.drawLifeguardTower(ctx, x, y);
        break;
      default:
        break;
    }
  }

  drawUmbrella(ctx, x, y, seed) {
    const color = PALETTE.umbrellaColors[Math.floor(seed * 10) % PALETTE.umbrellaColors.length];
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(2, 10, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cbb27a';
    ctx.fillRect(-1.5, -2, 3, 16);

    ctx.beginPath();
    ctx.arc(0, -4, 15, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = -2; i <= 2; i += 2) {
      ctx.beginPath();
      ctx.moveTo(i * 6, -4);
      ctx.lineTo(i * 7.2, -16);
      ctx.lineTo((i + 1) * 6, -4);
      ctx.closePath();
      ctx.fill();
    }

    this.drawTowel(ctx, 14, 6, seed, 0.7);
    ctx.restore();
  }

  drawTowel(ctx, x, y, seed, scale = 1) {
    const color = PALETTE.towelColors[Math.floor(seed * 13) % PALETTE.towelColors.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate((seed - 0.5) * 0.6);
    ctx.fillStyle = color;
    ctx.fillRect(-9, -5, 18, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-9, -5, 18, 2.5);
    ctx.fillRect(-9, 0, 18, 2.5);
    ctx.restore();
  }

  drawLifeguardTower(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 16, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.lifeguardWhite;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, 16); ctx.lineTo(-7, -2);
    ctx.moveTo(10, 16); ctx.lineTo(7, -2);
    ctx.moveTo(-9, 7); ctx.lineTo(9, 7);
    ctx.stroke();

    ctx.fillStyle = PALETTE.lifeguardWhite;
    ctx.fillRect(-11, -14, 22, 14);
    ctx.fillStyle = PALETTE.lifeguardRed;
    ctx.fillRect(-11, -16, 22, 4);
    ctx.fillStyle = '#140f22';
    ctx.fillRect(-6, -9, 5, 7);
    ctx.fillRect(2, -9, 5, 7);

    ctx.restore();
  }

  // topInset reserves clear space above the minimap for the Wanted Level
  // stars HUD, which shares the top-right corner.
  drawMinimap(ctx, player, vehicles, boats = [], topInset = 0) {
    const maxW = 170;
    const maxH = 126;
    const scale = Math.min(maxW / WORLD_WIDTH, maxH / WORLD_HEIGHT);
    const size = { w: WORLD_WIDTH * scale, h: WORLD_HEIGHT * scale };
    const margin = 14;
    const ox = CANVAS_WIDTH - size.w - margin;
    const oy = margin + topInset;

    ctx.save();
    ctx.fillStyle = 'rgba(10,8,22,0.75)';
    ctx.fillRect(ox - 4, oy - 4, size.w + 8, size.h + 8);
    ctx.strokeStyle = 'rgba(0,234,255,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox - 4, oy - 4, size.w + 8, size.h + 8);

    // Base layer: the whole map is water (including the bay wrap south of
    // the city), then the city block and coastal land band paint over it.
    ctx.fillStyle = PALETTE.oceanMid;
    ctx.fillRect(ox, oy, size.w, size.h);

    ctx.fillStyle = 'rgba(59,58,70,0.9)';
    ctx.fillRect(ox, oy, CITY_WIDTH * scale, CITY_HEIGHT * scale);

    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(ox + CITY_WIDTH * scale, oy, (OCEAN_X - CITY_WIDTH) * scale, CITY_HEIGHT * scale);

    ctx.fillStyle = PALETTE.quay;
    ctx.fillRect(
      ox + CITY_WIDTH * scale, oy + DOCKS_Y_START * scale,
      (OCEAN_X - CITY_WIDTH) * scale, (CITY_HEIGHT - DOCKS_Y_START) * scale
    );

    ctx.strokeStyle = 'rgba(74,74,85,0.9)';
    ctx.lineWidth = 1;
    for (const line of this.colLines) {
      ctx.beginPath();
      ctx.moveTo(ox + line * scale, oy);
      ctx.lineTo(ox + line * scale, oy + CITY_HEIGHT * scale);
      ctx.stroke();
    }
    for (const line of this.rowLines) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + line * scale);
      ctx.lineTo(ox + CITY_WIDTH * scale, oy + line * scale);
      ctx.stroke();
    }

    ctx.strokeStyle = PALETTE.pier;
    ctx.lineWidth = 2;
    for (const pier of this.piers) {
      const py = oy + (pier.y + pier.h / 2) * scale;
      ctx.beginPath();
      ctx.moveTo(ox + pier.x * scale, py);
      ctx.lineTo(ox + (pier.x + pier.w) * scale, py);
      ctx.stroke();
    }

    for (const b of this.buildings) {
      if (!b.landmark) continue;
      ctx.fillStyle = b.landmark.color;
      ctx.beginPath();
      ctx.arc(ox + (b.x + b.w / 2) * scale, oy + (b.y + b.h / 2) * scale, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of this.dockBuildings) {
      ctx.fillStyle = b.landmark.color;
      ctx.beginPath();
      ctx.arc(ox + (b.x + b.w / 2) * scale, oy + (b.y + b.h / 2) * scale, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const v of vehicles) {
      if (v.driver) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(ox + v.x * scale - 1, oy + v.y * scale - 1, 2, 2);
    }
    for (const b of boats) {
      if (b.driver) continue;
      ctx.fillStyle = 'rgba(234,252,255,0.55)';
      ctx.fillRect(ox + b.x * scale - 1, oy + b.y * scale - 1, 2, 2);
    }

    ctx.fillStyle = '#00eaff';
    ctx.beginPath();
    ctx.arc(ox + player.x * scale, oy + player.y * scale, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function hexGlow(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}
