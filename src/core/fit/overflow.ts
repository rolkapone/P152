import { clipPolygon } from "../geometry/clipPolygon";
import { deskBounds, deskFootprint, type PointMm, type RectMm } from "../geometry/deskFootprint";
import { TOLERANCE_MM } from "../geometry/sat";
import { ROUND_OFF, type FitContext } from "./scene";

const SIDES = ["left", "right", "front", "back"] as const;
type Side = (typeof SIDES)[number];
type Polygon = readonly PointMm[];
type Distance = (point: PointMm) => number;

export interface OverflowAlert {
  readonly code: "overflow";
  readonly severity: "error";
  readonly objectId: string;
  readonly side: Side;
  readonly inner: boolean;
  readonly mm: number;
  /** One clipped outline per part in desk coordinates. Projections may overlap. */
  readonly heights: readonly (readonly [number, number])[];
  readonly polygons: readonly Polygon[];
}

function extent(polygons: readonly Polygon[], distance: Distance) {
  let max = -Infinity;
  for (const polygon of polygons) {
    for (const point of polygon) max = Math.max(max, distance(point));
  }
  return max;
}

function notch(
  parts: readonly Polygon[],
  wing: RectMm,
  edges: Record<Side, Distance>,
  right: boolean,
) {
  const across: Distance = ([x]) => (right ? wing.minX - x : x - wing.maxX);
  const forward: Distance = ([, z]) => z - wing.minZ;
  const cuts = parts
    .map((part, index) => ({ polygon: clipPolygon(clipPolygon(part, across), forward), index }))
    .filter(
      ({ polygon }) =>
        polygon.some((p) => across(p) > ROUND_OFF) && polygon.some((p) => forward(p) > ROUND_OFF),
    );
  const polygons = cuts.map((c) => c.polygon);
  if (!polygons.length) return;

  // The same translation must clear every part without pushing another over the far edge.
  const dx = extent(polygons, across);
  const dz = extent(polygons, forward);
  if (Math.min(dx, dz) <= TOLERANCE_MM + ROUND_OFF) return;
  const canX = dx + extent(parts, right ? edges.right : edges.left) <= ROUND_OFF;
  const canZ = dz + extent(parts, edges.back) <= ROUND_OFF;
  const useX = canX === canZ ? dx < dz - ROUND_OFF : canX;
  const side: Side = useX ? (right ? "left" : "right") : "front";
  const cross = useX ? forward : across;
  return {
    side,
    indices: cuts.map((c) => c.index),
    mm: useX ? dx : dz,
    polygons,
    outsideNotch: (p: PointMm) => -cross(p),
  };
}

export function overflow({ desk, scene }: FitContext): OverflowAlert[] {
  const bounds = deskBounds(desk);
  const wing = deskFootprint(desk)[1];
  const edges: Record<Side, Distance> = {
    left: ([x]) => bounds.minX - x,
    right: ([x]) => x - bounds.maxX,
    front: ([, z]) => z - bounds.maxZ,
    back: ([, z]) => bounds.minZ - z,
  };
  const alerts: OverflowAlert[] = [];
  for (const { id, parts: volumes, edgeClamp } of scene) {
    const solid = volumes.filter((part) => !edgeClamp || part.role !== "overhang");
    const parts = solid.map((part) => part.corners);
    const height = (i: number): [number, number] => [solid[i]!.minY, solid[i]!.maxY];
    const cut = wing && notch(parts, wing, edges, wing.maxX === bounds.maxX);
    for (const side of SIDES) {
      const distance = edges[side];
      const outer = extent(parts, distance);
      const inner = cut?.side === side ? cut : undefined;
      if (!inner && outer <= TOLERANCE_MM + ROUND_OFF) continue;
      const polygons = inner?.polygons ?? [];
      const heights = inner?.indices.map(height) ?? [];
      if (outer > ROUND_OFF) {
        for (const [i, part] of parts.entries()) {
          const clipped = clipPolygon(part, distance);
          const patch = inner ? clipPolygon(clipped, inner.outsideNotch) : clipped;
          if (patch.length) {
            polygons.push(patch);
            heights.push(height(i));
          }
        }
      }
      alerts.push({
        code: "overflow",
        severity: "error",
        objectId: id,
        side,
        mm: Math.max(outer, inner?.mm ?? 0),
        inner: !!inner,
        heights,
        polygons,
      });
    }
  }
  return alerts;
}
