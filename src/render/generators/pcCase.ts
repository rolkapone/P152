/** PC enclosure. The fans, vents and board share a single procedural atlas. */
import { CircleGeometry, PlaneGeometry, type BufferGeometry } from "three";
import { isCaseFanCount, type CaseSpec } from "../../core";
import { box, slotGeometry, type SlotGeometry } from "./parts";

type Motif = "vent" | "fan" | "board" | "light";

/** Canvas rows run down, while Three UVs run up. Inset the sample to avoid edge bleed. */
function detail(geometry: BufferGeometry, motif: Motif): BufferGeometry {
  const u = motif === "fan" || motif === "light" ? 0.5 : 0;
  const v = motif === "fan" || motif === "vent" ? 0.5 : 0;
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u + 0.005 + 0.49 * uv.getX(i), v + 0.005 + 0.49 * uv.getY(i));
  }
  return geometry;
}

function facing(geometry: BufferGeometry, sign: number, x: number, y: number, z: number) {
  return geometry.rotateY((sign * Math.PI) / 2).translate(sign * x, y, z);
}

export function caseGeometries(spec: CaseSpec): SlotGeometry[] {
  const { widthMm: w, heightMm: h, depthMm: d, fans, glassSide, frontPanel } = spec;
  // Guard even a manually constructed spec before allocating any geometry.
  if (!isCaseFanCount(fans)) throw new RangeError("Invalid PC fan count");
  const side = w / 2;
  const front = d / 2;
  const sign = glassSide === "left" ? -1 : 1;
  const feet: BufferGeometry[] = [];
  for (const x of [-side + 26, side - 26]) {
    for (const z of [-front + 30, front - 30]) feet.push(box(36, 8, 35, x, 4, z, 3));
  }
  const wall = (x: number) => box(9, h - 29, d - 6, x, (h + 6) / 2, 0, 4);
  const body = [
    box(w, 12.9, d, 0, h - 6.55, 0, 6, 2),
    box(w, 18, d, 0, 17, 0, 7, 2),
    wall(-sign * (side - 4.5)),
    box(w - 3, h - 29, 9, 0, (h + 6) / 2, -front + 4.5, 4),
    box(w - 1, h - 29, 21, 0, (h + 6) / 2, front - 11, 6, 2),
  ];
  const trim = [-59, -33].map((x) => box(17, 0.4, 6, x, h - 0.2, front - 30));
  const ink = [
    detail(
      new PlaneGeometry(w * 0.74, d * 0.68).rotateX(-Math.PI / 2).translate(0, h, -d * 0.1),
      "vent",
    ),
    detail(box(24, 2, 2, 0.28 * w, h - 17, front - 1), "light"),
  ];
  const mesh = frontPanel === "mesh";
  if (mesh)
    ink.push(
      detail(new PlaneGeometry(w - 22, h - 66).translate(0, h / 2 - 4, front - 0.3), "vent"),
    );
  const pitch = Math.min(125, (h - 66) / Math.max(1, fans));
  for (let i = 0; i < fans; i++) {
    const y = h / 2 - 4 + (i - (fans - 1) / 2) * pitch;
    trim.push(box(w - 35, pitch * 0.92, 23, 0, y, front - 33, 4));
    if (mesh)
      ink.push(detail(new CircleGeometry(pitch * 0.48, 36).translate(0, y, front - 0.12), "fan"));
    // Narrow illuminated edges on the fan housings remain visible through the side glass.
    if (glassSide !== "none")
      ink.push(detail(box(2, pitch * 0.8, 2, sign * (side - 17), y, front - 40), "light"));
  }

  const slots: SlotGeometry[] = [];
  if (glassSide === "none") {
    body.push(wall(side - 4.5));
  } else {
    // Scale internal components relative to the reference tower. Keep trim and feet in real mm.
    const sx = w / 210;
    const sy = h / 450;
    const sz = d / 420;
    const cpu = 122 * Math.min(sx, sy, sz);
    ink.push(
      detail(
        facing(new PlaneGeometry(337 * sz, 322 * sy), sign, -side + 13, 268 * sy, -20 * sz),
        "board",
      ),
      detail(
        facing(
          new CircleGeometry(cpu * 0.475, 36),
          sign,
          -30 * sx + cpu / 2 + 0.5,
          317 * sy,
          -52 * sz,
        ),
        "fan",
      ),
      detail(box(2, 2, 227 * sz, sign * 69 * sx, 199 * sy, -56 * sz), "light"),
    );
    body.push(
      box(137 * sx, 47 * sy, 269 * sz, 0, 188 * sy, -52 * sz, 5),
      box(cpu, cpu, cpu, -sign * 30 * sx, 317 * sy, -52 * sz, 4),
    );
    trim.push(box(w - 18, 74 * sy, d - 55, 0, 62 * sy, -18, 4));
    for (let i = 0; i < 3; i++)
      trim.push(box(2, 6 * sy, 137 * sz, sign * 69 * sx, (172 + 8 * i) * sy, -92 * sz));
    for (const z of [52 * sz, 74 * sz]) {
      body.push(box(43 * sx, 134 * sy, 12 * sz, -sign * 70 * sx, 324 * sy, z, 2));
      ink.push(detail(box(3, 118 * sy, 2, -sign * 48 * sx, 324 * sy, z), "light"));
    }
    for (const z of [-front + 10, front - 28])
      trim.push(box(9, h - 39, 15, sign * (side - 6), h / 2 + 5, z, 3));
    slots.push(
      slotGeometry("glass", [facing(new PlaneGeometry(d - 35, h - 39), sign, side, h / 2 + 5, -8)]),
    );
  }
  return [
    slotGeometry("body", body),
    slotGeometry("panel", trim),
    slotGeometry("feet", feet),
    slotGeometry("led", ink, "case-details"),
    ...slots,
  ];
}
