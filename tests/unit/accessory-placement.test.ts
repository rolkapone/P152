import { expect, it, vi } from "vitest";
import * as accessories from "../../src/core/geometry/accessories";
import {
  addObject,
  createSetup,
  deskForChoice,
  deskSpecOf,
  isOnDesk,
  objectFootprint,
  objectSupportHeightMm,
  parseSetup,
  resolveSceneObjects,
  type ObjectSpec,
  type SetupV1,
} from "../../src/core";
import { testCatalog } from "./helpers/fixtures";

const catalog = testCatalog();
const now = "2027-01-01T10:00:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(100), now, name: "Accessories" })!;
type Kind = ObjectSpec["type"];
const five: Kind[] = ["monitor", "keyboard", "mouse", "pc-case", "mousepad"];
const extras = ["speakers", "lamp", "controller-stand"] as const;
const rect = (width: number, depth: number) => ({
  ...empty,
  desk: { ...empty.desk, params: { ...empty.desk.params, width, depth } },
});
function add(setup: SetupV1, kind: Kind) {
  const result = addObject(
    setup,
    catalog,
    kind,
    id(setup.objects.length + 1),
    now,
    kind === "monitor-arm" ? id(1) : null,
  );
  if (!result.ok) throw new Error(kind + " " + result.error);
  return result.value;
}
function attempt(setup: SetupV1, kind: Kind) {
  const before = structuredClone(setup);
  const result = addObject(setup, catalog, kind, id(99), now);
  expect(setup).toEqual(before);
  if (!result.ok) {
    expect(result.error).toBe("noRoom");
    return null;
  }
  expect(setup.objects.every((o, i) => result.value.objects[i] === o)).toBe(true);
  expect(parseSetup(JSON.stringify(result.value), catalog)).toEqual(result);
  const desk = deskSpecOf(catalog, setup.desk)!;
  const scene = resolveSceneObjects(catalog, result.value.objects);
  const item = scene.at(-1)!;
  for (const part of objectFootprint(item.spec, item.transform)) {
    for (const [x, z] of part.corners)
      expect(isOnDesk(desk, Math.round(x * 1e6) / 1e6, Math.round(z * 1e6) / 1e6)).toBe(true);
  }
  const { x, z, rotationY } = item.transform;
  return [
    Math.round(x),
    Math.round(z),
    rotationY,
    ...(item.spec.type === "speakers" ? [item.spec.spacingMm] : []),
    ...(item.spec.type === "lamp" ? [item.spec.reachMm] : []),
  ];
}

it("uses the study on 1400, leaving the space between speakers free", () => {
  expect(extras.map((kind) => attempt(empty, kind))).toEqual([
    [0, -205, 0, 1000],
    [600, 50, 0, 250],
    [-515, 100, 0],
  ]);
  const pair = add(empty, "speakers");
  expect(add(pair, "monitor").objects[1]!.transform).toEqual({ x: 45, z: -220, rotationY: 0 });
  expect(add(add(empty, "monitor"), "speakers").objects[1]!.transform).toEqual(
    pair.objects[0]!.transform,
  );
  const keyboard = add(empty, "keyboard");
  keyboard.objects[0]!.transform.z = -205;
  expect(attempt(keyboard, "speakers")).toEqual([0, -205, 0, 1000]);
});

function sequence(start: SetupV1) {
  let setup = start;
  return extras.map((kind) => {
    const result = attempt(setup, kind);
    if (result) setup = add(setup, kind);
    return result;
  });
}

it.each([
  [1400, 700, [null, [600, -175, 0, 170], [-515, 195, 0]]],
  [
    1600,
    800,
    [
      [77, -251, 0, 1000],
      [686, 57, 0, 250],
      [-589, 186, 0],
    ],
  ],
  [
    2400,
    800,
    [
      [0, -234, 0, 1000],
      [1029, 57, 0, 250],
      [-883, 186, 0],
    ],
  ],
] as const)("places each accessory with five objects on %i × %i", (width, depth, expected) => {
  const setup = five.reduce(add, rect(width, depth));
  const results = extras.map((kind) => attempt(setup, kind));
  expect(results).toEqual(expected);
  expect(sequence(setup)).toEqual(expected);
});

it("keeps the mounted screen and clamp fixed", () => {
  const mounted = add(add(empty, "monitor"), "monitor-arm");
  const results = extras.map((kind) => attempt(mounted, kind));
  expect(results).toEqual([
    [0, -205, 0, 1000],
    [600, 50, 0, 170],
    [-515, 100, 0],
  ]);
  expect(sequence(mounted)).toEqual(results);
});

it("keeps the lamp on the right with the mounted panel, inputs, mat and speakers", () => {
  const kinds: Kind[] = ["monitor", "monitor-arm", "keyboard", "mouse", "mousepad", "speakers"];
  const setup = kinds.reduce(add, empty);
  const before = structuredClone(setup);
  const result = add(setup, "lamp");
  expect(setup).toEqual(before);
  const scene = resolveSceneObjects(catalog, result.objects);
  expect(scene[4]!.transform).toEqual({ x: 70, z: 105, rotationY: 0 });
  for (const [index, item] of setup.objects.entries()) {
    if (item.type !== "mousepad") expect(result.objects[index]).toBe(item);
    if (item.type === "keyboard" || item.type === "mouse")
      expect(objectSupportHeightMm(scene[index]!, scene)).toBe(4);
  }
  const panel = scene[0]!;
  const lamp = scene.at(-1)!;
  const right = panel.transform.x + panel.spec.widthMm / 2;
  for (const part of objectFootprint(lamp.spec, lamp.transform)) {
    expect(Math.min(...part.corners.map(([x]) => x))).toBeGreaterThan(right);
  }
  expect(result.objects.at(-1)).toMatchObject({
    transform: { x: 600, z: 50, rotationY: 0 },
    params: { reach: 170 },
  });
  expect(parseSetup(JSON.stringify(result), catalog)).toEqual({ ok: true, value: result });
});

