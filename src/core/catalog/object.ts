/** Render-independent catalog projections. Distances are millimetres, relative to the support. */
import { deepFreeze } from "../json/freeze";
import type { ParamValue, SetupObject } from "../schema/setupV1";
import { defaultParams, isCaseFanCount, isValidParamValue } from "./params";
import type { Catalog } from "./validate";

interface Dimensions {
  readonly widthMm: number;
  readonly depthMm: number;
  /** Highest point above the support, including the stand of a monitor. */
  readonly heightMm: number;
}

interface ObjectBase extends Dimensions {
  readonly catalogId: string;
  readonly materials: Readonly<Record<string, string>>;
  readonly restsOn: readonly string[];
  readonly canSupport: readonly string[];
}

export interface MonitorSpec extends ObjectBase {
  readonly type: "monitor";
  readonly vesaMm: readonly number[];
  readonly diagonalIn: number;
  readonly diagonalMm: number;
  readonly stand: "stand" | "none" | "vesa";
  readonly base: Dimensions | null;
  readonly panel: {
    readonly visibleArcMm: number;
    readonly visibleHeightMm: number;
    readonly bezelMm: number;
    readonly thicknessMm: number;
    readonly curveRadiusMm: number;
    readonly centerYMm: number;
    readonly heightMm: number;
    readonly minZ: number;
    readonly maxZ: number;
  };
}

export interface MonitorArmSpec extends ObjectBase {
  readonly type: "monitor-arm";
  readonly clampDeskThicknessMm: number;
  readonly vesaMm: number;
  readonly base: Dimensions;
  /** Contact with the centre of the back of the monitor, relative to the clamp. */
  readonly contact: { readonly x: number; readonly y: number; readonly z: number };
}

export interface CaseSpec extends ObjectBase {
  readonly type: "pc-case";
  readonly glassSide: "left" | "right" | "none";
  readonly frontPanel: "mesh" | "solid";
  readonly fans: number;
}

export interface KeyboardSpec extends ObjectBase {
  readonly type: "keyboard";
  readonly format: string;
  readonly keys: number;
  readonly tiltDeg: number;
  readonly caseMarginMm: number;
}

export interface MouseSpec extends ObjectBase {
  readonly type: "mouse";
}

export interface MatSpec extends ObjectBase {
  readonly type: "mousepad";
  readonly cornerMm: number;
}

/** Width and depth describe a single cabinet before toe-in. */
export interface SpeakersSpec extends ObjectBase {
  readonly type: "speakers";
  readonly spacingMm: number;
  readonly spacingRange: { readonly min: number; readonly max: number; readonly step: number };
  readonly toeInDeg: number;
}

/** Width and depth describe the base. */
export interface LampSpec extends ObjectBase {
  readonly type: "lamp";
  readonly headDiameterMm: number;
  readonly reachMm: number;
  readonly reachStepMm: number;
  readonly on: boolean;
  readonly colorTempK: number;
}

export interface ControllerStandSpec extends ObjectBase {
  readonly type: "controller-stand";
  readonly showController: boolean;
}

export type ObjectSpec =
  | MonitorSpec
  | MonitorArmSpec
  | CaseSpec
  | KeyboardSpec
  | MouseSpec
  | MatSpec
  | SpeakersSpec
  | LampSpec
  | ControllerStandSpec;

/** Arc length from the centre of the screen → (x, z) on its centre line. +z faces the user. */
export function monitorArcPoint(offsetMm: number, radiusMm: number): readonly [number, number] {
  if (radiusMm === 0) return [offsetMm, 0];
  const angle = offsetMm / radiusMm;
  return [radiusMm * Math.sin(angle), radiusMm * (1 - Math.cos(angle))];
}

type Common = Omit<ObjectBase, keyof Dimensions>;

