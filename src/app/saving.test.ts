import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../tests/unit/helpers/bundledCatalog";
import full from "../../tests/fixtures/setups/v1/valid/full.json";
import {
  createSetup,
  serializeSetup,
  type SetupV1,
  evaluateFit,
  suggestFixes,
  parseSetup,
} from "../core";
import { createLocalSetup, CURRENT, RECOVERED } from "../persistence/localSetup";
import { downloadSetup, readSelection } from "../persistence/setupFiles";
import {
  useGuide,
  usePreferences,
  connectSaving,
  useSaving,
  useSetupDocument,
  prepareMove,
} from "../state";

const catalog = bundledCatalog();
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const empty = createSetup(catalog, { id: id(0), name: "Test", now: "2027-01-02T00:00:00.000Z" })!;
const state = useSetupDocument.getState;
const saving = useSaving.getState;
const initial = state();
const current = () => window.localStorage.getItem(CURRENT);
const hide = () => window.dispatchEvent(new Event("pagehide"));
let stop: () => void;
async function start(storage = () => window.localStorage) {
  let n = 0;
  stop = connectSaving(
    createLocalSetup(catalog, storage),
    catalog,
    () => empty,
    () => id(++n),
  );
  await vi.advanceTimersByTimeAsync(0);
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  stop?.();
  useGuide.setState(useGuide.getInitialState(), true);
  usePreferences.setState({ welcomeSeen: false });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  useSetupDocument.setState(initial, true);
  useSaving.setState(useSaving.getInitialState(), true);
});

it("decides before the first write and never welcomes a restored empty desk", async () => {
  const write = Storage.prototype.setItem;
  const phases: unknown[] = [];
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k, v) {
    phases.push(useGuide.getState().phase);
    write.call(this, k, v);
  });
  await start();
  expect(phases).toEqual(["welcome"]);
  stop();
  await start();
  expect(useGuide.getState().phase).toBeNull();
});

it("respects the welcome preference without a document", async () => {
  usePreferences.getState().seeWelcome();
  await start();
  expect(useGuide.getState().phase).toBeNull();
});

it("persists only committed documents after 400 ms and flushes on hide and pagehide", async () => {
  await start();
  expect(current()).toBe(serializeSetup(empty));
  const set = vi.spyOn(Storage.prototype, "setItem");
  state().add("keyboard");
  state().edit({ kind: "rotation", value: 15 });
  expect(saving().status).toBe("pending");
  await vi.advanceTimersByTimeAsync(399);
  expect(set).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(set).toHaveBeenCalledTimes(1);
  expect(saving().status).toBe("saved");
  const saved = current();
  state().previewEdit({ kind: "x", value: 800 });
  hide();
  state().previewEdit(null);
  const move = prepareMove(id(1))!;
  move.start();
  move.update({ x: 900, y: 200, worldX: 200, worldZ: 150 });
  await vi.advanceTimersByTimeAsync(500);
  hide();
  move.finish(false);
  expect(current()).toBe(saved);
  expect(set).toHaveBeenCalledTimes(1);
  state().undo();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(current()).toBe(serializeSetup(state().setup!));
  state().redo();
  hide();
  expect(current()).toBe(saved);
  await vi.advanceTimersByTimeAsync(500);
  expect(set).toHaveBeenCalledTimes(3);
});

it("retains a failed save warning until the next successful write", async () => {
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("private", "QuotaExceededError");
  });
  await start();
  expect(saving()).toMatchObject({ status: "failed", notice: "failed" });
  state().add("mouse");
  expect(saving().status).toBe("failed");
  await vi.advanceTimersByTimeAsync(400);
  expect(saving().status).toBe("failed");
  write.mockRestore();
  state().add("keyboard");
  expect(saving().status).toBe("failed");
  await vi.advanceTimersByTimeAsync(400);
  expect(saving()).toMatchObject({ status: "saved", notice: "saved" });
});

