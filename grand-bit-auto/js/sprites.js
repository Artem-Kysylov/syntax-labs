// Grand Bit Auto VI :: sprite atlas for the custom Jason/Lucia sheets
//
// Each sheet is a single 1728x2304 PNG (assets/char_<id>_sheet.png) laid out
// as a big top-left "portrait bust" + "nameplate" block, plus an 8-row x
// 4-column grid of 48x96-ish animation frames (idle, walkSouth, walkNorth,
// walkEast/West, pistol, smg, driving, states). Every { x, y, w, h } box
// below is a tight pixel bounding box measured directly off the cleaned,
// alpha-transparent sheets (not estimated), so frames can be blitted
// straight off the sheet with ctx.drawImage(img, x, y, w, h, ...).

export const SHEET_PATHS = {
  jason: './assets/char_jason_sheet.png',
  lucia: './assets/char_lucia_sheet.png',
  vcpdCop: './assets/char_vcpd_cop_sheet.png',
};

export const SPRITE_FRAMES = {
  jason: {
    sheetSize: { w: 1728, h: 2304 },
    portraitBust: { x: 75, y: 70, w: 535, h: 516 },
    nameplate: { x: 154, y: 586, w: 378, h: 122 },
    idle: { front: { x: 715, y: 106, w: 105, h: 197 }, back: { x: 922, y: 108, w: 104, h: 195 }, right: { x: 1129, y: 107, w: 94, h: 196 }, left: { x: 1352, y: 107, w: 94, h: 196 } },
    walkSouth: [{ x: 714, y: 385, w: 106, h: 200 }, { x: 922, y: 389, w: 104, h: 196 }, { x: 1127, y: 384, w: 109, h: 201 }, { x: 1337, y: 384, w: 110, h: 201 }],
    walkNorth: [{ x: 714, y: 665, w: 107, h: 199 }, { x: 921, y: 665, w: 105, h: 199 }, { x: 1129, y: 666, w: 106, h: 199 }, { x: 1338, y: 666, w: 105, h: 198 }],
    walkEast: [{ x: 715, y: 947, w: 109, h: 197 }, { x: 919, y: 952, w: 111, h: 193 }],
    walkWest: [{ x: 1130, y: 950, w: 108, h: 195 }, { x: 1342, y: 948, w: 110, h: 197 }],
    sprint: { x: 704, y: 2072, w: 124, h: 182 },
    pistol: { front: { x: 726, y: 1233, w: 83, h: 195 }, back: { x: 933, y: 1221, w: 86, h: 207 }, right: { x: 1103, y: 1235, w: 176, h: 193 }, left: { x: 1309, y: 1235, w: 176, h: 193 } },
    smg: { front: { x: 714, y: 1516, w: 115, h: 191 }, back: { x: 933, y: 1492, w: 89, h: 214 }, right: { x: 1103, y: 1513, w: 181, h: 193 }, left: { x: 1303, y: 1513, w: 182, h: 193 } },
    driving: { front: { x: 714, y: 1790, w: 107, h: 196 }, back: { x: 923, y: 1795, w: 103, h: 170 }, right: { x: 1110, y: 1810, w: 150, h: 175 }, left: { x: 1332, y: 1810, w: 150, h: 175 } },
  },
  lucia: {
    sheetSize: { w: 1728, h: 2304 },
    portraitBust: { x: 93, y: 70, w: 496, h: 515 },
    nameplate: { x: 173, y: 591, w: 337, h: 117 },
    idle: { front: { x: 715, y: 103, w: 104, h: 200 }, back: { x: 922, y: 111, w: 104, h: 191 }, right: { x: 1121, y: 112, w: 102, h: 190 }, left: { x: 1352, y: 112, w: 102, h: 190 } },
    walkSouth: [{ x: 714, y: 382, w: 106, h: 203 }, { x: 922, y: 391, w: 104, h: 194 }, { x: 1127, y: 382, w: 109, h: 203 }, { x: 1336, y: 382, w: 110, h: 203 }],
    walkNorth: [{ x: 714, y: 670, w: 106, h: 194 }, { x: 921, y: 670, w: 104, h: 194 }, { x: 1129, y: 670, w: 106, h: 194 }, { x: 1337, y: 670, w: 106, h: 194 }],
    walkEast: [{ x: 703, y: 954, w: 121, h: 189 }, { x: 908, y: 958, w: 122, h: 186 }],
    walkWest: [{ x: 1130, y: 956, w: 119, h: 188 }, { x: 1339, y: 954, w: 124, h: 190 }],
    sprint: { x: 704, y: 2069, w: 123, h: 186 },
    pistol: { front: { x: 727, y: 1230, w: 86, h: 198 }, back: { x: 933, y: 1221, w: 86, h: 207 }, right: { x: 1095, y: 1242, w: 185, h: 186 }, left: { x: 1309, y: 1242, w: 183, h: 186 } },
    smg: { front: { x: 714, y: 1513, w: 114, h: 194 }, back: { x: 933, y: 1492, w: 89, h: 215 }, right: { x: 1095, y: 1519, w: 189, h: 187 }, left: { x: 1304, y: 1519, w: 188, h: 186 } },
    driving: { front: { x: 714, y: 1786, w: 106, h: 200 }, back: { x: 922, y: 1797, w: 104, h: 168 }, right: { x: 1110, y: 1816, w: 157, h: 168 }, left: { x: 1326, y: 1816, w: 155, h: 168 } },
  },
  // VCPD foot/motor officer -- same template grid as jason/lucia (IDLE / WALK
  // SOUTH / WALK NORTH / WALK EAST+WEST / PISTOL / SMG / DRIVING / STATES
  // rows), measured off the cleaned, alpha-transparent sheet. `knocked` is
  // the states-row "falling over" frame (3rd of 4); `sprint` is the 1st
  // (forward-running). `pistol`/`smg`/`driving` are pre-mapped here for
  // Phase 3B (shooting) -- unused by the Phase 3A patrol/pursuit AI.
  vcpdCop: {
    sheetSize: { w: 1728, h: 2304 },
    portrait: { x: 64, y: 74, w: 558, h: 510 },
    idle: { front: { x: 714, y: 103, w: 105, h: 199 }, back: { x: 922, y: 106, w: 104, h: 196 }, right: { x: 1146, y: 106, w: 81, h: 196 }, left: { x: 1348, y: 106, w: 80, h: 196 } },
    walkSouth: [{ x: 715, y: 383, w: 104, h: 201 }, { x: 922, y: 386, w: 103, h: 198 }, { x: 1127, y: 383, w: 109, h: 201 }, { x: 1336, y: 383, w: 110, h: 201 }],
    walkNorth: [{ x: 715, y: 664, w: 104, h: 199 }, { x: 922, y: 664, w: 103, h: 199 }, { x: 1129, y: 664, w: 106, h: 199 }, { x: 1338, y: 664, w: 105, h: 199 }],
    walkEast: [{ x: 722, y: 948, w: 102, h: 194 }, { x: 925, y: 951, w: 104, h: 192 }],
    walkWest: [{ x: 1131, y: 950, w: 101, h: 193 }, { x: 1339, y: 948, w: 107, h: 195 }],
    sprint: { x: 704, y: 2068, w: 122, h: 186 },
    knocked: { x: 1100, y: 2087, w: 178, h: 149 },
    pistol: { front: { x: 727, y: 1229, w: 81, h: 198 }, back: { x: 934, y: 1221, w: 84, h: 206 }, right: { x: 1120, y: 1234, w: 158, h: 193 }, left: { x: 1310, y: 1234, w: 156, h: 193 } },
    smg: { front: { x: 714, y: 1512, w: 114, h: 194 }, back: { x: 934, y: 1493, w: 86, h: 213 }, right: { x: 1122, y: 1512, w: 161, h: 193 }, left: { x: 1304, y: 1512, w: 163, h: 193 } },
    driving: { front: { x: 715, y: 1787, w: 105, h: 198 }, back: { x: 922, y: 1790, w: 103, h: 174 }, right: { x: 1111, y: 1808, w: 130, h: 175 }, left: { x: 1350, y: 1809, w: 130, h: 174 } },
  },
};

