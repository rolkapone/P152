import { expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, evaluateFit, suggestFixes, type FixChange, type SetupV1 } from "../../core";
import { createSetupDocumentStore } from "./setupDocumentStore";

const catalog = bundledCatalog();
const now = "2027-01-02T10:00:00.000Z";
const later = "2027-01-02T11:00:00.000Z";
const id = (n: number) => "ba000000-0000-4000-8000-" + String(n).padStart(12, "0");
function session(allowOverflow = false) {
  let serial = 0;
  const store = createSetupDocumentStore({ now: () => later, allowOverflow });
  const setup = createSetup(catalog, { id: id(100), now, name: "Desk" })!;
  store.getState().open(catalog, setup, () => id(++serial));
  store.getState().chooseDesk("custom");
  store.getState().resizeDesk("width", 1512);
  store.getState().chooseDesk("desk.rect/compact");
  return store;
}

function matSession() {
  const store = session();
  const { add, edit } = store.getState();
  add("mousepad");
  // The compact desk puts the 900 mm mat flush right. Widening by 100 adds 50 past the edge.
  edit({ kind: "param", key: "width", value: 1000 });
  return store;
}
function proposal(setup: SetupV1 | null, kind: FixChange["kind"]) {
  const alerts = evaluateFit(setup!, catalog);
  const overflow = alerts.find((a) => a.code === "overflow")!;
  const fix = suggestFixes(setup!, catalog, overflow, alerts).find((f) => f.change.kind === kind);
  if (!fix) throw new Error("Missing " + kind);
  return fix;
}

it("publishes a single custom desk transaction and restores the exact session once", () => {
  const store = matSession();
  const before = store.getState();
  const fix = proposal(before.setup, "resizeDesk");
  const listener = vi.fn();
  store.subscribe(listener);
  expect(before.applyFix(fix)).toBe(true);
  const after = store.getState();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(after.selectedId).toBeNull();
  expect(after.customActive).toBe(true);
  expect(after.customDesk).toBe(after.setup!.desk);
  expect(after.customDesk!.params["width"]).toBe(1050);
  expect(after.automaticIds).toEqual(before.automaticIds);
  expect(after.past.at(-1)!.after.setup).toBe(after.setup);
  after.select(id(1));
  after.select(null);
  listener.mockClear();
  expect(after.undo()).toBe(true);
  const restored = store.getState();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(restored.setup).toBe(before.setup);
  expect(restored.selectedId).toBe(id(1));
  expect(restored.customDesk).toBe(before.customDesk);
  expect(restored.customActive).toBe(false);
  expect(restored.automaticIds).toBe(before.automaticIds);
  expect(restored.past.at(-1)?.action.kind).not.toBe("fix");
  expect(restored.future.at(-1)?.action.kind).toBe("fix");
  expect(restored.redo()).toBe(true);
  expect(store.getState().setup).toBe(after.setup);
  expect(store.getState().undo()).toBe(true);
  restored.chooseDesk("custom");
  expect(store.getState().setup!.desk.params["width"]).toBe(1512);
});

it.each(["move", "resizeObject"] as const)("tracks manual placement after %s", (kind) => {
  const state = matSession().getState;
  const before = state();
  expect(before.automaticIds.has(id(1))).toBe(true);
  expect(before.applyFix(proposal(before.setup, kind))).toBe(true);
  expect(state().automaticIds.has(id(1))).toBe(kind === "resizeObject");
  expect(state().customDesk).toBe(before.customDesk);
  expect(state().undo()).toBe(true);
  expect(state().automaticIds).toBe(before.automaticIds);
});

