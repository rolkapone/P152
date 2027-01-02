import type { AlertSettings } from "../../../core";
import { percentText } from "../../../state";

// Keep even very small imported values in decimal notation.
const decimal = new Intl.NumberFormat("en", { maximumSignificantDigits: 17 });

export function draftOf(settings: AlertSettings) {
  return {
    occupancyMax: percentText(settings.occupancyMax),
    depthMarginMm: decimal.format(settings.depthMarginMm),
    keyboardClearanceMm: decimal.format(settings.keyboardClearanceMm),
  };
}

type Draft = ReturnType<typeof draftOf>;

export function readDraft(draft: Draft, original: AlertSettings) {
  const initial = draftOf(original);
  function read(key: keyof Draft) {
    const text = draft[key].trim().replace(",", ".");
    // Only the original value can exceed the precision allowed for new edits.
    if (text !== initial[key] && !/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
    return Number(text);
  }
  return {
    occupancyMax: read("occupancyMax"),
    depthMarginMm: read("depthMarginMm"),
    keyboardClearanceMm: read("keyboardClearanceMm"),
  };
}

export function settingsOf(values: ReturnType<typeof readDraft>, original: AlertSettings) {
  const { occupancyMax, depthMarginMm, keyboardClearanceMm } = values;
  if (occupancyMax === null || depthMarginMm === null || keyboardClearanceMm === null) return null;
  return {
    occupancyMax:
      occupancyMax === Number(percentText(original.occupancyMax))
        ? original.occupancyMax
        : Math.round(occupancyMax * 100) / 10_000,
    depthMarginMm,
    keyboardClearanceMm,
  };
}
