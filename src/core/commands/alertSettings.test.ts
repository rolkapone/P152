import { expect, it } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, DEFAULT_ALERT_SETTINGS } from "../schema";
import { setAlertSettings } from "./alertSettings";

const setup = createSetup(bundledCatalog(), {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test",
  now: "2027-01-02T10:00:00.000Z",
})!;
const now = "2027-01-02T11:00:00.000Z";

it.each([
  [0.1, 0, 0],
  [1, 500, 500],
  [0.755, 10.25, 90.5],
] as const)(
  "accepts occupancy %s, depth margin %s and clearance %s together",
  (occupancyMax, depthMarginMm, keyboardClearanceMm) => {
    const settings = { occupancyMax, depthMarginMm, keyboardClearanceMm };
    const result = setAlertSettings(setup, settings, now);
    expect(result).toEqual({
      ok: true,
      value: { ...setup, alertSettings: settings, updatedAt: now },
    });
    if (!result.ok) throw new Error(result.error);
    expect(result.value.alertSettings).not.toBe(settings);
    expect(result.value.objects).toBe(setup.objects);
    expect(setup.alertSettings).toEqual(DEFAULT_ALERT_SETTINGS);
  },
);
it.each([
  { occupancyMax: 0.099 },
  { occupancyMax: 1.01 },
  { occupancyMax: NaN },
  { depthMarginMm: -1 },
  { depthMarginMm: 501 },
  { keyboardClearanceMm: -1 },
  { keyboardClearanceMm: 501 },
  { keyboardClearanceMm: Infinity },
])("rejects the entire change for %o", (invalid) => {
  expect(
    setAlertSettings(setup, { ...DEFAULT_ALERT_SETTINGS, depthMarginMm: 250, ...invalid }, now),
  ).toEqual({ ok: false, error: "invalid" });
});
it("keeps the original revision on Save without a change", () => {
  const result = setAlertSettings(setup, { ...DEFAULT_ALERT_SETTINGS }, now);
  expect(result.ok && result.value).toBe(setup);
});
