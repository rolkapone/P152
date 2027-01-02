import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { deskSpecOf, suggestFixes, type FitAlert, type FitFix } from "../../../core";
import { documentFit, useSceneView, useSetupDocument, useShellLayout } from "../../../state";
import { Icon } from "../../components/Icon";
import { EmptyState } from "../../components/EmptyState";
import { objectNames } from "./objectNames";
import { changeText, describeAlert } from "./fitText";
import { toggleId } from "./PanelToggle";
import { focusScene } from "./SkipLinks";
import styles from "./Alerts.module.css";
import { AlertSettings } from "./AlertSettings";
import shell from "./Shell.module.css";

const severityIcon = { error: "circle-x", warning: "alert-triangle", info: "info" } as const;

function groupAlerts(alerts: readonly FitAlert[]) {
  const groups = new Map<
    string,
    { id: string | null; severity: FitAlert["severity"]; rows: FitAlert[] }
  >();
  for (const a of alerts) {
    const id = a.code === "deskDepth" ? a.monitorId : "objectId" in a ? a.objectId : null;
    const key = a.code === "deskDepth" ? a.code + ":" + a.edge : a.severity + ":" + id;
    const group = groups.get(key) ?? { id, severity: a.severity, rows: [] };
    group.rows.push(a);
    groups.set(key, group);
  }
  return groups;
}

function show(id: string | null, rows: FitAlert[]) {
  const first = rows[0]!;
  const depth = first.code === "deskDepth" || first.code === "viewingDistance";
  flushSync(() => useSetupDocument.getState().select(id));
  const layout = useShellLayout.getState();
  if (layout.narrow) {
    layout.closePanel("right");
    if (!depth) document.getElementById(toggleId("right"))?.focus();
  } else if (document.activeElement?.closest("article"))
    document.activeElement.scrollIntoView?.({ block: "nearest" });
  const others = rows.flatMap((a) =>
    a.code === "deskDepth" ? [a.keyboardId] : a.code === "overlap" ? [a.otherId] : [],
  );
  useSceneView.getState().showArea(id ? [id, ...others] : []);
  if (depth) focusScene();
}

// Each revision owns its alert instances. Undo restores those same instances and buttons.
const choices = new WeakMap<FitAlert, FitFix[]>();
const jobs = new Set<() => void>();
let scheduled = false;
function schedule() {
  if (scheduled || !jobs.size) return;
  scheduled = true;
  const run = () => {
    scheduled = false;
    const job = jobs.values().next().value;
    if (job) {
      jobs.delete(job);
      job();
    }
    schedule();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 150 });
  else setTimeout(run, 16);
}

interface RowProps {
  alert: FitAlert;
  names: Map<string, string>;
  apply: (fix: FitFix, key: string) => void;
  rowKey: string;
  active: boolean;
}

