// Grand Bit Auto VI :: small shared helpers

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothFollow(current, target, dt, rate) {
  const t = 1 - Math.exp(-rate * dt);
  return lerp(current, target, t);
}

export function angleLerp(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randChoice(arr) {
  return arr[(Math.random() * arr.length) | 0];
}

// Additive radial glow -- used for headlights, streetlamps, neon signs.
export function drawGlow(ctx, x, y, radius, colorRgba) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colorRgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Closest point on an axis-aligned rect to a point -- used for circle/AABB collision.
export function closestPointOnRect(px, py, rect) {
  const cx = clamp(px, rect.x, rect.x + rect.w);
  const cy = clamp(py, rect.y, rect.y + rect.h);
  return [cx, cy];
}

// Clamps a land-bound entity (on foot or a car) to the walkable world: inside
// the city/coast up to the shoreline, OR inside one of the given pier rects,
// which poke out past the shoreline into the water as walkable islands.
//
// A pier's west (land-facing) edge is never a wall -- it overlaps the quay,
// so the land and the pier form one continuous walkable strip at that row.
// Only the far (water-facing) end and the long north/south edges are hard
// boundaries, since those actually border open water.
export function clampToShore(x, y, radius, cityHeight, waterEdgeX, pierRects) {
  for (const pier of pierRects) {
    const ex = pier.x - radius;
    const ey = pier.y - radius;
    const ew = pier.w + radius * 2;
    const eh = pier.h + radius * 2;
    if (x >= ex && x <= ex + ew && y >= ey && y <= ey + eh) {
      return {
        x: clamp(x, radius, pier.x + pier.w - radius),
        y: clamp(y, pier.y + radius, pier.y + pier.h - radius),
      };
    }
  }
  return {
    x: clamp(x, radius, waterEdgeX - radius),
    y: clamp(y, radius, cityHeight - radius),
  };
}

export function resolveCircleVsRects(entity, radius, rects) {
  for (const rect of rects) {
    const [cx, cy] = closestPointOnRect(entity.x, entity.y, rect);
    const dx = entity.x - cx;
    const dy = entity.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 0.0001) {
      const push = radius - d;
      entity.x += (dx / d) * push;
      entity.y += (dy / d) * push;
    } else if (d <= 0.0001) {
      entity.x += radius;
    }
  }
}

// Circle-vs-oriented-bounding-box push-out, same shape as
// resolveCircleVsRects above but for a vehicle's actual (rotated) footprint
// instead of an axis-aligned rect -- keeps on-foot characters from walking
// through a parked or moving car's body at any heading, not just when it
// happens to be axis-aligned. `vehicles` is any list of real Vehicle
// instances ({x, y, angle, def: {length, width}}); `exclude`, if given, is
// skipped (the one vehicle this entity is currently seated in or actively
// walking up to board/exit).
export function resolveCircleVsVehicles(entity, radius, vehicles, exclude = null) {
  for (const v of vehicles) {
    if (v === exclude) continue;
    const hw = v.def.length / 2;
    const hh = v.def.width / 2;
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    const dx = entity.x - v.x;
    const dy = entity.y - v.y;
    // World -> vehicle-local space (inverse rotation by -angle).
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    const clx = clamp(lx, -hw, hw);
    const cly = clamp(ly, -hh, hh);
    const ddx = lx - clx;
    const ddy = ly - cly;
    const d = Math.hypot(ddx, ddy);
    if (d < radius && d > 0.0001) {
      const push = radius - d;
      const nx = ddx / d;
      const ny = ddy / d;
      // Rotate the local push normal back into world space (+angle).
      entity.x += (nx * cos - ny * sin) * push;
      entity.y += (nx * sin + ny * cos) * push;
    } else if (d <= 0.0001) {
      // Entity center sits exactly inside the box (rare) -- nudge out
      // along the box's own local-X axis as a simple, stable fallback.
      entity.x += cos * radius;
      entity.y += sin * radius;
    }
  }
}

