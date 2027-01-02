import { lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { DialogSheet } from "./DialogSheet";
import styles from "./Shell.module.css";

export function HelpButton({ onReplayGuide }: { onReplayGuide?: (() => void) | undefined }) {
  const { t, i18n } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState<"help" | "privacy" | null>(null);
  // React.lazy caches the resolved fallback too. Only keep a successful import.
  const [failed, setFailed] = useState(false);
  function attempt() {
    return lazy(async () => {
      try {
        const content = await import("./HelpContent");
        i18n.addResourceBundle("en", "help", content.messages);
        return content;
      } catch {
        setFailed(true);
        return { default: HelpUnavailable };
      }
    });
  }
  const [Content, setContent] = useState(attempt);
  function retry() {
    setFailed(false);
    setContent(attempt);
    dialog.current?.querySelector("button")?.focus();
  }
  const privacy = page === "privacy";
  function back() {
    if (privacy) return setPage("help");
    dialog.current?.close();
    setPage(null);
    trigger.current?.focus();
  }
  return (
    <>
      <button
        type="button"
        className={styles.help}
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => {
          if (failed) retry();
          dialog.current?.showModal();
          setPage("help");
        }}
      >
        {t("help.title")}
      </button>
      <DialogSheet
        ref={dialog}
        title={t(privacy ? "help.privacy" : "help.title")}
        className={styles.helpSheet}
        focusTitle={privacy}
        onCancel={back}
      >
        <button
          type="button"
          className={styles.closeHelp}
          onClick={back}
          aria-label={t("help.close")}
        >
          <Icon name="x" />
        </button>
        {page && (
          <Suspense fallback={<p>{t("help.loading")}</p>}>
            <Content
              retry={retry}
              privacy={privacy}
              onPrivacy={() => setPage("privacy")}
              onBack={back}
              replay={
                onReplayGuide &&
                (() => {
                  back();
                  onReplayGuide();
                })
              }
            />
          </Suspense>
        )}
      </DialogSheet>
    </>
  );
}

function HelpUnavailable({ retry }: { retry(): void }) {
  const { t } = useTranslation();
  return (
    <>
      <p role="alert">{t("help.failed")}</p>
      <button type="button" onClick={retry}>
        {t("scene.error.retry")}
      </button>
    </>
  );
}
