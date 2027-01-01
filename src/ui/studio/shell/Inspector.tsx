/**
 * Right panel (design-system.md §15, UX US-005 §3.2): "Properties" then "Alerts", each a
 * `section` named by its `h2`, with object properties and no fit verdict yet. The "Alerts"
 * title takes the focus from "Skip to alerts" (UX-4, US-005 T4), hence its id and tabindex.
 */
import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { deskSpecOf, objectSpecOf } from "../../../core";
import { useSetupDocument, useShellLayout } from "../../../state";
import { revealProperty } from "../../components/NumberField";
import { hasFields, PropertyFields } from "./PropertyFields";
import { Icon } from "../../components/Icon";
import { formatMillimetres } from "../../i18n/format";
import { EmptyState } from "../../components/EmptyState";
import { cx } from "../../components/cx";
import styles from "./Shell.module.css";

export const ALERTS_TITLE_ID = "inspector-alerts-title";
const PROPERTIES_TITLE_ID = "inspector-properties-title";

function Properties() {
  const { t, i18n } = useTranslation();
  const { catalog, setup, selectedId, preview, select, customActive } = useSetupDocument();
  const picker = useRef<HTMLSelectElement>(null);
  const open = useShellLayout((state) => state.rightOpen);
  useLayoutEffect(() => {
    const pane = picker.current?.closest("aside");
    if (pane) pane.scrollTop = 0;
  }, [selectedId]);
  useLayoutEffect(() => {
    const field = picker.current?.closest("aside")?.querySelector('[role="alert"]')?.parentElement;
    if (open && field) revealProperty(field);
  }, [open]);
  const desk = catalog && setup && deskSpecOf(catalog, setup.desk);
  if (!desk || !catalog || !setup)
    return (
      <EmptyState
        icon="mouse-pointer"
        title={t("shell.inspector.propertiesEmptyTitle")}
        description={t("shell.inspector.propertiesEmptyBody")}
      />
    );
  const entry = catalog.objectTypes.get(desk.catalogId)!;
  const deskName = customActive
    ? t("properties.custom")
    : (entry.presets?.find((p) => p.id === desk.presetId)?.name?.en ?? entry.name.en);
  const labels = setup.objects.map(
    (obj) =>
      obj.label ??
      (hasFields(obj.type)
        ? t(`objects.${obj.type}`)
        : catalog.objectTypes.get(obj.catalogId)?.name.en),
  );
  const names = new Map<string, string>();
  const counts = new Map<string, number>();
  setup.objects.forEach((obj, i) => {
    const name = labels[i] ?? obj.type;
    const index = (counts.get(name) ?? 0) + 1;
    counts.set(name, index);
    names.set(
      obj.id,
      labels.indexOf(name) === labels.lastIndexOf(name)
        ? name
        : t("properties.numbered", { name, index }),
    );
  });
  const item = setup.objects.find((obj) => obj.id === selectedId);
  const visible = preview?.find((obj) => obj.id === selectedId) ?? item;
  const spec = visible && objectSpecOf(catalog, visible);
  const mm = (value: number) => formatMillimetres(value, i18n.language);
  const size = spec ?? desk;
  const summary =
    spec?.type === "monitor"
      ? t("properties.diagonal", { inches: spec.diagonalIn, mm: mm(spec.diagonalMm) })
      : spec?.type === "monitor-arm"
        ? t("properties.armSummary", {
            pole: mm(spec.heightMm),
            reach: mm(Math.hypot(spec.contact.x, spec.contact.z)),
          })
        : t("properties.size", {
            width: mm(size.widthMm),
            depth: mm(size.depthMm),
            height: mm(size.heightMm),
          });
  return (
    <>
      <div className={cx(styles.property)}>
        <span className={cx(styles.chip)}>
          <Icon name={spec?.type ?? "view-top"} size="xl" />
        </span>
        <div className={cx(styles.identity)}>
          <p>{item ? t("properties.selected") : t("properties.desk")}</p>
          <p className={cx(styles.sectionTitle)}>{item ? names.get(item.id) : deskName}</p>
          <p>{summary}</p>
        </div>
        {names.size > 0 && (
          <>
            <Icon name="chevron-down" />
            <select
              ref={picker}
              aria-label={t("properties.selection")}
              value={selectedId ?? ""}
              onChange={(event) => select(event.currentTarget.value || null)}
            >
              <option value="">{deskName}</option>
              {Array.from(names, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      {item && spec && (
        <PropertyFields
          key={item.id}
          item={item}
          spec={spec}
          catalog={catalog}
          setup={setup}
          desk={desk}
          names={names}
          selectArm={(id) => {
            select(id);
            picker.current?.focus();
          }}
        />
      )}
    </>
  );
}

export function Inspector() {
  const { t } = useTranslation();
  const populated = useSetupDocument((state) => !!state.setup?.objects.length);
  return (
    <>
      <section className={cx(styles.section)} aria-labelledby={PROPERTIES_TITLE_ID}>
        <h2 id={PROPERTIES_TITLE_ID} className={cx(styles.groupTitle)}>
          {t("shell.inspector.properties")}
        </h2>
        <Properties />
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
