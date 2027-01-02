import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Catalog, ImportError, Result, SetupV1 } from "../../../core";
import { replayGuide, useGuide, usePreferences, useSaving, useSetupDocument } from "../../../state";
import { Icon } from "../../components/Icon";
import { DialogSheet } from "./DialogSheet";
import styles from "./Files.module.css";

function loadGuide(i18n: import("i18next").i18n, retry: () => void) {
  return lazy(async () => {
    try {
      const content = await import("./Guide");
      i18n.addResourceBundle("en", "guide", content.messages);
      return content;
    } catch {
      useGuide.setState({ phase: null, replay: "failed" });
      retry();
      return { default: () => null };
    }
  });
}

export interface FileActions {
  fresh(name: string): SetupV1;
  read(
    input: HTMLInputElement,
    catalog: Catalog,
  ): Promise<Result<SetupV1, ImportError>> | undefined;
  download(setup: SetupV1): void;
}

type Choice = { kind: "new" } | { kind: "import"; setup: SetupV1; remote?: boolean };

export function FileControls({ files }: { files?: FileActions | undefined }) {
  const { t, i18n } = useTranslation(["common", "errors"]);
  const { blocked, other, status, keep, notice } = useSaving();
  const phase = useGuide((s) => s.phase);
  function attempt(): ReturnType<typeof loadGuide> {
    return loadGuide(i18n, () => setGuide(attempt));
  }
  const [Guide, setGuide] = useState(attempt);
  const setup = useSetupDocument((s) => s.setup);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [failure, setFailure] = useState<{ code: ImportError["code"]; token: number } | null>(null);
  const [result, setResult] = useState<"exported" | "exportFailed" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector("button")?.focus();
    function outside(e: Event) {
      if (e.target instanceof Node && !menu.current?.parentElement?.contains(e.target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus();
  }
  function navigate(e: KeyboardEvent) {
    if (
      e.key === "Escape" ||
      (e.key === "Tab" && e.shiftKey && e.target === menu.current?.firstElementChild)
    ) {
      e.preventDefault();
      return closeMenu();
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(menu.current!.querySelectorAll("button"));
    const index = items.findIndex((b) => b === document.activeElement);
    items.at((index + (e.key === "ArrowDown" ? 1 : -1)) % items.length)?.focus();
  }
  function ask(next: Choice, from = trigger.current) {
    if (blocked || from === trigger.current) setFailure(null);
    setResult(null);
    flushSync(() => setChoice(next));
    origin.current = from;
    dialog.current!.showModal();
    dialog.current!.querySelector<HTMLButtonElement>("[data-cancel]")!.focus();
  }
  function finish(confirmed = false) {
    dialog.current?.close();
    setChoice(null);
    if (confirmed) setFailure(null);
    setResult(null);
    const target = !confirmed && origin.current?.isConnected ? origin.current : trigger.current;
    target?.focus();
  }
  function confirm() {
    if (!files || !choice) return;
    if (choice.kind === "import" && choice.remote)
      return finish(useSaving.getState().acceptOther(choice.setup));
    const next = choice.kind === "new" ? files.fresh(t("shell.documentName")) : choice.setup;
    if (useSetupDocument.getState().replace(choice.kind, next)) {
      if (phase === "welcome") {
        usePreferences.getState().seeWelcome();
        flushSync(() => useGuide.setState({ phase: null }));
      }
      finish(true);
    }
  }
  function download() {
    if (!files || !setup) return;
    try {
      files.download(setup);
      setResult("exported");
    } catch {
      setResult("exportFailed");
    }
  }
  function choose(from = trigger.current) {
    origin.current = from;
    request.current++;
    input.current?.click();
  }
  async function read(node: HTMLInputElement) {
    const { catalog } = useSetupDocument.getState();
    if (!files || !catalog) return;
    const token = request.current;
    const result = await files.read(node, catalog);
    if (!result || request.current !== token) return;
    if (result.ok) ask({ kind: "import", setup: result.value }, origin.current);
    else setFailure({ code: result.error.code, token });
  }
  function menuAction(key: "new" | "import" | "export") {
    closeMenu();
    if (key === "new") ask({ kind: "new" });
    else if (key === "import") choose();
    else download();
  }
  const importing = choice?.kind === "import";
  const welcome = useGuide((s) => s.welcomeOpen);
  const replay = useGuide((s) => s.replay);
  const error = failure && (
    <span key={failure.token} role="alert">
      {t(`errors:import.${failure.code}`)}
    </span>
  );
  const exportFailed = result === "exportFailed";
  return (
    <>
      <div className={styles.file}>
        <button
          type="button"
          ref={trigger}
          disabled={!files || !setup}
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => {
            request.current++;
            setResult(null);
            setOpen(!open);
          }}
        >
          {t("file.menu")}
          <Icon name="chevron-down" size="sm" />
        </button>
        {open && (
          <div
            ref={menu}
            role="menu"
            tabIndex={-1}
            aria-label={t("file.menu")}
            className={styles.menu}
            onKeyDown={navigate}
          >
            {(["new", "import", "export"] as const).map((key) => (
              <button type="button" role="menuitem" key={key} onClick={() => menuAction(key)}>
                {t(`file.${key}`)}
              </button>
            ))}
          </div>
        )}
        <input
          hidden
          type="file"
          ref={input}
          accept=".json,application/json"
          onChange={(e) => void read(e.currentTarget)}
        />
      </div>
      <div className={styles.status} data-failed={status === "failed"}>
        {status === "failed" && <Icon name="alert-triangle" />}
        <span aria-live="polite">
          {status === "failed"
            ? t("file.failed")
            : notice === "saved" && status === "saved" && t("file.saved")}
        </span>
        {status === "saved" && notice !== "saved" && <span>{t("file.saved")}</span>}
        <span className={styles.sr} aria-live="polite">
          {!choice && result === "exported" && t("file.exported")}
        </span>
      </div>
      {replay === "failed" ? (
        <div className={styles.retry} aria-live="polite">
          {t("help.guideFailed")}
          <button type="button" onClick={replayGuide}>
            {t("scene.error.retry")}
          </button>
          <button
            type="button"
            aria-label={t("help.close")}
            onClick={() => {
              useGuide.setState({ replay: null });
              trigger.current?.focus();
            }}
          >
            <Icon name="x" />
          </button>
        </div>
      ) : (
        (phase || replay) && (
          <Suspense fallback={null}>
            <Guide
              choose={choose}
              error={error}
              clear={() => {
                request.current++;
                setFailure(null);
              }}
            />
          </Suspense>
        )
      )}
      {(blocked || (!welcome && failure) || (!choice && exportFailed)) && (
        <div className={styles.banner}>
          <Icon name="circle-x" />
          {blocked && (
            <span role="alert">
              {t(
                blocked === "restore"
                  ? "file.restoreFailed"
                  : other
                    ? "file.other"
                    : "file.missing",
              )}
            </span>
          )}
          {!welcome && error}
          {!choice && exportFailed && <span role="alert">{t("file.exportFailed")}</span>}
          {blocked && (
            <button
              type="button"
              onClick={() => {
                setFailure(null);
                keep();
                trigger.current?.focus();
              }}
            >
              {t(blocked === "restore" && !setup?.objects.length ? "file.start" : "file.keep")}
            </button>
          )}
          {blocked === "conflict" && other && (
            <button
              type="button"
              onClick={(e) => ask({ kind: "import", setup: other, remote: true }, e.currentTarget)}
            >
              {t("file.load")}
            </button>
          )}
          {(blocked === "restore" || failure) && (
            <button type="button" onClick={(e) => choose(e.currentTarget)}>
              {t("file.choose")}
            </button>
          )}
          {(failure || exportFailed) && (
            <button
              type="button"
              aria-label={t("file.dismiss")}
              onClick={() => {
                setFailure(null);
                setResult(null);
                trigger.current?.focus();
              }}
            >
              <Icon name="x" />
            </button>
          )}
        </div>
      )}
      <DialogSheet
        ref={dialog}
        title={t(importing ? "file.importTitle" : "file.newTitle")}
        descriptionId="file-body"
        onCancel={() => finish()}
      >
        <p id="file-body">{t("file.replaceBody")}</p>
        {choice && exportFailed && <p role="alert">{t("file.exportFailed")}</p>}
        <div>
          <button type="button" onClick={download} aria-live="polite">
            {t(result === "exported" ? "file.exported" : "file.first")}
          </button>
          <button type="button" data-cancel="" onClick={() => finish()}>
            {t("file.cancel")}
          </button>
          <button type="button" onClick={confirm}>
            {t(importing ? "file.replace" : "file.start")}
          </button>
        </div>
      </DialogSheet>
    </>
  );
}
