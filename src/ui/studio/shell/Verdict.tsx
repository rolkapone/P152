/**
 * Verdict of the toolbar (design-system.md §9, UX US-005 §3.1): `role="status"` pill, icon +
 * text. Only SceneAnnouncer speaks on addition. Fit verdicts come with US-017.
 */
import { useTranslation } from "react-i18next";
import { useSetupDocument } from "../../../state";
import { Icon } from "../../components/Icon";
import { cx } from "../../components/cx";
import styles from "./Shell.module.css";

export function Verdict() {
  const { t } = useTranslation();
  const populated = useSetupDocument((state) => !!state.setup?.objects.length);
  return (
    <p role="status" aria-live="off" className={cx(styles.verdict)}>
      <Icon name="circle-dashed" className={cx(styles.verdictIcon)} />
      {t(populated ? "objects.unchecked" : "shell.verdict.empty")}
    </p>
  );
}