it("works in memory if storage is denied, including reads on storage events", async () => {
  await start(() => {
    throw new DOMException("private", "SecurityError");
  });
  expect(saving().status).toBe("failed");
  expect(state().add("keyboard")).toBe("added");
  await vi.advanceTimersByTimeAsync(400);
  expect(saving().status).toBe("failed");
  window.dispatchEvent(new StorageEvent("storage", { key: CURRENT }));
  await vi.advanceTimersByTimeAsync(0);
  expect(saving().status).toBe("failed");
});

async function external(raw: string) {
  localStorage.setItem(CURRENT, raw);
  window.dispatchEvent(new StorageEvent("storage", { key: CURRENT }));
  await vi.advanceTimersByTimeAsync(0);
}

it("keeps the failed indicator through a conflict until a successful write", async () => {
  await start();
  state().add("mouse");
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  await vi.advanceTimersByTimeAsync(400);
  expect(saving().status).toBe("failed");
  await external(serializeSetup({ ...empty, name: "B" }));
  expect(saving()).toMatchObject({ blocked: "conflict", status: "failed" });
  saving().keep();
  await vi.advanceTimersByTimeAsync(0);
  expect(saving()).toMatchObject({ status: "saved", notice: "saved" });
});

it("checks the common revision before replacing, even before storage fires", async () => {
  await start();
  state().add("mouse");
  const before = state();
  await external(serializeSetup({ ...empty, name: "B" }));
  const chosen = saving().other!;
  localStorage.setItem(CURRENT, serializeSetup({ ...empty, name: "C" }));
  expect(saving().acceptOther(chosen)).toBe(false);
  await vi.advanceTimersByTimeAsync(0);
  expect(state()).toBe(before);
  expect(saving().other?.name).toBe("C");
  expect(saving().acceptOther(chosen)).toBe(false);
  expect(saving().acceptOther(saving().other!)).toBe(true);
  expect(state().setup?.name).toBe("C");
  state().undo();
  expect(state().setup).toBe(before.setup);
});

it("rejects a forbidden key hidden inside an otherwise valid shared document", async () => {
  await start();
  const raw = JSON.stringify({ ...empty, extensions: { note: [{ constructor: 1 }] } });
  await external(raw);
  expect(saving()).toMatchObject({ blocked: "conflict", other: null });
  hide();
  expect(current()).toBe(raw);
});

it("rejects a false mount on restore and storage without overwriting the original", async () => {
  const raw = structuredClone(full);
  raw.objects[4]!.mount!.socket = "other";
  localStorage.setItem(CURRENT, JSON.stringify(raw));
  await start();
  expect(saving().blocked).toBe("restore");
  expect(state().setup).toBe(empty);
  raw.name = "Other tab";
  await external(JSON.stringify(raw));
  expect(saving()).toMatchObject({ blocked: "conflict", other: null });
  hide();
  expect(current()).toBe(JSON.stringify(raw));
});

it("round-trips edits through real commands, including fixes and mounted monitors", async () => {
  await start();
  const check = () => {
    const setup = state().setup!;
    expect(parseSetup(serializeSetup(setup), catalog)).toEqual({ ok: true, value: setup });
  };
  expect(state().add("monitor")).toBe("added");
  check();
  expect(state().add("monitor-arm")).toBe("added");
  expect(state().setup!.objects[0]!.mount?.parentId).toBe(id(2));
  check();
  state().select(id(1));
  expect(state().edit({ kind: "mount", value: null })).toBe(true);
  check();
  expect(state().edit({ kind: "mount", value: id(2) })).toBe(true);
  check();
  expect(state().changeSelection({ kind: "duplicate" })).toBe(true);
  check();
  expect(state().changeSelection({ kind: "delete" })).toBe(true);
  check();
  state().select(id(2));
  expect(state().changeSelection({ kind: "delete" })).toBe(true);
  check();
  state().select(id(1));
  expect(state().edit({ kind: "x", value: 0 })).toBe(true);
  const setup = state().setup!;
  const alerts = evaluateFit(setup, catalog);
  const fixes = suggestFixes(
    setup,
    catalog,
    alerts.find((a) => a.code === "overflow")!,
    alerts,
  );
  expect(fixes.length).toBeGreaterThan(0);
  for (const fix of fixes) {
    expect(state().applyFix(fix)).toBe(true);
    check();
    expect(state().undo()).toBe(true);
  }
});

