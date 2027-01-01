import { type ControllerStandSpec } from "../../core";
import { box, slotGeometry } from "./parts";

export function controllerStandGeometries(spec: ControllerStandSpec) {
  const { widthMm: w, depthMm: d, heightMm: h } = spec;
  const column = box(w * 0.55, h - 10, d * 0.2, 0, (h + 10) / 2, -d * 0.25);
  const vertices = column.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) > h / 2) vertices.setX(i, vertices.getX(i) * 0.65);
  }
  column.computeVertexNormals();
  const shelf = h * 0.38;
  const hooks = [-w * 0.19, w * 0.19].flatMap((x) => [
    box(w * 0.1, 8, d * 0.5, x, shelf - 4, d * 0.05, 2),
    box(w * 0.1, h * 0.13, d * 0.08, x, shelf + h * 0.065, d * 0.26, 2),
  ]);
  const slots = [
    slotGeometry("body", [box(w, 10, d - 1, 0, 5, -0.5, 5), column, ...hooks]),
    slotGeometry("led", [box(12, 2, 2, 0, 5, d / 2 - 1)]),
  ];
  // A plain rounded block resting on both hooks, without controls or branding.
  if (spec.showController)
    slots.push(
      slotGeometry("accent", [
        box(w * 0.92, h * 0.43, d * 0.37, 0, shelf + h * 0.215, d * 0.035, 9, 2),
      ]),
    );
  return slots;
}
