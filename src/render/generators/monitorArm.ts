import { CylinderGeometry } from "three";
import { armVolumes, type MonitorArmSpec } from "../../core";
import { box, slotGeometry } from "./parts";

function cylinder(diameter: number, height: number, x: number, y: number, z: number) {
  return new CylinderGeometry(diameter / 2, diameter / 2, height, 24).translate(x, y, z);
}

export function monitorArmGeometries(spec: MonitorArmSpec) {
  const { base, clampDeskThicknessMm: t } = spec;
  return [
    slotGeometry("metal", [
      box(base.widthMm, base.heightMm, base.depthMm, 0, base.heightMm / 2, 0),
      box(60, t + 42, 10, 0, -t / 2 - 11, -35),
      // Jaw, screw and pad reach only 36 mm in from the edge, clear of posts and rail.
      box(48, 8, 36, 0, -t - 28, -12),
      cylinder(10, 36, 0, -t - 24, -6),
      cylinder(24, 6, 0, -t - 3, -6),
      ...armVolumes(spec).map(({ shape, width, depth, x, z, bottom, top, angle }) => {
        const height = top - bottom;
        const y = (bottom + top) / 2;
        return shape === "round"
          ? cylinder(width, height, x, y, z)
          : box(width, height, depth, 0, 0, 0).rotateY(-angle).translate(x, y, z);
      }),
    ]),
  ];
}
