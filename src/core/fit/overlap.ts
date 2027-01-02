import { clipPolygon } from "../geometry/clipPolygon";
import type { PointMm } from "../geometry/deskFootprint";
import { range, TOLERANCE_MM } from "../geometry/sat";
import { boundsOverlap, ROUND_OFF, type FitContext, type Volume } from "./scene";

export interface OverlapAlert {
  readonly code: "overlap";
  readonly severity: "error";
  readonly objectId: string;
  readonly otherId: string;
  readonly mm: number;
  /** Unit vector in desk X/Z for moving objectId out of the deepest contact. */
  readonly direction: PointMm;
  /** Vertical interval above the desktop for each hatched polygon. */
  readonly heights: readonly (readonly [number, number])[];
  readonly polygons: readonly (readonly PointMm[])[];
}

const CONTACT = TOLERANCE_MM + ROUND_OFF;

function penetration(a: Volume, b: Volume) {
  if (a.maxY <= b.minY + CONTACT || b.maxY <= a.minY + CONTACT || !boundsOverlap(a, b, CONTACT))
    return;

  let mm = Infinity;
  let direction: PointMm = [0, 0];
  // Compare both exit distances, including when one interval contains the other.
  function axis(x: number, z: number, positive: number, negative: number) {
    const depth = Math.min(positive, negative);
    if (depth < mm - ROUND_OFF) {
      mm = depth;
      const sign = positive <= negative ? 1 : -1;
      direction = [sign * x || 0, sign * z || 0];
    }
  }
  if (!a.axes.length || !b.axes.length) {
    axis(1, 0, b.maxX - a.minX, a.maxX - b.minX);
    axis(0, 1, b.maxZ - a.minZ, a.maxZ - b.minZ);
  }
  for (const axes of [a.axes, b.axes]) {
    for (const [x, z] of axes) {
      const [lo, hi] = range(a, x, z);
      const [min, max] = range(b, x, z);
      if (hi <= min + CONTACT || max <= lo + CONTACT) return;
      axis(x, z, max - lo, hi - min);
    }
  }
  return { mm, direction };
}

function intersection(a: Volume, b: Volume) {
  let polygon = a.corners;
  let [x, z] = b.corners[b.corners.length - 1]!;
  for (const [u, v] of b.corners) {
    polygon = clipPolygon(polygon, ([p, q]) => (u - x) * (q - z) - (v - z) * (p - x));
    x = u;
    z = v;
  }
  return polygon;
}

export function overlap({ scene }: FitContext): OverlapAlert[] {
  const alerts: OverlapAlert[] = [];
  for (const [i, item] of scene.entries()) {
    for (let j = 0; j < i; j++) {
      const other = scene[j]!;
      if (item.parentId === other.id || other.parentId === item.id) continue;
      if ((item.spec.type === "mousepad") !== (other.spec.type === "mousepad")) continue;
      let deepest: ReturnType<typeof penetration>;
      const heights: [number, number][] = [];
      const polygons: (readonly PointMm[])[] = [];
      for (const a of item.parts) {
        for (const b of other.parts) {
          const hit = penetration(a, b);
          if (!hit) continue;
          if (!deepest || hit.mm > deepest.mm) deepest = hit;
          heights.push([Math.max(a.minY, b.minY), Math.min(a.maxY, b.maxY)]);
          polygons.push(intersection(a, b));
        }
      }
      if (deepest)
        alerts.push({
          code: "overlap",
          severity: "error",
          objectId: item.id,
          otherId: other.id,
          ...deepest,
          heights,
          polygons,
        });
    }
  }
  return alerts;
}
