import type { LampSpec, SpeakersSpec } from "../catalog/object";
import type { RectMm } from "./deskFootprint";
import type { FootprintPart } from "./objectFootprint";

/** Intersect the translations keeping all accessory corners on a rectangular desk. */
export function accessoryTranslations(
  desk: RectMm,
  parts: readonly FootprintPart[],
  epsilon: number,
) {
  let minX = -Infinity,
    maxX = Infinity,
    minZ = -Infinity,
    maxZ = Infinity;
  for (const part of parts) {
    for (const [x, z] of part.corners) {
      minX = Math.max(minX, desk.minX - x - epsilon);
      maxX = Math.min(maxX, desk.maxX - x + epsilon);
      minZ = Math.max(minZ, desk.minZ - z - epsilon);
      maxZ = Math.min(maxZ, desk.maxZ - z + epsilon);
    }
  }
  return {
    contains: (x: number, z: number) => x >= minX && x <= maxX && z >= minZ && z <= maxZ,
    // A contact line must cross the box's projection onto its normal.
    intersects: ([a, b, c]: readonly [number, number, number]) =>
      c >= a * (a < 0 ? maxX : minX) + b * (b < 0 ? maxZ : minZ) - epsilon &&
      c <= a * (a < 0 ? minX : maxX) + b * (b < 0 ? minZ : maxZ) + epsilon,
  };
}

/** Local Y rotations in radians, applied before translation to each cabinet centre. */
export function cabinetPoses({ spacingMm, toeInDeg }: SpeakersSpec) {
  const turn = (toeInDeg * Math.PI) / 180;
  return [
    { x: -spacingMm / 2, turn },
    { x: spacingMm / 2, turn: -turn },
  ];
}

export function lampVolumes({ widthMm, heightMm: h, reachMm: r, headDiameterMm }: LampSpec) {
  const disc = (x: number, width: number, bottom: number, top: number) => ({
    x,
    width,
    depth: width,
    bottom,
    top,
  });
  return {
    base: disc(0, widthMm, 0, 12),
    stem: disc(0, 16, 12, h - 12),
    beam: r > 0 ? { x: -r / 2, width: r, depth: 16, bottom: h - 28, top: h - 12 } : null,
    head: disc(-r, headDiameterMm, h - 60, h),
  };
}
