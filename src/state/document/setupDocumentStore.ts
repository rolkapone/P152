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
 *   and changes nothing for the active desk or an unknown line (UX-4). The same document
 *   update realigns rear clamps. All other objects keep their positions (UX-16).
 */
import type { PositionPreview } from "./movePreview";
import { create } from "zustand";
import {
  addObject,
  editObject,
  editSelection,
  type SelectionEdit,
  recheckFix,
  type FitFix,
  type ObjectEdit,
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

type SelectionCommand = Exclude<SelectionEdit, { kind: "duplicate" }> | { kind: "duplicate" };
type DocumentAction =
  | {
      kind: "add" | "duplicate" | "delete" | "move" | "rotate" | "edit" | "step" | "turn";
      objectId: string;
    }
  | { kind: "desk" | "fix" | "undoFix" };
export interface SetupDocumentState {
  readonly action: DocumentAction | null;
  changeSelection(change: SelectionCommand, keyboard?: boolean): boolean;
  readonly catalog: Catalog | null;
  readonly setup: SetupV1 | null;
  /** Session-only. Commit it with the document so observers see one coherent change. */
  readonly selectedId: string | null;
  /** Only objects added in this session and never positioned by the user may be rearranged. */
  readonly automaticIds: ReadonlySet<string>;
  /** Transient geometry for the inspector and renderer. Never part of the saved setup. */
  readonly moving: PositionPreview | null;
  readonly preview: SetupV1["objects"] | null;
  select(id: string | null): void;
  previewEdit(change: ObjectEdit | null): void;
  edit(change: ObjectEdit): boolean;
  readonly nextObjectId: (() => string) | null;
  /** Session-only: a custom desk may have exactly the dimensions of a preset. */
  readonly customActive: boolean;
  readonly customDesk: Desk | null;
  readonly lastFix: {
    readonly fix: FitFix;
    readonly selectedId: string | null;
    readonly automaticIds: ReadonlySet<string>;
    readonly customActive: boolean;
    readonly customDesk: Desk | null;
  } | null;
  applyFix(fix: FitFix): boolean;
  undoFix(): boolean;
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
  readonly allowOverflow?: boolean;
}

export function createSetupDocumentStore({
  now = () => new Date().toISOString(),
  allowOverflow = false,
}: SetupDocumentOptions = {}) {
  return create<SetupDocumentState>()((set, get) => {
    function commit(
      action: DocumentAction,
      patch: Partial<SetupDocumentState> & { setup: SetupV1 },
    ) {
      set({ action, moving: null, preview: null, lastFix: null, ...patch });
    }
    function manual(
      setup: SetupV1,
      id: string,
      kind: Extract<DocumentAction, { objectId: string }>["kind"],
      next: string | null = id,
    ) {
      const { automaticIds, setup: before } = get();
      const ids = new Set(automaticIds);
      if (kind !== "edit" && kind !== "duplicate") {
        ids.delete(id);
        for (const child of before!.objects) if (child.mount?.parentId === id) ids.delete(child.id);
      }
      commit(
        { kind, objectId: kind === "duplicate" ? next! : id },
        { setup, selectedId: next, automaticIds: ids },
      );
    }
    return {
      action: null,
      changeSelection(change, keyboard = false) {
        const { setup, catalog, selectedId, nextObjectId, moving, preview } = get();
        if (!setup || !catalog || !selectedId || moving || preview) return false;
        let command: SelectionEdit;
        if (change.kind === "duplicate") {
          if (!nextObjectId || setup.objects.length >= MAX_OBJECTS) return false;
          try {
            command = { kind: "duplicate", id: nextObjectId() };
          } catch {
            return false;
          }
        } else command = change;
        const result = editSelection(setup, catalog, selectedId, command, now());
        if (!result.ok || result.value === setup) return false;
        manual(
          result.value,
          selectedId,
          change.kind === "turn" && !keyboard ? "rotate" : change.kind,
          command.kind === "duplicate" ? command.id : command.kind === "delete" ? null : selectedId,
        );
        return true;
      },
      catalog: null,
      setup: null,
      selectedId: null,
      automaticIds: new Set<string>(),
      moving: null,
      preview: null,
      nextObjectId: null,
      customActive: false,
      customDesk: null,
      lastFix: null,
      failed: false,
      applyFix(proposal) {
        const {
          setup,
          catalog,
          selectedId,
          automaticIds,
          customActive,
          customDesk,
          moving,
          preview,
        } = get();
        if (!setup || !catalog || moving || preview) return false;
        const checked = recheckFix(setup, catalog, proposal);
        if (!checked) return false;
        const next = { ...checked.setup, updatedAt: now() };
        const change = checked.change;
        const ids = new Set(automaticIds);
        if (change.kind === "move") {
          ids.delete(change.objectId);
          for (const item of setup.objects) {
            if (item.mount?.parentId === change.objectId) ids.delete(item.id);
          }
        } else if (change.kind === "centerMonitors") {
          ids.delete(change.leftId);
          ids.delete(change.rightId);
        }
        const resized = change.kind === "resizeDesk";
        commit(
          { kind: "fix" },
          {
            setup: next,
            selectedId: null,
            automaticIds: ids,
            customActive: resized || customActive,
            customDesk: resized ? next.desk : customDesk,
            lastFix: {
              fix: { ...checked, setup: next },
              selectedId,
              automaticIds,
              customActive,
              customDesk,
            },
          },
        );
        return true;
      },
      undoFix() {
        const { lastFix, setup, moving, preview } = get();
        if (!lastFix || lastFix.fix.setup !== setup || moving || preview) return false;
        const { fix, selectedId, automaticIds, customActive, customDesk } = lastFix;
        commit(
          { kind: "undoFix" },
          { setup: fix.source, selectedId, automaticIds, customActive, customDesk, lastFix: null },
        );
        return true;
      },
      select(id) {
        const { setup, selectedId } = get();
        if (id === selectedId || (id !== null && !setup?.objects.some((item) => item.id === id)))
          return;
        set({ selectedId: id, moving: null, preview: null });
      },
      previewEdit(change) {
        const { setup, catalog, selectedId, preview } = get();
        if (!setup || !catalog || !selectedId || get().moving) return;
        const result = change && editObject(setup, catalog, selectedId, change, setup.updatedAt);
        const objects = result?.ok && result.value !== setup ? result.value.objects : null;
        if (preview !== objects) set({ preview: objects });
      },
      edit(change) {
        const { setup, catalog, selectedId, preview } = get();
        if (
          !setup ||
          !catalog ||
          !selectedId ||
          (get().moving && change.kind !== "position" && change.kind !== "rotation")
        )
          return false;
        const result = editObject(setup, catalog, selectedId, change, now());
        if (!result.ok) return false;
        if (result.value === setup) {
          if (preview) set({ moving: null, preview: null });
          return true;
        }
        manual(
          result.value,
          selectedId,
          change.kind === "param" ? "edit" : change.kind === "rotation" ? "rotate" : "move",
        );
        return true;
      },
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
          lastFix: null,
          customActive,
          customDesk: customActive ? setup.desk : null,
        });
      },
      fail() {
        set({
          action: null,
          catalog: null,
          setup: null,
          failed: true,
          lastFix: null,
          automaticIds: new Set<string>(),
          moving: null,
          preview: null,
          customActive: false,
          customDesk: null,
          selectedId: null,
          nextObjectId: null,
        });
      },
      add(type) {
        const { setup, catalog, nextObjectId, selectedId, automaticIds } = get();
        if (!setup || !catalog || !nextObjectId) return "invalid";
        if (setup.objects.length >= MAX_OBJECTS) return "limit";
        let id: string;
        try {
          id = nextObjectId();
        } catch {
          return "invalid";
        }
        const result = addObject(setup, catalog, type, id, now(), selectedId, automaticIds, {
          allowOverflow,
        });
        if (!result.ok) return result.error;
        commit(
          { kind: "add", objectId: id },
          {
            setup: result.value,
            selectedId: id,
            automaticIds: new Set(automaticIds).add(id),
          },
        );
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
        commit(
          { kind: "desk" },
          {
            setup: result.value,
            customActive: custom,
            customDesk: custom ? result.value.desk : customDesk,
          },
        );
        return true;
      },
      resizeDesk(axis, mm) {
        const { catalog, setup, customActive } = get();
        if (!catalog || !setup || !customActive || !Number.isSafeInteger(mm)) return false;
        const desk = { ...setup.desk, params: { ...setup.desk.params, [axis]: mm } };
        const result = setDesk(setup, desk, catalog, now());
        if (!result.ok || result.value === setup) return false;
        commit(
          { kind: "desk" },
          {
            setup: result.value,
            customDesk: result.value.desk,
          },
        );
        return true;
      },
    };
  });
}

/** The application instance. */
export const useSetupDocument = createSetupDocumentStore({ allowOverflow: true });
