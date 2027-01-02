/** Session-only render settings. Never part of the setup or its history. */
export type Quality = "full" | "reduced" | "low";
export interface QualityWindow {
  readonly quality: Quality;
  readonly start: number | null;
  readonly slowMs: number;
}

export function idleQuality(quality: Quality): QualityWindow {
  return { quality, start: null, slowMs: 0 };
}

/**
 * Caller supplies monotonic timestamps and the number of frame intervals since
 * start. The caller detects idle refreshes independently of frame duration.
 * Keep 500 ms intervals (continuous 2 FPS), but discard a stalled clock.
 */
export function sampleQuality(
  state: QualityWindow,
  previous: number,
  now: number,
  intervals: number,
  moving: boolean,
): QualityWindow {
  if (state.quality === "low") return state;
  if (!moving) return state.start === null ? state : idleQuality(state.quality);
  if (state.start === null || now <= previous || now - previous >= 1000)
    return { quality: state.quality, start: now, slowMs: 0 };

  const elapsed = now - state.start;
  if (elapsed < 500) return state;
  const slowMs = intervals * 1000 < 45 * elapsed ? state.slowMs + elapsed : 0;
  if (slowMs >= 2000) return idleQuality(state.quality === "full" ? "reduced" : "low");
  return { quality: state.quality, start: now, slowMs };
}