it("keeps noRoom by default and commits both monitors as manual in one change when enabled", () => {
  const normal = session().getState;
  normal().add("monitor");
  expect(normal().add("monitor")).toBe("noRoom");
  const store = session(true);
  const state = store.getState;
  state().add("monitor");
  expect(state().add("monitor")).toBe("added");
  const before = state();
  const listener = vi.fn();
  store.subscribe(listener);
  expect(before.applyFix(proposal(before.setup, "centerMonitors"))).toBe(true);
  expect(listener).toHaveBeenCalledTimes(1);
  const fixed = state();
  expect(fixed.automaticIds.size).toBe(0);
  expect(state().setup!.objects.map((o) => o.params["diagonalIn"])).toEqual([21.5, 21.5]);
  expect(state().undo()).toBe(true);
  expect(state().automaticIds).toEqual(new Set([id(1), id(2)]));
  expect(state().setup).toBe(before.setup);
  expect(state().redo()).toBe(true);
  expect(state().setup).toBe(fixed.setup);
  expect(state().automaticIds).toBe(fixed.automaticIds);
});

it("rejects stale proposals even with identical timestamps and preserves an existing undo", () => {
  const store = matSession();
  const state = store.getState;
  const old = proposal(state().setup, "move");
  state().edit({ kind: "param", key: "depth", value: 390 });
  const current = state();
  expect(current.setup!.updatedAt).toBe(old.source.updatedAt);
  expect(current.applyFix(old)).toBe(false);
  expect(state()).toBe(current);
  const fix = proposal(current.setup, "move");
  expect(
    current.applyFix({ ...fix, change: { kind: "move", objectId: id(1), dxMm: 10, dzMm: 0 } }),
  ).toBe(false);
  expect(state()).toBe(current);
  expect(state().applyFix(fix)).toBe(true);
  const after = state();
  expect(after.applyFix(fix)).toBe(false);
  expect(state()).toBe(after);
  expect(state().undo()).toBe(true);
});

it("keeps previews transient and never applies a fix during a drag", () => {
  const store = matSession();
  const state = store.getState;
  const fix = proposal(state().setup, "move");
  state().previewEdit({ kind: "x", value: 500 });
  expect(state().applyFix(fix)).toBe(false);
  state().previewEdit(null);
  store.setState({ moving: { subscribe: () => () => {} } });
  expect(state().applyFix(fix)).toBe(false);
  store.setState({ moving: null });
  expect(state().applyFix(fix)).toBe(true);
  state().select(id(1));
  state().previewEdit({ kind: "x", value: 520 });
  state().previewEdit(null);
  expect(state().edit({ kind: "x", value: 500 })).toBe(true);
  expect(state().edit({ kind: "x", value: -1 })).toBe(false);
  expect(state().undo()).toBe(true);
});

it.each(["edit", "add", "chooseDesk", "resizeDesk", "fail"])(
  "removes the local Undo on %s",
  (action) => {
    const state = matSession().getState;
    expect(state().applyFix(proposal(state().setup, "resizeDesk"))).toBe(true);
    switch (action) {
      case "edit":
        state().select(id(1));
        expect(state().edit({ kind: "param", key: "depth", value: 390 })).toBe(true);
        break;
      case "add":
        expect(state().add("mouse")).toBe("added");
        break;
      case "chooseDesk":
        expect(state().chooseDesk("desk.rect/basic")).toBe(true);
        break;
      case "resizeDesk":
        expect(state().resizeDesk("depth", 650)).toBe(true);
        break;
      case "fail":
        state().fail();
        break;
    }
    expect(state().past.at(-1)?.action.kind).not.toBe("fix");
    expect(state().undo()).toBe(action !== "fail");
    if (action !== "fail") expect(state().past.at(-1)?.action.kind).toBe("fix");
  },
);

it("restores consecutive fixes in order", () => {
  const state = session().getState;
  state().add("mouse");
  state().edit({ kind: "position", x: 1000, y: 0 });
  const initial = state().setup;
  // One corner produces two independent edges. Correct one per transaction.
  expect(state().applyFix(proposal(state().setup, "move"))).toBe(true);
  const middle = state().setup;
  expect(state().applyFix(proposal(middle, "move"))).toBe(true);
  expect(state().undo()).toBe(true);
  expect(state().setup).toBe(middle);
  expect(state().undo()).toBe(true);
  expect(state().setup).toBe(initial);
});
