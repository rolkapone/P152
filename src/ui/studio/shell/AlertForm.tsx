import { useState, useLayoutEffect, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { DEFAULT_ALERT_SETTINGS, type AlertSettings as Settings } from "../../../core";
import { useSetupDocument } from "../../../state";
import { NumberField } from "../../components/NumberField";
import { draftOf, readDraft, settingsOf } from "./alertDraft";

const fields = [
  ["occupancyMax", "occupancy"],
  ["depthMarginMm", "margin"],
  ["keyboardClearanceMm", "clearance"],
] as const;

export default function AlertForm({
  settings,
  dialog,
  close,
}: {
  settings: Settings;
  dialog: RefObject<HTMLDialogElement | null>;
  close(): void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => draftOf(settings));
  const values = readDraft(draft, settings);
  useLayoutEffect(() => {
    dialog.current?.querySelector("input")?.focus();
  }, [dialog]);
  function save() {
    const invalid = dialog.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    const next = settingsOf(values, settings);
    if (!next) return;
    useSetupDocument.getState().changeAlertSettings(next);
    close();
  }
  return (
    <>
      {fields.map(([key, label]) => {
        const percent = key === "occupancyMax";
        return (
          <NumberField
            key={key}
            label={t(`alertSettings.${label}`)}
            min={percent ? 10 : 0}
            max={percent ? 100 : 500}
            unit={percent ? "percent" : "mm"}
            rangeError={t(percent ? "alertSettings.rangePercent" : "alertSettings.rangeMm")}
            draft={draft[key]}
            value={values[key]}
            onDraft={(text) => setDraft({ ...draft, [key]: text })}
            onSubmit={save}
          />
        );
      })}
      <div>
        <button type="button" onClick={() => setDraft(draftOf(DEFAULT_ALERT_SETTINGS))}>
          {t("alertSettings.reset")}
        </button>
        <button type="button" onClick={close}>
          {t("alertSettings.cancel")}
        </button>
        <button type="button" onClick={save}>
          {t("alertSettings.save")}
        </button>
      </div>
    </>
  );
}
