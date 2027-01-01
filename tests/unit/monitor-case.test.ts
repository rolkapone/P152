import { describe, expect, it } from "vitest";
import {
  objectFootprint,
  objectSpec,
  objectSpecOf,
  parseSetup,
  validateCatalog,
  type ParamValue,
  type SetupV1,
} from "../../src/core";
import { monitorGeometries } from "../../src/render/generators/monitor";
import { caseGeometries } from "../../src/render/generators/pcCase";
import { fixture, readCatalogFiles, testCatalog } from "./helpers/fixtures";
import { boundsOf, expectBounds, expectSlots } from "./helpers/objectGeometry";

const catalog = testCatalog();

function fiveObjects(fans: number) {
  const setup = JSON.parse(fixture("valid", "full")) as SetupV1;
  setup.objects = setup.objects.filter((item) =>
    ["monitor", "pc-case", "keyboard", "mouse", "mousepad"].includes(item.type),
  );
  for (const item of setup.objects) {
    item.mount = null;
    if (item.type === "pc-case") item.params = { fans, width: 205.5 };
    if (item.type === "monitor") item.params = { diagonalIn: 27.5 };
    if (item.type === "mouse") item.params = { length: 118.25 };
  }
  return JSON.stringify(setup);
}

describe("PC fan limits on both sides of the render boundary", () => {
  it("rejects fractional counts at import instead of losing one visible object", () => {
    expect(parseSetup(fiveObjects(1.5), catalog)).toEqual({
      ok: false,
      error: { code: "invalidParam", path: "objects[4].params.fans" },
    });
    for (const fans of [0, 1, 2, 3]) {
      const result = parseSetup(fiveObjects(fans), catalog);
      if (!result.ok) throw new Error("Valid fan count rejected");
      const models = result.value.objects.map((item) => objectSpecOf(catalog, item));
      expect(models.filter(Boolean)).toHaveLength(5);
      expect(models).toContainEqual(
        expect.objectContaining({ type: "pc-case", fans, widthMm: 205.5 }),
      );
      expect(models).toContainEqual(expect.objectContaining({ type: "monitor", diagonalIn: 27.5 }));
      expect(models).toContainEqual(expect.objectContaining({ type: "mouse", depthMm: 118.25 }));
    }
  });

  it("rejects a catalog advertising four fans and enforces the limit even if validation is bypassed", () => {
    const files = readCatalogFiles();
    const raw = files.objectTypes["pc-case.json"] as { params: { fans: { max: number } } };
    raw.params.fans.max = 4;
    const result = validateCatalog(files);
    expect(result.ok ? [] : result.error).toContainEqual(
      expect.objectContaining({ source: "pc-case.json", path: "params.fans", code: "bounds" }),
    );
    const entry = catalog.objectTypes.get("pc-case.generic")!;
    const bad = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
    bad.objectTypes.set(entry.id, {
      ...entry,
      params: { ...entry.params, fans: { min: 0, max: 4, default: 3 } },
    });
    expect(parseSetup(fiveObjects(4), bad)).toMatchObject({
      ok: false,
      error: { code: "invalidParam" },
    });
    expect(objectSpec(bad, entry.id, { fans: 4 })).toBeNull();
    const tower = objectSpec(bad, entry.id, { fans: 3 });
    if (tower?.type !== "pc-case") throw new Error("Missing tower");
    for (const fans of [4, 1.5, -1, NaN])
      expect(() => caseGeometries({ ...tower, fans })).toThrow(RangeError);
  });

  it("checks defaults and presets even when the document omits the fan count", () => {
    const files = readCatalogFiles();
    const raw = files.objectTypes["pc-case.json"] as {
      params: { fans: { default: number } };
      presets: { params: Record<string, number> }[];
    };
    raw.params.fans.default = 1.5;
    raw.presets[0]!.params.fans = 2.5;
    const result = validateCatalog(files);
    expect(result.ok ? [] : result.error).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "params.fans", code: "bounds" }),
        expect.objectContaining({ path: "presets[0].params.fans", code: "invalidPreset" }),
      ]),
    );
    const entry = catalog.objectTypes.get("pc-case.generic")!;
    const bad = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
    bad.objectTypes.set(entry.id, {
      ...entry,
      params: { ...entry.params, fans: { min: 0, max: 3, default: 1.5 } },
    });
    expect(parseSetup(fixture("valid", "full"), bad)).toMatchObject({
      ok: false,
      error: { code: "invalidParam" },
    });
    expect(objectSpec(bad, entry.id)).toBeNull();
  });
});

