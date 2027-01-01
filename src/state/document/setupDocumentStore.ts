/**
 * The setup document of the session (ADR-APP-02 `documentStore`, first slice: US-006). The
 * setup is the only source of truth of the chosen desk: the 3D view follows it through
 * `connectSceneDesk`, the Desk panel and the announcements read it. History (US-019) and
 * persistence come later on top of the same `setup` reference.
 *
 * - `open(catalog, setup)`: the catalog and the setup of the session, once (a second call is
 *   ignored: React may mount the app twice in development).
 * - `fail()`: the catalog could not load; the Desk panel shows its error banner.
 * - `chooseDesk(choiceId)`: the `setDesk` command with a line of the desk list. Returns false
 *   and changes nothing for the active desk or an unknown line (UX-4). Objects are kept as
 *   they are (UX-16); the alerts, derived from the setup, are recomputed by whoever watches
 *   its reference, so exactly once per change.
 */
import { create } from "zustand";
import {
  addObject,
  MAX_OBJECTS,
  type AddObjectError,
  type ObjectSpec,
  deskForChoice,
  deskSpecOf,
  setDesk,
  type Catalog,
  type Desk,
  type SetupV1,
} from "../../core";

export interface SetupDocumentState {
  readonly catalog: Catalog | null;
  readonly setup: SetupV1 | null;
  /** Session-only. Commit it with the document so observers see one coherent change. */
  readonly selectedId: string | null;
  readonly nextObjectId: (() => string) | null;
  /** Session-only: a custom desk may have exactly the dimensions of a preset. */
  readonly customActive: boolean;
  readonly customDesk: Desk | null;
  /** The catalog could not load (no desk can be chosen). */
  readonly failed: boolean;
  open(catalog: Catalog, setup: SetupV1, nextObjectId?: () => string): void;
  add(type: ObjectSpec["type"]): "added" | AddObjectError;
  fail(): void;
  chooseDesk(choiceId: string): boolean;
  resizeDesk(axis: "width" | "depth" | "height", mm: number): boolean;
}

export interface SetupDocumentOptions {
  /** ISO 8601 time of a change (injected in tests). */
  readonly now?: () => string;
}

export function createSetupDocumentStore({
  now = () => new Date().toISOString(),
}: SetupDocumentOptions = {}) {
  return create<SetupDocumentState>()((set, get) => ({
    catalog: null,
    setup: null,
    selectedId: null,
    nextObjectId: null,
    customActive: false,
    customDesk: null,
    failed: false,
    open(catalog, setup, nextObjectId) {
      if (get().setup !== null) return;
      const spec = deskSpecOf(catalog, setup.desk);
      const customActive = spec?.shape === "rect" && spec.presetId === null;
      set({
        catalog,
        setup,
        selectedId: null,
        nextObjectId: nextObjectId ?? null,
        failed: false,
        customActive,
        customDesk: customActive ? setup.desk : null,
      });
    },
    fail() {
      set({
        catalog: null,
        setup: null,
        failed: true,
        customActive: false,
        customDesk: null,
        selectedId: null,
        nextObjectId: null,
      });
    },
    add(type) {
      const { setup, catalog, nextObjectId } = get();
      if (!setup || !catalog || !nextObjectId) return "invalid";
      if (setup.objects.length >= MAX_OBJECTS) return "limit";
      let id: string;
      try {
        id = nextObjectId();
      } catch {
        return "invalid";
      }
      const result = addObject(setup, catalog, type, id, now());
      if (!result.ok) return result.error;
      set({ setup: result.value, selectedId: id });
      return "added";
    },
    chooseDesk(choiceId) {
      const { catalog, setup, customDesk, customActive } = get();
      if (catalog === null || setup === null) return false;
      const custom = choiceId === "custom";
      if (custom && deskSpecOf(catalog, setup.desk)?.shape !== "rect") return false;
      const desk = custom ? (customDesk ?? setup.desk) : deskForChoice(catalog, choiceId);
      if (desk === null) return false;
      const result = setDesk(setup, desk, catalog, now());
      if (!result.ok || (result.value === setup && custom === customActive)) return false;
      set({
        setup: result.value,
        customActive: custom,
        customDesk: custom ? result.value.desk : customDesk,
      });
      return true;
    },
    resizeDesk(axis, mm) {
      const { catalog, setup, customActive } = get();
      if (!catalog || !setup || !customActive || !Number.isSafeInteger(mm)) return false;
      const desk = { ...setup.desk, params: { ...setup.desk.params, [axis]: mm } };
      const result = setDesk(setup, desk, catalog, now());
      if (!result.ok || result.value === setup) return false;
      set({ setup: result.value, customDesk: result.value.desk });
      return true;
    },
  }));
}

/** The application instance. */
export const useSetupDocument = createSetupDocumentStore();
