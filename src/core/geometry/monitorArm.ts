import type { MonitorArmSpec, MonitorSpec } from "../catalog/object";
import { deepFreeze } from "../json/freeze";
import type { Transform } from "../schema/setupV1";

/** Fixed arm, in mm. The traverse follows the line from pole to pivot. */
export function armVolumes(arm: MonitorArmSpec) {
  const { x, y, z } = arm.contact;
  const pivotZ = z - 24;
  return [
    {
      shape: "round",
      x: 0,
      z: 0,
      bottom: arm.base.heightMm,
      top: arm.heightMm,
      width: 32,
      depth: 32,
      angle: 0,
    },
    {
      shape: "box",
      x: x / 2,
      z: pivotZ / 2,
      bottom: y - 16,
      top: y + 16,
      width: Math.hypot(x, pivotZ),
      depth: 24,
      angle: Math.atan2(pivotZ, x),
    },
    { shape: "round", x, z: pivotZ, bottom: y - 16, top: y + 16, width: 32, depth: 32, angle: 0 },
    { shape: "box", x, z: z - 4, bottom: y - 60, top: y + 60, width: 120, depth: 8, angle: 0 },
  ] as const;
}

/** Same derived pose for placement, framing and rendering. Leave the saved stand pose alone. */
export function mountedMonitor(arm: MonitorArmSpec, pose: Transform, monitor: MonitorSpec) {
  const { x, y, z } = arm.contact;
  const depth = z + monitor.panel.thicknessMm / 2;
  const angle = (pose.rotationY * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const spec: MonitorSpec = deepFreeze({
    ...monitor,
    stand: "vesa",
    base: null,
    depthMm: monitor.panel.maxZ - monitor.panel.minZ,
    heightMm: y + monitor.panel.heightMm / 2,
    panel: { ...monitor.panel, centerYMm: y },
  });
  return {
    spec,
    transform: {
      x: pose.x + x * c + depth * s,
      z: pose.z - x * s + depth * c,
      rotationY: pose.rotationY,
    },
  };
}
