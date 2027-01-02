import { useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Trans, useTranslation } from "react-i18next";
import { usePreferences } from "../../../state";
import { Icon } from "../../components/Icon";
import styles from "./HelpContent.module.css";
export { default as messages } from "../../../locales/en/help.json";

const themes = ["system", "light", "dark"] as const;
const reduced = window.matchMedia?.("(prefers-reduced-transparency: reduce)");
function subscribe(notify: () => void) {
  reduced?.addEventListener("change", notify);
  return () => reduced?.removeEventListener("change", notify);
}

function Appearance() {
  const { t } = useTranslation("help");
  const theme = usePreferences((s) => s.theme);
  const reduce = usePreferences((s) => s.reduceTransparency);
  const forced = useSyncExternalStore(subscribe, () => reduced?.matches ?? false);
  const id = useId();
  return (
    <div className={styles.block}>
      <div className={styles.row}>
        <strong>{t("theme")}</strong>
        <div role="radiogroup" aria-label={t("theme")} className={styles.themes}>
          {themes.map((value, i) => (
            <button
              type="button"
              role="radio"
              key={value}
              aria-checked={theme === value}
              tabIndex={theme === value ? 0 : -1}
              onClick={() => usePreferences.getState().setTheme(value)}
              onKeyDown={(event) => {
                const key = event.key;
                if (!key.startsWith("Arrow")) return;
                event.preventDefault();
                const next =
                  (i + (key === "ArrowRight" || key === "ArrowDown" ? 1 : themes.length - 1)) %
                  themes.length;
                usePreferences.getState().setTheme(themes[next]!);
                event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
              }}
            >
              {t(value)}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.row}>
        <label htmlFor={id}>{t("reduce")}</label>
        {forced && <span id={id + "-system"}>{t("forced")}</span>}
        <button
          type="button"
          role="switch"
          id={id}
          disabled={forced}
          aria-checked={forced || reduce}
          aria-describedby={forced ? id + "-system" : undefined}
          onClick={() => usePreferences.getState().setReduceTransparency(!reduce)}
        />
      </div>
    </div>
  );
}

const commands = {
  mouse: [
    ["moveObject", "drag"],
    ["turn", "empty"],
    ["zoom", "scroll"],
    ["pan", "rightDrag"],
  ],
  keyboard: [
    ["step", "arrows"],
    ["rotate", "r"],
    ["selection", "keys"],
    ["history", "historyKeys"],
  ],
} as const;

interface Props {
  retry(): void;
  privacy: boolean;
  onPrivacy(): void;
  onBack(): void;
  replay: (() => void) | undefined;
}

export default function HelpContent({ privacy, onPrivacy, onBack, replay }: Props) {
  const { t } = useTranslation("help");
  const help = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useLayoutEffect(() => {
    if (privacy) {
      returning.current = true;
      return;
    }
    const target = returning.current
      ? link.current
      : help.current?.querySelector<HTMLButtonElement>('button:not([role]),[aria-checked="true"]');
    target?.focus();
  }, [privacy]);
  if (privacy)
    return (
      <div className={styles.privacy}>
        <p>{t("privacy.summary")}</p>
        <h3>{t("privacy.storedTitle")}</h3>
        <p>{t("privacy.stored")}</p>
        <h3>{t("privacy.exportTitle")}</h3>
        <p>
          <Trans ns="help" i18nKey="privacy.export" />
        </p>
        <h3>{t("privacy.newTitle")}</h3>
        <p>
          <Trans ns="help" i18nKey="privacy.new" />
        </p>
        <h3>{t("privacy.eraseTitle")}</h3>
        <p>{t("privacy.erase")}</p>
        <button type="button" onClick={onBack}>
          {t("privacy.back")}
        </button>
      </div>
    );
  return (
    <div className={styles.content} ref={help}>
      <div className={styles.block}>
        <div className={styles.row}>
          <strong>{t("start")}</strong>
          {replay ? (
            <button type="button" onClick={replay}>
              <Icon name="rotate-ccw" />
              {t("replay")}
            </button>
          ) : (
            <span>{t("intro")}</span>
          )}
        </div>
      </div>
      <div className={styles.grid}>
        {(["mouse", "keyboard"] as const).map((kind) => (
          <div key={kind}>
            <h3>
              <Icon name={kind} />
              {t(kind)}
            </h3>
            {commands[kind].map(([action, key]) => (
              <div key={action} className={styles.line}>
                <span>{t(action)}</span>
                <kbd>{t(key)}</kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p>
        <Trans ns="help" i18nKey="camera" />
      </p>
      <Appearance />
      <div className={styles.row}>
        <p>
          {t("privacy.summary")}
          <br />
          {t("privacy.shortActions")}
        </p>
        <button ref={link} type="button" onClick={onPrivacy}>
          {t("privacy.link")}
        </button>
      </div>
    </div>
  );
}
