/**
 * The single polite live region of the 3D view (UX US-004 §2.2 and §5), visually hidden:
 * "Loading 3D scene…", "3D view ready. Desk 140 by 70 cm.", then one announcement per view
 * action (see viewAnnouncements.ts), and each change of desk (US-006, deskAnnouncement.ts, also
 * while the 3D view is loading or failed). Each message is a new node, so repeating the same
 * sentence ("Top view." twice) is announced again.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { oppositeAngle, MAX_OBJECTS, deskSpecOf } from "../../../core";
import { historyLabel } from "../shell/historyLabel";
import { changeText, verdictText } from "../shell/fitText";
import {
  documentFit,
  useGuide,
  useSaving,
  useSceneView,
  useSetupDocument,
  type SceneStatus,
  type ViewEvent,
} from "../../../state";
import { objectNames } from "../shell/objectNames";
import { formatCentimetres } from "../../i18n/format";
import { cx } from "../../components/cx";
import styles from "./SceneOverlay.module.css";
import { DESK_ANNOUNCE_DELAY_MS, describeDesk } from "./deskAnnouncement";
import {
  describeView,
  isImmediate,
  STEP_ANNOUNCE_DELAY_MS,
  summariseSteps,
  type Announcement,
} from "./viewAnnouncements";

export function SceneAnnouncer() {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState({ id: 0, text: "" });

  const say = useCallback((text: string) => {
    setMessage((previous) => ({ id: previous.id + 1, text }));
  }, []);

  useEffect(() => {
    const verdict = () => verdictText(t, documentFit(useSetupDocument.getState()).verdict);
    const withVerdict = (change: string) => t("alerts.applied", { change, verdict: verdict() });
    const speak = (announcements: readonly Announcement[]) => {
      if (announcements.length === 0) return;
      say(
        announcements.map(({ key, degrees }) => t(`scene.announce.${key}`, { degrees })).join(" "),
      );
    };

    // Status: only on a change of status (a later desk resize is not "ready" again).
    let announcedStatus: SceneStatus | null = null;
    const announceStatus = (status: SceneStatus) => {
      if (status === announcedStatus) return;
      announcedStatus = status;
      if (status === "loading") {
        say(t("scene.loading"));
      } else if (status === "ready") {
        const desk = useSceneView.getState().deskSizeMm;
        const language = i18n.resolvedLanguage ?? i18n.language;
        say(
          desk === null
            ? ""
            : t("scene.ready", {
                width: formatCentimetres(desk.width, language),
                depth: formatCentimetres(desk.depth, language),
              }),
        );
      } else {
        say(""); // error screens speak through their own role="alert"
      }
    };
    // After mount: a live region only announces changes made once it is in the page.
    const initial = setTimeout(() => announceStatus(useSceneView.getState().status), 0);

    // View events: views at once, steps after 600 ms of inactivity.
    let pending: ViewEvent[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useSceneView.subscribe((state, previous) => {
      if (state.status !== previous.status) {
        clearTimeout(timer);
        pending = [];
        announceStatus(state.status);
      }
      const move = state.moveEvent;
      if (move && move !== previous.moveEvent) {
        const { catalog, setup } = useSetupDocument.getState();
        const item = setup?.objects.find((o) => o.id === move.id);
        if (catalog && setup && item) {
          clearTimeout(timer);
          cancelDesk();
          pending = [];
          const names = objectNames(setup, catalog, t);
          const name = names.get(item.id);
          say(
            move.kind === "placed"
              ? withVerdict(t("move.placed", { name, x: move.x, y: move.y }))
              : move.kind === "failed"
                ? t("move.failed", { name })
                : item.mount
                  ? t("move.follows", { name: names.get(item.mount.parentId) })
                  : t("move.selected", { name }),
          );
        }
      }
      const event = state.lastEvent;
      if (state.status !== "ready" || event === null || event === previous.lastEvent) return;
      clearTimeout(timer);
      if (isImmediate(event)) {
        pending = [];
        const view = describeView(event);
        speak(view === null ? [] : [view]);
        return;
      }
      pending.push(event);
      timer = setTimeout(() => {
        const steps = pending;
        pending = [];
        speak(summariseSteps(steps));
      }, STEP_ANNOUNCE_DELAY_MS);
    });
    // Desk: once, 400 ms after the last change of a burst (UX-7), with the desk shown then.
    let deskTimer: ReturnType<typeof setTimeout> | undefined;
    function cancelDesk() {
      clearTimeout(deskTimer);
      deskTimer = undefined;
    }
    function deskMessage() {
      const { catalog, setup, customActive } = useSetupDocument.getState();
      const desk = catalog === null || setup === null ? null : describeDesk(catalog, setup.desk);
      if (desk === null) return;
      const language = i18n.resolvedLanguage ?? i18n.language;
      const change = t(customActive ? "desk.custom.announce" : "desk.announce", {
        name: desk.name,
        width: formatCentimetres(desk.widthMm, language),
        depth: formatCentimetres(desk.depthMm, language),
        height: formatCentimetres(desk.heightMm, language),
      });
      return setup?.objects.length ? withVerdict(change) : change;
    }
    let keys: { id: string; x: number; z: number; text: string } | undefined;
    function flush() {
      if (keys) say(keys.text);
      keys = undefined;
    }
    function release(e: KeyboardEvent) {
      if (e.key.startsWith("Arrow") || e.key.toLowerCase() === "r") flush();
    }
    window.addEventListener("keyup", release);
    window.addEventListener("blur", flush);
    useGuide.setState({
      announce(text, append) {
        const desk =
          deskTimer !== undefined && useGuide.getState().phase === 2 ? deskMessage() : undefined;
        clearTimeout(initial);
        cancelDesk();
        clearTimeout(timer);
        pending = [];
        keys = undefined;
        // A committed addition and its guide transition share the same live update.
        setMessage((last) => ({
          id: last.id + 1,
          text: (desk ? desk + " " : append ? last.text + " " : "") + text,
        }));
      },
    });
    const unsubscribeDesk = useSetupDocument.subscribe((state, previous) => {
      const { setup, catalog, selectedId } = state;
      if (state.moving) {
        clearTimeout(initial);
        clearTimeout(timer);
        cancelDesk();
        pending = [];
        return;
      }
      if (
        previous.selectedId &&
        !selectedId &&
        setup === previous.setup &&
        state.action === previous.action &&
        !previous.moving
      )
        say(t("selection.cleared"));
      if (
        !setup ||
        !catalog ||
        !previous.setup ||
        (setup === previous.setup && state.action === previous.action)
      )
        return;
      clearTimeout(initial);
      cancelDesk();
      clearTimeout(timer);
      pending = [];
      const action = state.action;
      if (action?.kind === "undo" || action?.kind === "redo") {
        keys = undefined;
        say(
          t(action.kind === "undo" ? "history.undone" : "history.redone", {
            action: historyLabel(t, catalog, action.entry),
            verdict: verdict(),
          }),
        );
        return;
      }
      if (action?.kind === "alertSettings") {
        keys = undefined;
        const { blocked, status } = useSaving.getState();
        say(
          blocked || status === "failed"
            ? withVerdict(t("alertSettings.changed"))
            : t("alertSettings.saved", { verdict: verdict() }),
        );
        return;
      }
      if (action?.kind === "new" || action?.kind === "import") {
        say(withVerdict(t(action.kind === "new" ? "file.created" : "file.imported")));
        return;
      }
      if (previous.moving && action?.kind !== "rotate") return; // The drop event includes the final coordinates.
      const names = objectNames(setup, catalog, t);
      if (action?.kind === "delete" || action?.kind === "duplicate") {
        const name =
          action.kind === "delete"
            ? objectNames(previous.setup, catalog, t).get(action.objectId)
            : names.get(action.objectId);
        say(
          withVerdict(
            t(action.kind === "delete" ? "selection.removed" : "selection.copied", { name }),
          ),
        );
        return;
      }
      if (action?.kind === "fix") {
        say(withVerdict(changeText(t, action.change, names).summary));
        return;
      }
      const count = setup.objects.length;
      if (
        selectedId &&
        selectedId !== previous.selectedId &&
        count === previous.setup.objects.length + 1 &&
        setup.objects.at(-1)?.id === selectedId
      ) {
        say(
          withVerdict(
            t(count === MAX_OBJECTS ? "objects.announceLimit" : "objects.announce", {
              confirmation: t("objects.added", { name: names.get(selectedId) }),
              total: t("objects.count", { count }),
              limit: t("objects.limit", { max: MAX_OBJECTS }),
            }),
          ),
        );
        return;
      }
      if (setup.desk === previous.setup.desk) {
        const item = setup.objects.find((o) => o.id === selectedId);
        const old = previous.setup.objects.find((o) => o.id === selectedId);
        if (!item || !old) return;
        const name = names.get(item.id);
        const desk = deskSpecOf(catalog, setup.desk);
        const { x, z } = item.transform;
        if (action?.kind === "step" || action?.kind === "turn" || action?.kind === "rotate") {
          const start = keys?.id === item.id ? keys : old.transform;
          const dx = x - start.x,
            dz = z - start.z;
          const direction = dx
            ? dx > 0
              ? "rightward"
              : "leftward"
            : dz > 0
              ? "downward"
              : "upward";
          const text = withVerdict(
            action.kind === "step"
              ? t("selection.moved", {
                  name,
                  mm: Math.round(Math.hypot(dx, dz)),
                  direction: t(`selection.${direction}`),
                })
              : t("selection.rotated", { name, angle: oppositeAngle(item.transform.rotationY) }),
          );
          if (action.kind === "rotate") say(text);
          else keys = { id: item.id, x: start.x, z: start.z, text };
          return;
        }
        const change =
          item.mount?.parentId !== old.mount?.parentId
            ? item.mount
              ? t("move.follows", { name: names.get(item.mount.parentId) })
              : t("properties.stand")
            : desk && (old.transform.x !== x || old.transform.z !== z)
              ? t("move.placed", {
                  name,
                  x: Math.round(x + desk.widthMm / 2),
                  y: Math.round(desk.depthMm / 2 - z),
                })
              : t("alerts.changed", { name });
        say(withVerdict(change));
        return;
      }
      deskTimer = setTimeout(() => {
        deskTimer = undefined;
        const text = deskMessage();
        if (text) say(text);
      }, DESK_ANNOUNCE_DELAY_MS);
    });
    return () => {
      unsubscribe();
      unsubscribeDesk();
      useGuide.setState({ announce: null });
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", flush);
      clearTimeout(initial);
      clearTimeout(timer);
      cancelDesk();
    };
  }, [say, t, i18n]);

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className={cx(styles.visuallyHidden)}>
      <span key={message.id}>{message.text}</span>
    </div>
  );
}