function monitorSpec(
  common: Common,
  values: Readonly<Record<string, ParamValue>>,
  vesaMm: readonly number[],
): MonitorSpec | null {
  const { diagonalIn, ratio, curveRadius, stand, bezel, depth, standBaseW, standBaseD } = values;
  if (
    typeof diagonalIn !== "number" ||
    typeof ratio !== "string" ||
    typeof curveRadius !== "number" ||
    typeof bezel !== "number" ||
    typeof depth !== "number" ||
    typeof standBaseW !== "number" ||
    typeof standBaseD !== "number" ||
    (stand !== "stand" && stand !== "vesa" && stand !== "none")
  )
    return null;
  const [a, b] = ratio.split(":").map(Number);
  if (!a || !b || a < 0 || b < 0 || !Number.isFinite(a + b)) return null;
  const diagonalMm = diagonalIn * 25.4;
  const scale = diagonalMm / Math.hypot(a, b);
  const visibleArcMm = a * scale;
  const visibleHeightMm = b * scale;
  const [halfWidth, sag] = monitorArcPoint(visibleArcMm / 2 + bezel, curveRadius);
  const height = visibleHeightMm + 2 * bezel;
  // The standard mount centres the panel at 284 mm. Raise large panels above the base.
  const centerYMm = Math.max(284, height / 2 + 30);
  const base =
    stand === "stand"
      ? { widthMm: standBaseW, depthMm: standBaseD, heightMm: centerYMm + 43 }
      : null;
  const minZ = -depth / 2;
  const maxZ = depth / 2 + sag;
  const halfBase = (base?.depthMm ?? 0) / 2;
  return {
    ...common,
    type: "monitor",
    vesaMm,
    diagonalIn,
    diagonalMm,
    stand,
    base,
    widthMm: 2 * halfWidth,
    heightMm: centerYMm + height / 2,
    depthMm: Math.max(halfBase, maxZ) - Math.min(-halfBase, minZ),
    panel: {
      visibleArcMm,
      visibleHeightMm,
      bezelMm: bezel,
      thicknessMm: depth,
      curveRadiusMm: curveRadius,
      centerYMm,
      heightMm: height,
      minZ,
      maxZ,
    },
  };
}