function checkMonitor(params: Record<string, ParamValue>) {
  const spec = objectSpec(catalog, "monitor.generic", params);
  if (spec?.type !== "monitor") throw new Error("Missing monitor");
  const slots = monitorGeometries(spec);
  const triangles = expectSlots(spec, slots, 3, 2500);
  const [main, panel] = objectFootprint(spec);
  const stand = slots.filter((s) => s.slot === "stand");
  expect(stand).toHaveLength(spec.stand === "stand" ? 1 : 0);
  if (panel) expectBounds(boundsOf(stand), main!);
  const head = boundsOf(slots.filter((s) => s.slot !== "stand"));
  expectBounds(head, panel ?? main!);
  expect(head.min.y).toBeGreaterThanOrEqual(0.02999);
  const screen = slots.find((s) => s.slot === "screen")!;
  expect(screen.artwork).toBe("screen");
  const position = screen.geometry.getAttribute("position");
  const radius = spec.panel.curveRadiusMm;
  // Both ends curve towards the user and the midpoint stays on the bezel's front plane.
  const outer = radius ? radius * (1 - Math.cos(spec.panel.visibleArcMm / (2 * radius))) : 0;
  expect(position.getZ(0) * 1000).toBeCloseTo(spec.panel.thicknessMm / 2 + outer, 3);
  if (radius) expect(boundsOf([screen]).min.z * 1000).toBeCloseTo(spec.panel.thicknessMm / 2, 3);
  for (const { geometry } of slots) geometry.dispose();
  return triangles;
}

function checkTower(params: Record<string, ParamValue>) {
  const spec = objectSpec(catalog, "pc-case.generic", params);
  if (spec?.type !== "pc-case") throw new Error("Missing case");
  const slots = caseGeometries(spec);
  const triangles = expectSlots(spec, slots, 5, 3000);
  expectBounds(boundsOf(slots), objectFootprint(spec)[0]!);
  const feet = boundsOf(slots.filter((s) => s.slot === "feet"));
  expect(feet.min.y).toBeCloseTo(0, 6);
  expect(feet.max.y).toBeCloseTo(0.008, 6);
  expect(slots.find((s) => s.slot === "led")?.artwork).toBe("case-details");
  const glass = slots.find((s) => s.slot === "glass");
  if (spec.glassSide === "none") expect(glass).toBeUndefined();
  else {
    const sign = spec.glassSide === "left" ? -1 : 1;
    expect(boundsOf([glass!]).min.x * 1000).toBeCloseTo((sign * spec.widthMm) / 2, 3);
    expect(glass!.geometry.getAttribute("normal").getX(0)).toBeCloseTo(sign, 4);
  }
  for (const { geometry } of slots) geometry.dispose();
  return triangles;
}

describe("monitor and PC geometry in metres (US-008)", () => {
  it("matches the default placement and each monitor and case preset", () => {
    for (const [type, check] of [
      ["monitor", checkMonitor],
      ["pc-case", checkTower],
    ] as const) {
      check({});
      for (const preset of catalog.objectTypes.get(`${type}.generic`)!.presets!)
        check(preset.params);
    }
  });

  it.each(["16:9", "16:10", "21:9", "32:9"])(
    "bounds the stand and %s panel independently",
    (ratio) => {
      for (const curveRadius of [0, 1000, 1500, 1800]) {
        for (const stand of ["stand", "none", "vesa"]) {
          const common = { ratio, curveRadius, stand };
          checkMonitor({
            ...common,
            diagonalIn: 19,
            depth: 15,
            bezel: 3,
            standBaseW: 320,
            standBaseD: 260,
          });
          checkMonitor({
            ...common,
            diagonalIn: 49,
            depth: 80,
            bezel: 15,
            standBaseW: 200,
            standBaseD: 160,
          });
        }
      }
    },
  );

  it.each(["none", "left", "right"])(
    "keeps all details inside the tower with glass on %s",
    (glassSide) => {
      for (const frontPanel of ["mesh", "solid"]) {
        for (const fans of [0, 1, 2, 3]) {
          checkTower({ glassSide, frontPanel, fans, width: 160, height: 280, depth: 300 });
          checkTower({ glassSide, frontPanel, fans, width: 260, height: 600, depth: 560 });
        }
      }
    },
  );

  it("draws the mesh and fan bank separately from the solid front", () => {
    const solid = checkTower({ frontPanel: "solid", fans: 0 });
    const mesh = checkTower({ frontPanel: "mesh", fans: 0 });
    expect(mesh).toBeGreaterThan(solid);
    expect(checkTower({ frontPanel: "mesh", fans: 3 })).toBeGreaterThan(mesh);
  });

  it("ignores extra studio parameters, including potential tessellation overrides", () => {
    const files = readCatalogFiles();
    const result = validateCatalog({
      ...files,
      studio: {
        ...(files.studio as object),
        segments: 9999,
        curveRadius: 1000,
        fans: 0,
        glassSide: "none",
      },
    });
    if (!result.ok) throw new Error("Expected additional studio annotations to be accepted");
    for (const type of ["monitor", "pc-case"]) {
      const positions = [result.value, catalog].map((source) => {
        const spec = objectSpec(source, `${type}.generic`)!;
        if (spec.type !== "monitor" && spec.type !== "pc-case") throw new Error("Invalid object");
        const slots = spec.type === "monitor" ? monitorGeometries(spec) : caseGeometries(spec);
        return slots.map(({ geometry }) => {
          const vertices = geometry.getAttribute("position").array;
          geometry.dispose();
          return vertices;
        });
      });
      expect(positions[0]).toEqual(positions[1]);
    }
  });
});
