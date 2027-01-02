import { useEffect, useLayoutEffect, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { createSetup, defaultDesk, toStudioConfig } from "../core";
import { createLocalPreferences, loadEmbeddedCatalog } from "../persistence";
import { Viewport } from "../render";
import {
  connectSceneDesk,
  usePreferences,
  useSceneView,
  useSetupDocument,
  useShellLayout,
} from "../state";
import { isNarrowWindow, objectNames, SceneOverlay, StudioShell } from "../ui";
import { randomUuid } from "./randomUuid";

// Composition root (ADR-APP-09): the embedded catalog feeds the 3D view. A catalog that
// fails validation never reaches the renderer (the view reports "failed").
const catalog = loadEmbeddedCatalog();
const scene = catalog.ok
  ? { studio: toStudioConfig(catalog.value.studio), materials: catalog.value.materials }
  : null;

// The 3D view follows the desk of the setup (US-006); without a catalog, no desk to choose.
connectSceneDesk();
if (!catalog.ok) useSetupDocument.getState().fail();

// Display preferences of this browser (the dismissed tip), read before the first render.
usePreferences.getState().connect(createLocalPreferences());
// Docked (remembered) panels or closed drawers, known before the first render (no flash).
useShellLayout.getState().setNarrow(isNarrowWindow());

// Without a scene, the overlays (error screen) take the place of the 3D view.
const FILL_STYLE: CSSProperties = { position: "relative", width: "100%", height: "100%" };

export function App() {
  const { t } = useTranslation();
  const label = useSetupDocument(({ setup, catalog, selectedId }) => {
    const item = setup?.objects.find((o) => o.id === selectedId);
    if (!item || !setup || !catalog) return t("scene.viewportLabel");
    const names = objectNames(setup, catalog, t);
    return t(item.mount ? "selection.mountedScene" : "selection.scene", {
      name: names.get(item.id),
      arm: item.mount && names.get(item.mount.parentId),
    });
  });
  const attempt = useSceneView((state) => state.attempt);
  // New setup of the session on the default desk of the catalog (140 x 70, UX-3), before the
  // first paint: the Desk tab and the 3D view start on it. Ignored once a setup is open.
  useLayoutEffect(() => {
    if (!catalog.ok) return;
    const setup = createSetup(catalog.value, {
      id: randomUuid(),
      name: t("shell.documentName"),
      now: new Date().toISOString(),
    });
    const desk = defaultDesk(catalog.value);
    if (setup !== null && desk !== null) {
      useSetupDocument.getState().open(catalog.value, { ...setup, desk }, randomUuid);
    }
  }, [t]);
  useEffect(() => {
    // Again after "Try again": the embedded catalog cannot become valid.
    if (scene === null) useSceneView.getState().setStatus("failed");
  }, [attempt]);
  return (
    <StudioShell>
      {scene ? (
        <Viewport studio={scene.studio} materials={scene.materials} label={label}>
          <SceneOverlay />
        </Viewport>
      ) : (
        <div style={FILL_STYLE}>
          <SceneOverlay />
        </div>
      )}
    </StudioShell>
  );
}
