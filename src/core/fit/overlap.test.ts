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
const empty = createSetup(catalog, { id: id(100), now: "2027-01-02T10:00:00.000Z", name: "Fit" })!;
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
const keyboard = (x = 0, z = 0, turn = 0) => object("keyboard", x, z, turn);
const mouse = (x = 0, z = 0, turn = 0) => object("mouse", x, z, turn, { width: 60 });
const mat = (width: number, depth: number, turn = 0, x = 0, z = 0) =>
  object("mousepad", x, z, turn, { width, depth });
function evaluate(
  items: SetupObject[],
  settings: Partial<typeof empty.alertSettings> = {},
  desk = compact,
) {
  const objects = items.map((item, i) => ({ ...item, id: id(i + 1) }));
  return evaluateFit(
    { ...empty, desk, objects, alertSettings: { ...empty.alertSettings, ...settings } },
    catalog,
  );
}
const overlaps = (...items: SetupObject[]) => evaluate(items).filter((a) => a.code === "overlap");

describe("horizontal separation at shared heights", () => {
  it("moves the later item out of the mockup collision in either document order", () => {
    const keys = keyboard(0, 70);
    const tower = object("pc-case", 265, 0);
    // The keyboard ends at 220, the case starts at 265 - 105 = 160.
    const hits = overlaps(keys, tower);
    expect(hits).toMatchObject([
      { objectId: id(2), otherId: id(1), severity: "error", mm: 60, direction: [1, 0] },
    ]);
    expect(hits[0]!.polygons.map(polygonArea)).toEqual([60 * 140]);
    expect(overlaps(tower, keys)).toMatchObject([{ mm: 60, direction: [-1, 0] }]);
    expect(overlaps(keys, object("pc-case", 325, 0))).toEqual([]);
  });

  it.each([-0.5, 0, 0.5])("accepts a signed planar gap of %f mm", (gap) => {
    expect(overlaps(mouse(), mouse(60 + gap))).toEqual([]);
  });

  it("keeps the full depth beyond tolerance", () => {
    expect(overlaps(mouse(), mouse(60 - 0.501))[0]!.mm).toBeCloseTo(0.501, 10);
  });

  it.each([30, 45, 90])("uses a unit translation normal to a %i degree side", (turn) => {
    // Shift 50 along the common width axis of two 60 × 120 mice.
    const c = Math.cos((turn * Math.PI) / 180),
      s = Math.sin((turn * Math.PI) / 180);
    const hits = overlaps(mouse(0, 0, turn), mouse(50 * c, -50 * s, turn));
    expect(hits).toHaveLength(1);
    expect(hits[0]!.mm).toBeCloseTo(10, 9);
    expect(hits[0]!.direction[0]).toBeCloseTo(c, 9);
    expect(hits[0]!.direction[1]).toBeCloseTo(-s, 9);
    expect(polygonArea(hits[0]!.polygons[0]!)).toBeCloseTo(10 * 120, 8);
    expect(overlaps(mouse(0, 0, turn), mouse(61 * c, -61 * s, turn))).toEqual([]);
  });

  it("clips a 45 degree tip at the side of a straight mouse", () => {
    // Left tip at 80 - (30+60)/√2, against x = 30. Triangle base = twice its altitude.
    const depth = 45 * Math.SQRT2 - 50;
    const hit = overlaps(mouse(), mouse(80, 0, 45))[0]!;
    expect(hit.mm).toBeCloseTo(depth, 9);
    expect(hit.direction).toEqual([1, 0]);
    expect(polygonArea(hit.polygons[0]!)).toBeCloseTo(depth ** 2, 8);
  });

  it("uses distance to exit for containment and breaks ties deterministically", () => {
    // The smaller object's left edge at -10 must pass the case's right edge at 105.
    expect(overlaps(object("pc-case", 0, 0), mouse(20))).toMatchObject([
      { mm: 115, direction: [1, 0] },
    ]);
    expect(overlaps(mouse(), mouse())).toMatchObject([{ mm: 60, direction: [1, 0] }]);
  });

  it("keeps both cabinet intersections and only the deeper displacement", () => {
    // Keys span [-190,250], cabinets [-275,-125] and [125,275]. Exits are 65 and 125.
    const boxes = object("speakers", 0, 0, 0, { spacing: 400, toeIn: 0 });
    const hits = overlaps(boxes, keyboard(30));
    expect(hits).toMatchObject([{ mm: 125, direction: [-1, 0] }]);
    expect(hits[0]!.polygons.map(polygonArea)).toEqual([65 * 140, 125 * 140]);
  });

  it("leaves space under panels and the lamp head", () => {
    expect(overlaps(object("monitor", 0, 0, 0, { stand: "none" }), keyboard())).toEqual([]);
    expect(overlaps(object("monitor", 0, 0), mouse(200))).toEqual([]);
    // At x=250 the head clears the keys vertically but the foot starts at 170.
    expect(overlaps(object("lamp", 250, 0), keyboard())).toMatchObject([{ mm: 220 - 170 }]);
    expect(overlaps(object("lamp", 350, 0), keyboard())).toEqual([]);
  });

  it.each([-0.5, 0, 0.5])("accepts a vertical gap of %f mm", (gap) => {
    // Head bottom = 450 - 60. The stem is 250 mm away from the case.
    expect(
      overlaps(object("lamp", 250, 0), object("pc-case", 0, 0, 0, { height: 390 - gap })),
    ).toEqual([]);
  });

  it("raises even a partly supported tower into the lamp head", () => {
    const lamp = object("lamp", 250, 0);
    const tower = object("pc-case", 0, 0, 0, { height: 388 });
    expect(overlaps(lamp, tower)).toEqual([]);
    // The mat ends at -100 (5 mm under the tower) and lifts it to 392.
    // Exit along X is half the tower width plus half the head diameter.
    expect(overlaps(lamp, tower, mat(200, 300, 0, -200))).toMatchObject([
      { objectId: id(2), otherId: id(1), mm: 105 + 70 },
    ]);
  });

  it("reports horizontal separation just beyond the vertical tolerance", () => {
    const tower = object("pc-case", 0, 0, 0, { height: 390.501 });
    expect(overlaps(object("lamp", 250, 0), tower)).toMatchObject([{ mm: 105 + 70 }]);
  });

  it("allows all supports but detects two mats", () => {
    const pad = mat(400, 200);
    expect(overlaps(pad, object("pc-case", 250, 0))).toEqual([]);
    expect(overlaps(pad, mat(400, 200, 0, 350))).toMatchObject([{ mm: 400 - 350 }]);
  });

  it("resolves a mounted screen before its arm and detects a third object", () => {
    const arm = object("monitor-arm", -400, -270);
    const panel = {
      ...object("monitor", 0, 250, 0, { stand: "vesa" }),
      mount: { parentId: id(2), socket: "vesa" },
    };
    expect(overlaps(panel, arm)).toEqual([]);
    // The panel spans [-180,-140] in Z. A 100-deep stand starts at -170, clear of the arm.
    const stand = object("controller-stand", 240, -120, 0, { height: 260 });
    expect(overlaps(panel, arm, stand)).toMatchObject([
      { objectId: id(3), otherId: id(1), mm: 30, direction: [0, 1] },
    ]);
  });
});

