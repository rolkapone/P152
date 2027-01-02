import type { Desk, FixChange, SetupV1 } from "../../core";
import type { SetupDocumentState } from "./setupDocumentStore";

const HISTORY_LIMIT = 100;

export type DocumentAction =
  | {
      kind: "add" | "duplicate" | "delete" | "move" | "rotate" | "edit" | "mount" | "step" | "turn";
      objectId: string;
    }
  | { kind: "desk" }
  | { kind: "new" }
  | { kind: "import" }
  | { kind: "alertSettings" }
  | { kind: "resize"; axis: "width" | "depth" | "height" }
  | { kind: "fix"; change: FixChange; source: string | undefined };

export interface Revision {
  readonly setup: SetupV1;
  readonly selectedId: string | null;
  readonly automaticIds: ReadonlySet<string>;
  readonly customActive: boolean;
  readonly customDesk: Desk | null;
}
export interface HistoryEntry {
  readonly before: Revision;
  readonly after: Revision;
  readonly action: DocumentAction;
}

export type Direction = "undo" | "redo";
export interface History {
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
  readonly action: DocumentAction | { kind: Direction; entry: HistoryEntry } | null;
  undo(): boolean;
  redo(): boolean;
}

export function record(
  state: SetupDocumentState,
  action: DocumentAction,
  patch: Partial<Revision> & { setup: SetupV1 },
  repeat: boolean,
) {
  const { setup, selectedId, automaticIds, customActive, customDesk, moving, past } = state;
  const previous = past.at(-1);
  const merge =
    repeat &&
    previous &&
    previous.action === state.action &&
    previous.action.kind === action.kind &&
    "objectId" in previous.action &&
    "objectId" in action &&
    previous.action.objectId === action.objectId;
  // The pointer can select a different item when a drag starts.
  const current = {
    setup: setup!,
    selectedId: moving?.previousSelection === undefined ? selectedId : moving.previousSelection,
    automaticIds,
    customActive,
    customDesk,
  };
  const before = merge ? previous.before : current;
  const after = { ...current, ...patch };
  const entries = merge ? past.slice(0, -1) : past.slice(1 - HISTORY_LIMIT);
  return {
    ...after,
    action,
    past: [...entries, { before, after, action }],
    future: [],
    moving: null,
    preview: null,
  };
}

export function restore({ past, future, moving, preview }: SetupDocumentState, kind: Direction) {
  const back = kind === "undo";
  const entry = (back ? past : future).at(-1);
  if (!entry || moving || preview) return null;
  const revision = back ? entry.before : entry.after;
  return {
    ...revision,
    selectedId: revision.setup.objects.some((o) => o.id === revision.selectedId)
      ? revision.selectedId
      : null,
    action: { kind, entry },
    past: back ? past.slice(0, -1) : [...past, entry],
    future: back ? [...future, entry] : future.slice(0, -1),
  };
}
