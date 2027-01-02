import type { PointMm } from "./deskFootprint";

/** Clip a convex polygon to the positive half-plane, preserving winding. */
export function clipPolygon(
  polygon: readonly PointMm[],
  distance: (point: PointMm) => number,
): PointMm[] {
  const result: PointMm[] = [];
  if (!polygon.length) return result;
  let a = polygon[polygon.length - 1]!;
  let da = distance(a);
  for (const b of polygon) {
    const db = distance(b);
    if (da * db < 0) {
      const t = da / (da - db);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
    if (db >= 0) result.push(b);
    a = b;
    da = db;
  }
  return result.length >= 3 ? result : [];
}
