import { expect, it } from "vitest";
import { fixture, testCatalog } from "../../../tests/unit/helpers/fixtures";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import { objectFootprint } from "../geometry/objectFootprint";
import { parseSetup } from "../io/parseSetup";
import { createSetup } from "../schema/createSetup";
import type { SetupV1 } from "../schema/setupV1";
import { addObject } from "./addObject";
import { deskForChoice, setDesk } from "./desk";
import { unmountMonitor } from "./unmountMonitor";

const catalog = testCatalog();
const now = "2027-01-01T10:00:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(100), now, name: "Arm" })!;
const noRoom = { ok: false, error: "noRoom" };
const invalid = { ok: false, error: "invalid" };
const reachX = 450 * Math.sqrt(0.96);
const scene = (setup: SetupV1) => resolveSceneObjects(catalog, setup.objects);

function add(setup: SetupV1, type: Parameters<typeof addObject>[2], selected?: string) {
  const result = addObject(setup, catalog, type, id(setup.objects.length + 1), now, selected);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

it.each(["desk.rect/standard", "desk.corner/standard", "desk.corner/large"])(
  "clamps to the main rear edge on %s and uses the actual desk thickness",
  (choice) => {
    const desk = deskForChoice(catalog, choice)!;
    const start = { ...empty, desk: { ...desk, params: { ...desk.params, thickness: 38 } } };
    const z = -Number(desk.params["depth"]) / 2 + 30;
    const arm = add(start, "monitor-arm").objects[0]!;
    expect(arm.params["clampDeskThickness"]).toBe(38);
    expect(arm.transform).toEqual({
      x: (-355 * Number(desk.params["width"])) / 1400,
      z,
      rotationY: 0,
    });
    const first = add(start, "monitor");
    const mounted = add(first, "monitor-arm", id(1));
    expect(mounted.objects[1]!.transform).toEqual({
      x: first.objects[0]!.transform.x - reachX,
      z,
      rotationY: 0,
    });
    expect(mounted.objects[0]).toMatchObject({
      params: { stand: "vesa" },
      mount: { parentId: id(2), socket: "vesa" },
    });
    expect(mounted.objects[0]!.transform).toBe(first.objects[0]!.transform);
    expect(first.objects[0]).toMatchObject({ params: { stand: "stand" }, mount: null });
    expect(scene(mounted)[0]!.transform.z).toBe(z + 110);
    expect(parseSetup(JSON.stringify(mounted), catalog)).toEqual({ ok: true, value: mounted });
  },
);

it("keeps the original array and object identities when there are no arms", () => {
  const setup = add(add(empty, "monitor"), "keyboard");
  const before = structuredClone(setup);
  const result = setDesk(setup, deskForChoice(catalog, "desk.rect/compact")!, catalog, now);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.objects).toBe(setup.objects);
  expect(result.value.objects[0]).toBe(setup.objects[0]);
  expect(result.value.objects[1]).toBe(setup.objects[1]);
  expect(setup).toEqual(before);
});

it.each(["left", "right"])(
  "moves an empty arm to the outer rear of a %s L and back",
  (orientation) => {
    const start = add(empty, "monitor-arm");
    const corner = deskForChoice(catalog, "desk.corner/standard")!;
    const desk = { ...corner, params: { ...corner.params, orientation, thickness: 38 } };
    const next = setDesk(start, desk, catalog, now);
    if (!next.ok) throw new Error(next.error);
    expect(next.value.objects[0]).toMatchObject({
      transform: { x: -355, z: -670, rotationY: 0 },
      params: { clampDeskThickness: 38 },
    });
    const back = setDesk(next.value, start.desk, catalog, now);
    if (!back.ok) throw new Error(back.error);
    expect(back.value.objects).toEqual(start.objects);
    expect(start.objects[0]!.transform.z).toBe(-320);
  },
);

it("clamps every x to the new width even when two clamps end up overlapping", () => {
  const mounted = add(add(empty, "monitor"), "monitor-arm", id(1));
  const arm = mounted.objects[1]!;
  const extra = (n: number, x: number) => ({
    ...arm,
    id: id(n),
    transform: { ...arm.transform, x },
  });
  const start = { ...mounted, objects: [...mounted.objects, extra(3, 560), extra(4, -610)] };
  const before = structuredClone(start);
  const desk = { ...start.desk, params: { ...start.desk.params, width: 800, thickness: 40 } };
  const result = setDesk(start, desk, catalog, now);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.objects[0]).toBe(start.objects[0]);
  const arms = result.value.objects.slice(1);
  expect(arms.map((item) => item.transform.x)).toEqual([-360, 360, -360]);
  expect(arms.map((item) => item.params["clampDeskThickness"])).toEqual([40, 40, 40]);
  expect(scene(result.value)[0]!.transform.x).toBeCloseTo(-360 + reachX);
  expect(start).toEqual(before);
});

