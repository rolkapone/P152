export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Badge = Pick<Box, "x" | "y" | "w">;

export function selectionLayout(
  zone: Box,
  object: Box,
  width: number,
  height: number,
  badges: readonly Badge[],
  grip: boolean,
  neighbours: readonly Pick<Box, "x" | "y">[] = [],
) {
  const right = zone.x + zone.w,
    bottom = zone.y + zone.h,
    cx = object.x + object.w / 2,
    cy = object.y + object.h / 2;
  function place(w: number, h: number, bar?: Box) {
    let best: Box | undefined,
      score = Infinity;
    function candidate(x: number, y: number) {
      x = Math.max(zone.x, Math.min(right - w, x));
      y = Math.max(zone.y, Math.min(bottom - h, y));
      const hits = (b: Badge, bh: number) =>
        x + w + 6 > b.x && x < b.x + b.w + 6 && y + h + 6 > b.y && y < b.y + bh + 6;
      if (hits(object, object.h) || (bar && hits(bar, bar.h)) || badges.some((b) => hits(b, 30)))
        return;
      // Prefer a second row over covering another object's centre.
      const crowded = neighbours.some(
        (p) => p.x > x - 16 && p.x < x + w + 16 && p.y > y - 16 && p.y < y + h + 16,
      );
      const dist = Math.hypot(x + w / 2 - cx, y + h / 2 - cy) + (crowded ? 100 : 0);
      if (dist < score) {
        best = { x, y, w, h };
        score = dist;
      }
    }
    const top = object.y - h - 14,
      front = object.y + object.h + 14;
    for (const y of [top, front]) {
      candidate(cx - w / 2, y);
      for (const b of badges) {
        candidate(b.x - w - 8, y);
        candidate(b.x + b.w + 8, y);
      }
    }
    if (!bar && neighbours.length) {
      candidate(cx - w / 2, top - h - 8);
      candidate(cx - w / 2, front + h + 8);
    }
    if (!best || bar) {
      candidate(object.x - w - 14, cy - h / 2);
      candidate(object.x + object.w + 14, cy - h / 2);
    }
    if (!best) {
      // Try the edges of each remaining free row before falling back at extreme zoom.
      const columns = [
        zone.x,
        right - w,
        cx - w / 2,
        ...badges.flatMap((b) => [b.x - w - 8, b.x + b.w + 8]),
      ];
      for (const row of [zone.y, bottom - h, ...badges.flatMap((b) => [b.y - h - 8, b.y + 38])]) {
        for (const x of columns) candidate(x, row);
      }
    }
    return best;
  }
  const bar = place(width, height) ?? {
    x: zone.x + (zone.w - width) / 2,
    y: zone.y,
    w: width,
    h: height,
  };
  const handle = grip ? place(32, 32, bar) : undefined;
  return { bar, handle };
}
