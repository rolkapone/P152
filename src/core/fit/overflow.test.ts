import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import {
  createSetup,
  deskForChoice,
  evaluateFit,
  fitVerdict,
  polygonArea,
  type ObjectSpec,
  type SetupObject,
} from "../index";

const catalog = testCatalog();
const id = (n: number) => "ba000000-0000-4000-8000-" + String(n).padStart(12, "0");
const setup = createSetup(catalog, { id: id(100), now: "2027-01-02T10:00:00.000Z", name: "Fit" })!;
const compact = deskForChoice(catalog, "desk.rect/compact")!;
const corner = deskForChoice(catalog, "desk.corner/standard")!;

function object(
  type: ObjectSpec["type"],
  x: number,
  z: number,
  rotationY = 0,
  params: SetupObject["params"] = {},
): SetupObject {
  return {
    type,
    id: id(1),
    catalogId: type + ".generic",
    catalogVersion: 1,
    transform: { x, z, rotationY },
    params,
    mount: null,
    materials: {},
    product: null,
    label: null,
  };
}

const mouse = (x: number, z: number, angle = 0) => object("mouse", x, z, angle, { width: 60 });
const evaluate = (...objects: SetupObject[]) =>
  evaluateFit({ ...setup, desk: compact, objects }, catalog).filter(
    (alert) => alert.code === "overflow",
  );
// The 27-inch diagonal spans sqrt(16² + 9²) ratio units. Each side adds a 7 mm bezel.
const halfPanel = (27 * 25.4 * 8) / Math.sqrt(337) + 7;

describe("overflow on a 1000 × 600 top", () => {
  it("orders by document then side and clips at the real edges", () => {
    // The mouse extends 30 either side and 60 fore and aft.
    const objects = [{ ...mouse(490, -270), id: id(2) }, mouse(-485, 260)];
    const before = structuredClone(objects);
    const alerts = evaluate(...objects);
    expect(alerts.map(({ objectId, side, mm, inner }) => [objectId, side, mm, inner])).toEqual([
      [id(2), "right", 20, false],
      [id(2), "back", 30, false],
      [id(1), "left", 15, false],
      [id(1), "front", 20, false],
    ]);
    expect(alerts[0]).toMatchObject({
      code: "overflow",
      severity: "error",
      polygons: [
        [
          [500, -330],
          [520, -330],
          [520, -210],
          [500, -210],
        ],
      ],
    });
    expect(alerts.map((a) => polygonArea(a.polygons[0]!))).toEqual([
      20 * 120,
      30 * 60,
      15 * 120,
      20 * 60,
    ]);
    expect(evaluate(...objects)).toEqual(alerts);
    expect(objects).toEqual(before);
    expect(fitVerdict(alerts, 2)).toEqual({ status: "doesntFit", count: 4 });
  });

  it.each([-0.5, 0, 0.5])("accepts a signed clearance of %f mm", (gap) => {
    expect(evaluate(mouse(500 - 30 - gap, 300 - 60 - gap))).toEqual([]);
    expect(evaluate(mouse(-500 + 60 + gap, -300 + 30 + gap, 90))).toEqual([]);
  });

  it("keeps the full measurement just beyond tolerance", () => {
    const [alert] = evaluate(mouse(470.501, 0));
    expect(alert!.mm).toBeCloseTo(0.501, 10);
    expect(polygonArea(alert!.polygons[0]!)).toBeCloseTo(0.501 * 120, 8);
  });

  // Half-width after rotation = 30 cos(theta) + 60 sin(theta), with 40 mm available.
  it.each([
    [30, 15 * Math.sqrt(3) + 30],
    [45, 45 * Math.SQRT2],
    [90, 60],
  ] as const)("projects a %i degree mouse and clips its outline", (angle, halfWidth) => {
    const alerts = evaluate(mouse(460, 0, angle));
    expect(alerts).toHaveLength(1);
    const alert = alerts[0]!;
    expect(alert.side).toBe("right");
    expect(alert.mm).toBeCloseTo(halfWidth - 40, 10);
    if (angle === 45) {
      // The clipped tip has base 2h and altitude h.
      expect(alert.polygons[0]).toHaveLength(3);
      expect(polygonArea(alert.polygons[0]!)).toBeCloseTo((halfWidth - 40) ** 2, 8);
    }
  });

  it("reports both edges of an oversized mat", () => {
    const alerts = evaluate(object("mousepad", 0, 0, 0, { width: 1200 }));
    expect(alerts.map(({ side, mm }) => [side, mm])).toEqual([
      ["left", 100],
      ["right", 100],
    ]);
  });

  it("matches the mockup and retains both stand and panel patches", () => {
    const alerts = evaluate(object("monitor", 950 - 500, 135 - 300));
    expect(alerts).toHaveLength(1);
    const [alert] = alerts;
    expect(alert!.side).toBe("right");
    expect(alert!.mm).toBeCloseTo(halfPanel - 50, 10);
    expect(Math.round(alert!.mm)).toBe(256);
    expect(alert!.polygons.map(polygonArea)).toEqual([
      (130 - 50) * 190,
      expect.closeTo((halfPanel - 50) * 40, 7),
    ]);
    // With only 10 mm left at the front, the 190 mm stand outstrips the 40 mm panel.
    expect(evaluate(object("monitor", 0, 290))).toMatchObject([{ side: "front", mm: 95 - 10 }]);
  });

  it("exempts only catalogued clamp hardware and resolves the mounted panel independently", () => {
    const arm = object("monitor-arm", 460, -270);
    // The 80 × 60 shoe is flush at the right and rear. The VESA plate reaches 60 past its pivot.
    expect(evaluate(arm)).toEqual([]);
    expect(evaluate(object("monitor-arm", 465, -270))).toMatchObject([{ side: "right", mm: 5 }]);
    const objectTypes = new Map(catalog.objectTypes);
    const entry = objectTypes.get(arm.catalogId)!;
    objectTypes.set(entry.id, { ...entry, placement: { ...entry.placement, edgeClamp: false } });
    const hardware = evaluateFit(
      { ...setup, desk: compact, objects: [arm] },
      { ...catalog, objectTypes },
    );
    // Of the 450 mm reach, 90 mm run forward.
    const pivot = Math.sqrt(450 ** 2 - 90 ** 2);
    expect(hardware.find((a) => a.code === "overflow")!.mm).toBeCloseTo(pivot + 60 - 40, 9);
    const panel = {
      ...object("monitor", -500, 300, 90, { stand: "vesa" }),
      id: id(2),
      mount: { parentId: arm.id, socket: "vesa" },
    };
    const alerts = evaluate(panel, { ...arm, transform: { ...arm.transform, x: 0 } });
    expect(alerts).toMatchObject([{ objectId: panel.id, side: "right" }]);
    expect(alerts[0]!.mm).toBeCloseTo(pivot + halfPanel - 500, 9);
  });

  it("takes the maximum over two cabinets of one object", () => {
    // At 90°, the cabinets are 200 mm ahead and behind. Half their width is 75.
    const pair = object("speakers", 0, 250, 90, { spacing: 400, toeIn: 0 });
    const alerts = evaluate(pair);
    expect(alerts).toMatchObject([{ side: "front", mm: 250 + 200 + 75 - 300 }]);
    const both = evaluate(object("speakers", 0, 250, 0, { spacing: 400, toeIn: 0 }));
    expect(both).toMatchObject([{ side: "front", mm: 100 - 50 }]);
    expect(both[0]!.polygons.map(polygonArea)).toEqual([150 * 50, 150 * 50]);
    // At 30 degrees the nearer cabinet leads by 200 sin(30°) = 100.
    // Its 12 degree toe-in makes the local depth projection use 42 degrees.
    const tilted = evaluate(object("speakers", 0, 300, 30, { spacing: 400 }));
    const turn = (42 * Math.PI) / 180;
    expect(tilted).toHaveLength(1);
    expect(tilted[0]!.polygons).toHaveLength(2);
    expect(tilted[0]!.mm).toBeCloseTo(100 + 75 * Math.sin(turn) + 100 * Math.cos(turn), 9);
  });
});

