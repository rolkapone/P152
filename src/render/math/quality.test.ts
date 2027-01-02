import { expect, test } from "vitest";
import { idleQuality, sampleQuality } from "./quality";

function motion() {
  let state = idleQuality("full");
  let previous = 0;
  let intervals = 0;
  return (now: number, active = true) => {
    const next = sampleQuality(state, previous, now, ++intervals, active);
    if (next !== state) intervals = 0;
    previous = now;
    state = next;
    return state.quality;
  };
}

test("two full seconds per step, then no upgrade even on fast frames", () => {
  const frame = motion();
  for (let t = 0; t < 2000; t += 50) expect(frame(t)).toBe("full");
  expect(frame(2000)).toBe("reduced");
  for (let t = 2050; t < 4050; t += 50) expect(frame(t)).toBe("reduced");
  expect(frame(4050)).toBe("low");
  for (let t = 4060; t <= 8000; t += 10) expect(frame(t)).toBe("low");
});

test.each([2, 5, 7, 30, 44])("continuous %i FPS reaches both lower levels", (fps) => {
  const frame = motion();
  for (let i = 0; i < fps * 2; i++) expect(frame((i * 1000) / fps)).toBe("full");
  for (let i = fps * 2; i < fps * 3; i++) frame((i * 1000) / fps);
  expect(frame(3000)).toBe("reduced");
  for (let i = fps * 3 + 1; i < fps * 6; i++) frame((i * 1000) / fps);
  expect(frame(6000)).toBe("low");
});

test("46 FPS stays full even with a single long frame", () => {
  for (const gap of [0, 900, 1000, 45000]) {
    const frame = motion();
    for (let i = 0; i <= 460; i++)
      expect(frame((i * 1000) / 46 + (i >= 230 ? gap : 0))).toBe("full");
  }
});

test("inactivity, hidden/loading, a debugger gap or a clock reset breaks the streak", () => {
  for (const [time, active] of [
    [2000, false],
    [2950, true],
    [45000, true],
    [0, true],
    [1950, true],
  ] as const) {
    const frame = motion();
    for (let t = 0; t < 2000; t += 50) frame(t);
    expect(frame(time, active)).toBe("full");
    for (let t = 50; t < 2000; t += 50) expect(frame(time + t)).toBe("full");
  }
  expect(sampleQuality(idleQuality("full"), 0, 5000, 1, false).start).toBeNull();
});

test("a window at the threshold clears prior slow samples, jitter is averaged", () => {
  const state = { quality: "full", start: 1500, slowMs: 1500 } as const;
  expect(sampleQuality(state, 2080, 2100, 27, true).slowMs).toBe(0);
  expect(sampleQuality(state, 2080, 2100, 26, true).quality).toBe("reduced");
  const frame = motion();
  for (let t = 0; t < 5000; t += 40) {
    expect(frame(t)).toBe("full");
    expect(frame(t + 30)).toBe("full");
  }
});
