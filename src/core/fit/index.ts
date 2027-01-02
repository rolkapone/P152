import type { Catalog } from "../catalog/validate";
import { deskSpecOf } from "../commands/desk";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import type { SetupV1 } from "../schema/setupV1";
import { overflow } from "./overflow";

const rules = [overflow] as const;
export type FitAlert = ReturnType<(typeof rules)[number]>[number];
export type { OverflowAlert } from "./overflow";

export function evaluateFit(setup: SetupV1, catalog: Catalog): FitAlert[] {
  const desk = deskSpecOf(catalog, setup.desk);
  if (!desk) return [];
  const scene = resolveSceneObjects(catalog, setup.objects);
  const alerts: FitAlert[] = [];
  for (const rule of rules) alerts.push(...rule(desk, scene, catalog));
  return alerts;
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
  return errors ? { status: "doesntFit", count: errors } : { status: "fits", count: alerts.length };
}
