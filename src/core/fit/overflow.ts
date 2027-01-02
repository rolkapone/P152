import type { DeskSpec } from "../catalog/desk";
import type { Catalog } from "../catalog/validate";
import { clipPolygon } from "../geometry/clipPolygon";
import { deskBounds, deskFootprint, type PointMm, type RectMm } from "../geometry/deskFootprint";
import { objectFootprint, type PlacedObject } from "../geometry/objectFootprint";

const SIDES = ["left", "right", "front", "back"] as const;
type Side = (typeof SIDES)[number];
type Polygon = readonly PointMm[];
type Distance = (point: PointMm) => number;
const TOLERANCE_MM = 0.5;
const ROUND_OFF = 1e-9;

export interface OverflowAlert {
  readonly code: "overflow";
  readonly severity: "error";
  readonly objectId: string;
  readonly side: Side;
  readonly inner: boolean;
  readonly mm: number;
  /** One clipped outline per part in desk coordinates. Projections may overlap. */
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
  const polygons = parts
    .map((part) => clipPolygon(clipPolygon(part, across), forward))
    .filter(
      (polygon) =>
        polygon.some((p) => across(p) > ROUND_OFF) && polygon.some((p) => forward(p) > ROUND_OFF),
    );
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
  return { side, mm: useX ? dx : dz, polygons, outsideNotch: (p: PointMm) => -cross(p) };
}

export function overflow(
  desk: DeskSpec,
  scene: readonly (PlacedObject & { id: string })[],
  catalog: Catalog,
): OverflowAlert[] {
  const bounds = deskBounds(desk);
  const wing = deskFootprint(desk)[1];
  const edges: Record<Side, Distance> = {
    left: ([x]) => bounds.minX - x,
    right: ([x]) => x - bounds.maxX,
    front: ([, z]) => z - bounds.maxZ,
    back: ([, z]) => bounds.minZ - z,
  };
  const alerts: OverflowAlert[] = [];
  for (const { id, spec, transform } of scene) {
    const clamp = catalog.objectTypes.get(spec.catalogId)?.placement.edgeClamp;
    const parts = objectFootprint(spec, transform)
      .filter((part) => !clamp || part.role !== "overhang")
      .map((part) => part.corners);
    const cut = wing && notch(parts, wing, edges, wing.maxX === bounds.maxX);
    for (const side of SIDES) {
      const distance = edges[side];
      const outer = extent(parts, distance);
      const inner = cut?.side === side ? cut : undefined;
      if (!inner && outer <= TOLERANCE_MM + ROUND_OFF) continue;
      const polygons = inner?.polygons ?? [];
      if (outer > ROUND_OFF) {
        for (const part of parts) {
          const clipped = clipPolygon(part, distance);
          const patch = inner ? clipPolygon(clipped, inner.outsideNotch) : clipped;
          if (patch.length) polygons.push(patch);
        }
      }
      alerts.push({
        code: "overflow",
        severity: "error",
        objectId: id,
        side,
        mm: Math.max(outer, inner?.mm ?? 0),
        inner: !!inner,
        polygons,
      });
    }
  }
  return alerts;
}
