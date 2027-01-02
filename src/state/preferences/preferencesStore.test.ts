import { describe, expect, it, vi } from "vitest";
import type { PreferencesRepository, UiPreferences } from "../../core";
import { createPreferencesStore } from "./preferencesStore";

function repository(sceneTipDismissed: boolean): PreferencesRepository {
  return {
    load: vi.fn(() => ({
      sceneTipDismissed,
      welcomeSeen: false,
      sidebarCollapsed: false,
      theme: "system" as const,
      reduceTransparency: false,
      inspectorCollapsed: false,
    })),
    save: vi.fn(),
  };
}

describe("preferences store", () => {
  it("shows the tip by default and keeps a dismissal for the session without a repository", () => {
    const store = createPreferencesStore();
    expect(store.getState().sceneTipDismissed).toBe(false);
    store.getState().dismissSceneTip();
    expect(store.getState().sceneTipDismissed).toBe(true);
  });

  it("keeps personal appearance separate from panel changes and only saves real changes", () => {
    const store = createPreferencesStore();
    const repo = repository(false);
    store.getState().connect(repo);
    const { setTheme, setReduceTransparency, setPanelCollapsed } = store.getState();
    setTheme("dark");
    setTheme("dark");
    setReduceTransparency(true);
    setReduceTransparency(true);
    setPanelCollapsed("sidebarCollapsed", true);
    expect(repo.save).toHaveBeenCalledTimes(3);
    expect(repo.save).toHaveBeenNthCalledWith(1, "theme", "dark");
    expect(repo.save).toHaveBeenNthCalledWith(2, "reduceTransparency", true);
    expect(repo.save).toHaveBeenLastCalledWith("sidebarCollapsed", true);
  });

  it("remembers a handled welcome once even without persistent storage", () => {
    const store = createPreferencesStore();
    const repo = repository(false);
    store.getState().connect(repo);
    store.getState().seeWelcome();
    store.getState().seeWelcome();
    expect(store.getState().welcomeSeen).toBe(true);
    expect(repo.save).toHaveBeenCalledExactlyOnceWith("welcomeSeen", true);
  });

  it("loads the stored values when connected", () => {
    const store = createPreferencesStore();
    store.getState().connect(repository(true));
    expect(store.getState().sceneTipDismissed).toBe(true);
  });

  it("saves a dismissal once", () => {
    const store = createPreferencesStore();
    const repo = repository(false);
    store.getState().connect(repo);
    store.getState().dismissSceneTip();
    store.getState().dismissSceneTip();
    expect(store.getState().sceneTipDismissed).toBe(true);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(repo.save).toHaveBeenCalledWith("sceneTipDismissed", true);
  });

  it("remembers the collapsed panels, saving only real changes", () => {
    const store = createPreferencesStore();
    const repo = repository(false);
    store.getState().connect(repo);
    store.getState().setPanelCollapsed("sidebarCollapsed", false);
    expect(repo.save).not.toHaveBeenCalled();
    store.getState().setPanelCollapsed("inspectorCollapsed", true);
    expect(store.getState().inspectorCollapsed).toBe(true);
    expect(repo.save).toHaveBeenLastCalledWith("inspectorCollapsed", true);
  });

  it("loads the collapsed panels, a missing value being open", () => {
    const store = createPreferencesStore();
    store.getState().connect({
      load: () => ({ sidebarCollapsed: true }) as unknown as UiPreferences,
      save: vi.fn(),
    });
    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(store.getState().inspectorCollapsed).toBe(false);
    expect(store.getState().sceneTipDismissed).toBe(false);
  });
});
