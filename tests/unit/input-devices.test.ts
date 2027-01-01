import { describe, expect, it } from "vitest";
import { objectFootprint, objectSpec, type ParamValue } from "../../src/core";
import { keyboardGeometries } from "../../src/render/generators/keyboard";
import { mouseGeometries } from "../../src/render/generators/mouse";
import { matGeometries } from "../../src/render/generators/mousepad";
import { testCatalog } from "./helpers/fixtures";
import { boundsOf, expectBounds, expectSlots } from "./helpers/objectGeometry";

const catalog = testCatalog();

function checkKeyboard(params: Record<string, ParamValue>) {
  const spec = objectSpec(catalog, "keyboard.generic", params);
  if (spec?.type !== "keyboard") throw new Error("Missing keyboard");
  const slots = keyboardGeometries(spec);
  expectBounds(boundsOf(slots), objectFootprint(spec)[0]!);
  expect(expectSlots(spec, slots, 3, 2500)).toEqual(300 + 12 * spec.keys);
  const caps = slots.find((s) => s.slot === "keycaps")!;
  expect(caps.instances).toHaveLength(spec.keys);
  expect(new Set(caps.instances!.map(({ colorSlot }) => colorSlot))).toEqual(
    new Set(["accent", "keycaps"]),
  );
  const vertices = caps.geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const top = vertices.getY(i) > 0;
    expect(Math.abs(vertices.getX(i)) * 1000).toBeCloseTo(top ? 0.415 : 0.5);
    expect(Math.abs(vertices.getZ(i)) * 1000).toBeCloseTo(top ? 0.41 : 0.5);
  }
  const keys = caps.instances!.map((instance) => boundsOf([{ ...caps, instances: [instance] }]));
  expect(keys.every((a) => a.min.y > 0)).toBe(true);
  expect(keys.every((a, i) => keys.every((b, j) => i === j || !a.intersectsBox(b)))).toBe(true);
  expect(keys.some((a) => a.max.x - a.min.x > 0.08)).toBe(true);
  const tallKeys = keys.filter((a) => a.max.z - a.min.z > 0.03);
  expect(tallKeys).toHaveLength(["96", "full"].includes(spec.format) ? 2 : 0);
  expect(boundsOf([caps]).max.y * 1000).toBeCloseTo(spec.heightMm, 3);
  for (const { geometry } of slots) geometry.dispose();
}

function checkMouse(params: Record<string, ParamValue>) {
  const spec = objectSpec(catalog, "mouse.generic", params);
  if (spec?.type !== "mouse") throw new Error("Missing mouse");
  const slots = mouseGeometries(spec);
  expectSlots(spec, slots, 2, 1200);
  expect(spec.materials.body).toBe("mat.matte-black");
  expectBounds(boundsOf(slots), objectFootprint(spec)[0]!);
  const body = boundsOf(slots.filter((s) => s.slot === "body"));
  const accent = boundsOf(slots.filter((s) => s.slot === "accent"));
  expectBounds(body, objectFootprint(spec)[0]!);
  expect(body.containsBox(accent)).toBe(true);
  expect(accent.min.y).toBeGreaterThan(0);
  for (const { geometry } of slots) geometry.dispose();
}

function checkMat(params: Record<string, ParamValue>) {
  const spec = objectSpec(catalog, "mousepad.generic", params);
  if (spec?.type !== "mousepad") throw new Error("Missing mat");
  const slots = matGeometries(spec);
  expectSlots(spec, slots, 1, 400);
  const bounds = boundsOf(slots);
  expectBounds(bounds, objectFootprint(spec)[0]!);
  expect(bounds.min.y * 1000).toBeCloseTo(0, 4);
  expect(bounds.max.y * 1000).toBeCloseTo(spec.heightMm, 4);
  const vertices = slots[0]!.geometry.getAttribute("position");
  let outer = 0;
  for (let i = 0; i < vertices.count; i++) {
    const dx = Math.abs(vertices.getX(i)) * 1000 - spec.widthMm / 2 + spec.cornerMm;
    const dz = Math.abs(vertices.getZ(i)) * 1000 - spec.depthMm / 2 + spec.cornerMm;
    outer = Math.max(outer, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)));
  }
  expect(outer).toBeCloseTo(spec.cornerMm, 1);
  for (const { geometry } of slots) geometry.dispose();
}

describe("input devices (US-008)", () => {
  it("matches the default placement and each mouse and mat preset", () => {
    checkKeyboard({});
    for (const [type, check] of [
      ["mouse", checkMouse],
      ["mousepad", checkMat],
    ] as const) {
      check({});
      for (const preset of catalog.objectTypes.get(`${type}.generic`)!.presets!)
        check(preset.params);
    }
  });

  it.each(["60", "65", "75", "tkl", "96", "full"])(
    "fits tapered, separate caps to the %s chassis",
    (format) => {
      checkKeyboard({ format });
      for (const height of [18, 40]) {
        for (const tilt of [0, 9]) {
          for (const caseMargin of [4, 14]) checkKeyboard({ format, height, tilt, caseMargin });
        }
      }
    },
  );

  it("keeps the wheel and button seams inside the mouse envelope", () => {
    for (const length of [95, 135]) {
      for (const width of [50, 80]) {
        for (const height of [28, 48]) checkMouse({ length, width, height });
      }
    }
  });

  it("keeps a square or rounded mat flat across the full range of thicknesses", () => {
    for (const corner of [0, 0.2, 1, 30]) {
      for (const thickness of [2, 6]) {
        checkMat({ width: 200, depth: 200, corner, thickness });
        checkMat({ width: 1800, depth: 900, corner, thickness });
      }
    }
    checkMat({ width: 780, depth: 330, thickness: 5, corner: 17 });
  });
});
