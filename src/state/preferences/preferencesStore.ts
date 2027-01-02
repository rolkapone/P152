/**
 * Display preferences of this browser (ADR-APP-02 session family): loaded once from the
 * `PreferencesRepository` chosen by app/, saved on change. Without a repository (tests,
 * storage-less contexts) the values live for the session only.
 */
import { create } from "zustand";
import type { PreferencesRepository, UiPreferences } from "../../core";

export interface PreferencesState extends UiPreferences {
  setTheme(theme: UiPreferences["theme"]): void;
  setReduceTransparency(reduceTransparency: boolean): void;
  /** app/ only: loads the stored values and saves the next changes there. */
  connect(repository: PreferencesRepository): void;
  /** "Got it" / "Hide tip" of the 3D view tip: hidden for good (PO decision 2026-10-19). */
  dismissSceneTip(): void;
  seeWelcome(): void;
  /** Collapse state of a side panel on a wide screen (the shell layout calls it, UX-6). */
  setPanelCollapsed(panel: "sidebarCollapsed" | "inspectorCollapsed", collapsed: boolean): void;
}

export function createPreferencesStore() {
  let repository: PreferencesRepository | null = null;
  return create<PreferencesState>()((set, get) => {
    function update<K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) {
      if (get()[key] === value) return;
      set({ [key]: value });
      repository?.save(key, value);
    }
    return {
      theme: "system",
      reduceTransparency: false,
      welcomeSeen: false,
      sceneTipDismissed: false,
      sidebarCollapsed: false,
      inspectorCollapsed: false,

      connect(next) {
        repository = next;
        const loaded = next.load();
        set({
          theme: loaded.theme ?? "system",
          reduceTransparency: loaded.reduceTransparency === true,
          welcomeSeen: loaded.welcomeSeen === true,
          sceneTipDismissed: loaded.sceneTipDismissed === true,
          sidebarCollapsed: loaded.sidebarCollapsed === true,
          inspectorCollapsed: loaded.inspectorCollapsed === true,
        });
      },
      setTheme(theme) {
        update("theme", theme);
      },
      setReduceTransparency(reduceTransparency) {
        update("reduceTransparency", reduceTransparency);
      },
      seeWelcome() {
        update("welcomeSeen", true);
      },
      dismissSceneTip() {
        update("sceneTipDismissed", true);
      },
      setPanelCollapsed(panel, collapsed) {
        update(panel, collapsed);
      },
    };
  });
}

/** The application instance. */
export const usePreferences = createPreferencesStore();
