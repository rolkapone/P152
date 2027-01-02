import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { objectSpecOf, type ObjectSpec } from "../catalog/object";
import { evaluateFit } from "../fit";
import { isOnDesk } from "../geometry/deskFootprint";
import { objectFootprint, objectSupportHeightMm } from "../geometry/objectFootprint";
import { parseSetup } from "../io/parseSetup";
import { createSetup } from "../schema/createSetup";
import { MAX_OBJECTS } from "../schema/limits";
import type { SetupV1 } from "../schema/setupV1";
import { addObject } from "./addObject";
import { deskForChoice, deskSpecOf, setDesk } from "./desk";

const catalog = testCatalog();
const now = "2027-01-01T10:00:00.000Z";
const later = "2027-01-01T10:05:00.000Z";
const uuid = (n: number) => "ae000000-0000-4000-8000-" + n.toString().padStart(12, "0");
const empty = createSetup(catalog, { id: uuid(100), now, name: "Study" })!;
type Kind = ObjectSpec["type"];
const types: Kind[] = ["monitor", "keyboard", "mouse", "pc-case", "mousepad"];

function orders(kinds: Kind[]): Kind[][] {
  if (!kinds.length) return [[]];
  return kinds.flatMap((first) =>
    orders(kinds.filter((t) => t !== first)).map((tail) => [first, ...tail]),
  );
}

