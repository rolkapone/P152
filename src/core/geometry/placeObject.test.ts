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

it.each(["left", "right"])("keeps the whole tilted edge out of the %s L notch", (side) => {
  const desk = corner(side);
  const pair = model("speakers", { spacing: 400 });
  // The mat ends at -264. Both cabinets must reach into the return. Testing just
  // their corners leaves the edge of the inner cabinet hanging over the notch.
  const mat = at(model("mousepad", { width: 1600, depth: 436, corner: 0 }), 0, -482);
  const transform = placeObject(desk, pair, [mat])!;
  const angle = Math.PI / 15;
  expect(transform.rotationY).toBe(0);
  expect(transform.z).toBeCloseTo(-264 + 100 * Math.cos(angle) + 75 * Math.sin(angle));
  const inside = (75 + (transform.z + 100) * Math.sin(angle)) / Math.cos(angle);
  expect(Math.abs(transform.x)).toBeCloseTo(200 + 200 + inside);
  expectOnSurface(desk, { spec: pair, transform });
});

describe("accessory visibility", () => {
  const display = model("monitor");
  const half = display.widthMm / 2;
  it.each([
    ["speakers", -455, 100, 500 + 75 * Math.cos(Math.PI / 15) + 100 * Math.sin(Math.PI / 15)],
    ["lamp", 45, 100, 8],
    ["controller-stand", 45, 100, 55],
  ] as const)("moves an incoming monitor clear of %s at x=%i", (kind, x, z, right) => {
    const plan = planAddition(rect(2400), display, [at(model(kind), x, z)])!;
    const { transform } = plan;
    expect(transform.rotationY).toBe(0);
    expect(transform.x - half).toBeGreaterThanOrEqual(x + right - 1e-6);
  });
  it("allows a low stand and keeps an incoming lamp head clear even with its base outside the view", () => {
    const screen = at(display, -260, -220);
    const low = model("controller-stand", { height: 100 });
    expect(planAddition(rect(), low, [screen])?.transform.x).toBe(-515);
    expect(planAddition(rect(), model("controller-stand"), [screen])?.transform.x).toBeCloseTo(
      -260 - half - 55,
    );
    const lamp = planAddition(rect(1600), model("lamp"), [at(display, 90, -220)])!;
    expect(lamp.transform.x).toBeCloseTo((600 * 1600) / 1400);
    expect(lamp.reachMm).toBe(210);
    const behind = planAddition(rect(2400), display, [at(model("lamp"), 295, 100)])!;
    expect(behind.transform.x + half).toBeCloseTo(295 - 320);
    expect(lamp.shifts.size).toBe(0);
  });
  it("keeps both cabinets clear of a raised panel even when their depths do not overlap", () => {
    const screen = at(model("monitor", { stand: "vesa" }), 200, -380);
    const plan = planAddition(rect(1600, 800), model("speakers"), [screen])!;
    const inset = 75 * Math.cos(Math.PI / 15) + 100 * Math.sin(Math.PI / 15);
    expect(plan.transform.x + 500 - inset).toBeCloseTo(200 + half);
    expect(plan.shifts.size).toBe(0);
  });

  it("excludes tall accessories behind the screen and checks a mounted panel at its actual height", () => {
    const support = at(model("controller-stand"), 45, 100);
    const arm = model("monitor-arm");
    const first = at(display, 45, -220);
    expect(planAddition(rect(), arm, [first, support], 0)?.transform.x).toBeCloseTo(
      45 - 450 * Math.sqrt(0.96),
    );
    const tall = at(model("controller-stand", { height: 200 }), 0, 100);
    const plan = planAddition(rect(), arm, [first, tall], 0)!;
    expect(plan.transform.x + 450 * Math.sqrt(0.96)).toBeCloseTo(55 + half);
    const pair = planAddition(rect(1600), model("speakers"), [at(display, 290, 180)])!;
    const inset = 75 * Math.cos(Math.PI / 15) + 100 * Math.sin(Math.PI / 15);
    expect(pair.transform.x + 500 - inset).toBeCloseTo(290 + half);
  });

  it.each(["lamp", "speakers", "controller-stand"] as const)(
    "keeps %s clear when the screen is added in front of it",
    (kind) => {
      const accessory = at(model(kind), kind === "speakers" ? -455 : 45, -380);
      const plan = planAddition(rect(2400, 1000), display, [accessory])!;
      expect(plan.transform.rotationY).toBe(0);
      expect(plan.transform.x - half).toBeGreaterThanOrEqual(45);
    },
  );

  it("keeps a low base in front of a panel, even when adding the panel last", () => {
    const low = model("controller-stand", { height: 100 });
    const panel = model("monitor", { stand: "vesa" });
    for (const z of [100, 220]) {
      const placement = planAddition(rect(), low, [at(panel, -390, z)])!;
      expect(placement.transform.z).toBeGreaterThanOrEqual(z + 20 + 50);
    }
    const plan = planAddition(rect(), panel, [at(low, 45, -250)])!;
    expect(plan.transform.z).toBeCloseTo(-320);
  });

  it.each(["left", "right"])("uses the horizontal axis of a turned %s panel", (side) => {
    const desk = corner(side);
    const turn = side === "left" ? 90 : -90;
    const screen = at(
      model("monitor", { stand: "vesa" }),
      side === "left" ? -350 : 350,
      -400,
      turn,
    );
    const plan = planAddition(desk, model("controller-stand"), [screen])!;
    expect(plan.transform.z - 50).toBeCloseTo(-400 + half);
    expect(plan.shifts.size).toBe(0);
  });

  it("uses the insertion limit of 100 mm even when a shorter lamp could fit", () => {
    const lamp = model("lamp");
    const display = at(model("monitor", { stand: "vesa" }), 135, -220);
    const plan = planAddition(rect(), lamp, [display])!;
    expect(plan.reachMm).toBe(100);
    expect(plan.transform.x).toBeCloseTo(135 + half + 170);
    expect(plan.transform.z).toBe(50);
    expect(placeObject(rect(), lamp, [display])!.x).toBeLessThan(0);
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
