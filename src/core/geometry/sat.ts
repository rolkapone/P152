import type { PointMm } from "./deskFootprint";
import type { FootprintPart } from "./objectFootprint";

export const TOLERANCE_MM = 0.5;

/** Project the rectangle onto a unit separating axis. */
export function range(part: FootprintPart, nx: number, nz: number) {
  let min = Infinity,
    max = -Infinity;
  for (const [x, z] of part.corners) {
    const t = nx * x + nz * z;
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  return [min, max] as const;
}

/** Axes in addition to X and Z. Cabinets and the arm can turn independently. */
export function partAxes(part: FootprintPart): PointMm[] {
  const [x, z] = part.corners[0]!;
  const dx = part.corners[1]![0] - x;
  const dz = part.corners[1]![1] - z;
  if (Math.abs(dx) < 1e-7 || Math.abs(dz) < 1e-7) return [];
  const length = Math.hypot(dx, dz);
  return [
    [dx / length, dz / length],
    [-dz / length, dx / length],
  ];
}
