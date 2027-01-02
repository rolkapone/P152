import { clipPolygon } from "../geometry/clipPolygon";
import { deskBounds, deskFootprint, type PointMm } from "../geometry/deskFootprint";
import { TOLERANCE_MM } from "../geometry/sat";
import { boundsOverlap, ROUND_OFF, type FitContext } from "./scene";

export interface KeyboardClearanceAlert {
  readonly code: "keyboardClearance";
  readonly severity: "warning";
  readonly objectId: string;
  readonly mm: number;
  readonly targetMm: number;
  readonly polygon: readonly PointMm[];
  readonly otherId?: string;
}

/** Project into the strip starting at the front left corner, across the entire keyboard. */
function strip(left: PointMm, right: PointMm, width: number) {
  const c = (right[0] - left[0]) / width;
  const s = (left[1] - right[1]) / width;
  const ahead = ([x, z]: PointMm, mm: number): PointMm => [x + s * mm, z + c * mm];
  function entry(points: readonly PointMm[]) {
    const local = points.map(([x, z]): PointMm => {
      const dx = x - left[0],
        dz = z - left[1];
      return [dx * c - dz * s, dx * s + dz * c];
    });
    const clipped = clipPolygon(
      clipPolygon(local, ([x]) => x),
      ([x]) => width - x,
    );
    if (
      !clipped.some(([, z]) => z > ROUND_OFF) ||
      !clipped.some(([x]) => x > ROUND_OFF) ||
      !clipped.some(([x]) => x < width - ROUND_OFF)
    )
      return Infinity;
    return Math.min(...clipped.map(([, z]) => z));
  }
  return { ahead, entry, dx: s, dz: c };
}

export function keyboardClearance({ desk, scene, settings }: FitContext): KeyboardClearanceAlert[] {
  const targetMm = settings.keyboardClearanceMm;
  const alerts: KeyboardClearanceAlert[] = [];
  if (targetMm <= TOLERANCE_MM) return alerts;
  const bounds = deskBounds(desk);
  const wing = deskFootprint(desk)[1];
  for (const item of scene) {
    if (item.spec.type !== "keyboard") continue;
    const corners = item.parts[0]!.corners;
    const left = corners[3]!,
      right = corners[2]!;
    const { entry, ahead, dx, dz } = strip(left, right, item.spec.widthMm);
    let mm = targetMm;
    let beyond = false;
    function edge(distance: number, speed: number) {
      if (speed <= ROUND_OFF) return;
      if (distance < -TOLERANCE_MM - ROUND_OFF) beyond = true;
      mm = Math.min(mm, Math.max(0, distance / speed));
    }
    for (const [x, z] of [left, right]) {
      edge(bounds.maxX - x, dx);
      edge(x - bounds.minX, -dx);
      edge(bounds.maxZ - z, dz);
      edge(z - bounds.minZ, -dz);
    }
    if (wing) {
      const x0 = wing.minX === bounds.minX ? wing.maxX : bounds.minX;
      const x1 = wing.maxX === bounds.maxX ? wing.minX : bounds.maxX;
      edge(
        entry([
          [x0, wing.minZ],
          [x1, wing.minZ],
          [x1, wing.maxZ],
          [x0, wing.maxZ],
        ]),
        1,
      );
    }
    if (beyond) continue;
    const stripBounds = {
      minX: Math.min(left[0], right[0]) + Math.min(0, dx * mm),
      maxX: Math.max(left[0], right[0]) + Math.max(0, dx * mm),
      minZ: Math.min(left[1], right[1]) + Math.min(0, dz * mm),
      maxZ: Math.max(left[1], right[1]) + Math.max(0, dz * mm),
    };
    let otherId: string | undefined;
    for (const other of scene) {
      if (other === item || other.spec.type === "mousepad") continue;
      for (const part of other.parts) {
        if (part.role !== "base" || !boundsOverlap(part, stripBounds)) continue;
        const distance = Math.max(0, entry(part.corners));
        if (distance < mm - ROUND_OFF) {
          mm = distance;
          otherId = other.id;
        }
      }
    }
    if (mm >= targetMm - TOLERANCE_MM - ROUND_OFF) continue;
    alerts.push({
      code: "keyboardClearance",
      severity: "warning",
      objectId: item.id,
      mm,
      targetMm,
      polygon: mm > 0 ? [left, right, ahead(right, mm), ahead(left, mm)] : [],
      ...(otherId ? { otherId } : {}),
    });
  }
  return alerts;
}
