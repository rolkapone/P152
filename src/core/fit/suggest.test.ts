import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import {
  createSetup,
  deskForChoice,
  deskSpecOf,
  evaluateFit,
  parseSetup,
  resolveSceneObjects,
  SetupV1Schema,
  suggestFixes,
  type FitAlert,
  type ObjectSpec,
  type SetupObject,
  type SetupV1,
} from "../index";

const catalog = testCatalog();
const id = (n: number) => "ba000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(100), now: "2027-01-02T10:00:00.000Z", name: "Fix" })!;
const compact = deskForChoice(catalog, "desk.rect/compact")!;
const corner = deskForChoice(catalog, "desk.corner/standard")!;
function item(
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
    label: null,
    product: null,
  };
}
function scene(items: SetupObject[], desk = compact): SetupV1 {
  return { ...empty, desk, objects: items.map((o, i) => ({ ...o, id: id(i + 1) })) };
}
function suggestions(setup: SetupV1, code: FitAlert["code"]) {
  const alerts = evaluateFit(setup, catalog);
  const alert = alerts.find((a) => a.code === code);
  if (!alert) throw new Error("Missing " + code);
  return suggestFixes(setup, catalog, alert, alerts);
}
const screen = (x: number) => item("monitor", x, -165);
const mouse = (x: number, z = 0) => item("mouse", x, z, 0, { width: 60 });
const keys = (z: number) => item("keyboard", 0, z);

