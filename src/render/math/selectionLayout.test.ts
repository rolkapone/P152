import { it, expect } from "vitest";
import { selectionLayout, type Box } from "./selectionLayout";

const separate = (a: Box, b: Box) =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

it.each([1024, 1366, 1920])(
  "keeps actions away from the dock, panels, object, handle and badges at %i",
  (width) => {
    const zone = { x: 256, y: 78, w: width - 576, h: 618 };
    for (const x of [zone.x, zone.x + zone.w / 2 - 80, zone.x + zone.w - 160]) {
      for (const y of [zone.y, 320, zone.y + zone.h - 110]) {
        const item = { x, y, w: 160, h: 110 };
        // Block the centre of both rows with 90 × 30 mm-label badges.
        const badges = [
          { x: x + 35, y: y - 50, w: 90, h: 30 },
          { x: x + 35, y: y + 130, w: 90, h: 30 },
        ];
        const { bar, handle } = selectionLayout(zone, item, 350, 44, badges, true);
        expect(handle).toBeDefined();
        expect(separate(bar, handle!)).toBe(true);
        for (const box of [bar, handle!]) {
          expect(box.x).toBeGreaterThanOrEqual(zone.x);
          expect(box.y).toBeGreaterThanOrEqual(zone.y);
          expect(box.x + box.w).toBeLessThanOrEqual(zone.x + zone.w);
          expect(box.y + box.h).toBeLessThanOrEqual(zone.y + zone.h);
          for (const obstacle of [item, ...badges]) expect(separate(box, obstacle)).toBe(true);
        }
      }
    }
  },
);

it("centres a 44 px bar 14 px above the object, without a handle for a mounted monitor", () => {
  expect(
    selectionLayout(
      { x: 0, y: 0, w: 800, h: 600 },
      { x: 300, y: 200, w: 200, h: 100 },
      350,
      44,
      [],
      false,
    ),
  ).toEqual({ bar: { x: 400 - 175, y: 200 - 14 - 44, w: 350, h: 44 }, handle: undefined });
});

it("leaves a keyboard in front of a monitor visible when a badge occupies the first row", () => {
  const zone = { x: 256, y: 78, w: 448, h: 618 };
  const item = { x: 510, y: 280, w: 170, h: 56 };
  const badge = { x: 610, y: 238, w: 90 };
  const keyboard = { x: 490, y: 390 };
  const { bar } = selectionLayout(zone, item, 350, 44, [badge], true, [keyboard]);
  expect(bar.y + bar.h).toBeLessThan(badge.y);
});
