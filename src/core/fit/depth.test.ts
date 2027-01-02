import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import {
  createSetup,
  deskForChoice,
  evaluateFit,
  fitVerdict,
  parseSetup,
  recheckFix,
  suggestFixes,
  type SetupObject,
  type SetupV1,
} from "../index";

const catalog = testCatalog();
const id = (n: number) => "ba000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, {
  id: id(100),
  now: "2027-01-02T10:00:00.000Z",
  name: "Depth",
})!;
const corner = deskForChoice(catalog, "desk.corner/standard")!;
function item(
  type: SetupObject["type"],
  x: number,
  z: number,
  params: SetupObject["params"] = {},
  rotationY = 0,
): SetupObject {
  return {
    type,
    id: id(1),
    catalogId: type + ".generic",
    catalogVersion: 1,
    params,
    transform: { x, z, rotationY },
    mount: null,
    materials: {},
    label: null,
    product: null,
  };
}
function scene(items: SetupObject[], depth = 550, depthMarginMm = 200, width = 1200): SetupV1 {
  return {
    ...empty,
    desk: { ...empty.desk, params: { width, depth } },
    objects: items.map((o, i) => ({ ...o, id: id(i + 1) })),
    alertSettings: { ...empty.alertSettings, depthMarginMm },
  };
}
const screen = item("monitor", 0, -145, { standBaseD: 260 });
const keyboard = item("keyboard", 0, 55);
const depths = (s: SetupV1) => evaluateFit(s, catalog).filter((a) => a.code === "deskDepth");
const tips = (s: SetupV1) => evaluateFit(s, catalog).filter((a) => a.code === "viewingDistance");
function fixes(s: SetupV1) {
  const alerts = evaluateFit(s, catalog);
  return suggestFixes(
    s,
    catalog,
    alerts.find((a) => a.code === "deskDepth")!,
    alerts,
  );
}

