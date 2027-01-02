/** Procedural monitor. +Z points towards the user and X follows the horizontal screen arc. */
import { BoxGeometry, PlaneGeometry, Vector3, type BufferGeometry } from "three";
import { monitorArcPoint, type MonitorSpec } from "../../core";
import { box, slotGeometry, type SlotGeometry } from "./parts";

// Even subdivision includes the centre and both endpoints at every supported radius.
export const STAND_PLATE_MM = 9;
const SLICES = 40;
const SCREEN_LIFT_MM = 0.32;

/** Bend a slab without changing its depth at the centre, or the UVs of the display. */
function bend(geometry: BufferGeometry, radius: number): BufferGeometry {
  if (!radius) return geometry;
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i);
    const [x, z] = monitorArcPoint(u, radius);
    position.setXYZ(i, x, position.getY(i), position.getZ(i) + z);
    // Inverse transpose of the local arc deformation, including the side walls.
    n.fromBufferAttribute(normal, i);
    n.x = (n.x - Math.sin(u / radius) * n.z) / Math.cos(u / radius);
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return geometry;
}

function housing(
  width: number,
  height: number,
  depth: number,
  y: number,
  z: number,
  rounding: number,
  radius: number,
): BufferGeometry {
  if (!radius) return box(width, height, depth, 0, y, z, rounding, 2);
  // Extra rows at the top and bottom chamfer the corners before the panel is bent.
  const shape = new BoxGeometry(width, height, depth, SLICES, 3, 1);
  const position = shape.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const h = position.getY(i);
    if (Math.abs(h) < height / 3) {
      position.setY(i, Math.sign(h) * (height / 2 - rounding / 2));
    } else if (Math.abs(x) > width / 2 - 0.01) {
      position.setX(i, x - (Math.sign(x) * rounding) / 2);
    }
  }
  return bend(shape.translate(0, y, z), radius);
}

export function monitorGeometries(spec: MonitorSpec): SlotGeometry[] {
  const { base, panel } = spec;
  const {
    visibleArcMm: w,
    visibleHeightMm: h,
    centerYMm: y,
    thicknessMm: d,
    curveRadiusMm: radius,
    bezelMm,
  } = panel;
  const shell = housing(
    w + 2 * bezelMm,
    panel.heightMm,
    d * 0.4,
    y,
    d * 0.3 - SCREEN_LIFT_MM,
    Math.min(6, bezelMm),
    radius,
  );
  const back = housing(w * 0.72, h * 0.72, d * 0.7, y, -d * 0.15, 12, radius);
  const screen = new PlaneGeometry(w, h, radius ? SLICES : 1).translate(0, y, d / 2);
  const slots = [
    slotGeometry("body", [shell, back]),
    slotGeometry("screen", [bend(screen, radius)], "screen"),
  ];
  if (base) {
    slots.push(
      slotGeometry("stand", [
        box(base.widthMm, STAND_PLATE_MM, base.depthMm, 0, STAND_PLATE_MM / 2, 0, 4),
        box(48, y, 28, 0, y / 2 + 7, -d / 2 - 23, 6, 2),
        box(90, 90, 24, 0, base.heightMm - 45, -d / 2 - 5, 6, 2),
      ]),
    );
  }
  return slots;
}
