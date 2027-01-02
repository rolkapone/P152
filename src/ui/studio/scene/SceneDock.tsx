import { SelectionActions } from "./SelectionActions";
import { useRef } from "react";
import { useGuide, usePreferences } from "../../../state";
import { cx } from "../../components/cx";
import { SceneTip } from "./SceneTip";
import { ViewToolbar } from "./ViewToolbar";
import styles from "./SceneOverlay.module.css";
export { default as messages } from "../../../locales/en/dock.json";
export default function SceneDock({ ready }: { ready: boolean }) {
  const phase = useGuide((s) => s.phase);
  const tipDismissed = usePreferences((state) => state.sceneTipDismissed);

  const resetButton = useRef<HTMLButtonElement>(null);

  const dismissTip = () => {
    // Focus first: the tip, which holds it, disappears right after (UX-11).
    resetButton.current?.focus();
    usePreferences.getState().dismissSceneTip();
  };

  return ready && phase !== "welcome" ? (
    <>
      <SelectionActions />
      <div data-view-dock="" className={cx(styles.dock)}>
        <ViewToolbar resetRef={resetButton} />
        {!phase && !tipDismissed && <SceneTip onDismiss={dismissTip} />}
      </div>
    </>
  ) : null;
}
