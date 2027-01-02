import { expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { createSetup } from "../schema/createSetup";
import type { SetupV1 } from "../schema/setupV1";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import { evaluateFit } from "../fit/evaluate";
import { suggestFixes } from "../fit/suggest";
import { objectFootprint } from "../geometry/objectFootprint";
import { deskForChoice } from "./desk";
import { addObject } from "./addObject";
import { editObject, type ObjectEdit } from "./properties";
import { editSelection, type SelectionEdit } from "./selection";
import { unmountMonitor } from "./unmountMonitor";

const catalog = testCatalog();
const now = "2027-01-01T10:00:00.000Z";
const later = "2027-01-01T10:01:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(0), now, name: "Properties" })!;
function add(setup: SetupV1, type: Parameters<typeof addObject>[2]) {
  const result = addObject(setup, catalog, type, id(setup.objects.length + 1), now);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
function edit(setup: SetupV1, change: ObjectEdit, target = 1) {
  const result = editObject(setup, catalog, id(target), change, later);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.updatedAt).toBe(later);
  expect(result.value.desk).toBe(setup.desk);
  setup.objects.forEach((item, i) => {
    if (i !== target - 1) expect(result.value.objects[i]).toBe(item);
  });
  return result.value;
}
const pair = add(add(empty, "monitor"), "monitor");
const param = (key: string, value: string | number) => ({ kind: "param", key, value }) as const;

it("translates by whole millimetres from a fractional origin and respects placement limits", () => {
  const delta = (dxMm: number, dzMm: number) => ({ kind: "translate", dxMm, dzMm }) as const;
  const moved = edit(pair, delta(30, -10));
  expect(moved.objects[0]!.transform.x).toBe(pair.objects[0]!.transform.x + 30);
  expect(moved.objects[0]!.transform.z).toBe(-230);
  for (const change of [delta(0.5, 0), delta(0, Infinity), delta(2000, 0)]) {
    expect(editObject(pair, catalog, id(1), change, later).ok).toBe(false);
  }
  const arm = add(empty, "monitor-arm");
  expect(editObject(arm, catalog, id(1), delta(0, 1), later).ok).toBe(false);
});

it("UX-3/5 validates catalog members, inclusive limits and increments without mutating the source", () => {
  const before = structuredClone(pair);
  for (const value of [19, 27.5, 49]) {
    const next = edit(pair, param("diagonalIn", value));
    expect(next.objects[0]!.params["diagonalIn"]).toBe(value);
    expect(next.objects[0]!.transform).toBe(pair.objects[0]!.transform);
  }
  expect(edit(pair, param("curveRadius", 1500)).objects[0]!.params["curveRadius"]).toBe(1500);
  for (const change of [
    param("diagonalIn", 27.25),
    param("standBaseD", 185),
    param("ratio", "4:3"),
    param("depth", 81),
    param("depth", NaN),
    param("stand", "none"),
    param("stand", "vesa"),
    param("constructor", 5),
    param("unknown", 5),
  ]) {
    expect(editObject(pair, catalog, id(1), change, later).ok).toBe(false);
  }
  const unchanged = editObject(pair, catalog, id(1), param("depth", 40), later);
  expect(unchanged.ok && unchanged.value).toBe(pair);
  expect(editObject(pair, catalog, id(9), param("depth", 35), later).ok).toBe(false);
  expect(editObject(pair, catalog, id(1), param("depth", 35), "bad").ok).toBe(false);
  expect(pair).toEqual(before);
});

it("UX-2/9 edits exactly one axis at a time, keeping the centre on rotation", () => {
  const start = add(empty, "keyboard");
  const x = edit(start, { kind: "x", value: 703 });
  const y = edit(x, { kind: "y", value: 211 });
  expect(y.objects[0]!.transform).toEqual({ x: 3, z: 139, rotationY: 0 });
  for (const value of [0, 90, 359]) {
    expect(edit(y, { kind: "rotation", value }).objects[0]!.transform).toEqual({
      x: 3,
      z: 139,
      rotationY: value,
    });
  }
  for (const value of [-1, 360, 0.5, Infinity])
    expect(editObject(start, catalog, id(1), { kind: "rotation", value }, later).ok).toBe(false);
  for (const value of [0, 1400])
    expect(edit(y, { kind: "x", value }).objects[0]!.transform.x).toBe(value - 700);
  for (const value of [0, 700])
    expect(edit(y, { kind: "y", value }).objects[0]!.transform.z).toBe(350 - value);
  for (const value of [-1, 700.5, 701])
    expect(editObject(start, catalog, id(1), { kind: "y", value }, later).ok).toBe(false);
});

it("UX-2 excludes the notch, including with a mirrored return, but accepts the inner edge", () => {
  const desk = deskForChoice(catalog, "desk.corner/standard")!;
  for (const orientation of ["left", "right"]) {
    const start = {
      ...add(empty, "keyboard"),
      desk: { ...desk, params: { ...desk.params, orientation } },
    };
    const edge = edit(start, { kind: "y", value: 800 });
    expect(editObject(edge, catalog, id(1), { kind: "y", value: 799 }, later)).toEqual({
      ok: false,
      error: "outside",
    });
    const wing = edit(edge, { kind: "x", value: orientation === "left" ? 600 : 1000 });
    expect(edit(wing, { kind: "y", value: 0 }).objects[0]!.transform.z).toBe(700);
  }
});

it("UX-6 mounts only on a compatible free socket and detaches at the resolved centre, even over another screen", () => {
  const arm = add(empty, "monitor-arm").objects[0]!;
  const setup = {
    ...pair,
    objects: [...pair.objects, { ...arm, id: id(3) }, { ...arm, id: id(4) }],
  };
  const mount = { kind: "mount", value: id(3) } as const;
  const incompatible = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
  const screen = incompatible.objectTypes.get("monitor.generic")!;
  incompatible.objectTypes.set(screen.id, {
    ...screen,
    placement: { ...screen.placement, vesaMm: [75] },
  });
  expect(editObject(setup, incompatible, id(1), mount, later).ok).toBe(false);
  const mounted = edit(setup, mount);
  expect(mounted.objects[0]).toMatchObject({
    params: { stand: "vesa" },
    mount: { parentId: id(3), socket: "vesa" },
  });
  expect(editObject(mounted, catalog, id(2), mount, later).ok).toBe(false);
  for (const value of [id(1), id(2), id(99)])
    expect(editObject(setup, catalog, id(1), { kind: "mount", value }, later).ok).toBe(false);
  for (const kind of ["rotation", "y", "x"] as const)
    expect(editObject(mounted, catalog, id(1), { kind, value: 12 }, later).ok).toBe(false);
  expect(editObject(mounted, catalog, id(3), { kind: "y", value: 12 }, later).ok).toBe(false);
  expect(edit(mounted, { kind: "rotation", value: 12 }, 3).objects[2]!.transform.rotationY).toBe(
    12,
  );
  const switched = edit(mounted, { kind: "mount", value: id(4) });
  const moved = edit(switched, { kind: "x", value: 703 }, 4);
  expect(moved.objects[3]!.transform).toEqual({ x: 3, z: -320, rotationY: 0 });
  const centre = resolveSceneObjects(catalog, moved.objects)[0]!.transform;
  expect(centre.x).toBeCloseTo(3 + 450 * Math.sqrt(0.96));
  const detached = edit(moved, { kind: "mount", value: null });
  expect(detached.objects[0]).toMatchObject({
    mount: null,
    params: { stand: "stand" },
    transform: centre,
  });
  const beyond = edit(moved, { kind: "x", value: 1400 }, 4);
  const result = unmountMonitor(beyond, catalog, id(1), later);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.objects[0]!.transform).toEqual({ x: 700, z: -210, rotationY: 0 });
  expect(result.value.objects[1]).toBe(pair.objects[1]);
});