describe("contact area on the top", () => {
  const fraction = (items: SetupObject[], desk = compact) =>
    evaluate(items, { occupancyMax: 0.1 }, desk).find((a) => a.code === "occupancy")?.fraction;

  it("counts the mockup mat once, lists object warnings first and applies both fixes", () => {
    const pad = mat(900, 500);
    const alerts = evaluate([pad, keyboard(0, 150)]);
    // Front = 150 + 70. Covered fraction = 450000 / 600000.
    expect(alerts).toMatchObject([
      { code: "keyboardClearance", severity: "warning", objectId: id(2), mm: 80, targetMm: 150 },
      { code: "occupancy", severity: "warning", fraction: 0.75, limit: 0.7 },
    ]);
    expect(fitVerdict(alerts, 2)).toEqual({ status: "fits", count: 2 });
    expect(evaluate([pad, keyboard(0, 80)])).toMatchObject([{ code: "occupancy" }]);
    expect(
      evaluate([pad, keyboard(0, 80)], {}, { ...compact, params: { width: 1080, depth: 600 } }),
    ).toEqual([]);
  });

  it("is silent at 70 percent and follows the configured threshold", () => {
    expect(evaluate([mat(840, 500)])).toEqual([]);
    expect(evaluate([mat(841, 500)])).toMatchObject([{ fraction: (841 * 500) / 600000 }]);
    expect(evaluate([mat(840, 500)], { occupancyMax: 0.69 })).toMatchObject([
      { fraction: 0.7, limit: 0.69 },
    ]);
  });

  it("integrates three crossing rectangles including the common regular hexagon", () => {
    // Pair intersections are rhombi of area w²/sin(60°). The triple intersection
    // has apothem w/2, hence area 6(w/2)² tan(30°). All tips stay on the desk.
    const w = 200;
    const area = 3 * 520 * w - (3 * w ** 2 * 2) / Math.sqrt(3) + (6 * (w / 2) ** 2) / Math.sqrt(3);
    expect(fraction([30, 90, 150].map((turn) => mat(520, w, turn)))).toBeCloseTo(area / 600000, 11);
  });

  it("counts coincident and adjacent edges once and clips the outer boundary", () => {
    const a = mat(400, 400, 0, -300);
    // The union spans [-500,500] × [-200,200], with a duplicated left part.
    expect(fraction([a, a, mat(800, 400, 0, 300)])).toBeCloseTo(400 / 600, 11);
    expect(fraction([a, mat(400, 400, 0, -200)])).toBeCloseTo((500 * 400) / 600000, 11);
  });

  it.each(["left", "right"])("clips a diamond centred on the %s inside corner", (orientation) => {
    const desk = { ...corner, params: { ...corner.params, orientation } };
    // One quadrant of the square is missing. Top = main arm + non-overlapping return.
    const pad = mat(500, 500, 45, orientation === "right" ? 200 : -200, -100);
    expect(fraction([pad], desk)).toBeCloseTo((0.75 * 500 ** 2) / (1600 * 600 + 600 * 800), 11);
  });

  it("counts the stand and lamp foot, excluding the raised panel and head", () => {
    expect(fraction([object("monitor", -180, 0), object("lamp", 300, 0)])).toBeCloseTo(
      (260 * 190 + 160 ** 2) / 600000,
      10,
    );
  });
});

