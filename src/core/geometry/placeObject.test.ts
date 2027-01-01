import { assert, describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { deskSpec, type DeskSpec } from "../catalog/desk";
import { objectSpec, type ObjectSpec } from "../catalog/object";
import type { ParamValue } from "../schema/setupV1";
import { isOnDesk } from "./deskFootprint";
import { objectFootprint, objectSupportHeightMm, type PlacedObject } from "./objectFootprint";
import { placeObject, planAddition } from "./placeObject";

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

describe("monitor rows (US-010)", () => {
  const display = model("monitor");

  it("uses the actual panel widths and allows a low device under a moved panel", () => {
    const small = model("monitor", { diagonalIn: 24 });
    const first = at(small, 45, -220);
    const scene = [first, at(mouse, -520, -220)];
    const plan = planAddition(rect(), display, scene)!;
    expect(plan.shifts.get(0)).toBeCloseTo(45 - display.widthMm / 2 - 5);
    expect(plan.transform.x).toBeCloseTo(45 + small.widthMm / 2 + 5);
    expect(plan.transform.z).toBe(-220);
    expect(first.transform.x).toBe(45);
  });

  it("uses a free spot farther along the row before shifting the existing screen", () => {
    const first = at(display, -450, -220);
    const tower = at(model("pc-case"), 0, -100);
    const plan = planAddition(rect(1600), display, [first, tower])!;
    expect(plan.shifts.size).toBe(0);
    expect(plan.transform.x).toBeCloseTo(105 + display.widthMm / 2);
    expect(plan.transform.z).toBe(-220);
  });

  it("leaves the first monitor in place if only a smaller free gap is available", () => {
    const first = at(display, 55, -220);
    const plan = planAddition(rect(1740), display, [first])!;
    expect(plan.shifts.size).toBe(0);
    expect(plan.transform.x).toBeLessThanOrEqual(55 - display.widthMm);
    expectOnSurface(rect(1740), { spec: display, transform: plan.transform });
  });

  it("inserts on the left when only the existing standless panel can clear a mouse on the right", () => {
    const panel = at(model("monitor", { stand: "none" }), 45, -220);
    const plan = planAddition(rect(), display, [panel, at(mouse, 350, -220)])!;
    expect(plan.transform.x).toBeCloseTo(45 - display.widthMm / 2 - 5);
    expect(plan.shifts.get(0)).toBeCloseTo(45 + display.widthMm / 2 + 5);
  });

  it("rejects a wing hidden behind the full width of a rear row", () => {
    const desk = corner("right");
    const row = [at(display, -450, -605), at(display, 490, -605)];
    expect(planAddition(desk, display, row)).toBeNull();
  });
});

describe("tower visibility (US-010)", () => {
  const display = model("monitor");
  const tower = model("pc-case");

  it("checks a tower well in front of the panel when adding either monitor", () => {
    const front = at(tower, -300, 135);
    const first = planAddition(rect(), display, [front])!;
    expect(first.transform.x).toBeCloseTo(-300 + 105 + display.widthMm / 2);
    expect(planAddition(rect(), display, [front, at(display, 140, -220)])).toBeNull();
  });

  it("permits a tower behind the screen even when their widths overlap", () => {
    const plan = planAddition(rect(800, 1000), tower, [at(display, 0, 200)])!;
    expect(plan.shifts.size).toBe(0);
    expect(plan.transform.z + 210).toBeLessThanOrEqual(200 - 20);
    expectOnSurface(rect(800, 1000), { spec: tower, transform: plan.transform });
  });

  it("preserves a custom gap and only moves the rear row when a case needs space", () => {
    const row = [at(display, -275, -220), at(display, 365, -220)];
    const plan = planAddition(rect(1500), tower, row)!;
    expect(plan.transform).toEqual({ x: -645, z: -65, rotationY: 0 });
    expect(plan.shifts.get(0)).toBeCloseTo(-540 + display.widthMm / 2);
    expect(plan.shifts.get(1)! - plan.shifts.get(0)!).toBeCloseTo(640);
    const blocked = [...row, at(mouse, 550, -220)];
    const opposite = planAddition(rect(1500), tower, blocked)!;
    expect(opposite.transform).toEqual({ x: 645, z: 50, rotationY: 0 });
    expect(opposite.shifts.size).toBe(2);
    expect(planAddition(rect(1500), tower, [...blocked, at(mouse, -465, -220)])).toBeNull();
  });

  it.each(["left", "right"])("keeps a new %s wing display clear of an existing case", (side) => {
    const desk = corner(side);
    const sign = side === "left" ? -1 : 1;
    const row = [at(display, -260, -605), at(display, 362, -605)];
    const front = at(tower, 330 * sign, 300);
    expect(planAddition(desk, display, [...row, front])).toBeNull();
  });

  it.each(["left", "right"])("uses the %s return unless it would hide a turned panel", (side) => {
    const desk = corner(side);
    const sign = side === "left" ? -1 : 1;
    // Leave 10 mm uncovered at the back so neither mat can support the entire stand.
    const block = model("mousepad", { width: 490, depth: 590, corner: 0 });
    const scene = [at(display, 0, -605), at(block, -555, -395), at(block, 555, -395)];
    const free = planAddition(desk, tower, scene)!;
    expect(free.shifts.size).toBe(0);
    expect(free.transform.x * sign).toBeGreaterThan(300);
    expect(free.transform.z).toBeGreaterThan(-100);
    expectOnSurface(desk, { spec: tower, transform: free.transform });
    const turned = at(display, 670 * sign, 300, -90 * sign);
    expect(planAddition(desk, tower, [...scene, turned])).toBeNull();
  });
});

it("fits an 80 mm clamp in the last gap, never falling back to the centre", () => {
  const arm = model("monitor-arm");
  const pad = (width: number) =>
    at(model("mousepad", { width, depth: 400, corner: 0 }), width / 2 - 700, -150);
  expect(placeObject(rect(), arm, [pad(1320)])).toEqual({ x: 660, z: -320, rotationY: 0 });
  expect(placeObject(rect(), arm, [pad(1321)])).toBeNull();
  expect(planAddition(rect(), arm, [pad(1321)])).toBeNull();
});

describe("free positions and support (US-010)", () => {
  it.each(["left", "right"])("uses the actual L with the wing on the %s", (side) => {
    const desk = corner(side);
    const models = [model("monitor"), model("keyboard"), mouse, model("pc-case"), mat];
    for (const order of [models, models.toReversed()]) {
      const placed: PlacedObject[] = [];
      for (const spec of order) {
        const transform = placeObject(desk, spec, placed);
        assert.isNotNull(transform);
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
      assert.isNotNull(transform);
      expect(transform.rotationY).toBe(side === "left" ? 90 : -90);
      expect(transform.z).toBeCloseTo(300);
      expectOnSurface(desk, { spec: mat, transform });
      expect(placeObject(desk, mat, [])?.rotationY).toBe(0);
    },
  );

  it("finds the exact 65 mm channel between three towers on a small desk", () => {
    const tower = model("pc-case", { width: 245, depth: 500 });
    const transform = placeObject(
      rect(800, 500),
      mouse,
      [-277.5, -32.5, 277.5].map((x) => at(tower, x, 0)),
    );
    assert.isNotNull(transform);
    expect(transform.x).toBeCloseTo(122.5);
    expect(transform.rotationY).toBe(0);
  });

  it("distinguishes overlapping bounding boxes from actual contact with a rotated keyboard", () => {
    const keyboard = model("keyboard");
    const wanted = { x: 395, z: 110, rotationY: 0 };
    expect(placeObject(rect(), mouse, [at(keyboard, 270, -15, 45)])).toEqual(wanted);
    const closer = at(keyboard, 305, 20, 45);
    const chosen = placeObject(rect(), mouse, [closer]);
    assert.isNotNull(chosen);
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
    expect(placeObject(rect(800, 1000), mat, [])?.rotationY).toBe(-90);
    expect(placeObject(rect(), mat, [at(mat, 115, 105)])).toEqual({ x: 0, z: 0, rotationY: 0 });
  });
});
