/**
 * Right panel (design-system.md §15, UX US-005 §3.2): "Properties" then "Alerts", each a
 * `section` named by its `h2`, with read-only selection and no fit verdict yet. The "Alerts"
 * title takes the focus from "Skip to alerts" (UX-4, US-005 T4), hence its id and tabindex.
 */
import { useTranslation } from "react-i18next";
import { objectSpecOf } from "../../../core";
import { useSetupDocument } from "../../../state";
import { Icon } from "../../components/Icon";
import { formatMillimetres } from "../../i18n/format";
import { EmptyState } from "../../components/EmptyState";
import { cx } from "../../components/cx";
import styles from "./Shell.module.css";

export const ALERTS_TITLE_ID = "inspector-alerts-title";
const PROPERTIES_TITLE_ID = "inspector-properties-title";

export function Inspector() {
  const { t, i18n } = useTranslation();
  const catalog = useSetupDocument((state) => state.catalog);
  const populated = useSetupDocument((state) => !!state.setup?.objects.length);
  const item = useSetupDocument((state) =>
    state.setup?.objects.find((entry) => entry.id === state.selectedId),
  );
  const spec = catalog && item ? objectSpecOf(catalog, item) : null;
  const mm = (value: number) => formatMillimetres(value, i18n.language);
  return (
    <>
      <section className={cx(styles.section)} aria-labelledby={PROPERTIES_TITLE_ID}>
        <h2 id={PROPERTIES_TITLE_ID} className={cx(styles.groupTitle)}>
          {t("shell.inspector.properties")}
        </h2>
        {spec ? (
          <div className={cx(styles.property)}>
            <span className={cx(styles.chip)}>
              <Icon name={spec.type} size="xl" />
            </span>
            <div>
              <p>{t("objects.selected")}</p>
              <p className={cx(styles.sectionTitle)}>{t(`objects.${spec.type}`)}</p>
              <p>
                {spec.type === "monitor"
                  ? t("objects.diagonal", { inches: spec.diagonalIn, mm: mm(spec.diagonalMm) })
                  : t("objects.size", {
                      width: mm(spec.widthMm),
                      depth: mm(spec.depthMm),
                      height: mm(spec.heightMm),
                    })}
              </p>
            </div>
          </div>
        ) : (
          <EmptyState
            icon="mouse-pointer"
            title={t("shell.inspector.propertiesEmptyTitle")}
            description={t("shell.inspector.propertiesEmptyBody")}
          />
        )}
      </section>
      <section className={cx(styles.section)} aria-labelledby={ALERTS_TITLE_ID}>
        <h2 id={ALERTS_TITLE_ID} className={cx(styles.groupTitle)} tabIndex={-1}>
          {t("shell.inspector.alerts")}
        </h2>
        {populated ? (
          <p className={cx(styles.unchecked)}>
            <Icon name="circle-dashed" size="lg" />
            {t("objects.unchecked")}
          </p>
        ) : (
          <EmptyState
            icon="circle-dashed"
            title={t("shell.inspector.alertsEmptyTitle")}
            description={t("shell.inspector.alertsEmptyBody")}
          />
        )}
      </section>
    </>
  );
}