describe("verified fixes (US-017)", () => {
  it("finds the mockup width and the largest common diagonal, preserving the row", () => {
    const setup = scene([screen(320 - 500), keys(70), screen(950 - 500)]);
    const fixes = suggestions(setup, "overflow");
    // Half panel = 27 × 25.4 × 8 / √337 + 7. Adding it to 950 rounds up to 1260.
    // At 22 inches each panel is over 501 mm. At 21.5 each is just under 490.
    expect(fixes.map((f) => f.change)).toMatchObject([
      { kind: "resizeDesk", axis: "width", mm: 1260, side: "right" },
      { kind: "centerMonitors", diagonalIn: 21.5, leftId: id(1), rightId: id(3) },
    ]);
    const [wide, pair] = fixes;
    expect(wide!.setup.objects.map((o) => o.transform.x + 630)).toEqual([320, 500, 950]);
    expect(pair!.setup.objects.map((o) => o.transform.x)).toEqual([-250, 0, 250]);
    expect(pair!.setup.objects[1]).toBe(setup.objects[1]);
    const w = (21.5 * 25.4 * 16) / Math.sqrt(337) + 14;
    expect(pair!.change).toMatchObject({
      gapMm: expect.closeTo(500 - w, 9),
      widthMm: expect.closeTo(500 + w, 9),
    });
    // Both panels still end 300 + 165 - 20 = 445 mm from the front.
    for (const fix of fixes)
      expect(evaluateFit(fix.setup, catalog)).toMatchObject([
        { code: "viewingDistance", objectId: id(1), mm: 445 },
        { code: "viewingDistance", objectId: id(3), mm: 445 },
      ]);
  });

  it("offers a 60 mm exit for either object and clears the blocked strip too", () => {
    // Keys end at 220 and the tower starts at 265 - 105 = 160.
    const setup = scene([keys(70), item("pc-case", 265, 0)]);
    const fixes = suggestions(setup, "overlap");
    expect(fixes.map((f) => f.change)).toEqual([
      { kind: "move", objectId: id(2), dxMm: 60, dzMm: 0 },
      { kind: "move", objectId: id(1), dxMm: -60, dzMm: 0 },
    ]);
    for (const fix of fixes) expect(evaluateFit(fix.setup, catalog)).toEqual([]);
  });

  it("uses the current thresholds for both mockup tips", () => {
    const setup = scene([item("mousepad", 0, 0, 0, { depth: 500 }), keys(150)]);
    // 300 - (150 + 70) = 80, leaving 70 to recover.
    expect(suggestions(setup, "keyboardClearance")[0]!.change).toMatchObject({
      kind: "move",
      dzMm: -70,
    });
    // 450000 / 0.7 requires 1071.43 × 600 or 1000 × 642.86. At fixed width,
    // 70% of the original top is 420000, allowing an 840 × 500 mat.
    expect(suggestions(setup, "occupancy").map((f) => f.change)).toMatchObject([
      { kind: "resizeDesk", axis: "width", mm: 1080 },
      { kind: "resizeDesk", axis: "depth", mm: 650 },
      { kind: "resizeObject", param: "width", value: 840 },
    ]);
    const custom = {
      ...setup,
      alertSettings: { ...setup.alertSettings, occupancyMax: 0.6, keyboardClearanceMm: 100 },
    };
    expect(suggestions(custom, "keyboardClearance")[0]!.change).toMatchObject({ dzMm: -20 });
    expect(suggestions(custom, "occupancy")[0]!.change).toMatchObject({ mm: 1250 });
  });

  it("leaves the fourth 27-inch panel without a fix at maximum width", () => {
    // The last centre has 205 mm to spare, less than half even a 19-inch panel.
    // Moving inward by 101 would close the 625 - 611.73 mm gap to its neighbour.
    const setup = scene(
      [320, 945, 1570, 2195].map((x) => screen(x - 1200)),
      { ...compact, params: { width: 2400, depth: 600 } },
    );
    expect(suggestions(setup, "overflow")).toEqual([]);
  });

  it.each([
    ["left", -491, 0, 21, 0, 1030, 15, 0],
    ["right", 491, 0, -21, 0, 1030, -15, 0],
    ["back", 0, -261, 0, 21, 630, 0, 15],
    ["front", 0, 261, 0, -21, 630, 0, -15],
  ] as const)(
    "extends the %s edge without changing distances to its opposite",
    (side, x, z, dx, dz, mm, sx, sz) => {
      // A 60 × 120 mouse protrudes 21 mm. A 30 mm extension shifts the origin by 15.
      const setup = scene([mouse(x, z), mouse(0)]);
      const [move, grow] = suggestions(setup, "overflow");
      expect(move!.change).toMatchObject({ kind: "move", dxMm: dx, dzMm: dz });
      expect(grow!.change).toMatchObject({ kind: "resizeDesk", side, mm });
      expect(grow!.setup.objects.map((o) => o.transform)).toMatchObject([
        { x: x + sx, z: z + sz },
        { x: sx, z: sz },
      ]);
      expect(evaluateFit(grow!.setup, catalog)).toEqual([]);
    },
  );

  it("rounds the displacement, preserving a fractional centre", () => {
    // At 490.25 the half-width of 30 clears the edge only after moving 21 mm.
    const [move] = suggestions(scene([mouse(490.25)]), "overflow");
    expect(move!.change).toMatchObject({ kind: "move", dxMm: -21, dzMm: 0 });
    expect(move!.setup.objects[0]!.transform.x).toBe(469.25);
  });

  it("never resizes an L and moves out of its inside corner", () => {
    // Inner edge at 200, left side of the mouse at 210 - 30.
    const setup = scene([mouse(210, -90)], corner);
    expect(suggestions(setup, "overflow").map((f) => f.change)).toEqual([
      { kind: "move", objectId: id(1), dxMm: 20, dzMm: 0 },
    ]);
  });

  it.each([425, 450])(
    "rejects a move that creates or deepens a collision with the mouse at %i",
    (x) => {
      // The right mouse moves from 490 to 470. Separation falls from 65 to 45 or 40 to 20.
      const setup = scene([mouse(490), mouse(x)]);
      expect(suggestions(setup, "overflow").map((f) => f.change)).toMatchObject([
        { kind: "resizeDesk", mm: 1020 },
      ]);
    },
  );

  it("does not trade overflow for a higher remaining occupancy", () => {
    // Bringing the last 50 × 500 onto the desk would increase 425000/600000 to 75%.
    const setup = scene([item("mousepad", 100, 0, 0, { depth: 500 })]);
    const fixes = suggestions(setup, "overflow");
    expect(fixes.map((f) => f.change)).toMatchObject([
      { kind: "resizeObject", param: "width", value: 800 },
    ]);
  });

  it("uses catalogue steps for a screen, mat and speaker pair", () => {
    // 240 mm clears half a 21-inch screen but not 21.5. At zero toe-in the
    // 150 mm cabinets can sit 1000 - 150 apart. Only 600 mm of mat depth fits.
    for (const [object, param, value] of [
      [screen(260), "diagonalIn", 21],
      [item("mousepad", 0, 0, 0, { depth: 700 }), "depth", 600],
      [item("speakers", 0, 0, 0, { toeIn: 0 }), "spacing", 850],
    ] as const) {
      expect(suggestions(scene([object]), "overflow").map((f) => f.change)).toContainEqual({
        kind: "resizeObject",
        objectId: id(1),
        param,
        value,
      });
    }
  });

  it("moves the clamp instead of the saved monitor pose", () => {
    const panel = {
      ...screen(-250),
      params: { stand: "vesa" },
      mount: { parentId: id(2), socket: "vesa" },
    };
    const setup = scene([panel, item("monitor-arm", -150, -270)]);
    // The pivot is sqrt(450² - 90²) to the right. With 305.86 mm of panel,
    // the excess is just under 97 mm. The shoe stays 30 mm from the rear.
    const [move] = suggestions(setup, "overflow");
    expect(move!.change).toEqual({ kind: "move", objectId: id(2), dxMm: -97, dzMm: 0 });
    expect(move!.setup.objects[0]).toBe(setup.objects[0]);
    expect(move!.setup.objects[1]!.transform).toMatchObject({ x: -247, z: -270 });
    const resolved = resolveSceneObjects(catalog, move!.setup.objects);
    expect(resolved[0]!.transform.x).toBeCloseTo(-247 + Math.sqrt(450 ** 2 - 90 ** 2), 9);
  });

  it("offers a lateral clamp shift when the panel's shortest exit runs forward", () => {
    const setup = scene([
      item("monitor-arm", -320, -270),
      { ...screen(0), params: { stand: "vesa" }, mount: { parentId: id(1), socket: "vesa" } },
      item("controller-stand", 380, -120, 0, { height: 260 }),
    ]);
    // Panel front -140 meets stand back -170. The panel's right edge at
    // -320 + sqrt(450² - 90²) + 305.86 must move past 380 - 55.
    const moves = suggestions(setup, "overlap").map((f) => f.change);
    expect(moves.slice(0, 2)).toEqual([
      { kind: "move", objectId: id(3), dxMm: 0, dzMm: 30 },
      { kind: "move", objectId: id(1), dxMm: -102, dzMm: 0 },
    ]);
  });

  it("rounds rotated travel outwards and favours desk axes for overlap", () => {
    // The leading corner projects 290/√2. The 150 mm target needs a retreat
    // of (150 - (300√2 - 290))/√2 along each axis, a little over 11 mm.
    const keyboard = item("keyboard", 0, 0, 45);
    expect(suggestions(scene([keyboard]), "keyboardClearance")[0]!.change).toMatchObject({
      dxMm: -12,
      dzMm: -12,
    });
    const mice = [
      item("mouse", 0, 0, 45, { width: 60 }),
      item("mouse", 25 * Math.SQRT2, -25 * Math.SQRT2, 45, { width: 60 }),
    ];
    // A 10 mm penetration along the diagonal requires 10√2 mm along a desk axis.
    const fixes = suggestions(scene(mice), "overlap");
    expect(fixes).toHaveLength(2);
    for (const fix of fixes) {
      if (fix.change.kind !== "move") throw new Error("Missing move");
      expect(fix.change.dxMm === 0 || fix.change.dzMm === 0).toBe(true);
      expect(evaluateFit(fix.setup, catalog)).toEqual([]);
    }
  });
});

