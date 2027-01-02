/** Oriented rectangles and height intervals in the desk frame (ADR-3D-06). All lengths in mm. */
import type { ObjectSpec } from "../catalog/object";
import type { Transform } from "../schema/setupV1";
import type { PointMm } from "./deskFootprint";
import { armVolumes } from "./monitorArm";
import { cabinetPoses, lampVolumes } from "./accessories";

export interface FootprintPart {
  readonly role: "base" | "overhang";
  readonly corners: readonly PointMm[];
  readonly minY: number;
  readonly maxY: number;
}

export interface PlacedObject {
  readonly spec: ObjectSpec;
  readonly transform: Readonly<Transform>;
}

const ORIGIN = { x: 0, z: 0, rotationY: 0 };
const DEGREES = Math.PI / 180;

/** +Y rotation turns the front (+Z) towards the user's right (+X). */
export function objectFootprint(
  spec: ObjectSpec,
  transform: Readonly<Transform> = ORIGIN,
  supportHeightMm = 0,
): readonly FootprintPart[] {
  const c = Math.cos(transform.rotationY * DEGREES);
  const s = Math.sin(transform.rotationY * DEGREES);
  const at = (x: number, z: number): PointMm => [
    transform.x + c * x + s * z,
    transform.z - s * x + c * z,
  ];
  const part = (
    role: FootprintPart["role"],
    width: number,
    back: number,
    front: number,
    bottom: number,
    top: number,
    centerX = 0,
    turn = 0,
    centerZ = 0,
  ): FootprintPart => {
    const x = width / 2;
    const u = Math.cos(turn);
    const v = Math.sin(turn);
    const corner = (dx: number, dz: number): PointMm =>
      spec.type === "monitor-arm" && role === "base"
        ? [transform.x + dx, transform.z + dz]
        : at(centerX + u * dx + v * dz, centerZ - v * dx + u * dz);
    return {
      role,
      corners: [corner(-x, back), corner(x, back), corner(x, front), corner(-x, front)],
      minY: supportHeightMm + bottom,
      maxY: supportHeightMm + top,
    };
  };
  if (spec.type === "speakers") {
    const d = spec.depthMm / 2;
    return cabinetPoses(spec).map(({ x, turn }) =>
      part("base", spec.widthMm, -d, d, 0, spec.heightMm, x, turn),
    );
  }
  if (spec.type === "lamp") {
    const { base, stem, beam, head } = lampVolumes(spec);
    return [base, stem, ...(beam ? [beam] : []), head].map(({ x, width, depth, bottom, top }) =>
      part(bottom === 0 ? "base" : "overhang", width, -depth / 2, depth / 2, bottom, top, x),
    );
  }
  const base = spec.type === "monitor" || spec.type === "monitor-arm" ? spec.base : spec;
  const out: FootprintPart[] = [];
  if (base) {
    const d = base.depthMm / 2;
    out.push(part("base", base.widthMm, -d, d, 0, base.heightMm));
  }
  if (spec.type === "monitor") {
    const { minZ, maxZ, heightMm } = spec.panel;
    out.push(part("overhang", spec.widthMm, minZ, maxZ, spec.heightMm - heightMm, spec.heightMm));
  }
  if (spec.type === "monitor-arm") {
    for (const { width, depth, x, z, bottom, top, angle } of armVolumes(spec)) {
      out.push(part("overhang", width, -depth / 2, depth / 2, bottom, top, x, -angle, z));
    }
  }
  return out;
}

/** Height used by automatic placement. A pad supports a compatible base only if it covers all
 * four corners. To draw an object, use `objectRestHeightMm`. */
