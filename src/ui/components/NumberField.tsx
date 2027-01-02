/** Keep raw text separate from the confirmed value. Only the desk scales cm to mm. */
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ComponentProps,
} from "react";
import type { PositionPreview } from "../../state";
import { Input } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { formatCentimetres, formatMillimetres } from "../i18n/format";
import { Icon } from "./Icon";
import { cx } from "./cx";
import styles from "./NumberField.module.css";

interface Bounds {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

interface DeskField extends Bounds {
  readonly valueMm: number;
  readonly rangeError: string;
  readonly onApply: (mm: number) => void;
}

interface PropertyField extends Bounds {
  readonly value: number;
  readonly unit: "mm" | "in" | "deg" | "count";
  readonly hint?: string | undefined;
  readonly axis?: "x" | "y";
  readonly moving?: PositionPreview | null;
  readonly rotation?: boolean;
  readonly onPreview: (value: number | null) => void;
  readonly onApply: (value: number) => boolean;
}

function readMm(text: string): number | null {
  const value = text.trim();
  if (!/^\d+(?:[.,]\d?)?$/.test(value)) return null;
  const mm = Number(value.replace(",", ".")) * 10;
  return Number.isSafeInteger(mm) ? mm : null;
}

type Modifiers = { ctrlKey: boolean; shiftKey: boolean };

interface DraftField extends Omit<Bounds, "step"> {
  readonly draft: string;
  readonly value: number | null;
  readonly unit: "mm" | "percent";
  readonly rangeError: string;
  readonly onDraft: (text: string) => void;
  readonly onSubmit: () => void;
}

function readDecimal(raw: string) {
  return /^\d+(?:[.,]\d+)?$/.test(raw.trim()) ? Number(raw.replace(",", ".")) : null;
}

function NumberBox({
  id,
  unit,
  invalid,
  ...input
}: ComponentProps<typeof Input> & {
  id: string;
  unit: string;
  invalid: boolean;
}) {
  return (
    <div className={cx(styles.box, invalid && styles.invalid)}>
      <Input
        {...input}
        id={id}
        role="spinbutton"
        inputMode="decimal"
        aria-labelledby={id + "-label " + id + "-unit"}
        autoComplete="off"
        aria-invalid={invalid}
      />
      <span id={id + "-unit"} aria-hidden="true">
        {unit}
      </span>
    </div>
  );
}

export function NumberField(props: DeskField | PropertyField | DraftField) {
  return "draft" in props ? <DraftNumber {...props} /> : <AppliedNumber {...props} />;
}

function DraftNumber({
  label,
  draft,
  value,
  min,
  max,
  unit,
  rangeError,
  onDraft,
  onSubmit,
}: DraftField) {
  const { t } = useTranslation();
  const id = useId();
  const invalid = value === null || value < min || value > max;
  const symbol = unit === "mm" ? t("properties.units.mm") : t("alertSettings.percent");
  return (
    <div className={styles.draft}>
      <label id={id + "-label"} htmlFor={id}>
        {label}
      </label>
      <NumberBox
        id={id}
        unit={symbol}
        invalid={invalid}
        aria-describedby={id + "-hint"}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={invalid ? undefined : value}
        value={draft}
        onChange={(event) => onDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") onSubmit();
          else if (event.key === "Home") onDraft(String(min));
          else if (event.key === "End") onDraft(String(max));
          else if (!invalid && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            const next = Math.round(value * 100) + (event.key === "ArrowUp" ? 100 : -100);
            onDraft(String(Math.min(max, Math.max(min, next / 100))));
          } else return;
          event.preventDefault();
        }}
      />
      <small id={id + "-hint"} className={invalid ? styles.error : undefined}>
        {invalid ? (
          <>
            <Icon name="circle-alert" size="sm" />
            {value === null && readDecimal(draft) !== null
              ? t("alertSettings.precision")
              : rangeError}
          </>
        ) : (
          t(unit === "mm" ? "properties.bounds" : "alertSettings.hintPercent", {
            min,
            max,
            unit: symbol,
          })
        )}
      </small>
    </div>
  );
}