describe.each(["right", "left"])("%s return", (orientation) => {
  // The main arm ends at -700 + 600 = -100. The inner edge is at ±(800 - 600).
  const sign = orientation === "right" ? 1 : -1;
  const desk = { ...corner, params: { ...corner.params, orientation } };
  const onL = (item: SetupObject) =>
    evaluateFit({ ...setup, desk, objects: [item] }, catalog).filter(
      (alert) => alert.code === "overflow",
    );
  const square = (x: number, z: number, angle = 0) =>
    object("controller-stand", sign * x, z, angle, { width: 100 });

  it("chooses the shorter withdrawal and ignores contact on either inside edge", () => {
    expect(onL(square(250, -90))).toEqual([]);
    expect(onL(square(249.5, -90))).toEqual([]);
    expect(onL(square(190, -149.5))).toEqual([]);
    const cross = onL(square(230, -90));
    expect(cross).toMatchObject([{ side: sign === 1 ? "left" : "right", inner: true, mm: 20 }]);
    expect(polygonArea(cross[0]!.polygons[0]!)).toBe(20 * 60);
    expect(onL(square(190, -135))).toMatchObject([{ side: "front", inner: true, mm: 15 }]);
  });

  it("clips a diagonal crossing the notch with all four vertices on the desk", () => {
    // A diamond tip is 50√2 from centre. The corner is 30 across and 30 forward.
    const leg = 50 * Math.SQRT2 - 60;
    const alerts = onL(square(230, -130, 45));
    expect(alerts).toMatchObject([{ side: "front", inner: true }]);
    expect(alerts[0]!.mm).toBeCloseTo(leg, 9);
    expect(polygonArea(alerts[0]!.polygons[0]!)).toBeCloseTo(leg ** 2 / 2, 8);
    expect(onL(square(240, -140, 45))).toEqual([]);
  });

  it("rejects a shorter sideways move that would push the panel off the 600 mm wing", () => {
    // A 612 mm panel must retreat from z = -80 + 20 back to -100.
    expect(onL(object("monitor", sign * 490, -80))).toMatchObject([
      { side: "front", inner: true, mm: 40 },
    ]);
  });

  it("combines the two front edges without hatching the same patch twice", () => {
    // Half the mat is over the notch, the other half extends 150 beyond the wing.
    // It is wider than the wing, so the front must move from 850 back to -100.
    const alerts = onL(object("mousepad", sign * 200, 650));
    expect(alerts).toMatchObject([{ side: "front", inner: true, mm: 950 }]);
    expect(alerts[0]!.polygons.map(polygonArea)).toEqual([450 * 400, 450 * 150]);
  });
});

it("counts only errors when blocked, otherwise all warnings and tips", () => {
  const advice = [{ severity: "warning" }, { severity: "info" }] as const;
  expect(fitVerdict([], 0)).toEqual({ status: "empty", count: 0 });
  expect(fitVerdict([], 1)).toEqual({ status: "fits", count: 0 });
  expect(fitVerdict(advice, 1)).toEqual({ status: "fits", count: 2 });
  expect(fitVerdict([...advice, { severity: "error" }], 1)).toEqual({
    status: "doesntFit",
    count: 1,
  });
});