function key(a: FitAlert) {
  return [
    a.code,
    "objectId" in a ? a.objectId : "",
    "otherId" in a ? a.otherId : "",
    "side" in a ? a.side : "",
  ].join("|");
}
function measure(a: FitAlert) {
  return a.code === "occupancy" ? a.fraction : "targetMm" in a ? a.targetMm - a.mm : a.mm;
}

it("preserves the schema and only removes or improves findings on seeded scenes", () => {
  const angle = fc.integer({ min: 0, max: 359 });
  const x = fc.integer({ min: -460, max: 460 });
  const z = fc.integer({ min: -260, max: 260 });
  fc.assert(
    fc.property(
      fc.constantFrom("rect", "left", "right"),
      x,
      x,
      z,
      z,
      angle,
      angle,
      (shape, a, b, c, d, turn, tilt) => {
        const desk =
          shape === "rect"
            ? compact
            : { ...corner, params: { ...corner.params, orientation: shape } };
        const top = deskSpecOf(catalog, desk)!;
        const back = -top.depthMm / 2;
        const setup = scene(
          [
            item("monitor-arm", a, back + 30),
            { ...screen(0), params: { stand: "vesa" }, mount: { parentId: id(1), socket: "vesa" } },
            item("mousepad", b, back + 300 + c, turn),
            item("keyboard", a, back + 300 + d, tilt),
            item("speakers", b, back + 300 + d, turn),
            item("pc-case", a, back + 300 + c, tilt),
          ],
          desk,
        );
        const snapshot = structuredClone(setup);
        const alerts = evaluateFit(setup, catalog);
        for (const alert of alerts) {
          const fixes = suggestFixes(setup, catalog, alert, alerts);
          expect(fixes.length).toBeLessThanOrEqual(3);
          for (const fix of fixes) {
            expect(SetupV1Schema.safeParse(fix.setup).success).toBe(true);
            expect(parseSetup(JSON.stringify(fix.setup), catalog).ok).toBe(true);
            for (const remaining of evaluateFit(fix.setup, catalog)) {
              expect(key(remaining)).not.toBe(key(alert));
              const old = alerts.find((a) => key(a) === key(remaining));
              expect(old).toBeDefined();
              expect(measure(remaining)).toBeLessThanOrEqual(measure(old!) + 1e-9);
            }
          }
        }
        expect(setup).toEqual(snapshot);
      },
    ),
    { seed: 170152, numRuns: 36 },
  );
});
