import { expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { deskSpec } from "../catalog/desk";
import { objectSpec, type ObjectSpec } from "../catalog/object";
import { createSnap } from "./index";

const catalog = testCatalog();
const rect = deskSpec(catalog.objectTypes.get("desk.rect")!, { width: 1400, depth: 700 })!;
const model = (kind: ObjectSpec["type"], rotationY = 0) => ({
  spec: objectSpec(catalog, kind + ".generic", {})!,
  transform: { x: 0, z: 0, rotationY },
});

it("UX-4/7 prefers the rotated footprint within 5 mm, else the grid in display coordinates", () => {
  const key = createSnap(rect, model("keyboard"));
  expect(key(223, 180, true, false)).toMatchObject({ x: 220 });
  expect(key(703, 180, true, false)).toEqual({ x: 700, y: 180, worldX: 0, worldZ: 170 });
  const stand = createSnap(rect, model("monitor"));
  expect(stand(703, 98, true, false).y).toBe(95);
  expect(stand(703, 100, true, false).y).toBe(95);
  expect(stand(703, 101, true, false).y).toBe(100);
  expect(stand(703, 98, true, true).y).toBe(98);
  expect(stand(703, 98, true, false).y).toBe(95);
  expect(stand(703, 98.4, false, false)).toMatchObject({ x: 703, y: 98 });
  expect(stand(703, 602, true, false).y).toBe(605);
  expect(createSnap(rect, model("monitor", 90))(1302, 340, true, false).x).toBe(1305);
});
it("UX-5 constrains the centre alone at all four edges", () => {
  const key = createSnap(rect, model("keyboard"));
  expect(key(-30, 163, true, false)).toMatchObject({ x: 0, y: 160 });
  expect(key(1432, 137, false, false)).toMatchObject({ x: 1400, y: 137 });
  expect(key(52, -80, false, true)).toMatchObject({ x: 52, y: 0 });
  expect(key(731, 780, true, false)).toMatchObject({ x: 730, y: 700 });
});
it.each(["left", "right"])(
  "UX-5 projects onto the nearest real %s return and retains the arrival side",
  (orientation) => {
    const desk = deskSpec(catalog.objectTypes.get("desk.corner")!, { orientation })!;
    const snap = createSnap(desk, model("monitor"));
    const point = { x: 0, y: 0, worldX: 0, worldZ: 0 };
    const x = (value: number) => (orientation === "left" ? value : 1600 - value);
    expect(snap(x(800), 701, false, false, point)).toMatchObject({ x: x(800), y: 800 });
    expect(snap(x(700), 700, false, false, point)).toMatchObject({ x: x(700), y: 800 });
    expect(snap(x(699), 600, false, false, point)).toMatchObject({ x: x(600), y: 600 });
    expect(snap(x(700), 700, false, false, point)).toMatchObject({ x: x(600), y: 700 });
    expect(snap(x(1100), 898, true, false).y).toBe(895);
    expect(snap(x(200), 898, true, false).y).toBe(900);
  },
);
it("UX-6 fixes the rear clamp including in free mode", () => {
  const arm = createSnap(rect, model("monitor-arm"));
  expect(arm(703, -400, true, true)).toEqual({ x: 703, y: 700, worldX: 3, worldZ: -320 });
  expect(arm(-25, 58, false, false)).toMatchObject({ x: 0, y: 700 });
  expect(arm(1760, 900, true, false)).toMatchObject({ x: 1400, y: 700 });
});