describe("desk depth", () => {
  it("counts the 260 mm footprint once and preserves the rear distances of both objects", () => {
    const s = scene([screen, keyboard]);
    const alerts = evaluateFit(s, catalog);
    // 260 + 140 + 200 - 550 = 50. Panel at 130 + 20 from the back.
    expect(alerts).toMatchObject([
      {
        code: "deskDepth",
        severity: "error",
        monitorId: id(1),
        keyboardId: id(2),
        mm: 50,
        marginMm: 200,
        polygon: [
          [-600, 275],
          [600, 275],
          [600, 325],
          [-600, 325],
        ],
      },
      { code: "viewingDistance", severity: "info", objectId: id(1), mm: 400, targetMm: 500 },
    ]);
    expect(fitVerdict(alerts, 2)).toEqual({ status: "doesntFit", count: 1 });
    const options = fixes(s);
    expect(options.map((f) => f.change)).toEqual([
      { kind: "resizeDesk", axis: "depth", side: "front", mm: 600 },
      { kind: "resizeObject", objectId: id(1), param: "standBaseD", value: 210 },
    ]);
    const [grow, shrink] = options;
    expect(grow!.setup.objects.map((o) => o.transform.z + 300)).toEqual([130, 330]);
    expect(shrink!.setup.objects[0]!.params).toEqual({ standBaseD: 210 });
    expect(evaluateFit(grow!.setup, catalog)).toMatchObject([{ code: "viewingDistance", mm: 450 }]);
    expect(evaluateFit(shrink!.setup, catalog)).toMatchObject([
      { code: "viewingDistance", mm: 400 },
    ]);
    expect(recheckFix({ ...s }, catalog, grow!)).toBeUndefined();
    expect(
      recheckFix(s, catalog, {
        ...grow!,
        change: { kind: "resizeDesk", axis: "depth", side: "front", mm: 590 },
      }),
    ).toBeUndefined();
  });

  it("omits a missing or separate pair and accepts equality at 150 mm", () => {
    for (const items of [
      [],
      [screen],
      [keyboard],
      [item("monitor", -350, 0, { standBaseD: 260 }), item("keyboard", 350, 0)],
    ])
      expect(depths(scene(items))).toEqual([]);
    expect(depths(scene([screen, keyboard], 550, 150))).toEqual([]);
    expect(depths(scene([screen, keyboard], 550, 151))[0]!.mm).toBe(1);
    expect(fixes(scene([screen, keyboard], 550, 151)).map((f) => f.change)).toMatchObject([
      { mm: 560 },
      { value: 250 },
    ]);
  });

  it("names the worst pair once and rejects a smaller stand that leaves the other pair blocked", () => {
    const s = scene([
      item("monitor", -305, -145, { standBaseD: 230 }),
      item("keyboard", -305, 55),
      item("monitor", 305, -145, { standBaseD: 260 }),
      item("keyboard", 305, 55),
    ]);
    // 230 + 140 + 200 needs 20 mm. 260 + 140 + 200 needs 50 mm.
    expect(depths(s)).toMatchObject([{ mm: 50, monitorId: id(3), keyboardId: id(4) }]);
    expect(fixes(s).map((f) => f.change)).toMatchObject([{ kind: "resizeDesk", mm: 600 }]);
  });

  it("projects a turned keyboard and never suggests an out-of-range desk or stand", () => {
    const turned = item("keyboard", 0, 0, {}, 90);
    // The full-size keyboard now needs its 440 mm width along Z.
    expect(depths(scene([screen, turned], 550, 100))[0]!.mm).toBeCloseTo(260 + 440 + 100 - 550);
    expect(fixes(scene([screen, turned], 1000, 500))).toEqual([]);
    const monitor = item("monitor", 0, 0, {}, 90);
    const panelWidth = (27 * 25.4 * 16) / Math.sqrt(337) + 14;
    expect(depths(scene([monitor, keyboard]))[0]!.mm).toBeCloseTo(panelWidth + 140 + 200 - 550);
  });

  it("ignores tangency and a sliver of a tilted panel, even after a 1 mm step", () => {
    // At 45° the rightmost corner is at -250 + (305.86 + 20) / √2 = -19.58.
    // The keyboard starts at -19, -20 or -21. The last cut is only 2 × 1.42 mm deep.
    for (const x of [201, 200, 199]) {
      const s = scene([item("monitor", -250, -60, {}, 45), item("keyboard", x, 0)], 600, 100);
      expect(evaluateFit(s, catalog)).toMatchObject([{ code: "viewingDistance" }]);
    }
  });

  it("counts the panel alone beside the stand and ignores half a millimetre of stand", () => {
    // Stand ends at -70. The turned keyboard starts at x - 70.
    // 40 + 440 + 100 fits in 700, whereas 190 + 440 + 100 needs another 30.
    const at = (x: number) =>
      scene([item("monitor", -200, -200), item("keyboard", x, 0, {}, 90)], 700, 100, 1400);
    for (const x of [100, 0, -0.5]) expect(evaluateFit(at(x), catalog)).toEqual([]);
    expect(depths(at(-1))).toMatchObject([{ mm: expect.closeTo(30, 8) }]);
  });

  it("clips both sides of the notch before counting a single pair", () => {
    // 49″ panel, 70° clockwise. Its left tip is at x ≈ 198.31. On either side of
    // x = 200 the shared slice ends by 201, so its span is < 3 / (sin70 cos70) < 10.
    // 10 + 440 + 100 < 600. Neither branch needs to grow.
    const k = item("keyboard", 131, -350, {}, 270);
    const m = item("monitor", 405, -170, { diagonalIn: 49 }, 290);
    const s = { ...scene([m, k], 1400, 100, 1600), desk: corner };
    expect(evaluateFit(s, catalog)).toMatchObject([{ code: "viewingDistance" }]);
    // A perpendicular panel straddling the junction needs both strips. Report the
    // limiting depth once: the 600 mm arm, not a second issue for the 1400 mm return.
    const across = item("monitor", 200, -150, { diagonalIn: 49 }, 90);
    const width = (49 * 25.4 * 16) / Math.sqrt(337) + 14;
    expect(depths({ ...s, objects: [across, s.objects[1]!] })).toMatchObject([
      { edge: "main", mm: expect.closeTo(width + 440 + 100 - 600, 8) },
    ]);
  });

  it("offers the last catalogue step when the residual is within tolerance", () => {
    const s = scene(
      [item("monitor", 0, -90, { diagonalIn: 34 }, 281), item("keyboard", 0, 369)],
      950,
      100,
      1600,
    );
    const angle = (79 * Math.PI) / 180;
    const width = (34 * 25.4 * 16) / Math.sqrt(337) + 14;
    const projected = width * Math.sin(angle) + 40 * Math.cos(angle);
    expect(depths(s)[0]!.mm).toBeCloseTo(projected + 140 + 100 - 950, 8);
    const options = fixes(s);
    expect(options.map((f) => f.change)).toMatchObject([{ kind: "resizeDesk", mm: 1000 }]);
    expect(depths(recheckFix(s, catalog, options[0]!)!.setup)).toEqual([]);
  });

  it.each([-1, 1])("stops at the inside of the L and separates the return (%i)", (sign) => {
    const desk = {
      ...corner,
      params: { ...corner.params, orientation: sign === 1 ? "right" : "left" },
    };
    const m = item("monitor", -300 * sign, -550, { standBaseD: 260 });
    const k = item("keyboard", -300 * sign, -300);
    const wing = item("keyboard", 500 * sign, 250);
    const s = { ...scene([m, k, wing], 1400, 250), desk };
    // Main arm ends at -700 + 600. Front of panel is -530.
    expect(depths(s)).toMatchObject([{ edge: "main", mm: 260 + 140 + 250 - 600 }]);
    expect(tips(s)).toMatchObject([{ mm: 430 }]);
    expect(depths({ ...scene([m, wing], 1400, 250), desk })).toEqual([]);
    const along = {
      ...scene([item("monitor", 500 * sign, -550, { diagonalIn: 24 }), wing], 1400, 500),
      desk,
    };
    expect(depths(along)).toEqual([]);
    expect(tips(along)).toEqual([]);
  });
});