function AppliedNumber(props: DeskField | PropertyField) {
  const { label, min, max, step } = props;
  const { t, i18n } = useTranslation();
  const desk = "valueMm" in props;
  const value = desk ? props.valueMm : props.value;
  const scale = desk ? 10 : 1;
  const unit = desk ? t("desk.custom.unit") : t(`properties.units.${props.unit}`);
  const field = !desk && props.axis ? label : label.toLocaleLowerCase(i18n.language);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const text = draft ?? (desk ? formatCentimetres(value, i18n.language) : String(value));

  const axis = desk ? undefined : props.axis;
  const moving = desk ? null : props.moving;
  useLayoutEffect(() => {
    const node = input.current;
    if (!node || !moving || !axis) return;
    return moving.subscribe((x, y) => {
      const next = String(axis === "x" ? x : y);
      if (node.value !== next) {
        node.value = next;
        node.setAttribute("aria-valuenow", next);
      }
    });
  }, [moving, axis]);

  function read(raw: string) {
    return desk ? readMm(raw) : readDecimal(raw);
  }
  function inRange(n: number | null): n is number {
    return n !== null && n >= min && n <= max;
  }
  function valid(n: number | null): n is number {
    return inRange(n) && (desk || Number.isInteger((n - min) / step));
  }
  const parsed = read(text);
  const base = valid(parsed) ? parsed : value;
  const hint = desk
    ? parsed !== null && t("desk.custom.mm", { value: formatMillimetres(parsed, i18n.language) })
    : (props.hint ??
      t(props.unit === "deg" ? "properties.degrees" : "properties.bounds", { min, max, unit }));

  function error() {
    if (!text.trim()) return desk ? t("desk.custom.error.empty", { field }) : t("properties.empty");
    if (desk) return props.rangeError;
    if (inRange(parsed)) {
      if (valid(parsed)) return t("move.outside");
      return t(unit ? "properties.step" : "properties.countStep", { step, unit });
    }
    if (props.rotation) return t("properties.rotationError");
    return t(unit ? "properties.range" : "properties.countRange", {
      min,
      max,
      unit,
      field: props.axis ? t("properties.axis", { axis: label }) : field,
    });
  }

  function reveal() {
    const node = container.current;
    if (!node) return;
    if (desk) {
      if (document.activeElement === input.current) node.scrollIntoView?.({ block: "nearest" });
      return;
    }
    revealProperty(node);
  }
  const revealError = useEffectEvent(reveal);
  useLayoutEffect(() => {
    if (invalid) revealError();
  }, [invalid]);

  function reset() {
    setDraft(null);
    setInvalid(false);
  }

  function reject() {
    if (invalid) reveal();
    setInvalid(true);
    if (!desk && document.activeElement !== input.current) {
      queueMicrotask(() => input.current?.focus({ preventScroll: true }));
    }
  }

  function apply(next: number, raw = String(next)) {
    if (!desk && !props.onApply(next)) {
      setDraft(raw);
      props.onPreview(null);
      reject();
      return;
    }
    reset();
    if (desk && next !== value) props.onApply(next);
  }

  function commit() {
    if (draft === null) return;
    if (!valid(parsed)) reject();
    else apply(parsed, draft);
  }

  function change(direction: number, event: Modifiers) {
    if (!desk && draft !== null && !valid(parsed)) return reject();
    const normal = desk ? step : props.unit === "mm" ? Math.max(step, 10) : step;
    const delta = event.ctrlKey ? normal * 10 : event.shiftKey ? (desk ? 1 : step) : normal;
    apply(Math.max(min, Math.min(max, base + direction * delta)));
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "Tab":
        // Avoid briefly focusing (and scrolling to) the next control on the first refusal.
        if (desk || invalid || draft === null || valid(parsed)) return;
        reject();
        break;
      case "Enter":
        commit();
        break;
      case "Escape":
        if (draft === null) return;
        if (!desk) props.onPreview(null);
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
    <div ref={container} className={cx(styles.field, !desk && styles.property)}>
      <div className={cx(styles.heading)}>
        <label id={id + "-label"} htmlFor={id}>
          {label}
        </label>
        <span id={id + "-hint"}>{hint}</span>
      </div>
      <div className={cx(styles.controls)}>
        <NumberBox
          ref={input}
          data-rotation={(!desk && props.rotation) || undefined}
          id={id}
          unit={unit}
          invalid={invalid}
          aria-describedby={id + "-hint" + (invalid ? " " + id + "-error" : "")}
          aria-valuemin={min / scale}
          aria-valuemax={max / scale}
          aria-valuenow={base / scale}
          value={text}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setDraft(next);
            setInvalid(false);
            if (!desk) {
              const n = read(next);
              props.onPreview(valid(n) ? n : null);
            }
          }}
          onKeyDown={handleKey}
          onBlur={() => {
            if (!invalid) commit();
          }}
        />
        <div className={cx(styles.stepper)}>
          {([-1, 1] as const).map((direction) => (
            <button
              type="button"
              key={direction}
              tabIndex={-1}
              aria-label={t(
                `${desk ? "desk.custom" : "properties"}.${direction < 0 ? "decrease" : "increase"}`,
                { field },
              )}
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
          <span>{error()}</span>
        </div>
      )}
    </div>
  );
}

/** Measure the entire field after layout. Never scroll the page or the other pane. */
export function revealProperty(node: HTMLElement) {
  const pane = node.closest("aside");
  if (!pane) return;
  const rect = node.getBoundingClientRect();
  const top = rect.top - pane.getBoundingClientRect().top - pane.clientTop;
  const room = pane.clientHeight - rect.height;
  if (top < 0 || top > room) pane.scrollTop += top - Math.max(0, room / 2);
}
