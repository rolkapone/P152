import type { TFunction } from "i18next";
import type { Catalog } from "../../../core";
import type { HistoryEntry } from "../../../state";
import { describeDesk } from "../scene/deskAnnouncement";
import { changeText } from "./fitText";
import { objectNames } from "./objectNames";

export function historyLabel(
  t: TFunction,
  catalog: Catalog,
  { before, after, action }: HistoryEntry,
) {
  const { kind } = action;
  if (kind === "alertSettings") return t("alertSettings.change");
  if (kind === "new" || kind === "import") return t(`history.${kind}`);
  if (kind === "desk") {
    const name = after.customActive
      ? t("properties.custom")
      : describeDesk(catalog, after.setup.desk)?.name;
    return t("history.desk", { name });
  }
  if (kind === "resize")
    return t(`history.${action.axis}`, { mm: after.setup.desk.params[action.axis] });
  const names = objectNames(kind === "delete" ? before.setup : after.setup, catalog, t);
  if (kind === "fix") {
    const change = changeText(t, action.change, names);
    return change.historyTitle ?? change.title;
  }
  const verb =
    kind === "step"
      ? "move"
      : kind === "turn"
        ? "rotate"
        : kind === "edit" || kind === "mount"
          ? "change"
          : kind;
  return t(`history.${verb}`, {
    object: names.get(kind === "duplicate" ? before.selectedId! : action.objectId),
  });
}
