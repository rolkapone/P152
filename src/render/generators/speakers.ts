import { CylinderGeometry, type BufferGeometry } from "three";
import { cabinetPoses, type SpeakersSpec } from "../../core";
import { box, slotGeometry } from "./parts";

export function speakersGeometries(spec: SpeakersSpec) {
  const { widthMm: w, depthMm: d, heightMm: h } = spec;
  const size = Math.min(w, h * 0.6);
  const pair = (build: () => BufferGeometry[]) =>
    cabinetPoses(spec).flatMap(({ x, turn }) =>
      build().map((piece) => piece.rotateY(turn).translate(x, 0, 0)),
    );
  const driver = (radius: number, y: number) =>
    new CylinderGeometry(radius, radius, 5, 24).rotateX(Math.PI / 2).translate(0, y, d / 2 - 2.5);
  return [
    slotGeometry(
      "body",
      pair(() => [box(w, h, d - 6, 0, h / 2, -3, 14, 2)]),
    ),
    slotGeometry(
      "baffle",
      pair(() => [box(w - 12, h - 12, 9, 0, h / 2, d / 2 - 5.5, 4)]),
    ),
    slotGeometry(
      "driver",
      pair(() => [driver(size * 0.16, h * 0.755), driver(size * 0.35, h * 0.345)]),
    ),
    slotGeometry(
      "led",
      pair(() => [box(5, 2, 2, 0, 10, d / 2 - 1)]),
    ),
  ];
}
