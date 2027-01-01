/**
 * The 3D view follows the desk of the setup (US-006): each new `setup.desk` is resolved
 * against the catalog (`deskSpecOf`) and applied to `useSceneDesk`, the contract with the
 * renderer, which never reads the setup. Called once by app/ before the first render;
 * returns the unsubscribe function.
 */
import type { StoreApi } from "zustand";
import { deskSpecOf, resolveSceneObjects } from "../../core";
import type { SceneDeskState } from "./sceneDeskStore";
import { useSceneDesk } from "./sceneDeskStore";
import { useSetupDocument, type SetupDocumentState } from "../document/setupDocumentStore";

function visibleObjects(state?: SetupDocumentState) {
  return state?.moving ? state.setup?.objects : (state?.preview ?? state?.setup?.objects);
}

export function connectSceneDesk(
  document: StoreApi<SetupDocumentState> = useSetupDocument,
  scene: StoreApi<SceneDeskState> = useSceneDesk,
): () => void {
  const apply = (current: SetupDocumentState, previous?: SetupDocumentState) => {
    const { catalog, setup, customActive } = current;
    const catalogChanged = catalog !== previous?.catalog;
    const desk =
      catalog && setup && (catalogChanged || setup.desk !== previous?.setup?.desk)
        ? deskSpecOf(catalog, setup.desk)
        : null;
    // The active drag writes matrices directly. Only publish the final scene on commit.
    const visible = visibleObjects(current);
    if (catalogChanged || visible !== visibleObjects(previous)) {
      const objects = catalog && visible ? resolveSceneObjects(catalog, visible) : [];
      // A paired X/Y commit changes no specifications, including that of a mounted screen.
      if (previous?.moving && !desk && setup?.objects.length === previous.setup?.objects.length) {
        const old = scene.getState().objects;
        for (const [i, object] of objects.entries()) {
          const prior = old[i];
          if (prior?.id === object.id) objects[i] = { ...object, spec: prior.spec };
        }
      }
      // On resize, never publish realigned clamps against the previous top.
      if (desk && previous?.setup) {
        if (!scene.getState().setDesk(desk, customActive, objects)) scene.setState({ objects });
        return;
      }
      scene.setState({ objects });
    }
    if (desk) scene.getState().setDesk(desk, customActive);
  };
  apply(document.getState());
  return document.subscribe(apply);
}
