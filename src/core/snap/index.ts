import type { DeskSpec } from "../catalog/desk";
import { deskFootprint, deskOutline } from "../geometry/deskFootprint";
import { objectFootprint, type PlacedObject } from "../geometry/objectFootprint";

/** Precompute footprint extents and actual edges once. The caller can supply a
 * scratch point as both arrival side and destination for allocation-free sampling. */
export function createSnap(desk: DeskSpec, { spec, transform }: PlacedObject) {
  const w = desk.widthMm / 2,
    d = desk.depthMm / 2;
  const clamp = spec.type === "monitor-arm";

  const rects = deskFootprint(desk);
  const outline = deskOutline(desk);
  // Walk the perimeter in X/Z order. The winding tells us which side faces the top.
  const edges = outline.map(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length]!;
    const vertical = x === u;
    const a = vertical ? d - z : w + x,
      b = vertical ? d - v : w + u;
    return {
      vertical,
      low: Math.min(a, b),
      high: Math.max(a, b),
      position: vertical ? w + x : d - z,
      sign: vertical ? Math.sign(z - v) : Math.sign(x - u),
    };
  });
  let hw = 0,
    hd = 0;
  for (const part of objectFootprint(spec, { ...transform, x: 0, z: 0 })) {
    if (part.role !== "base") continue;
    for (const [x, z] of part.corners) {
      hw = Math.max(hw, Math.abs(x));
      hd = Math.max(hd, Math.abs(z));
    }
  }
  function axis(vertical: boolean, raw: number, cross: number) {
    let best = Infinity,
      position = 10 * Math.round(raw / 10);
    const along = vertical ? hd : hw;
    for (const edge of edges) {
      if (edge.vertical !== vertical || cross + along < edge.low || cross - along > edge.high)
        continue;
      const target = edge.position + edge.sign * (vertical ? hw : hd);
      const distance = Math.abs(raw - target);
      if (distance <= 5 + 1e-8 && distance < best) {
        best = distance;
        position = Math.round(target);
      }
    }
    return position;
  }
  return (
    rawX: number,
    rawY: number,
    snap: boolean,
    shift: boolean,
    result = { x: 0, y: 0, worldX: transform.x, worldZ: transform.z },
  ) => {
    const enabled = snap && !shift;
    if (clamp) rawY = desk.depthMm - spec.base.depthMm / 2;
    const x = (enabled ? axis(true, rawX, rawY) : Math.round(rawX)) - w;
    const z = clamp ? d - rawY : d - (enabled ? axis(false, rawY, rawX) : Math.round(rawY));
    const lastX = result.worldX,
      lastZ = result.worldZ;
    let best = Infinity,
      arrival = Infinity;
    for (const rect of rects) {
      const u = Math.min(rect.maxX, Math.max(rect.minX, x));
      const v = Math.min(rect.maxZ, Math.max(rect.minZ, z));
      const distance = (x - u) ** 2 + (z - v) ** 2;
      const from = (lastX - u) ** 2 + (lastZ - v) ** 2;
      if (distance < best || (distance === best && from < arrival)) {
        best = distance;
        arrival = from;
        result.worldX = u;
        result.worldZ = v;
      }
    }
    result.x = w + result.worldX;
    result.y = clamp ? desk.depthMm : d - result.worldZ;
    return result;
  };
}
