import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { DEFAULT_ALERT_SETTINGS, type AlertSettings as Settings } from "../../../core";
import { useSetupDocument } from "../../../state";
import { NumberField, readDecimal } from "../../components/NumberField";
import { DialogSheet } from "./DialogSheet";

const fields = [
  ["occupancyMax", "occupancy"],
  ["depthMarginMm", "margin"],
  ["keyboardClearanceMm", "clearance"],
] as const;

function draftOf(settings: Settings) {
  return {
    occupancyMax: String(Number((settings.occupancyMax * 100).toPrecision(15))),
    depthMarginMm: String(settings.depthMarginMm),
    keyboardClearanceMm: String(settings.keyboardClearanceMm),
  };
}

export function AlertSettings({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ReturnType<typeof draftOf> | null>(null);
  const title = t("alertSettings.title");

  function close() {
    dialog.current?.close();
    setDraft(null);
    trigger.current?.focus();
  }
  function save() {
    if (!draft) return;
    const invalid = dialog.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    const percent = readDecimal(draft.occupancyMax)!;
    useSetupDocument.getState().changeAlertSettings({
      occupancyMax:
        percent === Number(draftOf(settings).occupancyMax) ? settings.occupancyMax : percent / 100,
      depthMarginMm: readDecimal(draft.depthMarginMm)!,
      keyboardClearanceMm: readDecimal(draft.keyboardClearanceMm)!,
    });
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
      {draft && (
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
