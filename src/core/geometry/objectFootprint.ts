/** Oriented rectangles and height intervals in the desk frame (ADR-3D-06). All lengths in mm. */
import type { ObjectSpec } from "../catalog/object";
import type { Transform } from "../schema/setupV1";
import type { PointMm } from "./deskFootprint";
import { armVolumes } from "./monitorArm";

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
  ): FootprintPart => {
    const x = width / 2;
    return {
      role,
      corners: [at(-x, back), at(x, back), at(x, front), at(-x, front)],
      minY: supportHeightMm + bottom,
      maxY: supportHeightMm + top,
    };
  };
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
      const u = Math.cos(angle);
      const v = Math.sin(angle);
      const corner = (dx: number, dz: number) => at(x + u * dx - v * dz, z + v * dx + u * dz);
      const w = width / 2;
      const d = depth / 2;
      out.push({
        role: "overhang",
        corners: [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)],
        minY: supportHeightMm + bottom,
        maxY: supportHeightMm + top,
      });
    }
  }
  return out;
}

/** Height above the desk. A pad supports a compatible base only if it covers all four corners. */
export function objectSupportHeightMm(item: PlacedObject, scene: readonly PlacedObject[]): number {
  const { spec, transform } = item;
  if (!spec.restsOn.includes("mousepad")) return 0;
  const base = objectFootprint(spec, transform).find((part) => part.role === "base");
  if (!base) return 0;
  const required = spec.type === "monitor" ? "monitor-stand" : spec.type;
  let height = 0;
  for (const { spec: pad, transform: pose } of scene) {
    if (pad.type !== "mousepad" || !pad.canSupport.includes(required)) continue;
    // Test in the pad's local frame, accounting for its rounded corners and round-off.
    const c = Math.cos(pose.rotationY * DEGREES);
    const s = Math.sin(pose.rotationY * DEGREES);
    const r = pad.cornerMm;
    const covered = base.corners.every(([x, z]) => {
      const dx = x - pose.x;
      const dz = z - pose.z;
      const u = Math.max(0, Math.abs(dx * c - dz * s) - pad.widthMm / 2 + r);
      const v = Math.max(0, Math.abs(dx * s + dz * c) - pad.depthMm / 2 + r);
      return Math.hypot(u, v) <= r + 1e-8;
    });
    if (covered) height = Math.max(height, pad.heightMm);
  }
  return height;
}