it("still moves the arm if a new desk is too thick for the clamp", () => {
  const setup = add(empty, "monitor-arm");
  const other = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
  const entry = other.objectTypes.get("desk.rect")!;
  other.objectTypes.set(entry.id, {
    ...entry,
    params: { ...entry.params, thickness: { default: 25, min: 18, max: 90 } },
  });
  const desk = { ...setup.desk, params: { ...setup.desk.params, depth: 1000, thickness: 90 } };
  const result = setDesk(setup, desk, other, now);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.desk.params["thickness"]).toBe(90);
  expect(result.value.objects[0]).toMatchObject({
    transform: { z: -470 },
    params: { clampDeskThickness: 25 },
  });
});

it("keeps an empty arm and adds a free standing screen clear of its plate", () => {
  const arm = add(empty, "monitor-arm");
  const next = add(arm, "monitor");
  expect(next.objects[0]).toBe(arm.objects[0]);
  expect(next.objects[1]).toMatchObject({ mount: null, params: { stand: "stand" } });
  expect(next.objects[1]!.transform.z - 95).toBeGreaterThanOrEqual(-230);
  const tower = add(arm, "pc-case");
  expect(tower.objects[0]).toBe(arm.objects[0]);
});

it("mounts the selected right-hand screen, leaving the other and its stand alone", () => {
  const pair = add(add(empty, "monitor"), "monitor");
  const mounted = add(pair, "monitor-arm", id(2));
  expect(mounted.objects[0]).toBe(pair.objects[0]);
  expect(mounted.objects[1]!.mount?.parentId).toBe(id(3));
  expect(scene(mounted)[1]!.transform.x).toBeCloseTo(pair.objects[1]!.transform.x);
  expect(addObject(pair, catalog, "pc-case", id(3), now)).toEqual(noRoom);
  expect(addObject(mounted, catalog, "pc-case", id(4), now)).toEqual(noRoom);
  const detached = unmountMonitor(mounted, catalog, id(2), now);
  if (!detached.ok) throw new Error(detached.error);
  expect(detached.value.objects[0]).toBe(pair.objects[0]);
  expect(detached.value.objects[1]!.transform.z).toBeGreaterThan(-220);
  expect(detached.value.objects[2]).toBe(mounted.objects[2]);
  // Even the leftmost clamp would put the left panel in front of the right one.
  const before = structuredClone(pair);
  expect(addObject(pair, catalog, "monitor-arm", id(3), now, id(1))).toEqual(noRoom);
  expect(pair).toEqual(before);
});

it("can mount the first of two monitors and frees its entire old stand", () => {
  const start = { ...empty, desk: deskForChoice(catalog, "desk.rect/gaming")! };
  const pair = add(add(start, "monitor"), "monitor");
  const mounted = add(pair, "monitor-arm", id(1));
  expect(mounted.objects[0]!.mount?.parentId).toBe(id(3));
  expect(mounted.objects[1]).toBe(pair.objects[1]);
  const mouse = add(start, "mouse").objects[0]!;
  mounted.objects[0]!.transform = mouse.transform;
  const withMouse = add(mounted, "mouse");
  expect(withMouse.objects[3]!.transform).toEqual(mouse.transform);
  expect(scene(withMouse)[0]!.transform.x).toBeCloseTo(pair.objects[0]!.transform.x);
});

it("slides the clamp just far enough to clear an obstacle, without moving the tower", () => {
  const start = add(add(empty, "pc-case"), "monitor");
  const tower = start.objects[0]!;
  tower.transform = { x: -315, z: 140, rotationY: 0 };
  const mounted = add(start, "monitor-arm", id(2));
  expect(mounted.objects[0]).toBe(tower);
  const panel = scene(mounted)[1]!;
  expect(panel.transform.x - panel.spec.widthMm / 2).toBeCloseTo(-210);
  expect(mounted.objects[2]!.transform.z).toBe(-320);
  tower.transform.x = 0;
  const before = structuredClone(start);
  expect(addObject(start, catalog, "monitor-arm", id(3), now, id(2))).toEqual(noRoom);
  expect(start).toEqual(before);
});

