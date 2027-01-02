import { CylinderGeometry } from "three";
import { armVolumes, type MonitorArmSpec } from "../../core";
import { box, slotGeometry } from "./parts";

function cylinder(diameter: number, height: number, x: number, y: number, z: number) {
  return new CylinderGeometry(diameter / 2, diameter / 2, height, 24).translate(x, y, z);
}

export function monitorArmGeometries(spec: MonitorArmSpec) {
  const { base, clampDeskThicknessMm: t } = spec;
  const clamp = [
    box(base.widthMm, base.heightMm, base.depthMm, 0, base.heightMm / 2, 0),
    box(60, t + 42, 10, 0, -t / 2 - 11, -35),
    // Jaw, screw and pad reach only 36 mm in from the edge, clear of posts and rail.
    box(48, 8, 36, 0, -t - 28, -12),
    cylinder(10, 36, 0, -t - 24, -6),
    cylinder(24, 6, 0, -t - 3, -6),
  ];
  const first = clamp.reduce((n, part) => n + part.index!.count, 0);
  const slot = slotGeometry("metal", [
    ...clamp,
    ...armVolumes(spec).map(({ shape, width, depth, x, z, bottom, top, angle }) => {
      const height = top - bottom;
      const y = (bottom + top) / 2;
      return shape === "round"
        ? cylinder(width, height, x, y, z)
        : box(width, height, depth, 0, 0, 0).rotateY(-angle).translate(x, y, z);
    }),
  ]);
  // Keep the original single draw. Rotate only the vertices above the shoe, always
  // from their rest coordinates so cancelling a long gesture restores them exactly.
  const attributes = ["position", "normal"].map((key) => {
    const attr = slot.geometry.getAttribute(key);
    return { attr, rest: attr.array.slice() };
  });
  let current = 0;
  function swivel(angle: number) {
    if (angle === current) return;
    current = angle;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (const { attr, rest } of attributes) {
      for (let i = first * 3; i < rest.length; i += 3) {
        const x = rest[i]!,
          z = rest[i + 2]!;
        attr.array[i] = x * c + z * s;
        attr.array[i + 2] = z * c - x * s;
      }
      attr.needsUpdate = true;
    }
    if (slot.geometry.boundingBox) slot.geometry.computeBoundingBox();
    slot.geometry.computeBoundingSphere();
  }
  return [{ ...slot, swivel }];
}
