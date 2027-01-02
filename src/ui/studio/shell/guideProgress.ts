import type { GuidePhase } from "../../../state";
export function afterChange(
  phase: GuidePhase,
  before: number,
  count: number,
  replaced: boolean,
): GuidePhase {
  if (phase === null || phase === "welcome" || phase === 1) return phase;
  if (!count) return 2;
  if (replaced) return count >= 3 ? 3 : 2;
  return phase === 2 && count >= 3 && count > before ? 3 : phase;
}