function append(setup: SetupV1, type: Kind) {
  const result = addObject(setup, catalog, type, uuid(setup.objects.length + 1), later);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("opt-in placement without free space (US-014)", () => {
  const compact = { ...empty, desk: deskForChoice(catalog, "desk.rect/compact")! };
  const permissive = { allowOverflow: true };
  function add(setup: SetupV1, type: Kind, selectedId: string | null = null) {
    const result = addObject(
      setup,
      catalog,
      type,
      uuid(setup.objects.length + 1),
      later,
      selectedId,
      new Set(),
      permissive,
    );
    if (!result.ok) throw new Error(result.error);
    return result.value;
  }

  it.each([1, -1])("keeps the manual row and uses its freer side (direction %i)", (sign) => {
    const start = append(append(compact, "monitor"), "keyboard");
    const first = start.objects[0]!;
    first.transform = { x: -180 * sign, z: -165, rotationY: 0 };
    start.objects[1]!.transform = { x: 0, z: 70, rotationY: 0 };
    const before = structuredClone(start);
    expect(
      addObject(start, catalog, "monitor", uuid(3), later, null, new Set(), {
        allowOverflow: false,
      }),
    ).toEqual({ ok: false, error: "noRoom" });
    const pair = add(start, "monitor");
    expect(start).toEqual(before);
    expect(pair.objects.slice(0, 2)).toEqual(before.objects);
    // Two 27" panels need 611.73 + 10 mm between centres, rounded up to 630.
    // The mockup starts 320 mm from the left: 320 + 630 = 950.
    expect(pair.objects[2]!.transform).toEqual({ x: sign * (950 - 500), z: -165, rotationY: 0 });
    expect(evaluateFit(pair, catalog)).toMatchObject([
      {
        objectId: uuid(3),
        side: sign > 0 ? "right" : "left",
        mm: expect.closeTo((27 * 25.4 * 8) / Math.sqrt(337) + 7 - 50, 9),
      },
      { code: "viewingDistance", objectId: uuid(1), mm: 300 + 165 - 20 },
      { code: "viewingDistance", objectId: uuid(3), mm: 300 + 165 - 20 },
    ]);
  });

  it("keeps the centre on the desk even if that forces overlap", () => {
    const first = append(compact, "monitor");
    first.objects[0]!.transform.x = 5;
    const next = add(first, "monitor");
    expect(next.objects[1]!.transform).toEqual({ ...first.objects[0]!.transform, x: -500 });
    expect(next.objects[0]).toBe(first.objects[0]);
    // The panels overlap by more than their 40 mm thickness, so Z is the shortest exit.
    expect(evaluateFit(next, catalog)).toMatchObject([
      { code: "overflow", side: "left" },
      { code: "overlap", objectId: uuid(2), otherId: uuid(1), mm: 40 },
      { code: "viewingDistance", objectId: uuid(1) },
      { code: "viewingDistance", objectId: uuid(2) },
    ]);
  });

  it("accounts for a tower occupying the wider end of the row", () => {
    const start = append(append(compact, "monitor"), "pc-case");
    start.objects[0]!.transform = { x: -10, z: -165, rotationY: 0 };
    start.objects[1]!.transform = { x: 395, z: 0, rotationY: 0 };
    // The 210 mm tower occupies [290, 500] at panel height.
    const next = add(start, "monitor");
    expect(next.objects[2]!.transform).toEqual({ x: -500, z: -165, rotationY: 0 });
  });

  it("preserves free placements and never shifts a manual screen to group a pair", () => {
    expect(add(empty, "monitor")).toEqual(append(empty, "monitor"));
    const first = append(empty, "monitor");
    const next = add(first, "monitor");
    expect(next.objects[0]).toBe(first.objects[0]);
    expect(next.objects[1]!.transform.x).toBe(45 - 630);
  });

  const covered = append(empty, "mousepad");
  covered.objects[0]!.params = { width: 1400, depth: 700, corner: 0 };
  covered.objects[0]!.transform = { x: 0, z: 0, rotationY: 0 };

  it("keeps clamps on the back edge and staggers repeated copies", () => {
    const manual = append(covered, "monitor");
    const first = add(manual, "monitor-arm", uuid(2));
    expect(first.objects[1]).toBe(manual.objects[1]);
    // The study clamp is 355 mm left of centre, half its 60 mm depth from the back.
    expect(first.objects[2]!.transform).toEqual({ x: -355, z: -350 + 30, rotationY: 0 });
    const next = add(first, "monitor-arm");
    expect(next.objects[3]!.transform.z).toBe(-320);
    expect(next.objects[3]!.transform.x).not.toBe(-355);
    const alerts = evaluateFit(next, catalog);
    expect(alerts.filter((a) => a.code === "overflow")).toEqual([]);
    // Both plates reach z = -320 + 90 into the stand starting at -220 - 95.
    // The two 80 mm shoes are staggered by 40 mm and the mat covers the whole top.
    const intoStand = -320 + 90 - (-220 - 95);
    expect(alerts).toMatchObject([
      { code: "overlap", objectId: uuid(3), otherId: uuid(2), mm: intoStand },
      { code: "overlap", objectId: uuid(4), otherId: uuid(2), mm: intoStand },
      { code: "overlap", objectId: uuid(4), otherId: uuid(3), mm: 40 },
      { code: "occupancy", fraction: 1 },
    ]);
  });

  it("uses the study poses on a covered desk and keeps repeated objects visible", () => {
    for (const [type, x, z] of [
      ["pc-case", -535, -65],
      ["lamp", 600, 50],
      ["controller-stand", -515, 100],
      ["speakers", 0, -205],
      ["mousepad", 115, 105],
    ] as const) {
      const first = add(covered, type);
      expect(first.objects[1]!.transform).toEqual({ x, z, rotationY: 0 });
      const next = add(first, type);
      expect(next.objects[2]!.transform.x).not.toBe(x);
      expect(next.objects[1]).toBe(first.objects[1]);
      expect(next.objects[0]).toBe(covered.objects[0]);
    }
  });

  it("retains validation and the object limit", () => {
    const full = {
      ...empty,
      objects: Array.from({ length: 50 }, (_, i) => ({ ...covered.objects[0]!, id: uuid(i + 1) })),
    };
    expect(addObject(full, catalog, "lamp", uuid(51), later, null, undefined, permissive)).toEqual({
      ok: false,
      error: "limit",
    });
    expect(
      addObject(covered, catalog, "lamp", uuid(1), later, null, undefined, permissive),
    ).toEqual({ ok: false, error: "invalid" });
  });
});

describe("additional monitors (US-010)", () => {
  const width = (27 * 25.4 * 16) / Math.hypot(16, 9) + 14;
  const pitch = width + 10;
  const sized = (w: number, d: number) => ({
    ...empty,
    desk: { ...empty.desk, params: { width: w, depth: d } },
  });

  function expectRow(setup: SetupV1, xs: number[], z: number) {
    const desk = deskSpecOf(catalog, setup.desk)!;
    const row = setup.objects
      .filter((item) => item.type === "monitor")
      .sort((a, b) => a.transform.x - b.transform.x);
    expect(row).toHaveLength(xs.length);
    for (const [i, item] of row.entries()) {
      expect(item.transform).toMatchObject({ rotationY: 0, z });
      expect(item.transform.x).toBeCloseTo(xs[i]!, 6);
      if (i) expect(item.transform.x - row[i - 1]!.transform.x - width).toBeCloseTo(10, 6);
      for (const part of objectFootprint(objectSpecOf(catalog, item)!, item.transform))
        for (const [x, depth] of part.corners) expect(isOnDesk(desk, x, depth)).toBe(true);
    }
  }

  it("centres a pair on the default desk without mutating the first setup", () => {
    const first = append(empty, "monitor");
    const before = structuredClone(first);
    const pair = append(first, "monitor");
    expectRow(pair, [45 - pitch / 2, 45 + pitch / 2], -220);
    expect(first).toEqual(before);
    expect(pair.objects[0]!.id).toBe(first.objects[0]!.id);
  });

  it("refuses a second monitor alongside the tower on 1400 without changing the setup", () => {
    const study = types.reduce(append, empty);
    const before = structuredClone(study);
    expect(addObject(study, catalog, "monitor", uuid(6), now)).toEqual({
      ok: false,
      error: "noRoom",
    });
    expect(study).toEqual(before);
  });

  it("shifts the pair just clear of the tower at panel height on 1600 × 800", () => {
    const study = types.reduce(append, sized(1600, 800));
    const pair = append(study, "monitor");
    const left = (-535 * 1600) / 1400 + 210 / 2 + width / 2;
    expectRow(pair, [left, left + pitch], (-220 * 800) / 700);
    for (let i = 1; i < study.objects.length; i++) expect(pair.objects[i]).toBe(study.objects[i]);
  });

  it("adds a third screen on the free side on 2400 without moving either neighbour", () => {
    const pair = append(append(sized(2400, 700), "monitor"), "monitor");
    const three = append(pair, "monitor");
    const x = (45 * 2400) / 1400;
    expectRow(three, [x - pitch, x, x + pitch], -220);
    expect(three.objects[0]).toBe(pair.objects[0]);
    expect(three.objects[1]).toBe(pair.objects[1]);
  });

  it("moves both earlier monitors together when the tower blocks the third on 2400", () => {
    const study = types.reduce(append, sized(2400, 700));
    const pair = append(study, "monitor");
    const before = structuredClone(pair);
    const three = append(pair, "monitor");
    const left = (-535 * 2400) / 1400 + 105 + width / 2;
    expectRow(three, [left, left + pitch, left + 2 * pitch], -220);
    expect(pair).toEqual(before);
    for (let i = 1; i < study.objects.length; i++) expect(three.objects[i]).toBe(pair.objects[i]);
  });

  it("refuses a tower in front of the pair on 1400 without changing the setup", () => {
    const pair = append(append(empty, "monitor"), "monitor");
    const before = structuredClone(pair);
    expect(addObject(pair, catalog, "pc-case", uuid(3), now)).toEqual({
      ok: false,
      error: "noRoom",
    });
    expect(pair).toEqual(before);
  });

  it.each([1400, 1600, 1800, 2400])(
    "agrees on room for two screens and a tower in either order at %i",
    (w) => {
      const start = sized(w, w === 1400 ? 700 : 800);
      for (const order of [
        ["monitor", "monitor", "pc-case"],
        ["monitor", "pc-case", "monitor"],
        ["pc-case", "monitor", "monitor"],
      ] as const) {
        const two = append(append(start, order[0]), order[1]);
        const result = addObject(two, catalog, order[2], uuid(3), later);
        if (w === 1400) {
          expect(result).toEqual({ ok: false, error: "noRoom" });
          continue;
        }
        if (!result.ok) throw new Error(result.error);
        const objects = result.value.objects;
        const tower = objects.find((item) => item.type === "pc-case")!.transform;
        for (const screen of objects.filter((item) => item.type === "monitor"))
          expect(Math.abs(tower.x - screen.transform.x)).toBeGreaterThanOrEqual(
            105 + width / 2 - 1e-6,
          );
      }
    },
  );

  it.each([
    [1600, -259.43468, 362.291823, -670.297932],
    [1800, -563.869361, 57.857143, 468.720395],
    [2400, -544.583646, 77.142857, -955.446898],
  ] as const)(
    "uses the nearest free side without moving the monitors on %i × 800",
    (w, left, right, x) => {
      const pair = append(append(sized(w, 800), "monitor"), "monitor");
      const next = append(pair, "pc-case");
      expectRow(next, [left, right], (-220 * 800) / 700);
      expect(next.objects[0]).toBe(pair.objects[0]);
      expect(next.objects[1]).toBe(pair.objects[1]);
      expect(next.objects[2]!.transform).toMatchObject({ rotationY: 0, z: (-65 * 800) / 700 });
      expect(next.objects[2]!.transform.x).toBeCloseTo(x, 6);
    },
  );

  it("slides the pair as little as possible to leave 210 mm on the left on 1500", () => {
    const pair = append(append(sized(1500, 700), "monitor"), "monitor");
    const before = structuredClone(pair);
    const next = append(pair, "pc-case");
    const left = -750 + 210 + width / 2;
    expectRow(next, [left, left + pitch], -220);
    expect(next.objects[0]!.transform.x).toBeCloseTo(left);
    expect(next.objects[2]!.transform).toEqual({ x: -645, z: -65, rotationY: 0 });
    expect(pair).toEqual(before);
  });

  it("puts a second tower on the opposite side and refuses it beside two monitors on 1600", () => {
    const first = append(append(empty, "monitor"), "pc-case");
    const both = append(first, "pc-case");
    expect(both.objects[2]!.transform.x).toBeCloseTo(45 + width / 2 + 105);
    expect(both.objects[1]).toBe(first.objects[1]);
    const pair = append(append(sized(1600, 800), "monitor"), "monitor");
    const full = append(pair, "pc-case");
    expect(addObject(full, catalog, "pc-case", uuid(4), now)).toEqual({
      ok: false,
      error: "noRoom",
    });
  });

  it("keeps the original row and first monitor after widening the desk", () => {
    const first = append(empty, "monitor");
    const resized = { ...first, desk: sized(2400, 800).desk };
    const pair = append(resized, "monitor");
    expect(pair.objects[0]).toBe(first.objects[0]);
    expectRow(pair, [45, 45 + pitch], -220);
  });

  it.each(["left", "right"])("turns onto the %s wing only after filling the main row", (side) => {
    const desk = deskForChoice(catalog, "desk.corner/standard")!;
    const start = { ...empty, desk: { ...desk, params: { ...desk.params, orientation: side } } };
    const pair = append(append(start, "monitor"), "monitor");
    const x = (45 * 1600) / 1400;
    expectRow(pair, [x - pitch / 2, x + pitch / 2], -605);
    const three = append(pair, "monitor");
    expect(three.objects.slice(0, 2)).toEqual(pair.objects);
    const wing = three.objects[2]!;
    expect(wing.transform.rotationY).toBe(side === "left" ? 90 : -90);
    expect(wing.transform.z).toBeCloseTo(-100 + width / 2);
    expect(wing.transform.x).toBeCloseTo(x + (side === "left" ? -1 : 1) * (width + 5 + 20));
    const panel = objectFootprint(objectSpecOf(catalog, wing)!, wing.transform).find(
      (part) => part.role === "overhang",
    )!;
    for (const [px, pz] of panel.corners) {
      expect(pz).toBeGreaterThanOrEqual(-100 - 1e-6);
      expect(pz).toBeLessThanOrEqual(700);
      expect(Math.abs(px)).toBeLessThanOrEqual(800);
      if (side === "left") expect(px).toBeLessThanOrEqual(x - width - 5 + 1e-6);
      else expect(px).toBeGreaterThanOrEqual(x + width + 5 - 1e-6);
    }
    expect(addObject(three, catalog, "monitor", uuid(4), later)).toEqual({
      ok: false,
      error: "noRoom",
    });
  });
});

describe("addObject (US-010)", () => {
  it("reproduces the study in all 120 library orders without moving any earlier object", () => {
    const permutations = orders(types);
    expect(permutations).toHaveLength(120);
    const study = {
      monitor: [45, -220, 0],
      keyboard: [45, 120, 4],
      mouse: [395, 110, 4],
      "pc-case": [-535, -65, 0],
      mousepad: [115, 105, 0],
    };
    for (const order of permutations) {
      let setup = empty;
      for (const type of order) {
        const next = append(setup, type);
        const automaticIds = new Set(setup.objects.map((item) => item.id));
        expect(
          addObject(
            setup,
            catalog,
            type,
            uuid(setup.objects.length + 1),
            later,
            null,
            automaticIds,
          ),
        ).toEqual({ ok: true, value: next });
        expect(next.desk).toBe(empty.desk);
        expect(next.updatedAt).toBe(later);
        expect(next.objects).not.toBe(setup.objects);
        expect(next.objects.at(-1)?.type).toBe(type);
        expect(setup.objects.every((item, i) => item === next.objects[i])).toBe(true);
        setup = next;
      }
      const scene = setup.objects.map((item) => ({
        spec: objectSpecOf(catalog, item)!,
        transform: item.transform,
      }));
      for (const item of scene) {
        const key = item.spec.type;
        if (!Object.hasOwn(study, key)) throw new Error("Unexpected type in US-010 study");
        const [x, z, height] = study[key as keyof typeof study];
        expect(item.transform).toEqual({ x, z, rotationY: 0 });
        expect(objectSupportHeightMm(item, scene)).toBe(height);
      }
    }
    expect(empty.objects).toEqual([]);
    expect(empty.updatedAt).toBe(now);
  });

  it("keeps all defaults, references and object IDs when switching presets", () => {
    const first = types.reduce(append, empty);
    expect(parseSetup(JSON.stringify(first), catalog)).toEqual({ ok: true, value: first });
    const next = setDesk(first, deskForChoice(catalog, "desk.corner/standard")!, catalog, later);
    if (!next.ok) throw new Error("Missing desk");
    expect(next.value.objects).toBe(first.objects);
    const last = append(next.value, "mouse");
    expect(last.desk).toBe(next.value.desk);
    expect(last.objects.at(-1)?.id).toBe(uuid(6));
    expect(first.objects.every((item, i) => item === last.objects[i])).toBe(true);
  });

  it.each(types)("places a second %s separately whenever space is available", (type) => {
    const large = { ...empty, desk: { ...empty.desk, params: { width: 2400, depth: 1000 } } };
    const first = append(large, type);
    const next = append(first, type);
    expect(next.objects[0]).toBe(first.objects[0]);
    expect(next.objects[1]!.id).not.toBe(next.objects[0]!.id);
    expect(next.objects[1]!.transform).not.toEqual(next.objects[0]!.transform);
  });

  it("accepts 50 distinct IDs and refuses the 51st before any mutation", () => {
    let setup = empty;
    for (let i = 0; i < MAX_OBJECTS; i++) setup = append(setup, "mouse");
    expect(setup.objects).toHaveLength(50);
    expect(new Set(setup.objects.map((item) => item.id)).size).toBe(50);
    const before = JSON.stringify(setup);
    expect(addObject(setup, catalog, "monitor", uuid(51), now)).toEqual({
      ok: false,
      error: "limit",
    });
    expect(JSON.stringify(setup)).toBe(before);
  });

  it("rejects duplicate or malformed IDs, bad dates and unresolved catalog references", () => {
    const first = append(empty, "keyboard");
    const invalid = { ok: false, error: "invalid" };
    for (const id of [uuid(1), uuid(1).toUpperCase(), "bad-id"]) {
      expect(addObject(first, catalog, "mouse", id, later)).toEqual(invalid);
    }
    expect(addObject(first, catalog, "mouse", uuid(2), "yesterday")).toEqual(invalid);
    expect(addObject(first, catalog, "unknown" as Kind, uuid(2), later)).toEqual(invalid);
    expect(
      addObject(first, { ...catalog, objectTypes: new Map() }, "mouse", uuid(2), later),
    ).toEqual(invalid);
    const bad = { ...first, objects: [{ ...first.objects[0]!, catalogVersion: 999 }] };
    expect(addObject(bad, catalog, "monitor", uuid(2), later)).toEqual(invalid);
    expect(first.objects).toHaveLength(1);
  });
});
