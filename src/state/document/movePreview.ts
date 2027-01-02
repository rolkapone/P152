import { useSetupDocument } from "./setupDocumentStore";

type Listener = (x: number, y: number) => void;
export interface PositionPreview {
  readonly previousSelection?: string | null;
  subscribe(listener: Listener): () => void;
}

/** One transient copy for the whole gesture. Only the two numeric readouts subscribe
 * to samples. React and the scene bridge see just the start and end of the preview. */
export function prepareMove(id: string) {
  const state = useSetupDocument.getState;
  const { setup, selectedId } = state();
  const item = setup?.objects.find((o) => o.id === id);
  if (!setup || !item || item.mount) return null;
  let turning = false;
  const pose = { ...item.transform };
  const listeners = new Set<Listener>();
  let x = NaN,
    y = NaN;
  const moving: PositionPreview = {
    previousSelection: selectedId,
    subscribe(listener) {
      listeners.add(listener);
      if (Number.isFinite(x)) listener(x, y);
      return () => listeners.delete(listener);
    },
  };
  return {
    childId: setup.objects.find((o) => o.mount?.parentId === id)?.id,
    start() {
      if (state().setup !== setup) return false;
      const preview = setup.objects.with(setup.objects.indexOf(item), { ...item, transform: pose });
      useSetupDocument.setState({ selectedId: id, moving, preview });
      return true;
    },
    rotate(angle: number) {
      if (angle === pose.rotationY) return false;
      turning = true;
      pose.rotationY = angle;
      return true;
    },
    update(next: { x: number; y: number; worldX: number; worldZ: number }) {
      if (next.x === x && next.y === y) return false;
      x = next.x;
      y = next.y;
      pose.x = next.worldX;
      pose.z = next.worldZ;
      for (const listener of listeners) listener(x, y);
      return true;
    },
    finish(drop: boolean) {
      if (state().moving !== moving) return false;
      if (turning) {
        if (drop && state().edit({ kind: "rotation", value: pose.rotationY })) return false;
        drop = false;
      }
      const changed = pose.x !== item.transform.x || pose.z !== item.transform.z;
      let failed = false;
      if (drop && changed) {
        try {
          if (state().edit({ kind: "position", x, y }))
            return { kind: "placed", id, x, y } as const;
        } catch {
          // Restore the same scratch transaction as on a rejected command.
        }
        failed = true;
      }
      useSetupDocument.setState({
        moving: null,
        preview: null,
        selectedId: drop ? id : selectedId,
      });
      return failed ? ({ kind: "failed", id } as const) : false;
    },
  };
}
