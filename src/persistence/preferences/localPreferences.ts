/**
 * `PreferencesRepository` on `localStorage` (ADR-APP-04: the only layer that touches Storage).
 * One key per choice ("1" for flags, "light" or "dark" for theme): nothing is parsed, any other stored value is the
 * default. Every access is guarded: storage disabled (privacy mode, sandboxed iframe →
 * SecurityError), full (QuotaExceededError) or absent never breaks the app.
 */
import type { PreferencesRepository, UiPreferences } from "../../core";

export const PREFERENCE_KEYS = {
  theme: "p152:v1:pref:theme",
  reduceTransparency: "p152:v1:pref:reduceTransparency",
  welcomeSeen: "p152:v1:pref:welcomeSeen",
  sceneTipDismissed: "p152:v1:pref:sceneTipDismissed",
  sidebarCollapsed: "p152:v1:pref:sidebarCollapsed",
  inspectorCollapsed: "p152:v1:pref:inspectorCollapsed",
} as const satisfies Record<keyof UiPreferences, string>;

export const DEFAULT_PREFERENCES: UiPreferences = Object.freeze({
  theme: "system",
  reduceTransparency: false,
  welcomeSeen: false,
  sceneTipDismissed: false,
  sidebarCollapsed: false,
  inspectorCollapsed: false,
});

/** Storage-like subset used here (tests pass an in-memory or failing stub). */
export type PreferenceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): PreferenceStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // throws when storage is blocked (or without a window)
  }
}

export function createLocalPreferences(
  getStorage: () => PreferenceStorage | null = browserStorage,
): PreferencesRepository {
  return {
    load() {
      try {
        const storage = getStorage();
        if (storage === null) return DEFAULT_PREFERENCES;
        const theme = storage.getItem(PREFERENCE_KEYS.theme);
        const flag = (name: Exclude<keyof UiPreferences, "theme">) =>
          storage.getItem(PREFERENCE_KEYS[name]) === "1";
        return {
          theme: theme === "light" || theme === "dark" ? theme : "system",
          reduceTransparency: flag("reduceTransparency"),
          welcomeSeen: flag("welcomeSeen"),
          sceneTipDismissed: flag("sceneTipDismissed"),
          sidebarCollapsed: flag("sidebarCollapsed"),
          inspectorCollapsed: flag("inspectorCollapsed"),
        };
      } catch {
        return DEFAULT_PREFERENCES;
      }
    },
    save(name, value) {
      try {
        const storage = getStorage();
        if (storage === null) return;
        const key = PREFERENCE_KEYS[name];
        if (value === DEFAULT_PREFERENCES[name]) storage.removeItem(key);
        else storage.setItem(key, typeof value === "string" ? value : "1");
      } catch {
        // Not stored: the preference lasts for this session only.
      }
    },
  };
}
