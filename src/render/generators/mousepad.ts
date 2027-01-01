import { ExtrudeGeometry, Shape } from "three";
import type { MatSpec } from "../../core";
import { box, slotGeometry, type SlotGeometry } from "./parts";

export function matGeometries(spec: MatSpec): SlotGeometry[] {
  const { widthMm: w, depthMm: d, heightMm: h, cornerMm: radius } = spec;
  if (!radius) return [slotGeometry("surface", [box(w, h, d, 0, h / 2, 0)])];
  // The bevel stays inside the support outline. Circular arcs match the core corner test.
  const bevel = Math.min(0.3, radius / 2);
  const r = radius - bevel;
  const x = w / 2 - radius;
  const z = d / 2 - radius;
  const quarter = Math.PI / 2;
  const path = new Shape();
  path.absarc(x, z, r, 0, quarter, false);
  path.absarc(-x, z, r, quarter, 2 * quarter, false);
  path.absarc(-x, -z, r, 2 * quarter, 3 * quarter, false);
  path.absarc(x, -z, r, 3 * quarter, 4 * quarter, false);
  path.closePath();
  const mat = new ExtrudeGeometry(path, {
    depth: h - 2 * bevel,
    curveSegments: 3,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelThickness: bevel,
    bevelSize: bevel,
  });
  return [slotGeometry("surface", [mat.rotateX(-quarter).translate(0, bevel, 0)])];
}
