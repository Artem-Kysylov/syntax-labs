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
