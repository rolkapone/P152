import { describe, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, type SetupV1 } from "../../core";
import { connectSceneDesk } from "../desk/connectSceneDesk";
import { createSceneDeskStore } from "../desk/sceneDeskStore";
import { createSetupDocumentStore } from "./setupDocumentStore";

const catalog = bundledCatalog();
const NOW = "2026-10-31T10:00:00.000Z";
const LATER = "2026-10-31T10:05:00.000Z";

function newSetup(): SetupV1 {
  return createSetup(catalog, {
    id: "00000000-0000-4000-8000-000000000001",
    name: "My desk setup",
    now: NOW,
  })!;
}

function openStore() {
  const store = createSetupDocumentStore({ now: () => LATER });
  store.getState().open(catalog, newSetup());
  return store;
}

describe("manual placement (US-011)", () => {
  function session(setup = newSetup()) {
    let serial = setup.objects.length + 1;
    const store = createSetupDocumentStore({ now: () => LATER });
    store
      .getState()
      .open(catalog, setup, () => "00000000-0000-4000-8000-" + String(++serial).padStart(12, "0"));
    return store.getState;
  }

  it("uses the normal gap beside a manual screen when the row has room", () => {
    const state = session();
    const { add, edit } = state();
    add("monitor");
    edit({ kind: "x", value: 370 });
    const fixed = state().setup!.objects[0]!;
    expect(add("monitor")).toBe("added");
    const [first, second] = state().setup!.objects;
    expect(first).toBe(fixed);
    const width = (27 * 25.4 * 16) / Math.hypot(16, 9) + 14;
    expect(second!.transform.x - fixed.transform.x - width).toBeCloseTo(10);
    expect(second!.transform.z).toBe(-220);
  });

  it("finds another position beside a hand-placed screen, even off the automatic row", () => {
    const state = session();
    const { add, edit } = state();
    add("monitor");
    edit({ kind: "x", value: 370 });
    edit({ kind: "y", value: 700 });
    const fixed = state().setup!.objects[0]!;
    expect(add("monitor")).toBe("added");
    const [first, second] = state().setup!.objects;
    expect(first).toBe(fixed);
    expect(first!.transform).toEqual({ x: -330, z: -350, rotationY: 0 });
    expect(second!.transform.x).toBeGreaterThan(280);
    expect(state().automaticIds).toEqual(new Set([second!.id]));
  });

  it.each(["x", "y", "rotation"] as const)(
    "never moves a screen after a %s edit, even back at its original pose",
    (kind) => {
      const state = session();
      const { add, edit } = state();
      add("monitor");
      const original = state();
      const start = { x: 745, y: 570, rotation: 0 }[kind];
      expect(edit({ kind, value: start + 1 })).toBe(true);
      expect(edit({ kind, value: start })).toBe(true);
      expect(edit({ kind: "param", key: "depth", value: 45 })).toBe(true);
      const before = state();
      expect(add("monitor")).toBe("noRoom");
      expect(state()).toBe(before);
      expect(original.automaticIds.has(original.selectedId!)).toBe(true);
      expect(before.automaticIds.size).toBe(0);
      expect(before.setup).not.toHaveProperty("automaticIds");
    },
  );

  it("moves only the automatic neighbour to make room for a tower", () => {
    const state = session();
    const { add, chooseDesk, resizeDesk, edit } = state();
    chooseDesk("custom");
    resizeDesk("width", 1500);
    add("monitor");
    add("monitor");
    expect(edit({ kind: "x", value: 1150 })).toBe(true);
    const [automatic, manual] = state().setup!.objects;
    expect(add("pc-case")).toBe("added");
    const [moved, fixed, tower] = state().setup!.objects;
    expect(fixed).toBe(manual);
    expect(fixed!.transform.x).toBe(400);
    expect(moved!.transform.x).toBeGreaterThan(automatic!.transform.x);
    expect(tower!.transform.x).toBe(-645);
  });

  it("does not automatically mount the selected manual screen on a new arm", () => {
    const state = session();
    const { add, edit } = state();
    add("monitor");
    edit({ kind: "x", value: 703 });
    const fixed = state().setup!.objects[0]!;
    expect(add("monitor-arm")).toBe("added");
    expect(state().setup!.objects[0]).toBe(fixed);
    expect(fixed.mount).toBeNull();
  });

  it("protects the monitor after a mount change and after restoring its stand", () => {
    const state = session();
    const { add, edit, select } = state();
    add("monitor");
    const screen = state().selectedId!;
    select(null);
    add("monitor-arm");
    const arm = state().selectedId!;
    select(screen);
    expect(edit({ kind: "mount", value: arm })).toBe(true);
    expect(state().automaticIds).toEqual(new Set([arm]));
    expect(edit({ kind: "mount", value: null })).toBe(true);
    const restored = state().setup!.objects[0]!;
    expect(restored.mount).toBeNull();
    expect(add("monitor")).toBe("added");
    expect(state().setup!.objects[0]).toBe(restored);
    expect(state().automaticIds.has(screen)).toBe(false);
  });

  it("returning an automatically mounted monitor to its central stand blocks a second screen", () => {
    const state = session();
    const { add, edit, select } = state();
    add("monitor");
    const screen = state().selectedId!;
    add("monitor-arm");
    select(screen);
    expect(edit({ kind: "mount", value: null })).toBe(true);
    const before = state();
    expect(before.setup!.objects[0]!.transform.x).toBeCloseTo(45);
    expect(add("monitor")).toBe("noRoom");
    expect(state()).toBe(before);
    expect(before.automaticIds.has(screen)).toBe(false);
  });

  it("treats a setup opened in another session as manual, even at the default position", () => {
    const original = session();
    original().add("monitor");
    const reopened = session(original().setup!);
    const before = reopened();
    expect(before.add("monitor")).toBe("noRoom");
    expect(reopened()).toBe(before);
    expect(original().add("monitor")).toBe("added");
  });

  it("retains automatic placement on dimension edits, refused, unchanged and cancelled edits", () => {
    const state = session();
    const { add, edit, previewEdit } = state();
    add("monitor");
    const before = state();
    expect(edit({ kind: "x", value: 1401 })).toBe(false);
    expect(edit({ kind: "mount", value: "missing" })).toBe(false);
    expect(edit({ kind: "x", value: 745 })).toBe(true);
    expect(state()).toBe(before);
    previewEdit({ kind: "rotation", value: 90 });
    previewEdit(null);
    edit({ kind: "param", key: "depth", value: 45 });
    expect(add("monitor")).toBe("added");
    expect(state().setup!.objects.map((o) => Math.round(o.transform.x))).toEqual([-266, 356]);
    expect(state().automaticIds.size).toBe(2);
  });

  it.each([true, false])(
    "keeps a manually positioned mat fixed and still finds a lamp position (manual %s)",
    (manual) => {
      const state = session();
      const { add, edit } = state();
      for (const kind of ["monitor", "monitor-arm", "keyboard", "mouse", "mousepad"] as const)
        expect(add(kind)).toBe("added");
      if (manual) {
        edit({ kind: "x", value: 805 });
        edit({ kind: "x", value: 815 });
      }
      const mat = state().setup!.objects[4]!;
      expect(add("speakers")).toBe("added");
      expect(add("lamp")).toBe("added");
      const objects = state().setup!.objects;
      expect(objects[4]!.transform.x).toBe(manual ? 115 : 70);
      if (manual) expect(objects[4]).toBe(mat);
      expect(objects[6]!.transform.x).toBe(manual ? -415 : 600);
      expect(objects[6]!.params["reach"]).toBe(manual ? 210 : 170);
    },
  );
});

