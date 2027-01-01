import { describe, expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import { objectSpecOf, type ObjectSpec } from "../catalog/object";
import { objectSupportHeightMm } from "../geometry/objectFootprint";
import { parseSetup } from "../io/parseSetup";
import { createSetup } from "../schema/createSetup";
import { MAX_OBJECTS } from "../schema/limits";
import type { SetupV1 } from "../schema/setupV1";
import { addObject } from "./addObject";
import { deskForChoice, setDesk } from "./desk";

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
        const [x, z, height] = study[item.spec.type];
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
    expect(addObject(first, catalog, "lamp" as Kind, uuid(2), later)).toEqual(invalid);
    expect(
      addObject(first, { ...catalog, objectTypes: new Map() }, "mouse", uuid(2), later),
    ).toEqual(invalid);
    const bad = { ...first, objects: [{ ...first.objects[0]!, catalogVersion: 999 }] };
    expect(addObject(bad, catalog, "monitor", uuid(2), later)).toEqual(invalid);
    expect(first.objects).toHaveLength(1);
  });
});
