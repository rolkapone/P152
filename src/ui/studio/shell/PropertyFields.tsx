import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  canMount,
  isEnumParam,
  type Catalog,
  type DeskSpec,
  type MonitorSpec,
  type ObjectEdit,
  type ObjectSpec,
  type ParamValue,
  type SetupObject,
  type SetupV1,
} from "../../../core";
import { useSetupDocument } from "../../../state";
import { NumberField } from "../../components/NumberField";
import { cx } from "../../components/cx";
import styles from "./Shell.module.css";

// Ordered catalog keys. Bounds, increments, options and defaults stay in the catalog.
const fields = {
  monitor: ["diagonalIn", "ratio", "curveRadius", "bezel", "depth"],
  keyboard: ["format", "height", "tilt", "caseMargin"],
  "monitor-arm": ["poleHeight", "reach", "clampDeskThickness", "vesa", "maxDiagonalIn"],
  mouse: ["length", "width", "height"],
  mousepad: ["width", "depth", "thickness", "corner"],
  "pc-case": ["width", "height", "depth", "glassSide", "frontPanel", "fans"],
  speakers: ["spacing", "toeIn", "width", "height", "depth"],
  lamp: ["height", "reach", "baseDiameter", "headDiameter", "on"],
  "controller-stand": ["width", "height", "depth", "showController"],
} as const satisfies Record<ObjectSpec["type"], readonly string[]>;
const baseFields = ["standBaseW", "standBaseD"] as const;
type Key = (typeof fields)[keyof typeof fields][number] | (typeof baseFields)[number];

export function hasFields(type: string): type is keyof typeof fields {
  return Object.hasOwn(fields, type);
}

interface Props {
  item: SetupObject;
  spec: ObjectSpec;
  desk: DeskSpec;
  catalog: Catalog;
  setup: SetupV1;
  names: Map<string, string>;
  selectArm: (id: string) => void;
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <>
      {title && <h3 className={cx(styles.groupTitle)}>{title}</h3>}
      <div className={cx(styles.propertyGroup)}>{children}</div>
    </>
  );
}

function Choice({
  label,
  value,
  onChange,
  children,
  help,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  help?: string | undefined;
}) {
  const id = useId();
  const select = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    // Mount can remove the entire position group above the focused select.
    if (document.activeElement === select.current)
      select.current?.scrollIntoView?.({ block: "nearest" });
  }, [value]);
  return (
    <div className={cx(styles.choice)}>
      <label htmlFor={id}>{label}</label>
      <select
        ref={select}
        id={id}
        value={value}
        aria-describedby={help}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        {children}
      </select>
    </div>
  );
}

function Mount({ item, spec, setup, catalog, names, selectArm }: Props & { spec: MonitorSpec }) {
  const { t } = useTranslation();
  const help = useId();
  const [message, setMessage] = useState("");
  const current = item.mount?.parentId;
  const follows = (id: string) => t("properties.follows", { name: names.get(id) });
  function change(value: string) {
    if (useSetupDocument.getState().edit({ kind: "mount", value: value || null }))
      setMessage(value ? follows(value) : t("properties.stand"));
  }
  return (
    <Group>
      <Choice
        label={t("properties.mount")}
        value={current ?? ""}
        onChange={change}
        help={current ? help : undefined}
      >
        <option value="">{t("properties.stand")}</option>
        {setup.objects
          .filter((arm) => canMount(setup, catalog, item.id, spec, arm))
          .map((arm) => (
            <option key={arm.id} value={arm.id}>
              {names.get(arm.id)}
            </option>
          ))}
      </Choice>
      {current && (
        <div className={cx(styles.following)}>
          <span id={help}>{follows(current)}</span>
          <button type="button" onClick={() => selectArm(current)}>
            {t("properties.selectArm")}
          </button>
        </div>
      )}
      <span role="status" aria-live="polite" className={cx(styles.silent)}>
        {message}
      </span>
    </Group>
  );
}

