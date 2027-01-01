import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_OBJECTS, type ObjectSpec } from "../../../core";
import { useSetupDocument } from "../../../state";
import { Icon } from "../../components/Icon";
import { cx } from "../../components/cx";
import styles from "./Shell.module.css";

type Type = ObjectSpec["type"];
const groups = [
  ["essentials", ["monitor", "keyboard", "mouse"]],
  ["computer", ["pc-case"]],
  ["accessories", ["mousepad", "monitor-arm", "speakers", "lamp", "controller-stand"]],
] as const satisfies readonly [string, readonly Type[]][];

const messages = {
  added: "objects.added",
  invalid: "objects.error",
  noRoom: "objects.noRoom",
  noRoomCase: "objects.noRoomCase",
  noRoomArm: "objects.noRoomArm",
  noRoomSpeakers: "objects.noRoomSpeakers",
  noRoomLamp: "objects.noRoomLamp",
  noRoomStand: "objects.noRoomStand",
} as const;

const refusals: Partial<Record<Type, keyof typeof messages>> = {
  "pc-case": "noRoomCase",
  "monitor-arm": "noRoomArm",
  speakers: "noRoomSpeakers",
  lamp: "noRoomLamp",
  "controller-stand": "noRoomStand",
};

interface Feedback {
  type: Type;
  result: keyof typeof messages;
  attempt: number;
}

export function ObjectLibrary() {
  const { t } = useTranslation();
  // Start loading fields on entry to Objects, before the first selection.
  useEffect(() => {
    void import("./PropertyFields");
  }, []);
  const limitId = useId();
  const count = useSetupDocument((state) => state.setup?.objects.length ?? 0);
  const add = useSetupDocument((state) => state.add);
  const [last, setLast] = useState<Feedback | null>(null);
  const full = count >= MAX_OBJECTS;
  const failed = last && last.result !== "added";
  const refused = full || failed;

  function activate(type: Type) {
    const outcome = add(type);
    if (outcome === "limit") return;
    const result = outcome === "noRoom" ? (refusals[type] ?? outcome) : outcome;
    setLast((prev) => ({ type, result, attempt: (prev?.attempt ?? 0) + 1 }));
  }

  return (
    <>
      <div className={cx(styles.choices)}>
        <h2 className={cx(styles.sectionTitle)}>{t(count ? "objects.title" : "objects.first")}</h2>
        {groups.map(([group, types]) => (
          <div key={group}>
            <h3 className={cx(styles.groupTitle)}>{t(`objects.${group}`)}</h3>
            <div className={cx(styles.card)}>
              {types.map((type) => {
                const name = t(`objects.${type}`);
                return (
                  <button
                    type="button"
                    className={cx(styles.add)}
                    key={type}
                    aria-label={t("objects.add", { name })}
                    aria-disabled={full || undefined}
                    aria-describedby={full ? limitId : undefined}
                    onClick={() => activate(type)}
                  >
                    <Icon name={type} size="lg" />
                    {name}
                    <Icon name="plus" size="lg" />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {/* SceneAnnouncer handles success and the limit in one polite announcement. */}
      <div className={cx(styles.feedback)}>
        <p className={cx(styles.total)}>{t("objects.count", { count })}</p>
        {(full || last) && (
          <p
            className={cx(styles.message, refused && styles.refused)}
            key={last?.attempt}
            role={failed ? "alert" : undefined}
            id={full ? limitId : undefined}
          >
            <Icon name={refused ? "circle-alert" : "check"} />
            {full
              ? t("objects.limit", { max: MAX_OBJECTS })
              : last &&
                t(messages[last.result], {
                  name: t(`objects.${last.type}`),
                })}
          </p>
        )}
      </div>
    </>
  );
}
