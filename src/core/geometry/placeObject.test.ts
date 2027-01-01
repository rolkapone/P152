import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { deskSpec, type DeskSpec } from "../catalog/desk";
import { objectSpec, type ObjectSpec } from "../catalog/object";
import type { ParamValue } from "../schema/setupV1";
import { isOnDesk } from "./deskFootprint";
import { objectFootprint, objectSupportHeightMm, type PlacedObject } from "./objectFootprint";
import { placeObject } from "./placeObject";

const catalog = testCatalog();
const rect = (width = 1400, depth = 700) =>
  deskSpec(catalog.objectTypes.get("desk.rect")!, { width, depth })!;
const corner = (orientation: string, depth = 1400) =>
  deskSpec(catalog.objectTypes.get("desk.corner")!, { orientation, depth })!;
const model = (kind: ObjectSpec["type"], params: Record<string, ParamValue> = {}) =>
  objectSpec(catalog, kind + ".generic", params)!;
const at = (spec: ObjectSpec, x: number, z: number, rotationY = 0): PlacedObject => ({
  spec,
  transform: { x, z, rotationY },
});
const mat = model("mousepad");
const mouse = model("mouse");

function expectOnSurface(desk: DeskSpec, item: PlacedObject) {
  for (const part of objectFootprint(item.spec, item.transform))
    for (const [x, z] of part.corners)
      expect(isOnDesk(desk, Math.round(x * 1e6) / 1e6, Math.round(z * 1e6) / 1e6)).toBe(true);
}

describe("free positions and support (US-010)", () => {
  it.each(["left", "right"])("uses the actual L with the wing on the %s", (side) => {
    const desk = corner(side);
    const models = [model("monitor"), model("keyboard"), mouse, model("pc-case"), mat];
    for (const order of [models, models.toReversed()]) {
      const placed: PlacedObject[] = [];
      for (const spec of order) {
        const transform = placeObject(desk, spec, placed);
        expectOnSurface(desk, { spec, transform });
        placed.push({ spec, transform });
      }
      for (const item of placed) {
        const supported = item.spec.type === "keyboard" || item.spec.type === "mouse";
        expect(objectSupportHeightMm(item, placed)).toBe(supported ? 4 : 0);
      }
    }
  });

  it.each(["left", "right"])(
    "uses a quarter turn into the %s wing only when face-on fails",
    (side) => {
      const desk = corner(side, 1500);
      const filledArm = at(model("mousepad", { width: 1600, depth: 600, corner: 0 }), 0, -450);
      const transform = placeObject(desk, mat, [filledArm]);
      expect(transform.rotationY).toBe(side === "left" ? 90 : -90);
      expect(transform.z).toBeCloseTo(300);
      expectOnSurface(desk, { spec: mat, transform });
      expect(placeObject(desk, mat, []).rotationY).toBe(0);
    },
  );

  it("finds the exact 65 mm channel between three towers on a small desk", () => {
    const tower = model("pc-case", { width: 245, depth: 500 });
    const transform = placeObject(
      rect(800, 500),
      mouse,
      [-277.5, -32.5, 277.5].map((x) => at(tower, x, 0)),
    );
    expect(transform.x).toBeCloseTo(122.5);
    expect(transform.rotationY).toBe(0);
  });

  it("distinguishes overlapping bounding boxes from actual contact with a rotated keyboard", () => {
    const keyboard = model("keyboard");
    const wanted = { x: 395, z: 110, rotationY: 0 };
    expect(placeObject(rect(), mouse, [at(keyboard, 270, -15, 45)])).toEqual(wanted);
    const closer = at(keyboard, 305, 20, 45);
    const chosen = placeObject(rect(), mouse, [closer]);
    expect(chosen).not.toEqual(wanted);
    expect((chosen.x - 305 + chosen.z - 20) / Math.SQRT2).toBeCloseTo(70 + 92.5 / Math.SQRT2);
  });

  it("permits a mouse under the panel but rejects a tower that hits it", () => {
    const display = model("monitor");
    expect(placeObject(rect(), mouse, [at(display, 195, 110)])).toEqual({
      x: 395,
      z: 110,
      rotationY: 0,
    });
    expect(placeObject(rect(), model("pc-case"), [at(display, -245, -65)])).not.toEqual({
      x: -535,
      z: -65,
      rotationY: 0,
    });
  });

  it("accepts complete mat support in both orders and rejects partial support", () => {
    const device = at(mouse, 395, 110);
    const partial = at(mat, -40, 105);
    expect(placeObject(rect(), mouse, [partial])).not.toEqual(device.transform);
    const covered = at(mat, 115, 105);
    expect(placeObject(rect(), mouse, [covered])).toEqual(device.transform);
    expect(placeObject(rect(), mat, [device])).toEqual(covered.transform);
    expect(placeObject(rect(), mat, [at(model("pc-case"), 395, 110)])).not.toEqual(
      covered.transform,
    );
    const noSupport = { ...mat, canSupport: [] };
    expect(placeObject(rect(), noSupport, [device])).not.toEqual(covered.transform);
  });

  it("falls back to the main arm centre or rectangle centre only after exhausting the surface", () => {
    for (const side of ["left", "right"]) {
      const full = at(model("mousepad", { width: 1600, depth: 600, corner: 0 }), 0, -400);
      expect(placeObject(corner(side), mat, [full])).toEqual({ x: 0, z: -400, rotationY: 0 });
    }
    expect(placeObject(rect(800, 500), mat, [])).toEqual({ x: 0, z: 0, rotationY: 0 });
    expect(placeObject(rect(800, 1000), mat, []).rotationY).toBe(-90);
    expect(placeObject(rect(), mat, [at(mat, 115, 105)])).toEqual({ x: 0, z: 0, rotationY: 0 });
  });
});
