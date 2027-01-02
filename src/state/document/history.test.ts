import { afterEach, expect, it } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, parseSetup, SetupV1Schema } from "../../core";
import { prepareMove } from "./movePreview";
import {
  createSetupDocumentStore,
  useSetupDocument,
  type SetupDocumentState,
} from "./setupDocumentStore";

const catalog = bundledCatalog();
const now = "2027-01-03T10:00:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const initial = useSetupDocument.getState();
afterEach(() => useSetupDocument.setState(initial, true));
function session(store = createSetupDocumentStore({ now: () => now, allowOverflow: true })) {
  let n = 0;
  store
    .getState()
    .open(catalog, createSetup(catalog, { id: id(0), name: "Test", now })!, () => id(++n));
  return store.getState;
}

function same(a: SetupDocumentState, b: SetupDocumentState) {
  for (const key of ["setup", "selectedId", "customDesk", "customActive", "automaticIds"] as const)
    expect(a[key]).toBe(b[key]);
}

it("restores both sides of each action by reference, including mounts, manual placement and custom size", () => {
  const state = session();
  const { add, edit, select, changeSelection, chooseDesk, resizeDesk, undo, redo } = state();
  function check(fn: () => unknown) {
    const before = state();
    fn();
    const after = state();
    expect(after.past.length).toBe(before.past.length + 1);
    expect(undo()).toBe(true);
    same(state(), before);
    expect(redo()).toBe(true);
    same(state(), after);
  }
  check(() => add("monitor"));
  check(() => add("monitor-arm"));
  expect(state().setup!.objects[0]!.mount?.parentId).toBe(id(2));
  check(() => changeSelection({ kind: "turn", degrees: 15 }));
  check(() => changeSelection({ kind: "step", direction: "right", mm: 10 }));
  check(() => edit({ kind: "position", x: 750, y: 700 }));
  check(() => changeSelection({ kind: "delete" }));
  expect(state().setup!.objects[0]!.mount).toBeNull();
  expect(state().selectedId).toBeNull();
  undo();
  select(id(1));
  check(() => edit({ kind: "mount", value: null }));
  check(() => edit({ kind: "rotation", value: 27 }));
  check(() => edit({ kind: "param", key: "diagonalIn", value: 24 }));
  check(() => changeSelection({ kind: "duplicate" }));
  check(() => chooseDesk("custom"));
  check(() => resizeDesk("width", 1500));
  check(() => chooseDesk("desk.rect/compact"));
  check(() => chooseDesk("custom"));
  expect(state().setup!.desk.params["width"]).toBe(1500);
});

it("retains Redo across selection, previews, rejected and unchanged edits only", () => {
  const state = session();
  const { add, edit, undo, redo, select, previewEdit } = state();
  expect(undo()).toBe(false);
  add("mouse");
  add("keyboard");
  undo();
  const before = state();
  select(null);
  select(id(1));
  previewEdit({ kind: "x", value: 840 });
  expect(undo()).toBe(false);
  expect(redo()).toBe(false);
  previewEdit(null);
  expect(edit({ kind: "rotation", value: 0 })).toBe(true);
  expect(edit({ kind: "x", value: -1 })).toBe(false);
  expect(state().past).toBe(before.past);
  expect(state().future).toBe(before.future);
  expect(redo()).toBe(true);
  undo();
  add("speakers");
  expect(redo()).toBe(false);
});

it("keeps the most recent 100 edits, including at least 50 undos and redos", () => {
  const state = session();
  const { add, edit, undo, redo } = state();
  add("mouse");
  for (let i = 1; i <= 120; i++) edit({ kind: "x", value: i });
  expect(state().past).toHaveLength(100);
  for (let i = 0; i < 100; i++) expect(undo()).toBe(true);
  expect(undo()).toBe(false);
  // X is measured from the left edge of the 1400 mm desk. Entries 21 to 120 were retained.
  expect(state().setup!.objects[0]!.transform.x).toBe(20 - 700);
  for (let i = 0; i < 100; i++) expect(redo()).toBe(true);
  expect(redo()).toBe(false);
  expect(state().setup!.objects[0]!.transform.x).toBe(120 - 700);
});

