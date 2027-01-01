import { CylinderGeometry, type BufferGeometry } from "three";
import { lampVolumes, type LampSpec } from "../../core";
import { box, slotGeometry } from "./parts";

export function lampGeometries(spec: LampSpec) {
  const { base, stem, beam, head } = lampVolumes(spec);
  const cylinder = ({ width, x, bottom, top }: typeof base) =>
    new CylinderGeometry(width / 2, width / 2, top - bottom, 24).translate(
      x,
      (top + bottom) / 2,
      0,
    );
  const metal: BufferGeometry[] = [cylinder(base), cylinder(stem)];
  if (beam)
    metal.push(
      box(beam.width, beam.top - beam.bottom, beam.depth, beam.x, (beam.top + beam.bottom) / 2, 0),
    );
  return [
    slotGeometry("body", metal),
    slotGeometry("shade", [cylinder({ ...head, bottom: head.bottom + 2 })]),
    slotGeometry("bulb", [cylinder({ ...head, width: head.width - 8, top: head.bottom + 2 })]),
  ];
}
