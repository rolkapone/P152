import { create } from "zustand";

// Session only. The guide never creates a command or writes the document.
export type GuidePhase = "welcome" | 1 | 2 | 3 | "done" | null;
interface Guide {
  phase: GuidePhase;
  run: number;
  replay: { origin: Element | null } | "failed" | null;
  focusDesk?: boolean;
  welcomeOpen?: boolean;
  tab: string;
  library: number;
  announce: ((text: string, append: boolean) => void) | null;
}

export const useGuide = create<Guide>(() => ({
  phase: null,
  run: 0,
  replay: null,
  tab: "desk",
  library: 0,
  announce: null,
}));

export function replayGuide() {
  useGuide.setState({ replay: { origin: document.activeElement } });
}