export function objectSupportHeightMm(
  item: PlacedObject,
  scene: readonly PlacedObject[],
  localBase?: readonly PointMm[],
): number {
  const { spec, transform } = item;
  if (!spec.restsOn.includes("mousepad")) return 0;
  const base =
    localBase ??
    objectFootprint(spec, { ...transform, x: 0, z: 0 }).find((part) => part.role === "base")
      ?.corners;
  if (!base) return 0;
  const required = spec.type === "monitor" ? "monitor-stand" : spec.type;
  let height = 0;
  for (const { spec: pad, transform: pose } of scene) {
    if (pad.type !== "mousepad" || !pad.canSupport.includes(required)) continue;
    // Test in the pad's local frame, accounting for its rounded corners and round-off.
    const c = Math.cos(pose.rotationY * DEGREES);
    const s = Math.sin(pose.rotationY * DEGREES);
    const r = pad.cornerMm;
    let covered = true;
    for (const [x, z] of base) {
      const dx = x + transform.x - pose.x;
      const dz = z + transform.z - pose.z;
      const u = Math.max(0, Math.abs(dx * c - dz * s) - pad.widthMm / 2 + r);
      const v = Math.max(0, Math.abs(dx * s + dz * c) - pad.depthMm / 2 + r);
      if (Math.hypot(u, v) > r + 1e-8) {
        covered = false;
        break;
      }
    }
    if (covered) height = Math.max(height, pad.heightMm);
  }
  return height;
}

/** Ground outlines around the object's own centre, turned but not translated. */
export function localBases({ spec, transform }: PlacedObject): readonly (readonly PointMm[])[] {
  // A clamp grips the top itself, and a mat always lies flat on the desk.
  if (spec.type === "monitor-arm" || spec.type === "mousepad") return [];
  return objectFootprint(spec, { ...transform, x: 0, z: 0 })
    .filter((part) => part.role === "base")
    .map((part) => part.corners);
}

/** Height above the desk at which an object is drawn: on top of any mat it touches, even
 * across the edge, so that nothing sinks into the mat whatever the user does. */
export function objectRestHeightMm(
  item: PlacedObject,
  scene: readonly PlacedObject[],
  bases = localBases(item),
): number {
  let height = 0;
  for (const { spec: pad, transform: pose } of scene) {
    if (pad.type !== "mousepad" || pad.heightMm <= height) continue;
    const c = Math.cos(pose.rotationY * DEGREES);
    const s = Math.sin(pose.rotationY * DEGREES);
    const x = item.transform.x - pose.x;
    const z = item.transform.z - pose.z;
    const touches = bases.some((base) =>
      overlapsRounded(
        base.map(([u, v]): PointMm => [(u + x) * c - (v + z) * s, (u + x) * s + (v + z) * c]),
        pad.widthMm / 2,
        pad.depthMm / 2,
        pad.cornerMm,
      ),
    );
    if (touches) height = pad.heightMm;
  }
  return height;
}

const TOUCH = 1e-6;

/** A rounded rectangle is two crossed rectangles and four discs. Mere edge contact is no overlap. */
function overlapsRounded(polygon: readonly PointMm[], w: number, d: number, r: number): boolean {
  if (overlapsRect(polygon, w, d - r) || overlapsRect(polygon, w - r, d)) return true;
  return polygon.some(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length]!;
    const ux = bx - ax;
    const uz = bz - az;
    const length = ux * ux + uz * uz;
    return [-1, 1].some((sx) =>
      [-1, 1].some((sz) => {
        const px = sx * (w - r) - ax;
        const pz = sz * (d - r) - az;
        const t = Math.min(1, Math.max(0, (px * ux + pz * uz) / length));
        return Math.hypot(px - t * ux, pz - t * uz) < r - TOUCH;
      }),
    );
  });
}

/** Separating axes between a convex polygon and a centred, axis-aligned rectangle. */
function overlapsRect(polygon: readonly PointMm[], w: number, d: number): boolean {
  const axes: PointMm[] = [
    [1, 0],
    [0, 1],
    ...polygon.map(([ax, az], i): PointMm => {
      const [bx, bz] = polygon[(i + 1) % polygon.length]!;
      const length = Math.hypot(bx - ax, bz - az);
      return [(az - bz) / length, (bx - ax) / length];
    }),
  ];
  return axes.every(([nx, nz]) => {
    const reach = Math.abs(nx) * w + Math.abs(nz) * d - TOUCH;
    const along = polygon.map(([x, z]) => nx * x + nz * z);
    return Math.min(...along) < reach && Math.max(...along) > -reach;
  });
}
