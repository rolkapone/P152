import { useId, useState } from "react";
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
  ["accessories", ["mousepad"]],
] as const satisfies readonly [string, readonly Type[]][];

interface Feedback {
  type: Type;
  failed: boolean;
  attempt: number;
}

export function ObjectLibrary() {
  const { t } = useTranslation();
  const limitId = useId();
  const count = useSetupDocument((state) => state.setup?.objects.length ?? 0);
  const add = useSetupDocument((state) => state.add);
  const [last, setLast] = useState<Feedback | null>(null);
  const full = count >= MAX_OBJECTS;
  const refused = full || last?.failed;

  function activate(type: Type) {
    const result = add(type);
    if (result === "limit") return;
    setLast((prev) => ({ type, failed: result === "invalid", attempt: (prev?.attempt ?? 0) + 1 }));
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
            role={last?.failed ? "alert" : undefined}
            id={full ? limitId : undefined}
          >
            <Icon name={refused ? "circle-alert" : "check"} />
            {full
              ? t("objects.limit", { max: MAX_OBJECTS })
              : last &&
                t(last.failed ? "objects.error" : "objects.added", {
                  name: t(`objects.${last.type}`),
                })}
          </p>
        )}
      </div>
    </>
  );
}
