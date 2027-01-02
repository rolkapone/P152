import { useEffect, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { type UiPreferences, createSetup, defaultDesk, toStudioConfig } from "../core";
import {
  createLocalPreferences,
  loadEmbeddedCatalog,
  createLocalSetup,
  readSelection,
  downloadSetup,
} from "../persistence";
import { Viewport } from "../render";
import {
  connectSceneDesk,
  connectSaving,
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
const repository = catalog.ok ? createLocalSetup(catalog.value) : null;
function fresh(name: string) {
  if (!catalog.ok) throw new Error("Missing catalog");
  const setup = createSetup(catalog.value, {
    id: randomUuid(),
    name,
    now: new Date().toISOString(),
  })!;
  return { ...setup, desk: defaultDesk(catalog.value)! };
}
const files = { fresh, read: readSelection, download: downloadSetup };
const scene = catalog.ok
  ? { studio: toStudioConfig(catalog.value.studio), materials: catalog.value.materials }
  : null;

// The 3D view follows the desk of the setup (US-006); without a catalog, no desk to choose.
connectSceneDesk();
if (!catalog.ok) useSetupDocument.getState().fail();

// Set the page and the WebGL studio together before React mounts. System follows CSS
// and useTheme's media query. Never persist an OS override as a personal choice.
function applyAppearance({ theme, reduceTransparency }: UiPreferences) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset["theme"];
  else root.dataset["theme"] = theme;
  root.classList.toggle("no-glass", reduceTransparency);
}
usePreferences.getState().connect(createLocalPreferences());
applyAppearance(usePreferences.getState());
usePreferences.subscribe((next, previous) => {
  if (next.theme !== previous.theme || next.reduceTransparency !== previous.reduceTransparency)
    applyAppearance(next);
});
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
  const ready = useSetupDocument((s) => s.setup !== null);
  const name = t("shell.documentName");
  useEffect(() => {
    if (catalog.ok && repository)
      return connectSaving(repository, catalog.value, () => fresh(name), randomUuid);
  }, [name]);
  useEffect(() => {
    // Again after "Try again": the embedded catalog cannot become valid.
    if (scene === null) useSceneView.getState().setStatus("failed");
  }, [attempt]);
  if (scene && !ready) return null;
  return (
    <StudioShell files={files}>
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
