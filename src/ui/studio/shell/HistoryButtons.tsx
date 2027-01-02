import { useEffect } from "react";
import { flushSync } from "react-dom";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { useSceneView, useSetupDocument, type HistoryDirection } from "../../../state";
import { Icon } from "../../components/Icon";
import { Tooltip } from "../../components/Tooltip";
import { cx } from "../../components/cx";
import { historyLabel } from "./historyLabel";
import { focusScene } from "./SkipLinks";
import styles from "./Shell.module.css";

function travel(direction: HistoryDirection, toolbar = false) {
  const active = document.activeElement;
  if (
    !toolbar &&
    direction === "undo" &&
    active instanceof HTMLButtonElement &&
    active.hasAttribute("data-undo-fix")
  ) {
    active.click();
    return;
  }
  if (!flushSync(() => useSetupDocument.getState()[direction]())) return;
  // Stay on the same command while it can run again, so that repeated presses keep undoing.
  if (active !== document.body && active?.isConnected && !active.matches(":disabled")) return;
  if (toolbar || active?.matches("[data-history]")) {
    const other = direction === "undo" ? "redo" : "undo";
    const next = document.querySelector<HTMLButtonElement>(`[data-history="${other}"]:enabled`);
    if (next) return next.focus();
  }
  focusScene();
}

function shortcuts() {
  let pointer = false;
  const down = (event: PointerEvent) => {
    pointer = event.target instanceof Element && !!event.target.closest("[data-scene-status]");
  };
  const release = () => {
    pointer = false;
  };
  function key(event: KeyboardEvent) {
    const { ctrlKey, metaKey, altKey, shiftKey, target } = event;
    if (
      ctrlKey === metaKey ||
      altKey ||
      event.defaultPrevented ||
      event.isComposing ||
      pointer ||
      useSceneView.getState().holding
    )
      return;
    const key = event.key.toLowerCase();
    if (key !== "z" && !(key === "y" && ctrlKey && !shiftKey)) return;
    // A control disabled by a system preference can leave the event targeting body.
    if (document.querySelector("dialog:modal")) return;
    if (
      target instanceof Element &&
      target.closest(
        "input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=spinbutton],[role=combobox],[role=listbox],[role=menu],[role=menubar],dialog,[role=dialog],[role=alertdialog]",
      )
    )
      return;
    const { moving, preview } = useSetupDocument.getState();
    if (moving || preview) return;
    event.preventDefault();
    travel(key === "z" && !shiftKey ? "undo" : "redo");
  }
  const controller = new AbortController();
  const { signal } = controller;
  window.addEventListener("pointerdown", down, { signal, capture: true });
  window.addEventListener("pointerup", release, { signal, capture: true });
  window.addEventListener("pointercancel", release, { signal, capture: true });
  window.addEventListener("blur", release, { signal });
  window.addEventListener("keydown", key, { signal });
  return () => controller.abort();
}

export function HistoryButtons() {
  const { t } = useTranslation();
  const catalog = useSetupDocument((s) => s.catalog);
  const undo = useSetupDocument((s) => s.past.at(-1));
  const redo = useSetupDocument((s) => s.future.at(-1));
  const moving = useSetupDocument((s) => !!s.moving);
  useEffect(shortcuts, []);
  function control(direction: HistoryDirection) {
    const entry = direction === "undo" ? undo : redo;
    const label =
      catalog && entry
        ? t(`history.${direction}Next`, { action: historyLabel(t, catalog, entry) })
        : t(`history.${direction}`);
    return (
      <Tooltip content={label} placement="bottom">
        <Button
          className={cx(styles.toggle)}
          data-history={direction}
          aria-label={label}
          isDisabled={!entry || moving}
          onPress={() => travel(direction, true)}
        >
          <Icon name={direction} size="lg" />
        </Button>
      </Tooltip>
    );
  }
  return (
    <div className={cx(styles.history)}>
      {control("undo")}
      {control("redo")}
    </div>
  );
}
