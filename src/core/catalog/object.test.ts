import { describe, expect, it } from "vitest";
import { fixture, readCatalogFiles, testCatalog } from "../../../tests/unit/helpers/fixtures";
import { parseSetup } from "../io/parseSetup";
import { monitorArcPoint, objectSpec, objectSpecOf } from "./object";
import { isEnumParam } from "./schema";
import { validateCatalog } from "./validate";

const catalog = testCatalog();
const types = [
  "monitor",
  "pc-case",
  "keyboard",
  "mouse",
  "mousepad",
  "monitor-arm",
  "lamp",
  "speakers",
  "controller-stand",
];

describe("object specifications (US-008)", () => {
  it.each([
    ["pc-case", 210, 420, 450],
    ["keyboard", 440, 140, 28],
    ["mouse", 65, 120, 38],
    ["mousepad", 900, 400, 4],
  ] as const)("resolves the default %s in mm", (type, widthMm, depthMm, heightMm) => {
    expect(objectSpec(catalog, `${type}.generic`)).toMatchObject({
      type,
      widthMm,
      depthMm,
      heightMm,
    });
  });

  it("uses the diagonal of the visible screen in inches, excluding its frame", () => {
    const spec = objectSpec(catalog, "monitor.generic");
    if (spec?.type !== "monitor") throw new Error("Missing monitor");
    expect(spec.diagonalIn).toBe(27);
    expect(Math.round(spec.diagonalMm)).toBe(686);
    expect(spec.panel.visibleArcMm).toBeCloseTo(597.73, 2);
    expect(spec.panel.visibleHeightMm).toBeCloseTo(336.22, 2);
    expect(spec.widthMm).toBeCloseTo(611.73, 2);
    expect(spec.depthMm).toBe(190);
    expect(spec.heightMm).toBeCloseTo(459.11, 2);
    expect(spec.base).toMatchObject({ widthMm: 260, depthMm: 190 });
  });

  it("uses the arc for a curved screen and keeps even a 49 inch 16:10 panel off the desk", () => {
    const wide = objectSpec(catalog, "monitor.generic", {
      diagonalIn: 49,
      ratio: "16:10",
      curveRadius: 1000,
      bezel: 15,
      depth: 80,
    });
    if (wide?.type !== "monitor") throw new Error("Missing monitor");
    const arc = (49 * 25.4 * 16) / Math.hypot(16, 10) + 30;
    expect(wide.widthMm).toBeCloseTo(2000 * Math.sin(arc / 2000), 8);
    expect(wide.panel.maxZ).toBeCloseTo(40 + 1000 * (1 - Math.cos(arc / 2000)), 8);
    expect(wide.depthMm).toBeCloseTo(95 + wide.panel.maxZ);
    expect(wide.heightMm - wide.panel.heightMm).toBeCloseTo(30);
    expect(monitorArcPoint(0, 1000)).toEqual([0, 0]);
    expect(monitorArcPoint(41, 0)).toEqual([41, 0]);
  });

  it.each(types)("supports all %s presets, enum choices and numeric bounds", (type) => {
    const id = `${type}.generic`;
    const entry = catalog.objectTypes.get(id)!;
    for (const preset of entry.presets ?? [])
      expect(objectSpec(catalog, id, preset.params)).not.toBeNull();
    for (const [key, def] of Object.entries(entry.params)) {
      const allowed = isEnumParam(def) ? def.enum : [def.min, def.max];
      for (const value of allowed) expect(objectSpec(catalog, id, { [key]: value })).not.toBeNull();
      const forbidden = isEnumParam(def)
        ? ["unsupported"]
        : [def.min - 0.1, def.max + 0.1, NaN, Infinity, "1"];
      for (const value of forbidden) expect(objectSpec(catalog, id, { [key]: value })).toBeNull();
    }
    const spec = objectSpec(catalog, id)!;
    expect(Object.isFrozen(spec)).toBe(true);
    expect(spec.materials).toEqual(
      Object.fromEntries(entry.slots.map((slot) => [slot.id, slot.default])),
    );
    expect(objectSpec(catalog, id, { untrusted: 1e6 })).toBeNull();
    expect(objectSpec(catalog, id, {}, { untrusted: "mat.graphite" })).toBeNull();
    expect(objectSpec(catalog, id, {}, { [entry.slots[0]!.id]: "mat.missing" })).toBeNull();
  });

  it("checks setup type, version and supported generator before resolving material slots", () => {
    const parsed = parseSetup(fixture("valid", "full"), catalog);
    if (!parsed.ok) throw new Error("Invalid setup fixture");
    const item = parsed.value.objects.find((o) => o.type === "keyboard")!;
    const overridden = { ...item, materials: { keycaps: "mat.graphite" } };
    expect(objectSpecOf(catalog, overridden)).toMatchObject({
      type: "keyboard",
      format: "tkl",
      keys: 87,
      widthMm: 360,
      materials: { keycaps: "mat.graphite" },
    });
    expect(objectSpecOf(catalog, { ...item, catalogVersion: 999 })).toBeNull();
    expect(objectSpecOf(catalog, { ...item, type: "mouse" })).toBeNull();
    expect(objectSpec(catalog, "missing")).toBeNull();
    expect(objectSpec(catalog, "desk.rect")).toBeNull();
    expect(objectSpec(catalog, "unknown.generic")).toBeNull();
    expect(parsed.value.objects.every((o) => objectSpecOf(catalog, o))).toBe(true);
    expect(objectSpec(catalog, "pc-case.generic", { fans: 1.5 })).toBeNull();
  });

  it("does not interpret unknown studio keys or inherited input properties", () => {
    const files = readCatalogFiles();
    const changed = validateCatalog({
      ...files,
      studio: { ...(files.studio as object), objects: { width: 7 }, fans: 90000, diagonalIn: 999 },
    });
    if (!changed.ok) throw new Error("Additional studio notes should be accepted");
    for (const type of types) {
      const id = `${type}.generic`;
      const inherited: Record<string, number> = Object.create({ width: 1e6, fans: -1 });
      expect(objectSpec(changed.value, id, inherited)).toEqual(objectSpec(catalog, id));
    }
  });
});
