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

// Shared retro Web Audio helpers -- one AudioContext for the whole game
// (Key Cloner beeps, the vehicle horn, etc.) instead of one per feature.
let sharedAudioCtx = null;
export function getAudioCtx() {
  if (!sharedAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) sharedAudioCtx = new AC();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

export function playTone(freq, duration = 0.09, type = 'square', gainLevel = 0.18, startTime = 0) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + startTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(gainLevel, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration);
}