function apply(setup: SetupV1, change: SelectionEdit, target = 1) {
  const result = editSelection(setup, catalog, id(target), change, later);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

it("returns from beyond a corner or the cutout without stepping farther out", () => {
  const mouse = add(empty, "mouse");
  const compact = {
    ...edit(mouse, { kind: "position", x: 1400, y: 0 }),
    desk: deskForChoice(catalog, "desk.rect/compact")!,
  };
  const step = (direction: "left" | "right" | "up" | "down") =>
    ({ kind: "step", direction, mm: 10 }) as const;
  expect(editSelection(compact, catalog, id(1), step("right"), later).ok).toBe(false);
  const back = apply(compact, step("left"));
  expect(back.objects[0]!.transform).toMatchObject({ x: 500, z: 300 });
  const corner = {
    ...mouse,
    desk: deskForChoice(catalog, "desk.corner/standard")!,
    objects: [{ ...mouse.objects[0]!, transform: { x: 0, z: 30, rotationY: 0 } }],
  };
  expect(apply(corner, step("up")).objects[0]!.transform).toMatchObject({ x: 0, z: -100 });
  expect(apply(corner, step("right")).objects[0]!.transform).toMatchObject({ x: 200, z: 30 });
  expect(editSelection(corner, catalog, id(1), step("down"), later).ok).toBe(false);
});

it("keeps the clamp square to the edge for fit and proposed fixes after a swivel", () => {
  const setup = edit(add(empty, "monitor-arm"), { kind: "rotation", value: 270 });
  const [arm] = resolveSceneObjects(catalog, setup.objects);
  const { x } = arm!.transform;
  expect(objectFootprint(arm!.spec, arm!.transform)[0]!.corners).toEqual([
    [x - 40, -350],
    [x + 40, -350],
    [x + 40, -290],
    [x - 40, -290],
  ]);
  expect(evaluateFit(setup, catalog)).toEqual([]);
  const outside = edit(setup, { kind: "x", value: 20 });
  const alerts = evaluateFit(outside, catalog);
  expect(alerts).toMatchObject([{ code: "overflow", side: "left", mm: 20 }]);
  const fix = suggestFixes(outside, catalog, alerts[0]!, alerts).find(
    (f) => f.change.kind === "move",
  );
  expect(fix?.change).toMatchObject({ dxMm: 20, dzMm: 0 });
  expect(evaluateFit(fix!.setup, catalog)).toEqual([]);
});

it("copies both speakers as one item and reverses the 40 mm offsets at the front right", () => {
  const original = edit(add(empty, "speakers"), { kind: "position", x: 1400, y: 0 });
  const copy = apply(original, { kind: "duplicate", id: id(2) });
  expect(copy.objects).toHaveLength(2);
  expect(copy.objects[1]).toMatchObject({
    type: "speakers",
    params: original.objects[0]!.params,
    transform: { x: 1400 / 2 - 40, z: 700 / 2 - 40 },
  });
  expect(apply(copy, { kind: "delete" }, 2).objects).toEqual(original.objects);
  const full = {
    ...original,
    objects: Array.from({ length: 50 }, (_, i) => ({ ...original.objects[0]!, id: id(i + 1) })),
  };
  expect(editSelection(full, catalog, id(1), { kind: "duplicate", id: id(51) }, later)).toEqual({
    ok: false,
    error: "limit",
  });
});

it("steps and copies stay on the 600 mm deep main run of either L at the inside edge", () => {
  const desk = deskForChoice(catalog, "desk.corner/standard")!;
  for (const orientation of ["left", "right"]) {
    const setup = edit(
      { ...add(empty, "keyboard"), desk: { ...desk, params: { ...desk.params, orientation } } },
      { kind: "position", x: 800, y: 800 },
    );
    // The inside edge is 800 mm from the front of the 1400 mm deep L.
    expect(
      editSelection(setup, catalog, id(1), { kind: "step", direction: "down", mm: 1 }, later),
    ).toEqual({ ok: false, error: "outside" });
    expect(apply(setup, { kind: "step", direction: "up", mm: 100 }).objects[0]!.transform.z).toBe(
      700 - 800 - 100,
    );
    expect(apply(setup, { kind: "duplicate", id: id(2) }).objects[1]!.transform.z).toBe(
      700 - 800 - 40,
    );
  }
});

it("turns the arm and its child together, copies only a stand and detaches on delete", () => {
  const mounted = edit(add(add(empty, "monitor"), "monitor-arm"), { kind: "mount", value: id(2) });
  const turn = { kind: "turn", degrees: 15 } as const;
  expect(editSelection(mounted, catalog, id(1), turn, later).ok).toBe(false);
  const rotated = apply(mounted, turn, 2);
  const [monitor, arm] = resolveSceneObjects(catalog, rotated.objects);
  expect(monitor!.transform.rotationY).toBe(360 - 15);
  expect(arm!.transform.rotationY).toBe(360 - 15);
  expect(apply(rotated, { kind: "turn", degrees: -15 }, 2).objects).toEqual(mounted.objects);
  const duplicate = apply(rotated, { kind: "duplicate", id: id(3) });
  expect(duplicate.objects[0]).toBe(rotated.objects[0]);
  expect(duplicate.objects[2]).toMatchObject({ mount: null, transform: { rotationY: 345 } });
  const detached = apply(rotated, { kind: "delete" }, 2);
  expect(detached.objects).toHaveLength(1);
  expect(detached.objects[0]).toMatchObject({ mount: null, transform: monitor!.transform });
});
