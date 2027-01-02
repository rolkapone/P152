import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import type { AlertSettings as Settings } from "../../../core";
import { useShellLayout } from "../../../state";
import { DialogSheet } from "./DialogSheet";

export function AlertSettings({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [Form, setForm] = useState<typeof import("./AlertForm").default | null>();
  const title = t("alertSettings.title");

  // Start on intent. Mount the sheet synchronously, even on a slow connection.
  function prepare() {
    if (Form) return;
    setForm(undefined);
    void import("./AlertForm").then(
      (module) => setForm(() => module.default),
      () => setForm(null),
    );
  }
  function close() {
    dialog.current?.close();
    // Crossing the drawer breakpoint can close the inspector behind the modal.
    flushSync(() => {
      setOpen(false);
      useShellLayout.getState().openPanel("right");
    });
    trigger.current?.focus();
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        onPointerEnter={Form === undefined ? prepare : undefined}
        onFocus={Form === undefined ? prepare : undefined}
        onClick={() => {
          prepare();
          // Mounted first, so that the dialog opens on the first field and not on Cancel.
          flushSync(() => setOpen(true));
          dialog.current?.showModal();
        }}
      >
        {title}
      </button>
      <DialogSheet ref={dialog} title={title} onCancel={close}>
        {open && Form ? (
          <Form settings={settings} dialog={dialog} close={close} />
        ) : (
          <>
            {Form === null ? (
              <p role="alert">{t("alertSettings.failed")}</p>
            ) : (
              <p>{t("alertSettings.loading")}</p>
            )}
            <div>
              <button type="button" onClick={close}>
                {t("alertSettings.cancel")}
              </button>
            </div>
          </>
        )}
      </DialogSheet>
    </>
  );
}
