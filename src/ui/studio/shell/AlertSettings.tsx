import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { DEFAULT_ALERT_SETTINGS, type AlertSettings as Settings } from "../../../core";
import { useSetupDocument, useShellLayout } from "../../../state";
import { NumberField } from "../../components/NumberField";
import { draftOf, readDraft, settingsOf } from "./alertDraft";
import { DialogSheet } from "./DialogSheet";

const fields = [
  ["occupancyMax", "occupancy"],
  ["depthMarginMm", "margin"],
  ["keyboardClearanceMm", "clearance"],
] as const;

export function AlertSettings({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ReturnType<typeof draftOf> | null>(null);
  const title = t("alertSettings.title");
  const values = draft && readDraft(draft, settings);

  function close() {
    dialog.current?.close();
    // Crossing the drawer breakpoint can close the inspector behind the modal.
    flushSync(() => {
      setDraft(null);
      useShellLayout.getState().openPanel("right");
    });
    trigger.current?.focus();
  }
  function save() {
    if (!values) return;
    const invalid = dialog.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    const next = settingsOf(values, settings);
    if (!next) return;
    useSetupDocument.getState().changeAlertSettings(next);
    close();
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => {
          flushSync(() => setDraft(draftOf(settings)));
          dialog.current?.showModal();
        }}
      >
        {title}
      </button>
      {draft && values && (
        <DialogSheet ref={dialog} title={title} onCancel={close}>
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
        </DialogSheet>
      )}
    </>
  );
}
