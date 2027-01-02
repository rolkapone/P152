import {
  evaluateFit,
  fitVerdict,
  type Catalog,
  type SetupV1,
  type FitAlert,
  type OccupancyAlert,
} from "../../core";
import type { SetupDocumentState } from "./setupDocumentStore";

// Scale the decimal representation, avoiding e.g. 0.1006 * 100 = 10.059999999999999.
const formatter = new Intl.NumberFormat("en", { style: "percent", maximumSignificantDigits: 17 });
export const percentText = (fraction: number) => formatter.format(fraction).slice(0, -1);

/** A whole percent when it is clearly above the limit, otherwise as many decimals as needed. */
export function usedPercent({ fraction, limit }: OccupancyAlert) {
  const percent = fraction * 100;
  const threshold = Number(percentText(limit));
  for (let digits = 0; digits < 15; digits++) {
    const rounded = Number(percent.toFixed(digits));
    if (rounded > threshold) return rounded;
  }
  return percent;
}

function report(alerts: FitAlert[], count: number) {
  return { alerts, verdict: fitVerdict(alerts, count) };
}

const empty = report([], 0);
const reports = new WeakMap<SetupV1, ReturnType<typeof report> & { catalog: Catalog }>();

/** One shared result per immutable revision, including the revision restored by Undo. */
export function documentFit({ setup, catalog }: SetupDocumentState) {
  if (!setup || !catalog) return empty;
  let result = reports.get(setup);
  if (result?.catalog !== catalog) {
    result = { ...report(evaluateFit(setup, catalog), setup.objects.length), catalog };
    reports.set(setup, result);
  }
  return result;
}
