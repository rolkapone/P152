import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  documentFit,
  type GuidePhase,
  useGuide,
  usePreferences,
  useSceneView,
  useSetupDocument,
  useShellLayout,
} from "../../../state";
import { Icon } from "../../components/Icon";
import { DialogSheet } from "./DialogSheet";
import { ALERTS_TITLE_ID } from "./Inspector";
import { focusAlerts, focusScene } from "./SkipLinks";
import { verdictText } from "./fitText";
import { afterChange } from "./guideProgress";
import styles from "./Guide.module.css";
export { default as messages } from "../../../locales/en/guide.json";

interface Props {
  choose(from: HTMLButtonElement): void;
  clear(): void;
  error: ReactNode;
}
const titles = ["desk", "objects", "check"] as const;
function Welcome({ choose, clear, error }: Props) {
  const { t } = useTranslation(["guide", "common"]);
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    // Do not interrupt someone who already started working while the chunk loaded.
    if (document.activeElement !== document.body || useSetupDocument.getState().past.length) {
      useGuide.setState({ phase: null });
      return;
    }
    const node = dialog.current!;
    node.showModal();
    useGuide.setState({ welcomeOpen: true });
    start.current?.focus();
    return () => {
      node.close();
      useGuide.setState({ welcomeOpen: false });
    };
  }, []);
  function leave(begin = false) {
    clear();
    dialog.current?.close();
    usePreferences.getState().seeWelcome();
    if (begin) startGuide(true);
    else {
      useGuide.setState({ phase: null });
      focusScene();
    }
  }
  return (
    <DialogSheet
      ref={dialog}
      className={styles.welcome}
      title={t("welcome")}
      onCancel={() => leave()}
    >
      <p>{t("promise")}</p>
      <ol>
        {titles.map((key, i) => (
          <li key={key}>
            <b>{i + 1}</b>
            {t(key)}
          </li>
        ))}
      </ol>
      {error}
      <div>
        <button type="button" ref={start} onClick={() => leave(true)}>
          {t("start")}
        </button>
        <button type="button" onClick={(e) => choose(e.currentTarget)}>
          {t("import")}
        </button>
      </div>
      <button className={styles.skip} type="button" onClick={() => leave()}>
        {t("skip")}
      </button>
      <button
        className={styles.close}
        type="button"
        aria-label={t("common:help.close")}
        onClick={() => leave()}
      >
        <Icon name="x" />
      </button>
    </DialogSheet>
  );
}

const sidebar = "#studio-sidebar";
const inspector = "#studio-inspector";
const errorTitle = '#studio-scene [role="alert"] h2';
const firstAdd = sidebar + ' [data-add="monitor"]';
function startGuide(focusDesk: boolean) {
  if (focusDesk) useShellLayout.getState().openPanel("left");
  useGuide.setState(({ run, tab }) => ({
    replay: null,
    phase: 1,
    run: run + 1,
    focusDesk,
    tab: focusDesk ? "desk" : tab,
  }));
}
/** Narrow windows only: a wide one never hides the library behind the alerts. */
function openLibrary() {
  const { narrow, openPanel } = useShellLayout.getState();
  if (!narrow) return false;
  openPanel("left");
  useGuide.setState((s) => ({ tab: "objects", library: s.library + 1 }));
  return true;
}
function next() {
  const invalid = document.querySelector<HTMLElement>(sidebar + ' [aria-invalid="true"]');
  if (invalid) {
    flushSync(() => useShellLayout.getState().openPanel("left"));
    invalid.focus();
    invalid.scrollIntoView?.({ block: "nearest" });
    return;
  }
  useShellLayout.getState().openPanel("left");
  // Reopen a manually collapsed library only on this explicit step.
  useGuide.setState((s) => ({ phase: 2, tab: "objects", library: s.library + 1 }));
}

