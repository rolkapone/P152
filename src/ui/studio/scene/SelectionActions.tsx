import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { MAX_OBJECTS } from "../../../core";
import { useSetupDocument, useShellLayout } from "../../../state";
import { objectNames } from "../shell/objectNames";
import { Icon } from "../../components/Icon";
import { Tooltip } from "../../components/Tooltip";
import { ToolbarButton } from "../../components/ToolbarButton";
import { cx } from "../../components/cx";
import styles from "./SceneOverlay.module.css";

export function SelectionActions() {
  const { t } = useTranslation();
  const { t: dock } = useTranslation("dock");
  const { setup, catalog, selectedId, changeSelection } = useSetupDocument();
  const item = setup?.objects.find((o) => o.id === selectedId);
  if (!setup || !catalog || !item) return null;
  const name = objectNames(setup, catalog, t).get(item.id);
  const full = setup.objects.length >= MAX_OBJECTS;
  function focusScene() {
    document.querySelector<HTMLElement>("[data-scene-status]")?.focus({ preventScroll: true });
  }
  function angle() {
    useShellLayout.getState().openPanel("right");
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>("[data-rotation]")?.focus(),
    );
  }
  return (
    <>
      <div
        className={cx(styles.actions)}
        data-actions=""
        role="group"
        aria-label={dock("selection.actions", { name })}
      >
        {!item.mount && (
          <>
            <Tooltip content={dock("selection.leftHint")}>
              <ToolbarButton
                icon="rotate-ccw"
                label={dock("selection.left")}
                onPress={() => {
                  changeSelection({ kind: "turn", degrees: -15 });
                }}
              />
            </Tooltip>
            <Tooltip content={dock("selection.rightHint")}>
              <ToolbarButton
                icon="rotate-cw"
                label={dock("selection.right")}
                onPress={() => {
                  changeSelection({ kind: "turn", degrees: 15 });
                }}
              />
            </Tooltip>
          </>
        )}
        <Tooltip
          content={full ? t("objects.limit", { max: MAX_OBJECTS }) : dock("selection.duplicate")}
        >
          <ToolbarButton
            icon="copy"
            label={dock("selection.duplicate")}
            aria-disabled={full}
            onPress={() => {
              if (!full && changeSelection({ kind: "duplicate" })) focusScene();
            }}
          />
        </Tooltip>
        <Tooltip content={dock("selection.deleteHint")}>
          <ToolbarButton
            icon="trash"
            label={dock("selection.delete")}
            onPress={() => {
              if (changeSelection({ kind: "delete" })) focusScene();
            }}
          />
        </Tooltip>
      </div>
      {!item.mount && (
        <Tooltip content={dock("selection.handle")}>
          <Button
            className={cx(styles.grip)}
            data-grip=""
            aria-label={dock("selection.handle")}
            onPress={angle}
          >
            <Icon name="rotate-cw" />
          </Button>
        </Tooltip>
      )}
    </>
  );
}
