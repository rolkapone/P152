import type { TFunction } from "i18next";
import type { FitVerdict, FixChange, FitAlert } from "../../../core";

export function verdictText(t: TFunction, { status, count }: FitVerdict) {
  if (status === "empty") return t("shell.verdict.empty");
  if (!count) return t("alerts.fits");
  return t(status === "doesntFit" ? "alerts.issues" : "alerts.tips", { count });
}

type Names = ReadonlyMap<string, string>;

export function describeAlert(t: TFunction, a: FitAlert, names: Names, many = false) {
  const mm = a.code === "occupancy" ? "" : t("properties.mm", { value: Math.round(a.mm) });
  switch (a.code) {
    case "overflow":
      return {
        measure: mm,
        text: t(`alerts.${a.inner ? "inner" : "overflow"}${many ? "Many" : ""}`, {
          name: names.get(a.objectId),
          edge: t(`alerts.edges.${a.side}`),
          measure: mm,
        }),
      };
    case "overlap":
      return {
        measure: mm,
        text: t("alerts.overlap", {
          first: names.get(a.objectId),
          second: names.get(a.otherId),
          measure: mm,
        }),
      };
    case "keyboardClearance":
      return {
        measure: mm,
        text:
          t("alerts.space", { name: names.get(a.objectId), target: a.targetMm, measure: mm }) +
          (a.otherId ? " " + t("alerts.blocked", { name: names.get(a.otherId) }) : ""),
      };
    case "occupancy": {
      const measure = t("alerts.used", { used: Math.round(a.fraction * 100) });
      return { measure, text: t("alerts.full", { measure, limit: Math.round(a.limit * 100) }) };
    }
  }
}

export function changeText(t: TFunction, change: FixChange, names: Names) {
  switch (change.kind) {
    case "move": {
      const { dxMm: dx, dzMm: dz } = change;
      const x = t("alerts.step", {
        direction: t(dx < 0 ? "alerts.directions.left" : "alerts.directions.right"),
        mm: Math.abs(dx),
      });
      const z = t("alerts.step", {
        direction: t(dz < 0 ? "alerts.directions.back" : "alerts.directions.front"),
        mm: Math.abs(dz),
      });
      const values = {
        name: names.get(change.objectId),
        distance: dx && dz ? t("alerts.both", { x, z }) : dx ? x : z,
      };
      return {
        title: t("alerts.move", values),
        summary: t("alerts.moved", values),
        icon: "mouse-pointer" as const,
      };
    }
    case "resizeDesk": {
      const values = { mm: change.mm };
      return {
        title: t(`alerts.${change.axis}`, values),
        detail: t("alerts.keep"),
        summary: t(`alerts.${change.axis}Set`, values),
        icon: "view-top" as const,
      };
    }
    case "centerMonitors": {
      const values = { size: change.diagonalIn };
      return {
        title: t("alerts.pair", values),
        detail: t("alerts.span", {
          width: Math.round(change.widthMm),
          gap: Math.round(change.gapMm),
        }),
        summary: t("alerts.pairSet", values),
        icon: "monitor" as const,
      };
    }
    case "resizeObject": {
      const values = {
        name: names.get(change.objectId),
        value: change.value,
        field: t(`properties.${change.param}`).toLowerCase(),
        unit: t(change.param === "diagonalIn" ? "properties.units.in" : "properties.units.mm"),
      };
      return {
        title: t("alerts.resize", values),
        summary: t("alerts.resized", values),
        icon: "box" as const,
      };
    }
  }
}