// Minimum-translation-vector SAT test between two oriented rectangles --
// `a`/`b` are {x, y, angle, hw, hh} (center, heading, half-length along the
// heading, half-width across it). Returns null the instant any of the 4
// candidate axes (each box's own forward/right axis) separates them, else
// {nx, ny, depth}: the direction (pointing from a toward b) and penetration
// depth along whichever axis has the *least* overlap -- the axis a solid
// push-apart should happen along, same idea as resolveCircleVsRects but for
// two full rotated bodies instead of a circle vs an axis-aligned rect. Used
// by Game#resolveVehiclePair to keep every pair of vehicles solid.
export function obbMTV(a, b) {
  const ac = Math.cos(a.angle), as = Math.sin(a.angle);
  const bc = Math.cos(b.angle), bs = Math.sin(b.angle);
  const axes = [
    { x: ac, y: as }, { x: -as, y: ac },
    { x: bc, y: bs }, { x: -bs, y: bc },
  ];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let minOverlap = Infinity;
  let mtvX = 1;
  let mtvY = 0;
  for (const axis of axes) {
    const centerDist = dx * axis.x + dy * axis.y;
    const ra = Math.abs(a.hw * (ac * axis.x + as * axis.y)) + Math.abs(a.hh * (-as * axis.x + ac * axis.y));
    const rb = Math.abs(b.hw * (bc * axis.x + bs * axis.y)) + Math.abs(b.hh * (-bs * axis.x + bc * axis.y));
    const overlap = ra + rb - Math.abs(centerDist);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      mtvX = centerDist >= 0 ? axis.x : -axis.x;
      mtvY = centerDist >= 0 ? axis.y : -axis.y;
    }
  }
  return { nx: mtvX, ny: mtvY, depth: minOverlap };
}

// Swept segment-vs-oriented-bounding-box hit test: true if the segment
// (x1,y1)->(x2,y2) -- a fast bullet's whole path for this one frame -- ever
// crosses `vehicle`'s rotated footprint, expanded by `pad` on every side,
// not just whether its post-move endpoint happens to land inside it. A
// fast round can otherwise clear a parked/moving car's hitbox entirely
// between two single-point samples and never register a hit at all.
//
// Transforms both endpoints into the vehicle's local (unrotated) space,
// then runs the standard segment-vs-AABB slab test against the box
// [-hw, hw] x [-hh, hh] there.
export function segmentVehicleOBBHit(x1, y1, x2, y2, vehicle, pad = 0) {
  const hw = vehicle.def.length / 2 + pad;
  const hh = vehicle.def.width / 2 + pad;
  const cos = Math.cos(vehicle.angle);
  const sin = Math.sin(vehicle.angle);

  const dx1 = x1 - vehicle.x, dy1 = y1 - vehicle.y;
  const dx2 = x2 - vehicle.x, dy2 = y2 - vehicle.y;
  const lx1 = dx1 * cos + dy1 * sin, ly1 = -dx1 * sin + dy1 * cos;
  const lx2 = dx2 * cos + dy2 * sin, ly2 = -dx2 * sin + dy2 * cos;

  const dx = lx2 - lx1;
  const dy = ly2 - ly1;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (lx1 < -hw || lx1 > hw) return false;
  } else {
    let t1 = (-hw - lx1) / dx;
    let t2 = (hw - lx1) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (ly1 < -hh || ly1 > hh) return false;
  } else {
    let t1 = (-hh - ly1) / dy;
    let t2 = (hh - ly1) / dy;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}

// Swept segment-vs-circle hit test: true if the segment (x1,y1)->(x2,y2) --
// a fast bullet's path for this one frame -- ever comes within `r` of
// (cx, cy), not just whether its post-move endpoint happens to land inside
// the circle. A fast bullet can clear an entire small hitbox in one frame's
// point-sample; this catches it anywhere along the frame's travel instead.
export function segmentCircleHit(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 0.0001 ? ((cx - x1) * dx + (cy - y1) * dy) / lenSq : 0;
  t = clamp(t, 0, 1);
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  return Math.hypot(cx - px, cy - py) <= r;
}

// Retro Web Audio SFX (procedural gunshots, impacts, siren/fire loops, the
// HUD mute toggle, etc.) now live in their own dedicated module -- see
// js/audio.js.
