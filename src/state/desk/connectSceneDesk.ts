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

export function connectSceneDesk(
  document: StoreApi<SetupDocumentState> = useSetupDocument,
  scene: StoreApi<SceneDeskState> = useSceneDesk,
): () => void {
  const apply = (
    { catalog, setup, customActive, preview }: SetupDocumentState,
    previous?: SetupDocumentState,
  ) => {
    const catalogChanged = catalog !== previous?.catalog;
    const desk =
      catalog && setup && (catalogChanged || setup.desk !== previous?.setup?.desk)
        ? deskSpecOf(catalog, setup.desk)
        : null;
    const visible = preview ?? setup?.objects;
    if (catalogChanged || visible !== (previous?.preview ?? previous?.setup?.objects)) {
      const objects = catalog && visible ? resolveSceneObjects(catalog, visible) : [];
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
