import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { objectSpec } from "../catalog/object";
import type { ParamValue } from "../schema/setupV1";
import {
  objectFootprint,
  objectRestHeightMm,
  objectSupportHeightMm,
  type PlacedObject,
} from "./objectFootprint";

function placed(
  type: string,
  x = 0,
  z = 0,
  rotationY = 0,
  params: Record<string, ParamValue> = {},
): PlacedObject {
  const spec = objectSpec(testCatalog(), `${type}.generic`, params);
  if (!spec) throw new Error(`Invalid test case: ${type}`);
  return { spec, transform: { x, z, rotationY } };
}

describe("footprints in desk coordinates", () => {
  it("separates the monitor stand from the overhanging panel", () => {
    const [stand, panel] = objectFootprint(placed("monitor").spec);
    expect(stand).toEqual({
      role: "base",
      minY: 0,
      maxY: 327,
      corners: [
        [-130, -95],
        [130, -95],
        [130, 95],
        [-130, 95],
      ],
    });
    expect(panel?.role).toBe("overhang");
    expect(panel?.minY).toBeCloseTo(108.89, 2);
    expect(panel?.maxY).toBeCloseTo(459.11, 2);
    expect(panel?.corners[0]?.[1]).toBe(-20);
    expect(panel?.corners[2]?.[1]).toBe(20);
  });

  it.each(["none", "vesa"])("omits the base and pad support for %s", (stand) => {
    const item = placed("monitor", 0, 0, 0, { stand });
    expect(objectFootprint(item.spec).map((part) => part.role)).toEqual(["overhang"]);
    expect(objectSupportHeightMm(item, [placed("mousepad")])).toBe(0);
  });

  it("rotates all four corners around the support centre before translating them", () => {
    const keyboard = placed("keyboard", 10, 5, 90);
    const part = objectFootprint(keyboard.spec, keyboard.transform, 4)[0]!;
    expect(part.corners.map(([x, z]) => [Math.round(x), Math.round(z)])).toEqual([
      [-60, 225],
      [-60, -215],
      [80, -215],
      [80, 225],
    ]);
    expect(part).toMatchObject({ role: "base", minY: 4, maxY: 32 });
  });

  it("derives support in either order on the reference desk, without moving existing objects", () => {
    const items = [
      placed("monitor", 45, -220),
      placed("pc-case", -535, -65),
      placed("keyboard", 45, 120),
      placed("mouse", 395, 110),
      placed("mousepad", 115, 105),
    ];
    for (const order of [items, items.toReversed()]) {
      expect(items.map((item) => objectSupportHeightMm(item, order))).toEqual([0, 0, 4, 4, 0]);
    }
    expect(
      objectSupportHeightMm(placed("pc-case"), [placed("mousepad", 0, 0, 0, { depth: 600 })]),
    ).toBe(0);
    expect(objectSupportHeightMm(placed("monitor"), [placed("mousepad")])).toBe(4);
  });

  it("checks the rotated pad outline including edge contact and rounded corners", () => {
    const key = placed("keyboard", 120, 45, 90);
    expect(objectSupportHeightMm(key, [placed("mousepad", 120, 45)])).toBe(0);
    expect(objectSupportHeightMm(key, [placed("mousepad", 120, 45, 90)])).toBe(4);
    const monitor = placed("monitor", 0, 0, 37, { standBaseD: 200 });
    const pad = (corner: number) =>
      placed("mousepad", 0, 0, 37, { width: 260, depth: 200, corner });
    expect(objectSupportHeightMm(monitor, [pad(0)])).toBe(4);
    expect(objectSupportHeightMm(monitor, [pad(8)])).toBe(0);
  });

  it("draws any object touching a mat on top of it, but not one merely alongside", () => {
    const mat = placed("mousepad", 0, 0, 0, { width: 400, depth: 400, corner: 20 });
    const rest = (x: number, z: number, turn = 0) =>
      objectRestHeightMm(placed("pc-case", x, z, turn, { width: 200, depth: 400 }), [mat]);
    expect(rest(0, 0)).toBe(4);
    expect(rest(299, 0)).toBe(4);
    expect(rest(300, 0)).toBe(0);
    // Across the whole mat, with no corner of either one inside the other.
    expect(rest(0, 0, 90)).toBe(4);
    expect(rest(399, 0, 90)).toBe(4);
    expect(rest(400, 0, 90)).toBe(0);
    // The square corners would meet, the rounded one (20 mm) leaves a gap of 5.9 mm.
    expect(rest(298, 398)).toBe(0);
    expect(rest(293, 393)).toBe(4);
    // A mat never climbs on another one, and a clamp holds the top itself.
    expect(objectRestHeightMm(placed("mousepad"), [mat])).toBe(0);
    expect(objectRestHeightMm(placed("monitor-arm"), [mat])).toBe(0);
  });
});
