import { Matrix4, Vector3 } from "three";
import type { KeyboardSpec } from "../../core";
import { DEG2RAD, mmToM } from "../math/units";
import { box, slotGeometry, type SlotGeometry } from "./parts";

type KeySize = number | [width: number, rows: number];
interface Key {
  x: number;
  row: number;
  width: number;
  rows: number;
  accent: boolean;
}

/** ANSI key units, with separate islands for navigation and the numeric keypad. */
function layout(format: string) {
  const compact = format === "65" || format === "75" || format === "96";
  const functions = format !== "60" && format !== "65";
  const navigation = format === "tkl" || format === "full";
  const pad = format === "96" || format === "full";
  const units = compact ? 16 : navigation ? 18.375 : 15;
  const padX = units + (compact ? 0.25 : 0.375);
  const keys: Key[] = [];
  const ones = (count: number): number[] => Array(count).fill(1);
  function group(row: number, start: number, sizes: KeySize[]) {
    let x = start;
    for (const size of sizes) {
      const [width, rows] = typeof size === "number" ? [size, 1] : size;
      const accent = (row === 0 && x === 0) || width > 1.3 || rows > 1;
      keys.push({ x, row, width, rows, accent });
      x += width;
    }
  }
  if (functions) {
    group(0, 0, [1]);
    for (const x of [2, 6.5, 11]) group(0, x, ones(4));
    if (compact) group(0, 15, [1]);
    if (format === "96") group(0, padX, [1]);
  }
  group(1, 0, [...ones(13), 2]);
  group(2, 0, [1.5, ...ones(12), 1.5]);
  group(3, 0, [1.75, ...ones(11), 2.25]);
  if (compact) {
    for (const row of [1, 2, 3]) group(row, 15, [1]);
    group(4, 0, [2.25, ...ones(10), 1.75, 1, 1]);
    group(5, 0, [1.25, 1.25, 1.25, 6.25, ...ones(6)]);
  } else {
    group(4, 0, [2.25, ...ones(10), 2.75]);
    group(5, 0, [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]);
  }
  if (navigation) {
    for (const row of [0, 1, 2, 5]) group(row, 15.375, ones(3));
    group(4, 16.375, [1]);
  }
  if (pad) {
    group(1, padX, ones(4));
    for (const row of [2, 4]) group(row, padX, [1, 1, 1, [1, 2]]);
    group(3, padX, ones(3));
    group(5, padX, [2, 1]);
  }
  return { keys, units: pad ? padX + 4 : units, functions };
}

export function keyboardGeometries(spec: KeyboardSpec): SlotGeometry[] {
  const { widthMm: w, depthMm: d, heightMm: h, caseMarginMm: margin } = spec;
  const { keys, units, functions } = layout(spec.format);
  if (keys.length !== spec.keys) throw new Error("Keyboard layout differs from catalog");
  const step = (w - margin * 2) / units;
  const gap = functions ? 2 : 0;
  const pitch = (d - margin * 2 - gap) / (functions ? 6 : 5);
  // Leave 3 mm of chassis below the 7 mm exposed portion of the front keycaps.
  const slope = Math.min(Math.tan(spec.tiltDeg * DEG2RAD), (h - 10) / d);
  const angle = Math.atan(slope);
  const cos = Math.cos(angle);
  const capH = 7.6 * cos;
  const firstZ = -d / 2 + margin + pitch / 2;
  const backZ = firstZ - (pitch - 2.8) * 0.41 + (capH * Math.sin(angle)) / 2;
  const top = (z: number) => h - (z - backZ) * slope;

  const plate = box(w, 12, d, 0, 6, 0, 4, 2);
  const vertices = plate.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, (vertices.getY(i) / 12) * (top(vertices.getZ(i)) - 7));
  }
  plate.computeVertexNormals();

  // A single tapered 1 mm keycap. Instances scale it and rotate around their own centre.
  const cap = box(1, 1, 1, 0, 0, 0);
  const corners = cap.getAttribute("position");
  for (let i = 0; i < corners.count; i++) {
    if (corners.getY(i) > 0) {
      corners.setX(i, corners.getX(i) * 0.83);
      corners.setZ(i, corners.getZ(i) * 0.82);
    }
  }
  cap.computeVertexNormals();
  const instances = keys.map(({ x, row, width, rows, accent }) => {
    const cx = -w / 2 + margin + (x + width / 2) * step;
    const cz = firstZ + (row - (functions ? 0 : 1) + (rows - 1) / 2) * pitch + (row ? gap : 0);
    const matrix = new Matrix4()
      .makeRotationX(angle)
      .scale(new Vector3(width * step - 1.6, capH, (rows * pitch - 2.8) / cos))
      .setPosition(mmToM(cx), mmToM(top(cz) - 3.8), mmToM(cz));
    return { matrix, colorSlot: accent ? "accent" : "keycaps" };
  });
  return [slotGeometry("body", [plate]), { ...slotGeometry("keycaps", [cap]), instances }];
}
