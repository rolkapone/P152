import { useSceneView } from "../view/sceneViewStore";
import { useSetupDocument } from "./setupDocumentStore";
import type { KeyLike } from "../view/commands";

const directions = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
} as const;

// A rejected first keydown must also start a new group. Only merge repeats
// after this physical press has produced a document change.
let held: { key: string; changed: boolean; stop: AbortController } | undefined;
function begin(key: string) {
  held?.stop.abort();
  const stop = new AbortController();
  held = { key, changed: false, stop };
  const end = () => {
    stop.abort();
    held = undefined;
  };
  window.addEventListener(
    "keyup",
    (event) => {
      if (event.key.toLowerCase() === key) end();
    },
    { capture: true, signal: stop.signal },
  );
  window.addEventListener("blur", end, { signal: stop.signal });
}

export function selectionKey(event: KeyLike & { repeat: boolean }) {
  const { key, shiftKey, ctrlKey, altKey, metaKey } = event;
  const { selectedId, moving, select, changeSelection } = useSetupDocument.getState();
  if (
    !selectedId ||
    moving ||
    useSceneView.getState().holding ||
    altKey ||
    metaKey ||
    (ctrlKey && shiftKey)
  )
    return false;
  const step = Object.hasOwn(directions, key);
  if (step || (!ctrlKey && key.toLowerCase() === "r")) {
    if (!event.repeat || held?.key !== key.toLowerCase()) begin(key.toLowerCase());
    const changed = changeSelection(
      step
        ? {
            kind: "step",
            direction: directions[key as keyof typeof directions],
            mm: ctrlKey ? 100 : shiftKey ? 1 : 10,
          }
        : { kind: "turn", degrees: shiftKey ? -15 : 15 },
      held?.changed ? "repeat" : "press",
    );
    if (changed && held) held.changed = true;
  } else if (ctrlKey) return false;
  else if (!shiftKey && key === "Delete" && !event.repeat) changeSelection({ kind: "delete" });
  else if (!shiftKey && key === "Escape") select(null);
  else return false;
  return true;
}
