import { useTranslation } from "react-i18next";
import { documentFit, useSetupDocument, useShellLayout } from "../../../state";
import { Icon } from "../../components/Icon";
import { focusAlerts } from "./SkipLinks";
import { verdictText } from "./fitText";
import styles from "./Alerts.module.css";

export function Verdict() {
  const { t } = useTranslation();
  const { verdict } = useSetupDocument(documentFit);
  const expanded = useShellLayout((s) => s.rightOpen);
  const level =
    verdict.status === "empty"
      ? "empty"
      : verdict.status === "doesntFit"
        ? "error"
        : verdict.count
          ? "warning"
          : "success";
  const icons = {
    empty: "circle-dashed",
    error: "circle-x",
    warning: "alert-triangle",
    success: "check",
  } as const;
  return (
    <div className={styles.verdict}>
      <button
        type="button"
        className={styles.pill}
        data-level={level}
        onClick={focusAlerts}

        aria-describedby="fit-basis"
        title={t("alerts.open")}
        aria-controls="studio-inspector"
        aria-expanded={expanded}
      >
        <Icon name={icons[level]} />
        {verdictText(t, verdict)}
        <Icon name="chevron-down" size="sm" />
      </button>
      <span id="fit-basis">{t("alerts.basis")}</span>
    </div>
  );
}