/** Missing parameters use the catalog defaults. No unknown field reaches a generator. */
export function objectSpec(
  catalog: Catalog,
  catalogId: string,
  params: Readonly<Record<string, ParamValue>> = {},
  materials: Readonly<Record<string, string>> = {},
): ObjectSpec | null {
  const entry = catalog.objectTypes.get(catalogId);
  if (!entry || catalogId !== `${entry.type}.generic`) return null;
  const values = defaultParams(entry.params);
  for (const [key, value] of Object.entries(params)) {
    const def = Object.hasOwn(entry.params, key) ? entry.params[key] : undefined;
    if (!def || !isValidParamValue(def, value)) return null;
    values[key] = value;
  }
  const slots = Object.fromEntries(entry.slots.map((slot) => [slot.id, slot.default]));
  for (const [key, material] of Object.entries(materials)) {
    if (!Object.hasOwn(slots, key) || !catalog.materials.has(material)) return null;
    slots[key] = material;
  }
  const common = {
    catalogId,
    materials: slots,
    restsOn: [...entry.placement.restsOn],
    canSupport: [...(entry.placement.canSupport ?? [])],
  };
  const {
    width,
    depth,
    height,
    length,
    thickness,
    corner,
    format,
    tilt,
    caseMargin,
    fans,
    frontPanel,
    glassSide,
  } = values;
  switch (entry.type) {
    case "speakers":
    case "controller-stand": {
      if (typeof width !== "number" || typeof depth !== "number" || typeof height !== "number")
        return null;
      const size = { widthMm: width, depthMm: depth, heightMm: height };
      const { showController, spacing, toeIn } = values;
      if (entry.type === "controller-stand") {
        if (typeof showController !== "boolean") return null;
        return deepFreeze({ ...common, ...size, type: "controller-stand", showController });
      }
      const pitch = entry.params["spacing"];
      if (typeof spacing !== "number" || typeof toeIn !== "number" || !pitch || !("min" in pitch))
        return null;
      const spacingRange = { min: pitch.min, max: pitch.max, step: pitch.step ?? 10 };
      return deepFreeze({
        ...common,
        ...size,
        type: "speakers",
        spacingMm: spacing,
        spacingRange,
        toeInDeg: toeIn,
      });
    }
    case "lamp": {
      const { baseDiameter, headDiameter, reach, on, colorTempK } = values;
      const reachDef = entry.params["reach"];
      if (
        !reachDef ||
        !("min" in reachDef) ||
        typeof baseDiameter !== "number" ||
        typeof height !== "number" ||
        typeof headDiameter !== "number" ||
        typeof reach !== "number" ||
        typeof on !== "boolean" ||
        typeof colorTempK !== "number"
      )
        return null;
      return deepFreeze({
        ...common,
        type: "lamp",
        widthMm: baseDiameter,
        depthMm: baseDiameter,
        heightMm: height,
        headDiameterMm: headDiameter,
        reachMm: reach,
        reachStepMm: reachDef.step ?? 10,
        on,
        colorTempK,
      });
    }
    case "monitor":
      return deepFreeze(
        monitorSpec(
          common,
          values,
          entry.placement.mountable?.includes("monitor-arm.vesa")
            ? [...(entry.placement.vesaMm ?? [])]
            : [],
        ),
      );
    case "monitor-arm": {
      const { poleHeight, reach, clampDeskThickness, vesa } = values;
      if (
        typeof poleHeight !== "number" ||
        typeof reach !== "number" ||
        typeof clampDeskThickness !== "number" ||
        typeof vesa !== "number"
      )
        return null;
      const contact = { x: Math.sqrt(0.96) * reach, y: poleHeight - 60, z: 0.2 * reach };
      return deepFreeze({
        ...common,
        type: "monitor-arm",
        base: { widthMm: 80, depthMm: 60, heightMm: 10 },
        widthMm: 40 + contact.x + 60,
        depthMm: 40 + contact.z,
        heightMm: poleHeight,
        clampDeskThicknessMm: clampDeskThickness,
        vesaMm: vesa,
        contact,
      });
    }
    case "pc-case":
      if (
        typeof width !== "number" ||
        typeof height !== "number" ||
        typeof depth !== "number" ||
        !isCaseFanCount(fans) ||
        (frontPanel !== "mesh" && frontPanel !== "solid") ||
        (glassSide !== "none" && glassSide !== "left" && glassSide !== "right")
      )
        return null;
      return deepFreeze({
        ...common,
        type: "pc-case",
        widthMm: width,
        depthMm: depth,
        heightMm: height,
        fans,
        glassSide,
        frontPanel,
      });
    case "keyboard": {
      if (
        typeof format !== "string" ||
        typeof tilt !== "number" ||
        typeof height !== "number" ||
        typeof caseMargin !== "number" ||
        !entry.formats ||
        !Object.hasOwn(entry.formats, format)
      )
        return null;
      const { widthMm, depthMm, keys } = entry.formats[format]!;
      return deepFreeze({
        ...common,
        type: "keyboard",
        widthMm,
        depthMm,
        heightMm: height,
        format,
        keys,
        tiltDeg: tilt,
        caseMarginMm: caseMargin,
      });
    }
    case "mouse":
      if (typeof width !== "number" || typeof length !== "number" || typeof height !== "number")
        return null;
      return deepFreeze({
        ...common,
        type: "mouse",
        widthMm: width,
        depthMm: length,
        heightMm: height,
      });
    case "mousepad":
      if (
        typeof width !== "number" ||
        typeof depth !== "number" ||
        typeof thickness !== "number" ||
        typeof corner !== "number"
      )
        return null;
      return deepFreeze({
        ...common,
        type: "mousepad",
        widthMm: width,
        depthMm: depth,
        heightMm: thickness,
        cornerMm: corner,
      });
    default:
      return null;
  }
}

/** Resolve a validated SetupV1 object, keeping placement separate from reusable geometry. */
export function objectSpecOf(catalog: Catalog, object: SetupObject): ObjectSpec | null {
  const entry = catalog.objectTypes.get(object.catalogId);
  if (entry?.version !== object.catalogVersion || entry.type !== object.type) return null;
  return objectSpec(catalog, object.catalogId, object.params, object.materials);
}