// Lazily-loaded Image objects, keyed by character id. Consumers should treat
// a sheet as unavailable until isSheetReady() reports true and fall back to
// procedural rendering in the meantime (sheets are a few hundred KB and load
// fast, but never block the first frame on them).
const sheets = {};
for (const [id, path] of Object.entries(SHEET_PATHS)) {
  const img = new Image();
  const entry = { img, ready: false };
  img.onload = () => { entry.ready = true; };
  img.src = path;
  sheets[id] = entry;
}

export function isSheetReady(charId) {
  const entry = sheets[charId];
  return !!(entry && entry.ready);
}

export function getSheetImage(charId) {
  const entry = sheets[charId];
  return entry && entry.ready ? entry.img : null;
}

// Draws one atlas frame into dest box (dx, dy, dw, dh). Returns false (and
// draws nothing) if the sheet isn't loaded yet or the frame is missing, so
// callers can fall back to procedural rendering.
export function drawSpriteFrame(ctx, charId, frame, dx, dy, dw, dh) {
  const img = getSheetImage(charId);
  if (!img || !frame) return false;
  ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
  return true;
}

// ---------------------------------------------------------------------
// Brian's crop duster -- 100% procedural top-down 8-bit bush plane for the
// GTA6-style flyover Easter egg (see js/easter_eggs.js). No external asset:
// every part below is a plain fillRect/arc "pixel block" under the same
// translate+rotate convention Vehicle#draw already uses for cars/boats,
// just oriented nose-along-+x so `angle` is the plane's real heading.
// ---------------------------------------------------------------------
const PLANE_WHITE = '#ffffff';
const PLANE_BLUE = '#38bdf8';
const PLANE_BLUE_DARK = '#0284c7';
const PLANE_OUTLINE = '#101826';
const PLANE_GLASS = '#132233';

