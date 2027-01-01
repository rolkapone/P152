/** Deterministic placement in the desk frame, in mm (US-010, ADR-3D-06). */
import type { DeskSpec } from "../catalog/desk";
import type { ObjectSpec } from "../catalog/object";
import type { Transform } from "../schema/setupV1";
import { deskFootprint, type PointMm, type RectMm } from "./deskFootprint";
import {
  objectFootprint,
  objectSupportHeightMm,
  type FootprintPart,
  type PlacedObject,
} from "./objectFootprint";

// Centres on the 1400 × 700 study. Scale on the main arm, without moving earlier objects.
const STUDY: Record<ObjectSpec["type"], PointMm> = {
  monitor: [45, -220],
  keyboard: [45, 120],
  mouse: [395, 110],
  "pc-case": [-535, -65],
  mousepad: [115, 105],
};
const TOLERANCE = 0.5;
const ROUND_OFF = 1e-7;
type Line = [nx: number, nz: number, offset: number];
type Strip = [nx: number, nz: number, low: number, high: number];

/** Project the rectangle onto a unit separating axis. */
function range(part: FootprintPart, nx: number, nz: number) {
  const values = part.corners.map(([x, z]) => nx * x + nz * z);
  return [Math.min(...values), Math.max(...values)] as const;
}

interface Obstacle {
  owner: PlacedObject;
  part: FootprintPart;
  axes: readonly PointMm[];
}

function obstacles(scene: readonly PlacedObject[]): Obstacle[] {
  return scene.flatMap((owner) => {
    const { spec, transform } = owner;
    const axes: PointMm[] = [
      [1, 0],
      [0, 1],
    ];
    if (transform.rotationY % 90 !== 0) {
      const angle = (transform.rotationY * Math.PI) / 180;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      axes.push([c, -s], [s, c]);
    }
    return objectFootprint(spec, transform, objectSupportHeightMm(owner, scene)).map((part) => ({
      owner,
      part,
      axes,
    }));
  });
}

/**
 * Search the arrangement of contact lines, not a sampled grid. For each SAT axis, the two
 * lines bound the strip of translations where the moving and fixed projections overlap.
 * The table outline, including the notch of an L, also contributes contact lines. A free
 * polygon has a vertex at an intersection, even for an exact fit or a rotated neighbour.
 */
function search(
  zones: readonly RectMm[],
  spec: ObjectSpec,
  preferred: Transform,
  fixed: readonly Obstacle[],
  pads: readonly PlacedObject[],
): Transform | null {
  const moving = objectFootprint(spec, { x: 0, z: 0, rotationY: preferred.rotationY });
  const lines = new Map<string, Line>();
  const line = (nx: number, nz: number, offset: number) =>
    lines.set([nx, nz, offset.toFixed(7)].join(), [nx, nz, offset]);
  line(1, 0, preferred.x);
  line(0, 1, preferred.z);
  for (const part of moving) {
    const [left, right] = range(part, 1, 0);
    const [back, front] = range(part, 0, 1);
    for (const zone of zones) {
      line(1, 0, zone.minX - left);
      line(1, 0, zone.maxX - right);
      line(0, 1, zone.minZ - back);
      line(0, 1, zone.maxZ - front);
    }
  }
  const conflicts = moving.flatMap((part) =>
    fixed.map(({ owner, part: other, axes }) => {
      const strips: Strip[] = axes.map(([nx, nz]) => {
        const [a, b] = range(part, nx, nz);
        const [c, d] = range(other, nx, nz);
        line(nx, nz, c - b);
        line(nx, nz, d - a);
        // Contact on the inside of a mat is legal too. Include its straight edges and
        // the inset at which the whole base clears even its rounded corners.
        const pad =
          spec.type === "mousepad" ? spec : owner.spec.type === "mousepad" ? owner.spec : null;
        if (pad && part.role === "base" && other.role === "base") {
          const low = Math.min(c - a, d - b);
          const high = Math.max(c - a, d - b);
          for (const t of [low, high, (low + high) / 2, low + pad.cornerMm, high - pad.cornerMm])
            line(nx, nz, t);
        }
        return [nx, nz, c - b, d - a];
      });
      return { part, other, owner, strips };
    }),
  );
  const fits = (x: number, z: number) => {
    // Both proposed orientations have axis-aligned edges. Each corner must be in the
    // union, not necessarily on the same arm. The removed corner reaches the outer edges.
    for (const part of moving)
      for (const [dx, dz] of part.corners) {
        if (
          !zones.some(
            (rect) =>
              x + dx >= rect.minX - ROUND_OFF &&
              x + dx <= rect.maxX + ROUND_OFF &&
              z + dz >= rect.minZ - ROUND_OFF &&
              z + dz <= rect.maxZ + ROUND_OFF,
          )
        )
          return false;
      }
    const candidate = { spec, transform: { x, z, rotationY: preferred.rotationY } };
    const lift = pads.length ? objectSupportHeightMm(candidate, pads) : 0;
    for (const { part, other, owner, strips } of conflicts) {
      if (part.maxY + lift <= other.minY + TOLERANCE || part.minY + lift >= other.maxY - TOLERANCE)
        continue;
      if (
        strips.some(([nx, nz, low, high]) => {
          const projection = nx * x + nz * z;
          return projection <= low + TOLERANCE || projection >= high - TOLERANCE;
        })
      )
        continue;
      // In reverse order, a new pad can lift a compatible device without translating it.
      if (spec.type === "mousepad" && objectSupportHeightMm(owner, [candidate]) >= spec.heightMm)
        continue;
      return false;
    }
    return true;
  };
  if (fits(preferred.x, preferred.z)) return preferred;
  const edges = [...lines.values()];
  let best: Transform | null = null;
  let distance = Infinity;
  for (let i = 0; i < edges.length; i++) {
    const [a, b, c] = edges[i]!;
    for (let j = 0; j < i; j++) {
      const [d, e, f] = edges[j]!;
      const determinant = a * e - b * d;
      if (Math.abs(determinant) < 1e-10) continue;
      const x = (c * e - b * f) / determinant;
      const z = (a * f - c * d) / determinant;
      const score = (preferred.x - x) ** 2 + (preferred.z - z) ** 2;
      if (score < distance && fits(x, z)) {
        distance = score;
        best = { x, z, rotationY: preferred.rotationY };
      }
    }
  }
  return best;
}

export function placeObject(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
): Transform {
  const zones = deskFootprint(desk);
  const main = zones[0]!;
  const center = (main.minZ + main.maxZ) / 2;
  const [x, z] = STUDY[spec.type];
  // Keep the screen towards the rear on shallow arms. Shrinking its offset on a 600 mm
  // arm would leave 393 mm in front of the base for a 400 mm mat.
  const depth = main.maxZ - main.minZ;
  const preferred = {
    x: (x * desk.widthMm) / 1400,
    z: center + (z * (spec.type === "monitor" ? Math.max(depth, 700) : depth)) / 700,
    rotationY: 0,
  };
  const fixed = obstacles(scene);
  const pads = scene.filter((item) => item.spec.type === "mousepad");
  const rotationY = desk.shape === "corner" && desk.orientation === "left" ? 90 : -90;
  return (
    search(zones, spec, preferred, fixed, pads) ??
    search(zones, spec, { ...preferred, rotationY }, fixed, pads) ?? {
      x: 0,
      z: center,
      rotationY: 0,
    }
  );
}
