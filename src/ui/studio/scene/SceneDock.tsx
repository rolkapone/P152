import { SelectionActions } from "./SelectionActions";
import { useRef } from "react";
import { usePreferences } from "../../../state";
import { cx } from "../../components/cx";
import { SceneTip } from "./SceneTip";
import { ViewToolbar } from "./ViewToolbar";
import styles from "./SceneOverlay.module.css";
export default function SceneDock({ ready }: { ready: boolean }) {
  const tipDismissed = usePreferences((state) => state.sceneTipDismissed);

  const resetButton = useRef<HTMLButtonElement>(null);

  const dismissTip = () => {
    // Focus first: the tip, which holds it, disappears right after (UX-11).
    resetButton.current?.focus();
    usePreferences.getState().dismissSceneTip();
  };

  return ready ? (
    <>
      <SelectionActions />
      <div data-view-dock="" className={cx(styles.dock)}>
        <ViewToolbar resetRef={resetButton} />
        {!tipDismissed && <SceneTip onDismiss={dismissTip} />}
      </div>
    </>
  ) : null;
}