const PLANE_LENGTH = 46;
const PLANE_WINGSPAN = 56;
const PLANE_BODY_W = 6;

// Draws the plane's silhouette in local (unrotated, nose-at-+x) space.
// `shadow` collapses every part to one flat dark translucent blob (no
// stripes/outline/glass/prop detail) for the ground-shadow pass.
function paintCropDuster(ctx, time, shadow) {
  const L = PLANE_LENGTH;
  const W = PLANE_WINGSPAN;
  const bodyW = PLANE_BODY_W;

  if (shadow) {
    ctx.fillStyle = 'rgba(4, 5, 10, 0.4)';
    ctx.fillRect(-L / 2, -bodyW / 2, L, bodyW);
    ctx.fillRect(-6, -W / 2, 12, W);
    ctx.fillRect(-L / 2 + 2, -W * 0.2, 8, W * 0.4);
    return;
  }

  // Main (high-mounted) wings, set a little ahead of center, with
  // sky-blue wingtip accents.
  ctx.fillStyle = PLANE_WHITE;
  ctx.fillRect(-6, -W / 2, 12, W);
  ctx.fillStyle = PLANE_BLUE;
  ctx.fillRect(-6, -W / 2, 12, 7);
  ctx.fillRect(-6, W / 2 - 7, 12, 7);
  ctx.strokeStyle = PLANE_OUTLINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(-6, -W / 2, 12, W);

  // Fuselage, tapering to a nose point.
  ctx.fillStyle = PLANE_WHITE;
  ctx.fillRect(-L / 2, -bodyW / 2, L, bodyW);
  ctx.beginPath();
  ctx.moveTo(L / 2, -bodyW / 2);
  ctx.lineTo(L / 2 + 6, 0);
  ctx.lineTo(L / 2, bodyW / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeRect(-L / 2, -bodyW / 2, L, bodyW);

  // Sky-blue fuselage stripe.
  ctx.fillStyle = PLANE_BLUE_DARK;
  ctx.fillRect(-L / 2 + 3, -1.5, L - 6, 3);

  // Dark tinted cockpit windshield.
  ctx.fillStyle = PLANE_GLASS;
  ctx.fillRect(L * 0.08, -2.5, 7, 5);

  // Tailplane (horizontal stabilizer) with its own blue tip accents.
  const tW = W * 0.4;
  ctx.fillStyle = PLANE_WHITE;
  ctx.fillRect(-L / 2 - 1, -tW / 2, 7, tW);
  ctx.fillStyle = PLANE_BLUE;
  ctx.fillRect(-L / 2 - 1, -tW / 2, 7, 4);
  ctx.fillRect(-L / 2 - 1, tW / 2 - 4, 7, 4);
  ctx.strokeStyle = PLANE_OUTLINE;
  ctx.strokeRect(-L / 2 - 1, -tW / 2, 7, tW);

  // Vertical tail fin -- from directly above, just a small sliver past
  // the fuselage tail.
  ctx.fillStyle = PLANE_BLUE_DARK;
  ctx.fillRect(-L / 2 - 4, -2, 4, 4);

  // Nose hub + animated 2-frame propeller blur (thin cross <-> blurred disc).
  ctx.fillStyle = PLANE_OUTLINE;
  ctx.beginPath();
  ctx.arc(L / 2 + 2, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();

  const spinFrame = Math.floor(time * 14) % 2;
  if (spinFrame === 0) {
    ctx.strokeStyle = 'rgba(210,216,224,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(L / 2 + 2, -7);
    ctx.lineTo(L / 2 + 2, 7);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(210,216,224,0.5)';
    ctx.beginPath();
    ctx.ellipse(L / 2 + 2, 0, 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCropDuster(ctx, x, y, angle, time, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (scale !== 1) ctx.scale(scale, scale);
  paintCropDuster(ctx, time, false);
  ctx.restore();
}

export function drawCropDusterShadow(ctx, x, y, angle, time, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (scale !== 1) ctx.scale(scale, scale);
  paintCropDuster(ctx, time, true);
  ctx.restore();
}