describe("screen to front edge", () => {
  it.each([
    [24, 450],
    [24.5, 500],
    [27, 500],
    [32, 500],
    [32.5, 600],
  ])("uses the declared %s inch diagonal", (diagonalIn, targetMm) => {
    const at = (gap: number) => scene([item("monitor", 0, 400 - 20 - gap, { diagonalIn })], 800);
    expect(tips(at(targetMm))).toEqual([]);
    const s = at(diagonalIn === 27 ? 450 : targetMm - 1);
    const alerts = evaluateFit(s, catalog);
    expect(alerts).toMatchObject([
      { code: "viewingDistance", mm: diagonalIn === 27 ? 450 : targetMm - 1, targetMm },
    ]);
    expect(fitVerdict(alerts, 1)).toEqual({ status: "fits", count: 0 });
    expect(suggestFixes(s, catalog, alerts[0]!, alerts)).toEqual([]);
  });

  it("uses the mounted panel, not the saved pose or stand", () => {
    const arm = item("monitor-arm", -400, -270);
    const child = {
      ...screen,
      params: { stand: "vesa", standBaseD: 260 },
      mount: { parentId: id(1), socket: "vesa" },
    };
    const s = scene([arm, child, keyboard], 600, 300);
    // Panel only: 40 + 140 + 300 < 600. Rear clamp centre + reach + panel = 30 + 90 + 40.
    expect(depths(s)).toEqual([]);
    expect(tips(s)).toMatchObject([{ objectId: id(2), mm: 600 - 30 - 90 - 40 }]);
    const tight = scene([arm, child, keyboard], 600, 450);
    expect(depths(tight)).toMatchObject([{ mm: 30 }]);
    expect(fixes(tight).map((f) => f.change)).toMatchObject([{ kind: "resizeDesk", mm: 630 }]);
  });

  it("uses the nearest rotated corner and lets a protruding panel speak for itself", () => {
    const s = scene([item("monitor", 0, 0, {}, 45)], 700);
    const halfWidth = (27 * 25.4 * 8) / Math.sqrt(337) + 7;
    expect(tips(s)[0]!.mm).toBeCloseTo(350 - (halfWidth + 20) / Math.SQRT2);
    expect(evaluateFit(scene([item("monitor", 0, 260)]), catalog)).toMatchObject([
      { code: "overflow", side: "front", mm: 260 + 95 - 275 },
    ]);
  });

  it("measures a tilted face where it crosses the notch, not at the far wing corner", () => {
    // At -45°, the front face follows z = -450 + (x - 200) + 20√2.
    // At x = 200 the arm ends at -100. Points farther right have the long return.
    const s = { ...scene([item("monitor", 200, -450, {}, -45)]), desk: corner };
    expect(tips(s)[0]!.mm).toBeCloseTo(350 - 20 * Math.SQRT2);
  });

  it("uses only the front face and tolerates a corner just across the notch", () => {
    // Back left x ≈ 195.74, front left x ≈ 209.42. The whole face is above the return.
    const onWing = (x: number, z: number, angle: number) => ({
      ...scene([item("monitor", x, z, {}, angle)]),
      desk: corner,
    });
    expect(evaluateFit(onWing(490, -450, 20), catalog)).toEqual([]);
    const a = (20 * Math.PI) / 180;
    const w = (27 * 25.4 * 8) / Math.sqrt(337) + 7;
    const gap = 700 - 360 - w * Math.sin(a) - 20 * Math.cos(a);
    // Front left x ≈ 199.74 then 200.74: neither pose overflows the notch.
    for (const x of [494, 495])
      expect(evaluateFit(onWing(x, 360, 340), catalog)).toMatchObject([
        { code: "viewingDistance", mm: expect.closeTo(gap, 8) },
      ]);
    // A face parallel to the depth axis has zero width but still has a nearest end.
    expect(tips(scene([item("monitor", 0, 0, {}, 90)], 700))[0]!.mm).toBeCloseTo(350 - w);
    expect(tips(scene([item("monitor", 0, -150, {}, 180)], 700))).toEqual([]);
  });

  it("rejects a desk extension that would replace a panel overflow with a new Tip", () => {
    // The second panel extends 5 mm beyond the front. Growing by 50 would expose a 45 mm gap.
    const s = scene([screen, keyboard, item("monitor", 450, 260)]);
    expect(fixes(s).map((f) => f.change)).toMatchObject([
      { kind: "resizeObject", param: "standBaseD", value: 210 },
    ]);
  });
});

