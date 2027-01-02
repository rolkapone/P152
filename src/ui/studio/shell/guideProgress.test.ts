import { expect, it } from "vitest";
import { afterChange } from "./guideProgress";

it("advances on real additions, including redo, but never on refusal or replay alone", () => {
  expect(afterChange(2, 2, 3, false)).toBe(3);
  expect(afterChange(2, 10, 10, false)).toBe(2);
  expect(afterChange(1, 2, 3, false)).toBe(1);
  expect(afterChange(null, 2, 3, false)).toBeNull();
});
it("invalidates a consultation on replacement or empty desk, keeps it through a fix", () => {
  expect(afterChange("done", 3, 3, false)).toBe("done");
  expect(afterChange("done", 3, 3, true)).toBe(3);
  expect(afterChange("done", 3, 1, true)).toBe(2);
  expect(afterChange(3, 1, 0, false)).toBe(2);
  expect(afterChange("done", 1, 0, true)).toBe(2);
});