function Finding({ alert, names, apply, rowKey, active }: RowProps) {
  const { t } = useTranslation();
  const row = useRef<HTMLDivElement>(null);
  const [, refresh] = useState(0);
  const fixes = choices.get(alert);
  useEffect(() => {
    if (!active || fixes || !row.current) return;
    const job = () => {
      const state = useSetupDocument.getState();
      if (state.preview || !state.setup || !state.catalog || !useShellLayout.getState().rightOpen)
        return;
      const { alerts } = documentFit(state);
      if (!alerts.includes(alert)) return;
      choices.set(alert, suggestFixes(state.setup, state.catalog, alert, alerts));
      refresh((n) => n + 1);
    };
    const queue = () => {
      jobs.add(job);
      schedule();
    };
    const observer =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            if (entries.at(-1)?.isIntersecting) queue();
            else jobs.delete(job);
          })
        : null;
    if (observer) observer.observe(row.current);
    else queue();
    return () => {
      jobs.delete(job);
      observer?.disconnect();
    };
  }, [active, alert, fixes]);
  useLayoutEffect(() => {
    const section = row.current?.closest("section");
    const title = section?.querySelector("h2");
    if (
      fixes &&
      rowKey === "0-0" &&
      title &&
      (document.activeElement === title ||
        document.activeElement === title.nextElementSibling ||
        document.activeElement === section?.querySelector("article button"))
    ) {
      title.scrollIntoView?.({ block: "start" });
    }
  }, [fixes, rowKey]);
  // "Speakers" is the only plural object name.
  const many = useSetupDocument(
    (s) =>
      "objectId" in alert &&
      s.setup?.objects.find((o) => o.id === alert.objectId)?.type === "speakers",
  );
  const { title, text, measure } = describeAlert(t, alert, names, many);
  const index = alert.code === "deskDepth" ? text.indexOf(measure) : text.lastIndexOf(measure);
  return (
    <div ref={row} className={styles.row}>
      {title && <b>{title}</b>}
      <p>
        {text.slice(0, index)}
        <strong>{measure}</strong>
        {text.slice(index + measure.length)}
      </p>
      {fixes &&
        (fixes.length ? (
          <div className={styles.actions}>
            {fixes.length > 1 && <p>{t("alerts.choose")}</p>}
            {fixes.map((fix, i) => {
              const { title, detail, icon } = changeText(t, fix.change, names);
              const key = rowKey + "-" + i;
              return (
                <button type="button" key={key} data-fix={key} onClick={() => apply(fix, key)}>
                  <Icon name={icon} />
                  <span>
                    {title}
                    {detail && <small>{detail}</small>}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <NoFix alert={alert} />
        ))}
    </div>
  );
}

function NoFix({ alert }: { alert: FitAlert }) {
  const { t } = useTranslation();
  const { setup, catalog } = useSetupDocument.getState();
  const desk = setup && catalog && deskSpecOf(catalog, setup.desk);
  const width = desk && catalog?.objectTypes.get(desk.catalogId)?.params["width"];
  const max =
    alert.code === "overflow" &&
    (alert.side === "left" || alert.side === "right") &&
    desk?.shape === "rect" &&
    width &&
    "max" in width &&
    width.max === desk.widthMm;
  return (
    <p className={styles.hint}>
      {max && t("alerts.maximum", { width: width.max }) + " "}
      {t(alert.code === "keyboardClearance" ? "alerts.clear" : "alerts.none")}
    </p>
  );
}

export function Alerts({ titleId }: { titleId: string }) {
  const { t } = useTranslation();
  const { alerts, verdict } = useSetupDocument(documentFit);
  const catalog = useSetupDocument((s) => s.catalog);
  const setup = useSetupDocument((s) => s.setup);
  const last = useSetupDocument((s) => s.past.at(-1)?.action);
  const busy = useSetupDocument((s) => !!s.preview);
  const open = useShellLayout((s) => s.rightOpen);
  const names = setup && catalog ? objectNames(setup, catalog, t) : new Map<string, string>();
  const root = useRef<HTMLElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  const applied = last?.kind === "fix" && changeText(t, last.change, names);
  function showLabel(first: FitAlert, id: string | null) {
    if (first.code === "deskDepth")
      return t("alerts.showPair", {
        monitor: names.get(first.monitorId),
        keyboard: names.get(first.keyboardId),
      });
    const name = id ? names.get(id) : t("alerts.desk");
    return t(first.code === "viewingDistance" ? "alerts.showDistance" : "alerts.showName", {
      name,
    });
  }
  function apply(fix: FitFix, key: string) {
    if (flushSync(() => useSetupDocument.getState().applyFix(fix, key))) undo.current?.focus();
  }
  function restore() {
    if (last?.kind !== "fix" || !flushSync(() => useSetupDocument.getState().undo())) return;
    const button = root.current?.querySelector<HTMLButtonElement>(`[data-fix="${last.source}"]`);
    (button ?? document.getElementById(titleId))?.focus();
  }
  return (
    <section ref={root} className={shell.section} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 id={titleId} className={shell.groupTitle} tabIndex={-1}>
          {t("shell.inspector.alerts")} <span className={styles.count}>{alerts.length}</span>
        </h2>
        {setup && <AlertSettings settings={setup.alertSettings} />}
      </div>
      {applied && (
        <div className={styles.undo}>
          <span>{applied.confirmation ?? applied.summary}</span>
          <button ref={undo} data-undo-fix="" type="button" onClick={restore}>
            <Icon name="rotate-ccw" />
            {t("history.undo")}
          </button>
        </div>
      )}
      {verdict.status === "empty" ? (
        <EmptyState
          icon="circle-dashed"
          title={t("shell.inspector.alertsEmptyTitle")}
          description={t("shell.inspector.alertsEmptyBody")}
        />
      ) : !alerts.length ? (
        <div className={styles.ok}>
          <Icon name="check" />
          {t("alerts.ok")}
        </div>
      ) : (
        Array.from(groupAlerts(alerts), ([key, { id, severity, rows }], group) => (
          <article className={styles.card} key={key} data-level={severity}>
            <div className={styles.heading}>
              <span className={styles.pill} data-level={severity}>
                <Icon name={severityIcon[severity]} />
                {t(`alerts.${severity}`)}
              </span>
              <button
                type="button"
                aria-label={showLabel(rows[0]!, id)}
                onClick={() => show(id, rows)}
              >
                <Icon name="view-top" />
                {t("alerts.show")}
              </button>
            </div>
            {rows.map((alert, i) => (
              <Finding
                key={i}
                alert={alert}
                active={open && !busy && severity !== "info"}
                names={names}
                rowKey={group + "-" + i}
                apply={apply}
              />
            ))}
          </article>
        ))
      )}
    </section>
  );
}
