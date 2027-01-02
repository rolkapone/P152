import { expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, DEFAULT_ALERT_SETTINGS } from "../../core";
import { documentFit } from "./documentFit";
import { createSetupDocumentStore } from "./setupDocumentStore";

const catalog = bundledCatalog();
const now = "2027-01-02T10:00:00.000Z";
const id = "00000000-0000-4000-8000-000000000001";
const settings = { occupancyMax: 1, depthMarginMm: 125.5, keyboardClearanceMm: 0 };

function session() {
  const store = createSetupDocumentStore({ now: () => now });
  const state = store.getState;
  state().open(
    catalog,
    createSetup(catalog, { name: "Test", id, now })!,
    () => id.slice(0, -1) + "2",
  );
  state().chooseDesk("desk.rect/compact");
  state().add("mousepad");
  state().edit({ kind: "position", x: 500, y: 300 });
  return store;
}

it("recomputes fit with one notification and one reversible entry for three thresholds", () => {
  const store = session();
  const state = store.getState;
  // A 900 x 400 mat covers 60% of the compact 1000 x 600 desk.
  expect(state().changeAlertSettings({ ...DEFAULT_ALERT_SETTINGS, occupancyMax: 0.55 })).toBe(true);
  const before = state();
  expect(documentFit(before).verdict).toEqual({ status: "fits", count: 1 });
  const notify = vi.fn();
  store.subscribe(notify);
  expect(state().changeAlertSettings(settings)).toBe(true);
  const after = state();
  expect(notify).toHaveBeenCalledOnce();
  expect(after.past).toHaveLength(before.past.length + 1);
  expect(after.action).toEqual({ kind: "alertSettings" });
  expect(after.selectedId).toBe(before.selectedId);
  expect(after.automaticIds).toBe(before.automaticIds);
  expect(documentFit(after).alerts).toEqual([]);
  state().undo();
  expect(state().setup).toBe(before.setup);
  expect(documentFit(state())).toBe(documentFit(before));
  state().redo();
  expect(state().setup).toBe(after.setup);
  expect(state().setup?.alertSettings).toEqual(settings);
});

it("leaves redo intact on unchanged, invalid or previewed settings", () => {
  const state = session().getState;
  state().changeAlertSettings(settings);
  state().undo();
  const before = state();
  expect(state().changeAlertSettings(DEFAULT_ALERT_SETTINGS)).toBe(false);
  expect(state().changeAlertSettings({ ...settings, depthMarginMm: 501 })).toBe(false);
  expect(state()).toBe(before);
  state().previewEdit({ kind: "x", value: 400 });
  expect(state().preview).not.toBeNull();
  expect(state().changeAlertSettings(settings)).toBe(false);
  expect(state().future).toBe(before.future);
});
