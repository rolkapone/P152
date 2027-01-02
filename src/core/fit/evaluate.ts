import type { Catalog } from "../catalog/validate";
import { deskSpecOf } from "../commands/desk";
import type { SetupV1 } from "../schema/setupV1";
import { fitScene } from "./scene";
import { overflow } from "./overflow";
import { overlap } from "./overlap";
import { occupancy } from "./occupancy";
import { keyboardClearance } from "./keyboardClearance";
import { deskDepth, viewingDistance } from "./depth";

// Stable sorting preserves rule order within an object's severity group.
const rules = [
  overflow,
  overlap,
  deskDepth,
  keyboardClearance,
  occupancy,
  viewingDistance,
] as const;
const severity = { error: 0, warning: 1, info: 2 };
export type FitAlert = ReturnType<(typeof rules)[number]>[number];
export type { OverflowAlert } from "./overflow";
export type { OverlapAlert } from "./overlap";
export type { OccupancyAlert } from "./occupancy";
export type { KeyboardClearanceAlert } from "./keyboardClearance";
export type { DeskDepthAlert, ViewingDistanceAlert } from "./depth";

export function evaluateFit(setup: SetupV1, catalog: Catalog): FitAlert[] {
  const desk = deskSpecOf(catalog, setup.desk);
  if (!desk) return [];
  const scene = fitScene(setup, catalog);
  const context = { desk, scene, settings: setup.alertSettings };
  const alerts: FitAlert[] = [];
  for (const rule of rules) alerts.push(...rule(context));
  const order = new Map(scene.map(({ id }, i) => [id, i]));
  const position = (alert: FitAlert) =>
    "objectId" in alert ? order.get(alert.objectId)! : scene.length;
  return alerts.sort(
    (a, b) => severity[a.severity] - severity[b.severity] || position(a) - position(b),
  );
}

export interface FitVerdict {
  readonly status: "empty" | "fits" | "doesntFit";
  readonly count: number;
}

export function fitVerdict(
  alerts: readonly { readonly severity: "error" | "warning" | "info" }[],
  objectCount: number,
): FitVerdict {
  if (!objectCount) return { status: "empty", count: 0 };
  const errors = alerts.filter((alert) => alert.severity === "error").length;
  if (errors) return { status: "doesntFit", count: errors };
  return { status: "fits", count: alerts.filter((a) => a.severity === "warning").length };
}