// RadioGroup applies arrows immediately. Only an explicit activation confirms a preset.
function listenForChoice() {
  const group = document.querySelector(sidebar + ' [role="radiogroup"]');
  function activate(event: Event) {
    const radio =
      event.target instanceof Element
        ? event.target.closest("label")?.querySelector("input")
        : null;
    if (!(radio instanceof HTMLInputElement) || radio.type !== "radio" || radio.value === "custom")
      return;
    if (event instanceof KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
    }
    // Let React Aria finish the label press and commit the selected desk first.
    requestAnimationFrame(() => {
      if (
        radio.isConnected &&
        radio.checked &&
        useGuide.getState().phase === 1 &&
        !document.querySelector("dialog:modal")
      )
        next();
    });
  }
  group?.addEventListener("click", activate, true);
  group?.addEventListener("keydown", activate, true);
  return () => {
    group?.removeEventListener("click", activate, true);
    group?.removeEventListener("keydown", activate, true);
  };
}

function announce(text: string, append = false) {
  useGuide.getState().announce?.(text, append);
}
function stepCopy(
  t: TFunction<["guide", "common"]>,
  phase: GuidePhase,
  count: number,
  { verdict, alerts }: ReturnType<typeof documentFit>,
) {
  const step = phase === 2 ? 2 : phase === 3 || phase === "done" ? 3 : 1;
  const label = t("progress", { step, title: t(titles[step - 1]!) });
  if (step === 1) return { label, hint: t("pickHint"), button: t("keep") };
  if (step === 2) {
    const hint = !count ? t("addHint") : count >= 3 ? t("existing") : t("count", { count });
    return { label, hint, button: count ? t("early") : null };
  }
  const issue = verdict.status === "doesntFit";
  if (phase === "done")
    return { label, hint: t(issue ? "issueRead" : "fitRead"), button: t("done") };
  const edge = alerts.some((a) => a.severity === "error" && a.code === "overflow");
  return {
    label,
    hint: t(!issue ? "fits" : edge ? "edgeHint" : "issueHint"),
    button: t("common:alerts.open"),
  };
}

