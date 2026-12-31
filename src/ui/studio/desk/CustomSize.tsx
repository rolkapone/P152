import { useTranslation } from "react-i18next";
import { isEnumParam, type Catalog, type DeskSpec, type NumericParamDef } from "../../../core";
import { NumberField } from "../../components/NumberField";
import { formatCentimetres, formatMillimetres } from "../../i18n/format";

const axes = ["width", "depth", "height"] as const;
type Axis = (typeof axes)[number];
type Bounds = Record<Axis, NumericParamDef>;

export interface CustomSizeOptions {
  readonly bounds: Bounds;
  readonly saved: DeskSpec | null;
  readonly onApply: (axis: Axis, mm: number) => void;
}

export function customBounds(catalog: Catalog): Bounds | null {
  const params = catalog.objectTypes.get("desk.rect")?.params;
  if (!params) return null;
  const { width, depth, height } = params;
  if (
    !width ||
    isEnumParam(width) ||
    !depth ||
    isEnumParam(depth) ||
    !height ||
    isEnumParam(height)
  )
    return null;
  return { width, depth, height };
}

export function CustomSizeFields({ bounds, saved, onApply }: CustomSizeOptions) {
  const { t, i18n } = useTranslation();
  if (!saved) return null;
  const cm = (mm: number) => formatCentimetres(mm, i18n.language);
  const mm = (value: number) => formatMillimetres(value, i18n.language);
  return axes.map((axis) => {
    const { min, max, step } = bounds[axis];
    return (
      <NumberField
        key={axis}
        label={t(`desk.custom.${axis}`)}
        min={min}
        max={max}
        step={step ?? 10}
        valueMm={saved[`${axis}Mm`]}
        rangeError={t(`desk.custom.error.${axis}`, {
          min: cm(min),
          max: cm(max),
          minMm: mm(min),
          maxMm: mm(max),
        })}
        onApply={(value) => onApply(axis, value)}
      />
    );
  });
}

export function CustomSizeRange({ bounds }: { readonly bounds: Bounds }) {
  const { t, i18n } = useTranslation();
  const cm = (mm: number) => formatCentimetres(mm, i18n.language);
  return t("desk.custom.range", {
    widthMin: cm(bounds.width.min),
    widthMax: cm(bounds.width.max),
    depthMin: cm(bounds.depth.min),
    depthMax: cm(bounds.depth.max),
    heightMin: cm(bounds.height.min),
    heightMax: cm(bounds.height.max),
  });
}
