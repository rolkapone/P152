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
    const corner = (dx: number, dz: number) =>
      at(centerX + u * dx + v * dz, centerZ - v * dx + u * dz);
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

/** Height above the desk. A pad supports a compatible base only if it covers all four corners. */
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