// Independent oracle for turns strictly between 0° and 90°. In the object's frame
// |x cos - z sin| ≤ w and |x sin + z cos| ≤ d. Solve both for z on [left, right]
// and cap by the extreme corner. Reflect x to get the back extent.
function rectangle(w: number, d: number, angle: number) {
  const c = Math.cos((angle * Math.PI) / 180),
    s = Math.sin((angle * Math.PI) / 180);
  const reach = w * c + d * s;
  function front(left: number, right: number) {
    if (Math.min(reach, right) - Math.max(-reach, left) <= 0.5) return -Infinity;
    return Math.min(w * s + d * c, (w + right * c) / s, (d - left * s) / c);
  }
  return { reach, front };
}

it("bounds the shortage by the actual common strip on both sides of a 1 mm move", () => {
  let clear = 0,
    blocked = 0,
    transitions = 0;
  fc.assert(
    fc.property(
      fc.integer({ min: 50, max: 80 }),
      fc.integer({ min: 1, max: 89 }),
      fc.integer({ min: 1, max: 89 }),
      fc.integer({ min: 0, max: 540 }),
      (cm, turn, angle, offset) => {
        const depth = 10 * cm;
        const panel = rectangle((27 * 25.4 * 8) / Math.sqrt(337) + 7, 20, turn);
        const base = rectangle(130, 95, turn);
        const keys = rectangle(220, 70, angle);
        const reach = Math.max(panel.reach, base.reach);
        const monitor = item("monitor", -240, -100, {}, turn);
        function at(x: number) {
          // Coordinates relative to the monitor. All X extents fit within the 1200 mm desk.
          const left = Math.max(-reach, x - keys.reach);
          const right = Math.min(reach, x + keys.reach);
          const m =
            Math.max(panel.front(left, right), base.front(left, right)) +
            Math.max(panel.front(-right, -left), base.front(-right, -left));
          const k = keys.front(left - x, right - x) + keys.front(x - right, x - left);
          const missing = m + k + 100 - depth;
          const setup = scene(
            [monitor, item("keyboard", x - 240, 80, {}, angle)],
            depth,
            empty.alertSettings.depthMarginMm,
          );
          const alerts = depths(setup);
          if (missing <= 0.5) {
            expect(alerts).toEqual([]);
            clear++;
          } else {
            expect(alerts).toMatchObject([{ mm: expect.closeTo(missing, 7) }]);
            blocked++;
          }
          return alerts.length;
        }
        if (at(offset) !== at(offset + 1)) transitions++;
      },
    ),
    // At 45° both clipped spans shrink 1 mm per lateral mm. Their sum
    // crosses 500.5 mm between offsets 301 and 302 (502.30 → 500.30).
    { seed: 160153, numRuns: 1000, examples: [[60, 45, 45, 301]] },
  );
  expect(clear).toBeGreaterThan(0);
  expect(blocked).toBeGreaterThan(0);
  expect(transitions).toBeGreaterThan(0);
});

