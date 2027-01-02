/**
 * Everything drawn over the 3D view (US-004 T5/T6), placed as `children` of `<Viewport>`:
 * loading screen, view bar + tip once ready, error screens, and the live region. Reads the
 * view state (`useSceneView`) and the local preferences (`usePreferences`); never three.js.
 */
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSceneView, useShellLayout } from "../../../state";
import { SceneAnnouncer } from "./SceneAnnouncer";
import { SceneError } from "./SceneError";
import { SceneLoading } from "./SceneLoading";
import { cx } from "../../components/cx";
import styles from "./SceneOverlay.module.css";

export function SceneOverlay() {
  // Fetch the controls and their labels alongside WebGL.
  const { i18n } = useTranslation();
  const [SceneDock] = useState(() =>
    lazy(async () => {
      const dock = await import("./SceneDock");
      i18n.addResourceBundle("en", "dock", dock.messages);
      return dock;
    }),
  );
  const status = useSceneView((state) => state.status);
  const attempt = useSceneView((state) => state.attempt);
  const failures = useSceneView((state) => state.failures);
  const covered = useShellLayout((state) => state.narrow && (state.leftOpen || state.rightOpen));
  return (
    <div className={cx(styles.overlay)}>
      <div data-scene-controls="" inert={covered} className={cx(covered && styles.covered)}>
        {status === "loading" && <SceneLoading />}
        {(status === "loading" || status === "ready") && (
          <Suspense fallback={status === "ready" ? <SceneLoading /> : null}>
            <SceneDock ready={status === "ready"} />
          </Suspense>
        )}
        {(status === "unsupported" || status === "failed" || status === "contextLost") && (
          // A new screen per attempt: the focus goes to the title again after "Try again".
          <SceneError key={attempt} kind={status} canReload={failures >= 2} />
        )}
      </div>
      <SceneAnnouncer />
    </div>
  );
}
