import { expect, it } from "vitest";
import { testCatalog } from "../../../tests/unit/helpers/fixtures";
import {
  addObject,
  createSetup,
  deskChoices,
  deskForChoice,
  evaluateFit,
  type ObjectSpec,
} from "../index";

const catalog = testCatalog();
const now = "2027-01-02T10:00:00.000Z";
const id = (n: number) => "ba000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(100), now, name: "Study" })!;
type Kind = ObjectSpec["type"];
const types: Kind[] = [
  "monitor",
  "keyboard",
  "mouse",
  "pc-case",
  "mousepad",
  "speakers",
  "lamp",
  "controller-stand",
  "monitor-arm",
];
const sequences: Kind[][] = [
  types,
  types.toReversed(),
  ["monitor", "monitor-arm", "keyboard", "mousepad", "monitor", "pc-case"],
  ["monitor", "monitor", "monitor", "pc-case", "speakers", "lamp"],
  ["mousepad", "mousepad", "lamp", "mouse", "keyboard", "controller-stand", "speakers"],
];

const desks = deskChoices(catalog).flatMap(({ id, spec }) => {
  const desk = deskForChoice(catalog, id)!;
  if (spec.shape === "rect") return [{ id, desk }];
  return ["left", "right"].map((orientation) => ({
    id: id + "/" + orientation,
    desk: { ...desk, params: { ...desk.params, orientation } },
  }));
});

it.each(desks)("keeps every accepted automatic addition on $id", ({ desk }) => {
  const start = { ...empty, desk };
  for (const type of types) {
    const result = addObject(start, catalog, type, id(1), now);
    if (!result.ok) throw new Error(type + ": " + result.error);
    expect(evaluateFit(result.value, catalog), type).toEqual([]);
  }
  for (const sequence of sequences) {
    let setup = start;
    for (const [index, type] of sequence.entries()) {
      const selected = setup.objects.at(-1)?.id;
      const result = addObject(setup, catalog, type, id(index + 1), now, selected);
      if (!result.ok) {
        expect(result.error).toBe("noRoom");
        continue;
      }
      setup = result.value;
      expect(evaluateFit(setup, catalog), sequence.slice(0, index + 1).join(", ")).toEqual([]);
    }
  }
});

it("reports genuine overflow when the legacy centre fallback accepts a mat on a custom desk", () => {
  const desk = { ...empty.desk, params: { width: 800, depth: 500 } };
  const result = addObject({ ...empty, desk }, catalog, "mousepad", id(1), now);
  if (!result.ok) throw new Error(result.error);
  // The default 900 × 400 mat cannot fit either way. The centre splits 100 mm evenly.
  expect(evaluateFit(result.value, catalog)).toMatchObject([
    { side: "left", mm: 50 },
    { side: "right", mm: 50 },
  ]);
});