it("preserves mat support when a shift would uncover the mouse", () => {
  const kinds: Kind[] = ["monitor", "monitor-arm", "keyboard", "mouse", "mousepad", "speakers"];
  const setup = kinds.reduce(add, empty);
  setup.objects[3]!.transform.x = 525;
  expect(attempt(setup, "lamp")).toEqual([-415, 50, 0, 210]);
});

it("does not shorten a lamp when adding and mounting a monitor later", () => {
  const lamp = add(empty, "lamp");
  const screen = add(lamp, "monitor");
  const result = addObject(screen, catalog, "monitor-arm", id(3), now, id(2));
  if (!result.ok) throw new Error(result.error);
  expect(result.value.objects[0]).toBe(lamp.objects[0]);
  expect(lamp.objects[0]!.params["reach"]).toBe(250);
  const scene = resolveSceneObjects(catalog, result.value.objects);
  const panel = scene[1]!;
  expect(panel.transform.x + panel.spec.widthMm / 2).toBeCloseTo(280);
});

it("leaves the lamp at full reach on 1800 with the five study objects", () => {
  expect(attempt(five.reduce(add, rect(1800, 800)), "lamp")).toEqual([771, 57, 0, 250]);
});

it.each(["left", "right"])(
  "places on a %s L and uses a quarter turn on a filled main arm",
  (orientation) => {
    const corner = deskForChoice(catalog, "desk.corner/standard")!;
    const start = { ...empty, desk: { ...corner, params: { ...corner.params, orientation } } };
    const setup = five.reduce(add, start);
    const results = extras.map((kind) => attempt(setup, kind));
    const left = orientation === "left";
    expect(results).toEqual([
      [left ? -368 : 471, -106, left ? 90 : -90, 1000],
      [686, -357, 0, 250],
      [-589, -196, 0],
    ]);
    expect(sequence(setup)).toEqual(results);
    const full = add(start, "mousepad");
    full.objects[0]!.params = { width: 1600, depth: 600, corner: 0, thickness: 4 };
    full.objects[0]!.transform = { x: 0, z: -400, rotationY: 0 };
    const pair = attempt(full, "speakers");
    expect(pair).toEqual([left ? -313 : 313, 299, left ? 90 : -90, 610]);
  },
);

it.each(extras)("refuses %s without changing a covered desk", (kind) => {
  const full = add(empty, "mousepad");
  full.objects[0]!.params = { width: 1400, depth: 700, corner: 0 };
  full.objects[0]!.transform = { x: 0, z: 0, rotationY: 0 };
  expect(attempt(full, kind)).toBeNull();
});

it("stores the closest permitted pitch and never resizes an existing pair", () => {
  const small = rect(800, 500);
  const pair = add(small, "speakers");
  expect(pair.objects[0]!.params["spacing"]).toBe(610);
  const larger = { ...pair, desk: empty.desk };
  expect(add(larger, "controller-stand").objects[0]).toBe(pair.objects[0]);
  expect(attempt(empty, "speakers")?.at(-1)).toBe(1000);
});

it("widens the pitch only as far as necessary to flank a full-depth mat", () => {
  const setup = add(empty, "mousepad");
  setup.objects[0]!.params = { ...setup.objects[0]!.params, width: 850, depth: 700, corner: 0 };
  setup.objects[0]!.transform = { x: 0, z: 0, rotationY: 0 };
  expect(attempt(setup, "speakers")).toEqual([0, -205, 0, 1040]);
});

function placementWork(setup: SetupV1, kind: Kind) {
  const original = accessories.accessoryTranslations;
  let positions = 0;
  const searches = vi.spyOn(accessories, "accessoryTranslations").mockImplementation((...args) => {
    const bounds = original(...args);
    return {
      ...bounds,
      contains(x, z) {
        positions++;
        return bounds.contains(x, z);
      },
    };
  });
  try {
    const result = addObject(setup, catalog, kind, id(46), now);
    return { result, positions, searches: searches.mock.calls.length };
  } finally {
    searches.mockRestore();
  }
}

it.each(["mice", "study"])("bounds accessory search work at 15 and 45 objects (%s)", (scene) => {
  let setup = scene === "mice" ? empty : five.reduce(add, empty);
  while (setup.objects.length < 45) setup = add(setup, "mouse");
  // Keep the five anchors and sample one mouse per four in place, preserving the same search paths.
  const sparse = { ...setup, objects: setup.objects.filter((_, i) => i < 5 || (i - 5) % 4 === 2) };
  expect(sparse.objects).toHaveLength(15);
  for (const kind of extras) {
    const small = placementWork(sparse, kind);
    const full = placementWork(setup, kind);
    const refused = scene === "study" && kind === "speakers";
    for (const work of [small, full]) {
      if (refused) expect(work.result).toEqual({ ok: false, error: "noRoom" });
      else expect(work.result.ok, kind).toBe(true);
      expect(work.positions, kind).toBeGreaterThan(0);
    }
    // Tripling the objects permits 7× the position checks, below quadratic (9×) and cubic (27×) growth.
    expect(full.positions, kind).toBeLessThanOrEqual(7 * small.positions);
    // The busiest 45-object case visits 57,203 positions, including unsuccessful reaches.
    expect(full.positions, kind).toBeLessThan(60_000);
    // Pair plus two pitch bounds and one retry, or upright plus 16 reaches and one mat check.
    expect(full.searches, kind).toBeLessThanOrEqual(
      { "controller-stand": 1, speakers: 4, lamp: 18 }[kind],
    );
  }
});
