import type { TFunction } from "i18next";
import type { FitVerdict, FixChange, FitAlert } from "../../../core";
import { percentText, usedPercent } from "../../../state";

export function verdictText(t: TFunction, { status, count }: FitVerdict) {
  if (status === "empty") return t("shell.verdict.empty");
  if (!count) return t("alerts.fits");
  return t(status === "doesntFit" ? "alerts.issues" : "alerts.tips", { count });
}

type Names = ReadonlyMap<string, string>;

export function describeAlert(t: TFunction, a: FitAlert, names: Names, many = false) {
  const mm = a.code === "occupancy" ? "" : t("properties.mm", { value: Math.round(a.mm) });
  switch (a.code) {
    case "deskDepth":
      return {
        title: t("alerts.depthTitle"),
        measure: mm,
        text: t("alerts.depthGap", {
          gap: Math.round(a.mm),
          monitor: names.get(a.monitorId),
          keyboard: names.get(a.keyboardId),
          margin: a.marginMm,
        }),
      };
    case "viewingDistance":
      return {
        title: t("alerts.distanceTitle"),
        measure: mm,
        text: t("alerts.distance", {
          name: names.get(a.objectId),
          gap: Math.round(a.mm),
          diagonal: a.diagonalIn,
          target: a.targetMm,
        }),
      };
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
      const measure = t("alerts.used", { used: usedPercent(a) });
      return { measure, text: t("alerts.full", { measure, limit: percentText(a.limit) }) };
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
        confirmation: change.axis === "depth" ? t("alerts.depthDone") : undefined,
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
      const stand = change.param === "standBaseD";
      const values = {
        name: names.get(change.objectId),
        value: change.value,
        field: t(`properties.${change.param}`).toLowerCase(),
        unit: t(change.param === "diagonalIn" ? "properties.units.in" : "properties.units.mm"),
      };
      return {
        title: stand ? t("alerts.setStand", { depth: change.value }) : t("alerts.resize", values),
        historyTitle: stand ? t("alerts.resize", values) : undefined,
        detail: stand ? values.name : undefined,
        confirmation: stand ? t("alerts.standDone") : undefined,
        summary: t("alerts.resized", values),
        icon: stand ? ("monitor" as const) : ("box" as const),
      };
    }
  }
}