describe("setupDocumentStore (US-006)", () => {
  it("publishes the whole monitor row and selection once, then refuses without notifying", () => {
    const store = createSetupDocumentStore({ now: () => LATER });
    const { add, open } = store.getState();
    let serial = 1;
    open(
      catalog,
      newSetup(),
      () => "00000000-0000-4000-8000-" + String(++serial).padStart(12, "0"),
    );
    expect(add("monitor")).toBe("added");
    const first = store.getState();
    const changes = vi.fn();
    store.subscribe(changes);
    expect(add("monitor")).toBe("added");
    const pair = store.getState();
    expect(pair.selectedId).toBe(pair.setup!.objects[1]!.id);
    expect(pair.setup!.objects.map((item) => Math.round(item.transform.x))).toEqual([-266, 356]);
    expect(first.setup!.objects[0]!.transform.x).toBe(45);
    expect(add("monitor")).toBe("noRoom");
    expect(store.getState()).toBe(pair);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it("adds and selects atomically, retaining both across desk changes (US-010)", () => {
    const store = createSetupDocumentStore({ now: () => LATER });
    const scene = createSceneDeskStore();
    const disconnect = connectSceneDesk(store, scene);
    const id = "00000000-0000-4000-8000-000000000002";
    const { add, open, chooseDesk } = store.getState();
    expect(add("monitor")).toBe("invalid");
    const setup = newSetup();
    open(catalog, setup, () => id);
    const changes = vi.fn();
    store.subscribe(changes);
    expect(add("monitor")).toBe("added");
    const after = store.getState();
    expect(after.selectedId).toBe(id);
    expect(after.setup).not.toHaveProperty("selectedId");
    expect(after.setup?.desk).toBe(setup.desk);
    expect(after.setup?.updatedAt).toBe(LATER);
    expect(scene.getState().objects).toMatchObject([{ id, spec: { type: "monitor" } }]);
    expect(add("keyboard")).toBe("invalid");
    expect(store.getState()).toBe(after);
    expect(changes).toHaveBeenCalledTimes(1);
    chooseDesk("desk.corner/standard");
    expect(store.getState().selectedId).toBe(id);
    expect(store.getState().setup?.objects).toBe(after.setup?.objects);
    disconnect();
  });

  it("leaves the document and selection alone on failure or at capacity", () => {
    const store = createSetupDocumentStore();
    const id = vi.fn(() => {
      if (id.mock.calls.length === 1) throw new Error("unavailable");
      return "00000000-0000-4000-8000-" + String(id.mock.calls.length).padStart(12, "0");
    });
    store.getState().open(catalog, newSetup(), id);
    const before = store.getState();
    expect(before.add("mouse")).toBe("invalid");
    expect(store.getState()).toBe(before);
    for (let i = 0; i < 50; i++) expect(before.add("mouse")).toBe("added");
    const full = store.getState();
    expect(full.setup?.objects).toHaveLength(50);
    expect(full.add("mouse")).toBe("limit");
    expect(store.getState()).toBe(full);
    expect(id).toHaveBeenCalledTimes(51);
  });

  it("starts empty, then holds the catalog and the setup of the session", () => {
    const store = createSetupDocumentStore();
    expect(store.getState()).toMatchObject({ catalog: null, setup: null, failed: false });
    expect(store.getState().chooseDesk("desk.rect/large")).toBe(false);
    const setup = newSetup();
    store.getState().open(catalog, setup);
    expect(store.getState()).toMatchObject({ catalog, setup, failed: false });
    // A second open (React mounting twice) keeps the first document.
    store.getState().open(catalog, { ...setup, name: "Other" });
    expect(store.getState().setup).toBe(setup);
  });

  it("applies a desk once per change; the active desk again changes nothing (UX-4)", () => {
    const store = openStore();
    const changes = vi.fn();
    store.subscribe((state, previous) => {
      if (state.setup !== previous.setup) changes(state.setup);
    });
    expect(store.getState().chooseDesk("desk.corner/large")).toBe(true);
    expect(store.getState().setup?.desk.params).toMatchObject({ width: 1800, depth: 1600 });
    expect(store.getState().setup?.updatedAt).toBe(LATER);
    expect(store.getState().chooseDesk("desk.corner/large")).toBe(false);
    expect(store.getState().chooseDesk("desk.rect/none")).toBe(false);
    // One new setup reference per change: the alerts are recomputed once (UX-16).
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it("keeps the objects of the setup when the desk changes (UX-16)", () => {
    const store = openStore();
    const objects = store.getState().setup!.objects;
    store.getState().chooseDesk("desk.rect/compact");
    expect(store.getState().setup!.objects).toBe(objects);
  });

  it("reports a catalog that could not load", () => {
    const store = openStore();
    store.getState().fail();
    expect(store.getState()).toMatchObject({ catalog: null, setup: null, failed: true });
    expect(store.getState().chooseDesk("desk.rect/large")).toBe(false);
  });

  it("dates a change with the current time by default", () => {
    const store = createSetupDocumentStore();
    store.getState().open(catalog, newSetup());
    store.getState().chooseDesk("desk.rect/large");
    expect(Date.parse(store.getState().setup!.updatedAt)).not.toBeNaN();
  });
});

describe("connectSceneDesk (the 3D view follows setup.desk)", () => {
  it("publishes the new depth and clamp together once per resize, with no round-trip drift", () => {
    const store = createSetupDocumentStore({ now: () => LATER });
    const scene = createSceneDeskStore();
    const disconnect = connectSceneDesk(store, scene);
    let serial = 1;
    const { open, add, chooseDesk, resizeDesk } = store.getState();
    open(
      catalog,
      newSetup(),
      () => "00000000-0000-4000-8000-" + String(++serial).padStart(12, "0"),
    );
    expect(add("monitor")).toBe("added");
    expect(add("monitor-arm")).toBe("added");
    expect(chooseDesk("custom")).toBe(true);
    const initial = store.getState().setup!;
    const [screen, arm] = initial.objects;
    const changes = vi.fn();
    const renders = vi.fn();
    scene.subscribe(renders);
    store.subscribe(({ setup }) =>
      changes(setup!.desk.params["depth"], setup!.objects[1]!.transform.z),
    );
    for (const [depth, z] of [
      [1000, -470],
      [500, -220],
      [700, -320],
    ] as const) {
      changes.mockClear();
      renders.mockClear();
      expect(resizeDesk("depth", depth)).toBe(true);
      expect(changes).toHaveBeenCalledTimes(1);
      expect(changes).toHaveBeenCalledWith(depth, z);
      expect(renders).toHaveBeenCalledTimes(1);
      expect(store.getState().setup!.objects[0]).toBe(screen);
      expect(store.getState().selectedId).toBe(arm!.id);
      expect(scene.getState().objects[0]!.transform.z).toBe(z + 110);
      expect(scene.getState().objects[1]!.transform).toEqual({ ...arm!.transform, z });
    }
    expect(store.getState().setup!.objects).toEqual(initial.objects);
    expect(arm!.transform.z).toBe(-320);
    disconnect();
  });

  it("distinguishes editing a custom desk from choosing an identical preset (US-007)", () => {
    const store = openStore();
    const scene = createSceneDeskStore();
    const disconnect = connectSceneDesk(store, scene);
    const changes = vi.fn();
    store.subscribe((state, previous) => {
      if (state.setup !== previous.setup) changes(state.setup);
    });
    const { chooseDesk, resizeDesk, setup } = store.getState();
    expect(resizeDesk("height", 741)).toBe(false);
    expect(chooseDesk("custom")).toBe(true);
    expect(store.getState().setup).toBe(setup);
    for (const width of [1400, 799, 2401, 1400.5, NaN, Infinity]) {
      expect(resizeDesk("width", width)).toBe(false);
    }
    expect(changes).not.toHaveBeenCalled();
    expect(scene.getState().revision).toBe(1);
    expect(resizeDesk("height", 741)).toBe(true);
    expect(scene.getState().desk).toMatchObject({ heightMm: 741, presetId: null });
    expect(store.getState().setup?.objects).toBe(setup?.objects);
    expect(resizeDesk("height", 740)).toBe(true);
    expect(scene.getState()).toMatchObject({ groupReframes: true, desk: { presetId: "standard" } });
    expect(chooseDesk("desk.rect/standard")).toBe(true);
    expect(store.getState().customActive).toBe(false);
    expect(changes).toHaveBeenCalledTimes(2);
    expect(scene.getState().revision).toBe(3);
    disconnect();
  });

  it("remembers custom dimensions across models and refuses custom on a corner desk", () => {
    const store = openStore();
    const scene = createSceneDeskStore();
    const disconnect = connectSceneDesk(store, scene);
    const { chooseDesk, resizeDesk } = store.getState();
    chooseDesk("custom");
    resizeDesk("width", 1512);
    resizeDesk("depth", 763);
    chooseDesk("desk.corner/standard");
    expect(scene.getState().groupReframes).toBe(false);
    expect(chooseDesk("custom")).toBe(false);
    expect(resizeDesk("height", 801)).toBe(false);
    chooseDesk("desk.rect/large");
    chooseDesk("custom");
    expect(scene.getState().desk).toMatchObject({ widthMm: 1512, depthMm: 763 });
    expect(store.getState().setup).not.toHaveProperty("customActive");
    disconnect();
  });

  it("applies the desk of the setup, then each new desk, until disconnected", () => {
    const document = createSetupDocumentStore({ now: () => LATER });
    const scene = createSceneDeskStore();
    const disconnect = connectSceneDesk(document, scene);
    expect(scene.getState().desk).toBeNull(); // no setup yet: the studio desk
    document.getState().open(catalog, newSetup());
    expect(scene.getState().desk).toMatchObject({ presetId: "standard", widthMm: 1400 });
    document.getState().chooseDesk("desk.corner/standard");
    expect(scene.getState().desk).toMatchObject({ shape: "corner", widthMm: 1600 });
    expect(scene.getState().revision).toBe(2);
    disconnect();
    document.getState().chooseDesk("desk.rect/compact");
    expect(scene.getState().desk).toMatchObject({ shape: "corner" });
  });

  it("applies at once a setup already open, and ignores a desk it cannot draw", () => {
    const document = openStore();
    const scene = createSceneDeskStore();
    connectSceneDesk(document, scene);
    expect(scene.getState().desk).toMatchObject({ widthMm: 1400 });
    const setup = document.getState().setup!;
    document.setState({ setup: { ...setup, desk: { ...setup.desk, catalogVersion: 9 } } });
    expect(scene.getState().desk).toMatchObject({ widthMm: 1400 });
    expect(scene.getState().revision).toBe(1);
  });

  it("uses the application stores by default", async () => {
    const { useSceneDesk } = await import("../desk/sceneDeskStore");
    const { useSetupDocument } = await import("./setupDocumentStore");
    const disconnect = connectSceneDesk();
    useSetupDocument.getState().open(catalog, newSetup());
    expect(useSceneDesk.getState().desk).toMatchObject({ widthMm: 1400 });
    disconnect();
  });
});

it("commits one described change per edit and leaves hand-placed items out of automatic placement", () => {
  const store = createSetupDocumentStore({ now: () => LATER });
  const state = store.getState;
  let serial = 1;
  state().open(
    catalog,
    newSetup(),
    () => "00000000-0000-4000-8000-" + String(++serial).padStart(12, "0"),
  );
  const { add, changeSelection } = state();
  add("mousepad");
  add("keyboard");
  const keyboard = state().selectedId!;
  const changes = vi.fn();
  store.subscribe(changes);
  expect(changeSelection({ kind: "step", direction: "left", mm: 10 })).toBe(true);
  expect(state().action).toEqual({ kind: "step", objectId: keyboard });
  expect(state().automaticIds.has(keyboard)).toBe(false);
  expect(changeSelection({ kind: "duplicate" })).toBe(true);
  const copy = state().selectedId!;
  expect(copy).not.toBe(keyboard);
  expect(state().action).toEqual({ kind: "duplicate", objectId: copy });
  expect(state().automaticIds.has(copy)).toBe(false);
  expect(changeSelection({ kind: "turn", degrees: 15 })).toBe(true);
  expect(state().action).toEqual({ kind: "rotate", objectId: copy });
  expect(changeSelection({ kind: "delete" })).toBe(true);
  expect(state().action).toEqual({ kind: "delete", objectId: copy });
  expect(state().selectedId).toBeNull();
  expect(changeSelection({ kind: "delete" })).toBe(false);
  expect(changes).toHaveBeenCalledTimes(4);
});