export function PropertyFields(props: Props) {
  const { item, spec, desk, catalog } = props;
  const { t } = useTranslation();
  const edit = useSetupDocument((state) => state.edit);
  const previewEdit = useSetupDocument((state) => state.previewEdit);
  const params = catalog.objectTypes.get(item.catalogId)!.params;
  const mm = (value: number) => t("properties.mm", { value });
  function handlers(change: (value: number) => ObjectEdit) {
    return {
      onPreview: (n: number | null) => previewEdit(n === null ? null : change(n)),
      onApply: (n: number) => edit(change(n)),
    };
  }
  function option(key: Key, value: ParamValue) {
    if (typeof value === "boolean") {
      if (key === "on") return t(value ? "properties.options.on" : "properties.options.off");
      return t(value ? "properties.options.yes" : "properties.options.no");
    }
    if (typeof value === "number") return value === 0 ? t("properties.flat") : mm(value);
    if (key === "format") {
      if (value === "full" || value === "tkl") return t(`properties.${value}`);
      return t("properties.percent", { value });
    }
    if (
      value === "left" ||
      value === "right" ||
      value === "none" ||
      value === "mesh" ||
      value === "solid"
    )
      return t(`properties.options.${value}`);
    return value;
  }
  function parameter(key: Key) {
    const def = params[key]!;
    const label =
      key === "depth" && spec.type === "monitor"
        ? t("properties.panelDepth")
        : t(`properties.${key}`);
    const value = item.params[key] ?? def.default;
    if (isEnumParam(def)) {
      return (
        <Choice
          key={key}
          label={label}
          value={String(value)}
          onChange={(text) => {
            const choice = def.enum.find((entry) => String(entry) === text);
            if (choice !== undefined) edit({ kind: "param", key, value: choice });
          }}
        >
          {def.enum.map((entry) => (
            <option key={String(entry)} value={String(entry)}>
              {option(key, entry)}
            </option>
          ))}
        </Choice>
      );
    }
    const unit = key === "maxDiagonalIn" ? "in" : (def.unit ?? "count");
    return (
      <NumberField
        key={key}
        label={label}
        unit={unit}
        min={def.min}
        max={def.max}
        step={def.step ?? 1}
        value={Number(value)}
        hint={
          key === "diagonalIn" && spec.type === "monitor"
            ? mm(Math.round(spec.diagonalMm))
            : undefined
        }
        {...handlers((value) => ({ kind: "param", key, value }))}
      />
    );
  }

  const { x, z, rotationY } = item.transform;
  function axis(kind: "x" | "y", value: number, max: number) {
    return (
      <NumberField
        label={t(`properties.${kind}`)}
        axis
        hint={t(kind === "x" ? "properties.left" : "properties.front")}
        unit="mm"
        step={1}
        min={0}
        max={max}
        value={Math.round(value)}
        {...handlers((value) => ({ kind, value }))}
      />
    );
  }
  return (
    <>
      {!item.mount && (
        <Group title={t("properties.position")}>
          {axis("x", x + desk.widthMm / 2, desk.widthMm)}
          {spec.type === "monitor-arm" ? (
            <div className={cx(styles.following)}>
              <div className={cx(styles.fixed)}>
                <span>{t("properties.fixedY")}</span>
                <strong>{mm(desk.depthMm)}</strong>
              </div>
              {t("properties.rear")}
            </div>
          ) : (
            <>
              {axis("y", desk.depthMm / 2 - z, desk.depthMm)}
              <NumberField
                label={t("properties.rotation")}
                rotation
                unit="deg"
                step={1}
                min={0}
                max={359}
                value={((Math.round(rotationY) % 360) + 360) % 360}
                {...handlers((value) => ({ kind: "rotation", value }))}
              />
            </>
          )}
        </Group>
      )}
      {spec.type === "monitor" && <Mount {...props} spec={spec} />}
      <Group title={spec.type === "monitor" ? t("properties.display") : t(`objects.${spec.type}`)}>
        {fields[spec.type].map(parameter)}
      </Group>
      {spec.type === "monitor" && !item.mount && (
        <Group title={t("properties.stand")}>{baseFields.map(parameter)}</Group>
      )}
    </>
  );
}
