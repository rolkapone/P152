import { clipPolygon } from "../geometry/clipPolygon";
import {
  deskArea,
  deskFootprint,
  polygonArea,
  type PointMm,
  type RectMm,
} from "../geometry/deskFootprint";
import { boundsOverlap, type FitContext, type Volume } from "./scene";

export interface OccupancyAlert {
  readonly code: "occupancy";
  readonly severity: "warning";
  readonly fraction: number;
  readonly limit: number;
}

type Polygon = readonly PointMm[];
const AREA_EPSILON = 1e-7;

function onTop(part: Volume, zone: RectMm): Polygon {
  if (!boundsOverlap(part, zone)) return [];
  let points = part.corners;
  if (part.minX < zone.minX) points = clipPolygon(points, ([x]) => x - zone.minX);
  if (part.maxX > zone.maxX) points = clipPolygon(points, ([x]) => zone.maxX - x);
  if (part.minZ < zone.minZ) points = clipPolygon(points, ([, z]) => z - zone.minZ);
  if (part.maxZ > zone.maxZ) points = clipPolygon(points, ([, z]) => zone.maxZ - z);
  return points;
}

/** Parameter interval of AB inside another convex outline. Keep shared outer edges once. */
function covered(a: PointMm, b: PointMm, polygon: Polygon, first: boolean) {
  let lo = 0,
    hi = 1;
  let [x, z] = polygon[polygon.length - 1]!;
  for (const [u, v] of polygon) {
    const dx = u - x,
      dz = v - z;
    const start = dx * (a[1] - z) - dz * (a[0] - x);
    const end = dx * (b[1] - z) - dz * (b[0] - x);
    if (Math.abs(start) <= AREA_EPSILON && Math.abs(end) <= AREA_EPSILON) {
      if (first && dx * (b[0] - a[0]) + dz * (b[1] - a[1]) > 0) return;
    } else if (start < 0 && end < 0) return;
    else if (start < 0) lo = Math.max(lo, start / (start - end));
    else if (end < 0) hi = Math.min(hi, start / (start - end));
    if (lo >= hi) return;
    x = u;
    z = v;
  }
  return { lo, hi };
}

/** Shoelace on exposed edge segments. Each segment contributes its fraction of the full edge. */
function unionArea(outlines: { part: Volume; polygon: Polygon; index: number }[]) {
  let twice = 0;
  for (const { part, polygon, index } of outlines) {
    const neighbors = outlines.filter(
      (other) => other.part !== part && boundsOverlap(part, other.part),
    );
    if (!neighbors.length) {
      twice += 2 * polygonArea(polygon);
      continue;
    }
    let a = polygon[polygon.length - 1]!;
    for (const b of polygon) {
      const intervals = [];
      for (const other of neighbors) {
        const interval = covered(a, b, other.polygon, index < other.index);
        if (interval) intervals.push(interval);
      }
      let end = 0,
        exposed = 1;
      for (const { lo, hi } of intervals.sort((p, q) => p.lo - q.lo)) {
        exposed -= Math.max(0, hi - Math.max(lo, end));
        end = Math.max(end, hi);
      }
      twice += exposed * (a[0] * b[1] - a[1] * b[0]);
      a = b;
    }
  }
  return twice / 2;
}

export function occupancy({ desk, scene, settings }: FitContext): OccupancyAlert[] {
  const limit = settings.occupancyMax;
  const total = deskArea(desk);
  const bases = scene.flatMap((item) => item.parts.filter((part) => part.role === "base"));
  const upper = bases.reduce((sum, part) => sum + polygonArea(part.corners), 0);
  if (upper <= limit * total + AREA_EPSILON) return [];
  let area = 0;
  for (const zone of deskFootprint(desk)) {
    const outlines = bases
      .map((part, index) => ({ part, index, polygon: onTop(part, zone) }))
      .filter(({ polygon }) => polygonArea(polygon) > AREA_EPSILON);
    area += unionArea(outlines);
  }
  if (area <= limit * total + AREA_EPSILON) return [];
  return [{ code: "occupancy", severity: "warning", fraction: Math.min(area / total, 1), limit }];
}
