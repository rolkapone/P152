/** A decimal field in cm. Keep the text separate from the applied integer mm:
 * a numeric input that clamps on blur would silently discard invalid drafts. */
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Input } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { formatCentimetres, formatMillimetres } from "../i18n/format";
import { Icon } from "./Icon";
import { cx } from "./cx";
import styles from "./NumberField.module.css";

interface NumberFieldProps {
  readonly label: string;
  readonly valueMm: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly rangeError: string;
  readonly onApply: (mm: number) => void;
}

function readMm(text: string): number | null {
  const value = text.trim();
  if (!/^\d+(?:[.,]\d?)?$/.test(value)) return null;
  const mm = Number(value.replace(",", ".")) * 10;
  return Number.isSafeInteger(mm) ? mm : null;
}

type Modifiers = { ctrlKey: boolean; shiftKey: boolean };

export function NumberField({
  label,
  valueMm,
  min,
  max,
  step,
  rangeError,
  onApply,
}: NumberFieldProps) {
  const { t, i18n } = useTranslation();
  const field = label.toLocaleLowerCase(i18n.language);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const text = draft ?? formatCentimetres(valueMm, i18n.language);
  const mm = readMm(text);
  const base = mm !== null && mm >= min && mm <= max ? mm : valueMm;

  // Reveal this field and its own error after layout, never on a Tab away.
  useLayoutEffect(() => {
    if (invalid && document.activeElement === input.current)
      container.current?.scrollIntoView?.({ block: "nearest" });
  }, [invalid]);

  function reset() {
    setDraft(null);
    setInvalid(false);
  }

  function apply(next: number) {
    reset();
    if (next !== valueMm) onApply(next);
  }

  function commit() {
    if (draft === null) return;
    if (mm === null || mm < min || mm > max) setInvalid(true);
    else apply(mm);
  }

  function change(direction: number, event: Modifiers) {
    const delta = event.ctrlKey ? step * 10 : event.shiftKey ? 1 : step;
    apply(Math.max(min, Math.min(max, base + direction * delta)));
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "Enter":
        if (invalid) container.current?.scrollIntoView?.({ block: "nearest" });
        commit();
        break;
      case "Escape":
        if (draft === null) return;
        reset();
        break;
      case "Home":
        apply(min);
        break;
      case "End":
        apply(max);
        break;
      case "ArrowUp":
        change(1, event);
        break;
      case "ArrowDown":
        change(-1, event);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  // A non-passive listener prevents scrolling the panel while adjusting a focused field.
  const wheel = useEffectEvent((event: WheelEvent) => {
    if (document.activeElement !== input.current || !event.deltaY) return;
    event.preventDefault();
    change(-Math.sign(event.deltaY), event);
  });
  useEffect(() => {
    const node = input.current;
    if (!node) return;
    const listen = (event: WheelEvent) => wheel(event);
    node.addEventListener("wheel", listen, { passive: false });
    return () => node.removeEventListener("wheel", listen);
  }, []);

  return (
    <div ref={container} className={cx(styles.field)}>
      <div className={cx(styles.heading)}>
        <label id={id + "-label"} htmlFor={id}>
          {label}
        </label>
        <span id={id + "-mm"}>
          {mm !== null && t("desk.custom.mm", { value: formatMillimetres(mm, i18n.language) })}
        </span>
      </div>
      <div className={cx(styles.controls)}>
        <div className={cx(styles.box, invalid && styles.invalid)}>
          <Input
            ref={input}
            id={id}
            role="spinbutton"
            inputMode="decimal"
            aria-labelledby={id + "-label " + id + "-unit"}
            aria-describedby={id + "-mm" + (invalid ? " " + id + "-error" : "")}
            aria-invalid={invalid}
            aria-valuemin={min / 10}
            aria-valuemax={max / 10}
            aria-valuenow={base / 10}
            value={text}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
              setInvalid(false);
            }}
            onKeyDown={handleKey}
            onBlur={commit}
          />
          <span id={id + "-unit"} aria-hidden="true">
            {t("desk.custom.unit")}
          </span>
        </div>
        <div className={cx(styles.stepper)}>
          {([-1, 1] as const).map((direction) => (
            <button
              type="button"
              key={direction}
              tabIndex={-1}
              aria-label={t(direction < 0 ? "desk.custom.decrease" : "desk.custom.increase", {
                field,
              })}
              disabled={direction < 0 ? base === min : base === max}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                input.current?.focus({ preventScroll: true });
                change(direction, event);
              }}
            >
              <Icon name={direction < 0 ? "minus" : "plus"} size="sm" />
            </button>
          ))}
        </div>
      </div>
      {invalid && (
        <div role="alert" id={id + "-error"} className={cx(styles.error)}>
          <Icon name="circle-alert" size="sm" />
          <span>{text.trim() === "" ? t("desk.custom.error.empty", { field }) : rangeError}</span>
        </div>
      )}
    </div>
  );
}