describe("free strip ahead of a keyboard", () => {
  const clearance = (items: SetupObject[], desk = compact) =>
    evaluate(items, {}, desk).find((a) => a.code === "keyboardClearance");

  it("keeps the full strip and applies the configured margin with 0.5 mm tolerance", () => {
    // z = 300 - 70 - 150 places the front exactly at the default margin.
    expect(clearance([keyboard(0, 80)])).toBeUndefined();
    expect(clearance([keyboard(0, 80.5)])).toBeUndefined();
    expect(clearance([keyboard(0, 80.6)])!.mm).toBeCloseTo(149.4, 9);
    expect(evaluate([keyboard(0, 150)], { keyboardClearanceMm: 80 })).toEqual([]);
    const gap = clearance([keyboard(0, 150)])!;
    expect(gap.otherId).toBeUndefined();
    expect(gap.polygon).toEqual([
      [-220, 220],
      [220, 220],
      [220, 300],
      [-220, 300],
    ]);
  });

  it("looks along local forward at 45 and 90 degrees", () => {
    // At 45° the leading corner reaches (220+70)/√2 and travel projects by 1/√2.
    expect(clearance([keyboard(0, 0, 45)])!.mm).toBeCloseTo(300 * Math.SQRT2 - 290, 9);
    expect(clearance([keyboard(350, 0, 90)])!.mm).toBeCloseTo(500 - 350 - 70, 9);
    expect(clearance([keyboard(0, -180, 180)])!.mm).toBeCloseTo(300 - 180 - 70, 9);
  });

  it("reports each keyboard independently and respects a disabled clearance target", () => {
    const keys = [keyboard(-350, 0, -90), keyboard(350, 0, 90)];
    // Both face outwards. Half the desk width less 350 and half the depth leaves 80.
    expect(evaluate(keys)).toMatchObject([
      { objectId: id(1), mm: expect.closeTo(80, 9) },
      { objectId: id(2), mm: expect.closeTo(80, 9) },
    ]);
    expect(evaluate(keys, { keyboardClearanceMm: 0 })).toEqual([]);
  });

  it("clips the nearest obstacle to the width even if its closest tip lies outside", () => {
    // The 45° back edge is x+z = 250+180-60√2. It first enters at x=220.
    const distance = 250 + 180 - 60 * Math.SQRT2 - 220 - 70;
    const gap = clearance([keyboard(), mouse(0, 230), mouse(250, 180, 45), mat(900, 400)])!;
    expect(gap.otherId).toBe(id(3));
    expect(gap.mm).toBeCloseTo(distance, 9);
    expect(polygonArea(gap.polygon)).toBeCloseTo(440 * distance, 7);
    expect(clearance([keyboard(), mouse(250, 140)])).toBeUndefined();
  });

  it("ignores raised obstacles and stops at an object on the front edge", () => {
    expect(clearance([keyboard(), object("lamp", 300, 180)])).toBeUndefined();
    expect(clearance([keyboard(), mouse(0, 130)])).toMatchObject({
      mm: 0,
      otherId: id(2),
      polygon: [],
    });
  });

  it.each(["left", "right"])("checks the entire front at a %s return", (orientation) => {
    const sign = orientation === "right" ? 1 : -1;
    const desk = { ...corner, params: { ...corner.params, orientation } };
    // Part of the front at -180 faces the notch at -100, even with centre over the wing.
    expect(clearance([keyboard(sign * 300, -250)], desk)).toMatchObject({ mm: 80 });
    expect(clearance([keyboard(sign * 450, -250)], desk)).toBeUndefined();
    expect(clearance([keyboard(sign * 300, -150)], desk)).toBeUndefined();
  });

  it("avoids a second warning when the front is already off the desk", () => {
    expect(evaluate([keyboard(0, 250)])).toMatchObject([{ code: "overflow", side: "front" }]);
    expect(evaluate([keyboard(450, 0, 90)])).toMatchObject([{ code: "overflow", side: "right" }]);
  });
});

it("orders errors by later object, then warnings and desk findings", () => {
  const alerts = evaluate([
    keyboard(0, 150),
    mouse(0, 150),
    mouse(0, 150),
    mouse(490, 290),
    mouse(490, 290),
    mat(900, 500),
  ]);
  expect(
    alerts.map((a) => [
      a.code,
      "objectId" in a ? a.objectId : null,
      "otherId" in a ? a.otherId : null,
    ]),
  ).toEqual([
    ["overlap", id(2), id(1)],
    ["overlap", id(3), id(1)],
    ["overlap", id(3), id(2)],
    ["overflow", id(4), null],
    ["overflow", id(4), null],
    ["overflow", id(5), null],
    ["overflow", id(5), null],
    ["overlap", id(5), id(4)],
    ["keyboardClearance", id(1), null],
    ["occupancy", null, null],
  ]);
  expect(fitVerdict(alerts, 6)).toEqual({ status: "doesntFit", count: 8 });
});
