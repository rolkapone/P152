import { useId, useState, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  MAX_OBJECTS,
  deskSpecOf,
  objectFootprint,
  resolveSceneObjects,
  type ObjectSpec,
} from "../../../core";
import { selectionKey, useSceneView, useSetupDocument } from "../../../state";
import { objectNames } from "./objectNames";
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
} as const;

interface Feedback {
  name: string;
  result: keyof typeof messages;
  attempt: number;
  action: ReturnType<typeof useSetupDocument.getState>["action"];
}

export function ObjectLibrary() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);
  const listId = useId();
  const limitId = useId();
  const count = useSetupDocument((state) => state.setup?.objects.length ?? 0);
  const add = useSetupDocument((state) => state.add);
  const [feedback, setLast] = useState<Feedback | null>(null);
  const full = count >= MAX_OBJECTS;
  const last = useSetupDocument((s) => (feedback?.action === s.action ? feedback : null));
  const failed = last && last.result !== "added";
  const refused = full || failed;

  function activate(type: Type) {
    const outcome = add(type);
    if (outcome === "limit") return;
    const result = outcome === "added" ? "added" : "invalid";
    const { setup, catalog, selectedId, action } = useSetupDocument.getState();
    const name =
      outcome === "added" && setup && catalog && selectedId
        ? objectNames(setup, catalog, t).get(selectedId)!
        : t(`objects.${type}`);
    setLast((prev) => ({ name, action, result, attempt: (prev?.attempt ?? 0) + 1 }));
  }

  return (
    <>
      <h2 className={cx(styles.sectionTitle)}>
        <button
          type="button"
          className={cx(styles.disclosure)}
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(!expanded)}
        >
          {t(count ? "objects.title" : "objects.first")}
          <Icon name="chevron-down" />
        </button>
      </h2>
      <div id={listId} hidden={!expanded} className={cx(styles.choices)}>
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
                    data-add={type}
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
        <h2 className={cx(styles.sectionTitle)}>{t("selection.list")}</h2>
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
                  name: last.name,
                })}
          </p>
        )}
      </div>
      <DeskObjects />
    </>
  );
}

function DeskObjects() {
  const { t } = useTranslation();
  const { setup, catalog, selectedId, select } = useSetupDocument();
  const active = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const options = { block: "nearest", container: "nearest" } as const;
    active.current?.scrollIntoView?.(options);
  }, [selectedId]);
  if (!setup || !catalog) return null;
  if (!setup.objects.length) return <p className={cx(styles.emptyList)}>{t("selection.empty")}</p>;
  const desk = deskSpecOf(catalog, setup.desk)!;
  const names = objectNames(setup, catalog, t);
  return (
    <div className={cx(styles.items, styles.card)}>
      {resolveSceneObjects(catalog, setup.objects).map(({ id, transform, spec }) => {
        const chosen = selectedId === id;
        let { widthMm, depthMm } = spec;
        if (spec.type === "speakers") {
          const corners = objectFootprint(spec, transform).flatMap((part) => part.corners);
          const xs = corners.map(([x]) => x),
            zs = corners.map(([, z]) => z);
          widthMm = Math.max(...xs) - Math.min(...xs);
          depthMm = Math.max(...zs) - Math.min(...zs);
        }
        return (
          <button
            key={id}
            type="button"
            ref={chosen ? active : null}
            aria-pressed={chosen}
            onClick={() => {
              select(id);
              useSceneView.setState({ moveEvent: { kind: "selected", id } });
            }}
            onKeyDown={(e) => {
              if (chosen && !e.nativeEvent.isComposing && selectionKey(e)) {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === "Delete")
                  document.querySelector<HTMLElement>("[data-scene-status]")?.focus();
              }
            }}
          >
            <Icon name={spec.type} />
            <span>
              <strong>{names.get(id)}</strong>{" "}
              <span>
                {t("selection.position", {
                  x: Math.round(transform.x + desk.widthMm / 2),
                  y:
                    spec.type === "monitor-arm"
                      ? desk.depthMm
                      : Math.round(desk.depthMm / 2 - transform.z),
                })}
              </span>{" "}
              <span>
                {t("selection.size", {
                  width: Math.round(widthMm),
                  depth: Math.round(depthMm),
                })}
              </span>
            </span>
            {chosen && <Icon name="check" size="sm" />}
          </button>
        );
      })}
    </div>
  );
}