it("keeps a mounted panel fixed for subsequent screens and towers, ignoring the saved stand pose", () => {
  const start = { ...empty, desk: deskForChoice(catalog, "desk.rect/gaming")! };
  const mounted = add(add(start, "monitor"), "monitor-arm", id(1));
  mounted.objects[0]!.transform = { x: -740, z: 160, rotationY: 90 };
  const panel = scene(mounted)[0]!;
  expect(panel.transform.rotationY).toBe(0);
  expect(objectFootprint(panel.spec, panel.transform).map((part) => part.role)).toEqual([
    "overhang",
  ]);
  for (const kind of ["monitor", "pc-case"] as const) {
    const next = add(mounted, kind);
    const objects = scene(next);
    expect(next.objects[0]).toBe(mounted.objects[0]);
    expect(next.objects[1]).toBe(mounted.objects[1]);
    expect(objects[0]).toEqual(panel);
    const added = objects[2]!;
    expect(Math.abs(added.transform.x - panel.transform.x)).toBeGreaterThanOrEqual(
      (added.spec.widthMm + panel.spec.widthMm) / 2 - 1e-6,
    );
  }
  const compact = add(add(empty, "monitor"), "monitor-arm", id(1));
  expect(addObject(compact, catalog, "monitor", id(3), now)).toEqual(noRoom);
});

it("ignores missing, unrelated and already mounted selections and checks VESA spacing", () => {
  const first = add(empty, "monitor");
  for (const selected of [undefined, id(99)]) {
    expect(add(first, "monitor-arm", selected).objects[0]).toBe(first.objects[0]);
  }
  const keyboard = add(first, "keyboard");
  expect(add(keyboard, "monitor-arm", id(2)).objects[0]).toBe(first.objects[0]);
  const mounted = add(first, "monitor-arm", id(1));
  expect(add(mounted, "monitor-arm", id(1)).objects[0]).toBe(mounted.objects[0]);
  const other = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
  const entry = other.objectTypes.get("monitor.generic")!;
  other.objectTypes.set(entry.id, { ...entry, placement: { ...entry.placement, vesaMm: [75] } });
  expect(parseSetup(JSON.stringify(mounted), other)).toMatchObject({
    ok: false,
    error: { code: "invalidMount" },
  });
  const result = addObject(first, other, "monitor-arm", id(2), now, id(1));
  expect(result).toMatchObject({
    ok: true,
    value: { objects: [{ mount: null }, { type: "monitor-arm" }] },
  });
});

it("refuses a covered edge, an unsupported thickness and a panel reaching through the desk", () => {
  const blocked = add(empty, "mousepad");
  blocked.objects[0]!.params = { width: 1400, depth: 400 };
  blocked.objects[0]!.transform = { x: 0, z: -150, rotationY: 0 };
  const before = structuredClone(blocked);
  expect(addObject(blocked, catalog, "monitor-arm", id(2), now)).toEqual(noRoom);
  expect(blocked).toEqual(before);
  const other = { ...catalog, objectTypes: new Map(catalog.objectTypes) };
  const arm = other.objectTypes.get("monitor-arm.generic")!;
  other.objectTypes.set(arm.id, {
    ...arm,
    params: { ...arm.params, clampDeskThickness: { min: 30, default: 30, max: 80 } },
  });
  expect(addObject(empty, other, "monitor-arm", id(1), now)).toEqual(invalid);
  const tall = add(empty, "monitor");
  tall.objects[0]!.params = { diagonalIn: 49, ratio: "16:10", bezel: 15 };
  expect(addObject(tall, catalog, "monitor-arm", id(2), now, id(1))).toEqual(noRoom);
});

it("detaches without deleting either object and refuses absent endpoints or a cycle", () => {
  const mounted = add(add(empty, "monitor"), "monitor-arm", id(1));
  const result = unmountMonitor(mounted, catalog, id(1), now);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.objects[0]).toMatchObject({ mount: null, params: { stand: "stand" } });
  expect(result.value.objects[1]).toBe(mounted.objects[1]);
  expect(parseSetup(JSON.stringify(result.value), catalog).ok).toBe(true);
  expect(unmountMonitor(mounted, catalog, id(9), now)).toEqual(invalid);
  const orphan = { ...mounted, objects: mounted.objects.slice(0, 1) };
  expect(unmountMonitor(orphan, catalog, id(1), now)).toEqual(invalid);
  expect(scene(orphan)).toEqual([]);
  mounted.objects[1]!.mount = { parentId: id(1), socket: "vesa" };
  expect(parseSetup(JSON.stringify(mounted), catalog)).toMatchObject({
    ok: false,
    error: { code: "invalidMount" },
  });
  expect(scene(mounted)).toEqual([]);
  expect(addObject(mounted, catalog, "monitor-arm", id(3), now, id(1))).toEqual(invalid);
});

it("still reads the existing curved 34-inch setup above the indicative 32-inch rating", () => {
  const loaded = parseSetup(fixture("valid", "full"), catalog);
  if (!loaded.ok) throw new Error(loaded.error.code);
  const monitor = scene(loaded.value).find(({ spec }) => spec.type === "monitor")!;
  expect(monitor.spec).toMatchObject({
    stand: "vesa",
    diagonalIn: 34,
    base: null,
    panel: { centerYMm: 340 },
  });
  expect(monitor.transform).toEqual({ x: reachX, z: -220, rotationY: 0 });
});