function Steps({ hidden }: { hidden: boolean }) {
  const { t } = useTranslation(["guide", "common"]);
  const { t: common } = useTranslation();
  const phase = useGuide((s) => s.phase);
  const tab = useGuide((s) => s.tab);
  const run = useGuide((s) => s.run);
  const count = useSetupDocument((s) => s.setup?.objects.length ?? 0);
  const { alerts, verdict } = useSetupDocument(documentFit);
  const action = useRef<HTMLButtonElement>(null);
  const { label, hint, button } = stepCopy(t, phase, count, { alerts, verdict });
  const changed = useRef<"spoken" | "pending" | null>(null);
  // Back to an empty desk in a narrow window: the library must be reachable again.
  const reopen = useRef(false);
  const refocus = useRef(false);
  const [closed, setClosed] = useState(0);
  useLayoutEffect(
    () =>
      useSetupDocument.subscribe((state, prev) => {
        const { setup, action } = state;
        if (!setup || !prev.setup || setup === prev.setup) return;
        const before = prev.setup.objects.length,
          size = setup.objects.length;
        const current = useGuide.getState().phase;
        const kind =
          action?.kind === "undo" || action?.kind === "redo"
            ? action.entry.action.kind
            : action?.kind;
        const after = afterChange(current, before, size, kind === "import" || kind === "new");
        if (after !== current || (current === 2 && size !== before)) {
          reopen.current = after === 2 && size === 0;
          if (reopen.current && useSceneView.getState().status === "ready") {
            reopen.current = false;
            // Opening the library makes the inspector inert: its focus would be lost.
            refocus.current = openLibrary() && !!document.activeElement?.closest(inspector);
          }
          changed.current = "pending";
          useGuide.setState({ phase: after });
          // Enqueue the suffix in the same document transaction as SceneAnnouncer,
          // before React commits the live region (not after rendering the new step).
          if (useSceneView.getState().status === "ready") {
            changed.current = "spoken";
            const nextCopy = stepCopy(t, after, size, documentFit(state));
            announce(nextCopy.label + ". " + nextCopy.hint, true);
          }
        }
      }),
    [t],
  );
  useLayoutEffect(() => {
    if (phase === 1 && tab === "desk" && !hidden) return listenForChoice();
  }, [phase, tab, hidden]);
  // The guide action, the verdict and the skip link all focus this heading.
  useLayoutEffect(() => {
    if (hidden || (phase !== 2 && phase !== 3) || !count) return;
    const title = document.getElementById(ALERTS_TITLE_ID);
    const complete = () => useGuide.setState({ phase: "done" });
    title?.addEventListener("focus", complete);
    return () => title?.removeEventListener("focus", complete);
  }, [hidden, phase, count]);
  const last = useRef("");
  const transition = run + "-" + phase + (phase === 2 ? "-" + count : "");
  useLayoutEffect(() => {
    if (hidden || (last.current === transition && !changed.current)) return;
    // Left for the recovery of the 3D view, whose controls it would have covered.
    if (reopen.current) openLibrary();
    reopen.current = false;
    if (refocus.current) document.querySelector<HTMLElement>(firstAdd)?.focus();
    refocus.current = false;
    // A modal makes the live region inert: speak once it is closed.
    if (changed.current === "pending" && document.querySelector("dialog:modal")) {
      const resume = () => setClosed((n) => n + 1);
      document.addEventListener("close", resume, { capture: true, once: true });
      return () => document.removeEventListener("close", resume, true);
    }
    last.current = transition;
    const automatic = changed.current;
    changed.current = null;
    if (automatic === "spoken") return;
    if (!automatic && !document.querySelector("dialog:modal")) {
      if (phase === 1 && useGuide.getState().focusDesk) {
        document.querySelector<HTMLElement>(sidebar + " input:checked")?.focus();
      } else if (phase === 2) {
        if (count) action.current?.focus();
        else document.querySelector<HTMLElement>(firstAdd)?.focus();
      }
    }
    announce(
      phase === "done"
        ? t("complete", { verdict: verdictText(common, verdict) })
        : label + ". " + hint,
      automatic === "pending",
    );
  }, [transition, hidden, closed, count, phase, hint, label, t, common, verdict]);
  function exit() {
    announce(t("closed"));
    useGuide.setState({ phase: null });
    focusScene();
  }
  if (hidden) return null;
  return createPortal(
    <div className={styles.slot}>
      <section className={styles.guide + " material-regular float"} aria-label={t("label")}>
        <div>
          <strong>
            {phase === "done" && <Icon name="check" />}
            {label}
          </strong>
          <p>{hint}</p>
        </div>
        {button && (
          <button
            type="button"
            ref={action}
            onClick={phase === "done" ? exit : phase === 1 ? next : focusAlerts}
          >
            {button}
          </button>
        )}
        <button type="button" aria-label={t("exit")} title={t("exit")} onClick={exit}>
          <Icon name="x" />
        </button>
      </section>
    </div>,
    document.getElementById("guide-host")!,
  );
}

export default function Guide(props: Props) {
  const phase = useGuide((s) => s.phase);
  const replay = useGuide((s) => s.replay);
  const status = useSceneView((s) => s.status);
  const hidden = status !== "ready";
  const active = phase !== null;
  // Once per failure: what the user opens afterwards stays open.
  useLayoutEffect(() => {
    if (!active || status === "ready" || status === "loading") return;
    const layout = useShellLayout.getState();
    if (layout.narrow) {
      layout.closePanel("left");
      layout.closePanel("right");
      // The error title could not take the focus while the drawer covered it.
      queueMicrotask(() => {
        const focused = document.activeElement;
        // The browser only blurs an inert element at its next rendering update.
        if (focused === document.body || focused?.closest("[inert]"))
          document.querySelector<HTMLElement>(errorTitle)?.focus();
      });
    }
  }, [status, active]);
  useLayoutEffect(() => {
    if (!replay || replay === "failed" || hidden) return;
    const resume = () => {
      if (document.querySelector("dialog[open]") || useGuide.getState().replay !== replay) return;
      // Retry removes its own button. Any intervening focus elsewhere wins.
      const origin = replay.origin;
      startGuide(document.activeElement === (origin?.isConnected ? origin : document.body));
    };
    document.addEventListener("close", resume, true);
    resume();
    return () => document.removeEventListener("close", resume, true);
  }, [replay, hidden]);
  if (!phase) return null;
  if (phase === "welcome") return hidden ? null : <Welcome {...props} />;
  return <Steps hidden={hidden} />;
}
