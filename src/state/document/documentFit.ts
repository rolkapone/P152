import { evaluateFit, fitVerdict, type Catalog, type SetupV1, type FitAlert } from "../../core";
import type { SetupDocumentState } from "./setupDocumentStore";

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
