import fc from "fast-check";
import { expect, it } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { createSetup, parseSetup, serializeSetup, setAlertSettings } from "../../../core";
import { usedPercent, percentText } from "../../../state";
import { draftOf, readDraft, settingsOf } from "./alertDraft";

const catalog = bundledCatalog();
const now = "2027-01-02T10:00:00.000Z";
const setup = createSetup(catalog, {
  name: "Test",
  id: "00000000-0000-4000-8000-000000000001",
  now,
})!;

it("saves entered hundredths exactly and reopening then saving is a no-op", () => {
  const mm = fc.integer({ min: 0, max: 50000 });
  fc.assert(
    fc.property(fc.integer({ min: 1000, max: 10000 }), mm, mm, (percent, margin, clearance) => {
      const draft = {
        occupancyMax: String(percent / 100).replace(".", ","),
        depthMarginMm: String(margin / 100),
        keyboardClearanceMm: String(clearance / 100),
      };
      const original = setup.alertSettings;
      const first = setAlertSettings(setup, settingsOf(readDraft(draft, original), original)!, now);
      if (!first.ok) throw new Error(first.error);
      const loaded = parseSetup(serializeSetup(first.value), catalog);
      if (!loaded.ok) throw new Error(loaded.error.code);
      const saved = loaded.value.alertSettings;
      expect(saved).toEqual({
        occupancyMax: percent / 10000,
        depthMarginMm: margin / 100,
        keyboardClearanceMm: clearance / 100,
      });
      const reopened = draftOf(saved);
      expect(reopened).toEqual({ ...draft, occupancyMax: String(percent / 100) });
      const second = setAlertSettings(
        loaded.value,
        settingsOf(readDraft(reopened, saved), saved)!,
        "2027-01-02T11:00:00.000Z",
      );
      expect(second.ok && second.value).toBe(loaded.value);
    }),
  );
});

it("leaves every valid imported threshold intact until edited", () => {
  const mm = fc.double({ min: 0, max: 500, noNaN: true });
  fc.assert(
    fc.property(
      fc.record({
        occupancyMax: fc.double({ min: 0.1, max: 1, noNaN: true }),
        depthMarginMm: mm,
        keyboardClearanceMm: mm,
      }),
      (original) => {
        expect(settingsOf(readDraft(draftOf(original), original), original)).toEqual(original);
      },
    ),
  );
});

it("keeps a visible difference even when the measured percent rounds down to the limit", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1000, max: 9999 }), (n) => {
      const limit = n / 10000;
      const fraction = limit + 0.00001;
      const used = usedPercent({ code: "occupancy", severity: "warning", limit, fraction });
      expect(used).toBeGreaterThan(Number(percentText(limit)));
      expect(Math.abs(used - (n * 10 + 1) / 1000)).toBeLessThanOrEqual(0.5);
    }),
    { examples: [[1006]] },
  );
});

it.each([
  [0.7543, 0.7, 75],
  [0.7004, 0.7, 70.04],
  [0.7543, 0.754, 75.43],
])("shows %d above %d as %d%", (fraction, limit, expected) => {
  expect(usedPercent({ code: "occupancy", severity: "warning", limit, fraction })).toBe(expected);
});