it("rechecks every offered depth fix on seeded layouts, without a new finding", () => {
  let checked = 0;
  fc.assert(
    fc.property(
      fc.integer({ min: 50, max: 75 }),
      fc.integer({ min: 16, max: 26 }),
      fc.integer({ min: 100, max: 500 }),
      fc.integer({ min: 0, max: 90 }),
      fc.integer({ min: 0, max: 45 }),
      fc.boolean(),
      (depth, stand, margin, angle, turn, extra) => {
        const s = scene(
          [
            item("monitor", 0, -110, { standBaseD: stand * 10 }, turn),
            item("keyboard", 0, 80, {}, angle),
            ...(extra ? [item("monitor", 340, -145), item("mouse", 245, 90)] : []),
          ],
          depth * 10,
          margin,
        );
        const before = evaluateFit(s, catalog);
        const a = before.find((a) => a.code === "deskDepth");
        if (!a) return;
        for (const proposal of suggestFixes(s, catalog, a, before)) {
          const verified = recheckFix(s, catalog, proposal);
          expect(verified?.setup).toEqual(proposal.setup);
          const next = verified!.setup;
          expect(next.alertSettings).toEqual(s.alertSettings);
          expect(parseSetup(JSON.stringify(next), catalog).ok).toBe(true);
          const after = evaluateFit(next, catalog);
          expect(after.some((b) => b.code === "deskDepth")).toBe(false);
          for (const b of after) {
            expect(
              before.some(
                (old) =>
                  old.code === b.code &&
                  (!("objectId" in b) || ("objectId" in old && old.objectId === b.objectId)) &&
                  (!("side" in b) || ("side" in old && old.side === b.side)) &&
                  (!("otherId" in b) || ("otherId" in old && old.otherId === b.otherId)),
              ),
            ).toBe(true);
          }
          checked++;
        }
      },
    ),
    { seed: 160152, numRuns: 250 },
  );
  expect(checked).toBeGreaterThan(100);
});