it.each(["{", serializeSetup(empty).replace('"schemaVersion": 1', '"schemaVersion": 42')])(
  "preserves unreadable data until an explicit choice (%#)",
  async (raw) => {
    localStorage.setItem(CURRENT, raw);
    await start();
    expect(saving().blocked).toBe("restore");
    state().add("mouse");
    hide();
    expect(current()).toBe(raw);
    expect(localStorage.getItem(RECOVERED)).toBeNull();
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error();
    });
    saving().keep();
    await vi.advanceTimersByTimeAsync(0);
    expect(saving().status).toBe("failed");
    expect(current()).toBe(raw);
    write.mockRestore();
    state().undo();
    hide();
    expect(localStorage.getItem(RECOVERED)).toBe(raw);
    expect(current()).toBe(serializeSetup(empty));
  },
);

it("checks for another writer before flushing and validates changes and clears", async () => {
  await start();
  state().add("mouse");
  const mine = state().setup;
  const remote = { ...empty, name: "Other tab" };
  localStorage.setItem(CURRENT, serializeSetup(remote));
  hide();
  await vi.advanceTimersByTimeAsync(0);
  expect(current()).toBe(serializeSetup(remote));
  expect(saving().other).toEqual(remote);
  expect(state().setup).toBe(mine);
  const event = (key: string | null) => window.dispatchEvent(new StorageEvent("storage", { key }));
  event(CURRENT);
  event("other");
  localStorage.setItem(CURRENT, '{"constructor":1}');
  event(CURRENT);
  await vi.advanceTimersByTimeAsync(0);
  expect(saving()).toMatchObject({ blocked: "conflict", other: null });
  state().add("keyboard");
  await vi.advanceTimersByTimeAsync(500);
  expect(current()).toBe('{"constructor":1}');
  await createLocalSetup(catalog).clear();
  event(null);
  await vi.advanceTimersByTimeAsync(0);
  expect(saving().blocked).toBe("conflict");
  saving().keep();
  expect(current()).toBe(serializeSetup(state().setup!));
});

it("keeps the catalog, avoids imported IDs and restores both sides of New and Import", async () => {
  await start();
  state().add("mouse");
  const before = state();
  const imported: SetupV1 = {
    ...before.setup!,
    objects: [{ ...before.setup!.objects[0]!, id: id(2) }],
    desk: { ...empty.desk, params: { ...empty.desk.params, width: 1512 } },
  };
  expect(state().replace("import", imported)).toBe(true);
  expect(state()).toMatchObject({
    customActive: true,
    selectedId: null,
    customDesk: imported.desk,
  });
  expect(state().catalog).toBe(catalog);
  expect(state().automaticIds.size).toBe(0);
  state().undo();
  expect(state().setup).toBe(before.setup);
  expect(state().automaticIds).toBe(before.automaticIds);
  state().redo();
  expect(state().setup).toBe(imported);
  state().add("keyboard");
  expect(state().selectedId).toBe(id(3));
  const complete = state();
  expect(state().replace("new", empty)).toBe(true);
  expect(state().customDesk).toBeNull();
  state().undo();
  expect(state().setup).toBe(complete.setup);
  state().redo();
  expect(state().setup).toBe(empty);
});

it("resets the input and revokes the temporary Blob URL after the click", async () => {
  const input = document.createElement("input");
  input.type = "file";
  expect(readSelection(input, catalog)).toBeUndefined();
  Object.defineProperty(input, "files", {
    value: [{ size: 1, text: async () => serializeSetup(empty) }],
  });
  expect(await readSelection(input, catalog)).toEqual({ ok: true, value: empty });
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: () => "blob:local", revokeObjectURL });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const extensions = { note: "a".repeat(1024 * 1024) };
  expect(() => downloadSetup({ ...empty, extensions })).toThrow("too large");
  expect(click).not.toHaveBeenCalled();
  downloadSetup(empty);
  expect(click).toHaveBeenCalledOnce();
  expect(revokeObjectURL).not.toHaveBeenCalled();
  vi.runOnlyPendingTimers();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:local");
});