it("records a hold once and starts a fresh action on the next keydown", () => {
  const state = session();
  const { add, changeSelection, undo, redo } = state();
  add("mouse");
  const before = state();
  for (const change of [
    { kind: "step", direction: "up", mm: 10 },
    { kind: "turn", degrees: 15 },
  ] as const) {
    for (let i = 0; i < 4; i++) changeSelection(change, i ? "repeat" : "press");
    changeSelection(change, "press");
  }
  expect(state().past).toHaveLength(5);
  const end = state();
  expect(end.setup!.objects[0]!.transform.z).toBe(before.setup!.objects[0]!.transform.z - 50);
  expect(end.setup!.objects[0]!.transform.rotationY).toBe(360 - 5 * 15);
  for (let i = 0; i < 4; i++) undo();
  same(state(), before);
  for (let i = 0; i < 4; i++) redo();
  same(state(), end);
});

it.each(["move", "turn"])(
  "ignores a cancelled %s and restores the selection from before pointer down",
  (kind) => {
    const state = session(useSetupDocument);
    const { add, undo, redo } = state();
    add("keyboard");
    add("mouse");
    const before = state();
    for (const drop of [false, true]) {
      const gesture = prepareMove(id(1))!;
      gesture.start();
      for (let i = 1; i <= 5; i++) {
        if (kind === "turn") gesture.rotate(i * 7);
        else gesture.update({ x: 700 + i, y: 180, worldX: i, worldZ: 350 - 180 });
      }
      expect(undo()).toBe(false);
      gesture.finish(drop);
      if (!drop) {
        same(state(), before);
        expect(state().past).toBe(before.past);
      }
    }
    const end = state();
    expect(end.selectedId).toBe(id(1));
    undo();
    same(state(), before);
    redo();
    same(state(), end);
  },
);

it("never restores a selection absent from the document", () => {
  const state = session(useSetupDocument);
  useSetupDocument.setState({ selectedId: id(9) });
  state().add("mouse");
  state().undo();
  expect(state().selectedId).toBeNull();
});

it("round-trips 90 mixed changes with a valid setup at every step (seed 19)", () => {
  const state = session();
  const first = state();
  let seed = 19;
  function pick(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  }
  function validate() {
    const { setup, selectedId } = state();
    expect(SetupV1Schema.safeParse(setup).success).toBe(true);
    expect(parseSetup(JSON.stringify(setup), catalog).ok).toBe(true);
    expect(!selectedId || setup!.objects.some((o) => o.id === selectedId)).toBe(true);
  }
  const kinds = [
    "monitor",
    "monitor-arm",
    "keyboard",
    "mouse",
    "mousepad",
    "speakers",
    "lamp",
  ] as const;
  for (let i = 0; i < 150 && state().past.length < 90; i++) {
    const { setup, add, select, changeSelection, edit, chooseDesk } = state();
    const items = setup!.objects;
    if (items.length >= 6) {
      select(items[pick(items.length)]!.id);
      changeSelection({ kind: "delete" });
    } else if (!items.length || pick(4) === 0) add(kinds[pick(kinds.length)]!);
    else {
      select(items[pick(items.length)]!.id);
      switch (pick(6)) {
        case 0:
          changeSelection({ kind: "duplicate" });
          break;
        case 1:
          changeSelection({ kind: "delete" });
          break;
        case 2:
          chooseDesk(pick(2) ? "desk.rect/compact" : "desk.corner/standard");
          break;
        case 3:
          edit({ kind: "rotation", value: pick(360) });
          break;
        case 4:
          changeSelection({ kind: "step", direction: "left", mm: 1 });
          break;
        default:
          changeSelection({ kind: "turn", degrees: 15 });
      }
    }
    validate();
  }
  const end = state();
  expect(end.past).toHaveLength(90);
  while (state().undo()) validate();
  same(state(), first);
  while (state().redo()) validate();
  same(state(), end);
});
