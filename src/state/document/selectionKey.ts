import { useSceneView } from "../view/sceneViewStore";
import { useSetupDocument } from "./setupDocumentStore";
import type { KeyLike } from "../view/commands";

const directions = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
} as const;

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
  const phase = event.repeat ? "repeat" : "press";
  if (Object.hasOwn(directions, key)) {
    changeSelection(
      {
        kind: "step",
        direction: directions[key as keyof typeof directions],
        mm: ctrlKey ? 100 : shiftKey ? 1 : 10,
      },
      phase,
    );
  } else if (ctrlKey) return false;
  else if (key.toLowerCase() === "r")
    changeSelection({ kind: "turn", degrees: shiftKey ? -15 : 15 }, phase);
  else if (!shiftKey && key === "Delete" && !event.repeat) changeSelection({ kind: "delete" });
  else if (!shiftKey && key === "Escape") select(null);
  else return false;
  return true;
}
