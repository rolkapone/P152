import type { ObjectSpec } from "../../../core";
// Ordered catalog keys. Bounds, increments, options and defaults stay in the catalog.
export const fields = {
  monitor: ["diagonalIn", "ratio", "curveRadius", "bezel", "depth"],
  keyboard: ["format", "height", "tilt", "caseMargin"],
  "monitor-arm": ["poleHeight", "reach", "clampDeskThickness", "vesa", "maxDiagonalIn"],
  mouse: ["length", "width", "height"],
  mousepad: ["width", "depth", "thickness", "corner"],
  "pc-case": ["width", "height", "depth", "glassSide", "frontPanel", "fans"],
  speakers: ["spacing", "toeIn", "width", "height", "depth"],
  lamp: ["height", "reach", "baseDiameter", "headDiameter", "on"],
  "controller-stand": ["width", "height", "depth", "showController"],
} as const satisfies Record<ObjectSpec["type"], readonly string[]>;
export function hasFields(type: string): type is keyof typeof fields {
  return Object.hasOwn(fields, type);
}
