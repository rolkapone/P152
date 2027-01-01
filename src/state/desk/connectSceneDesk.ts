/**
 * The 3D view follows the desk of the setup (US-006): each new `setup.desk` is resolved
 * against the catalog (`deskSpecOf`) and applied to `useSceneDesk`, the contract with the
 * renderer, which never reads the setup. Called once by app/ before the first render;
 * returns the unsubscribe function.
 */
import type { StoreApi } from "zustand";
import { deskSpecOf, objectSpecOf } from "../../core";
import type { SceneDeskState } from "./sceneDeskStore";
import { useSceneDesk } from "./sceneDeskStore";
import { useSetupDocument, type SetupDocumentState } from "../document/setupDocumentStore";

export function connectSceneDesk(
  document: StoreApi<SetupDocumentState> = useSetupDocument,
  scene: StoreApi<SceneDeskState> = useSceneDesk,
): () => void {
  const apply = (
    { catalog, setup, customActive }: SetupDocumentState,
    previous?: SetupDocumentState,
  ) => {
    if (catalog !== previous?.catalog || setup?.objects !== previous?.setup?.objects) {
      const objects =
        catalog && setup
          ? setup.objects.flatMap((item) => {
              const spec = objectSpecOf(catalog, item);
              return spec ? [{ id: item.id, spec, transform: item.transform }] : [];
            })
          : [];
      scene.setState({ objects });
    }
    if (catalog === null || setup === null) return;
    if (catalog === previous?.catalog && setup.desk === previous.setup?.desk) return;
    const desk = deskSpecOf(catalog, setup.desk);
    if (desk !== null) scene.getState().setDesk(desk, customActive);
  };
  apply(document.getState());
  return document.subscribe(apply);
}
