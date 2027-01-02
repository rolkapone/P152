import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLocalPreferences,
  DEFAULT_PREFERENCES,
  PREFERENCE_KEYS,
  type PreferenceStorage,
} from "./localPreferences";

it("accepts only the exact welcome flag and writes it independently", () => {
  const storage = memoryStorage({});
  const repo = createLocalPreferences(() => storage);
  for (const value of ["", "01", "true", "1 ".repeat(10000), '{"__proto__":1}']) {
    storage.data.set(PREFERENCE_KEYS.welcomeSeen, value);
    expect(repo.load().welcomeSeen).toBe(false);
  }
  repo.save("welcomeSeen", true);
  expect(repo.load()).toEqual({ ...DEFAULT_PREFERENCES, welcomeSeen: true });
  expect(storage.data.size).toBe(1);
});

function memoryStorage(initial: Record<string, string> = {}): PreferenceStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const failing: PreferenceStorage = {
  getItem: () => {
    throw new DOMException("blocked", "SecurityError");
  },
  setItem: () => {
    throw new DOMException("full", "QuotaExceededError");
  },
  removeItem: () => {
    throw new DOMException("blocked", "SecurityError");
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("local preferences (PreferencesRepository adapter)", () => {
  it("defaults to a visible tip when nothing is stored", () => {
    expect(createLocalPreferences(() => memoryStorage()).load()).toEqual(DEFAULT_PREFERENCES);
  });

  it("stores the dismissed tip and reads it back", () => {
    const storage = memoryStorage();
    const repository = createLocalPreferences(() => storage);
    repository.save("sceneTipDismissed", true);
    expect(storage.data.get(PREFERENCE_KEYS.sceneTipDismissed)).toBe("1");
    expect(createLocalPreferences(() => storage).load()).toEqual({
      ...DEFAULT_PREFERENCES,
      sceneTipDismissed: true,
    });
    repository.save("sceneTipDismissed", false);
    expect(storage.data.has(PREFERENCE_KEYS.sceneTipDismissed)).toBe(false);
  });

  it.each(["true", "0", "", "1 ", '{"__proto__":1}'])(
    "treats any other stored value (%j) as the default",
    (value) => {
      const storage = memoryStorage({ [PREFERENCE_KEYS.sceneTipDismissed]: value });
      expect(createLocalPreferences(() => storage).load().sceneTipDismissed).toBe(false);
    },
  );

  it("works without storage: blocked, full or absent", () => {
    for (const getStorage of [
      () => failing,
      () => null,
      () => {
        throw new DOMException("blocked", "SecurityError");
      },
    ]) {
      const repository = createLocalPreferences(getStorage);
      expect(repository.load()).toEqual({ ...DEFAULT_PREFERENCES, sceneTipDismissed: false });
      expect(() => repository.save("sceneTipDismissed", true)).not.toThrow();
      expect(() => repository.save("sceneTipDismissed", false)).not.toThrow();
    }
  });

  it("stores each collapsed panel under its own key", () => {
    const storage = memoryStorage();
    const repository = createLocalPreferences(() => storage);
    repository.save("sidebarCollapsed", true);
    repository.save("inspectorCollapsed", true);
    expect(storage.data.get(PREFERENCE_KEYS.sidebarCollapsed)).toBe("1");
    expect(storage.data.get(PREFERENCE_KEYS.inspectorCollapsed)).toBe("1");
    expect(storage.data.has(PREFERENCE_KEYS.sceneTipDismissed)).toBe(false);
    expect(createLocalPreferences(() => storage).load()).toEqual({
      ...DEFAULT_PREFERENCES,
      sidebarCollapsed: true,
      inspectorCollapsed: true,
    });
    repository.save("sidebarCollapsed", false);
    expect(storage.data.get(PREFERENCE_KEYS.inspectorCollapsed)).toBe("1");
    repository.save("inspectorCollapsed", false);
    expect(storage.data.size).toBe(0);
  });

  it.each(["true", "open", "", '{"__proto__":1}'])(
    "treats any other stored value (%j) of a panel as open",
    (value) => {
      const storage = memoryStorage({ [PREFERENCE_KEYS.sidebarCollapsed]: value });
      expect(createLocalPreferences(() => storage).load().sidebarCollapsed).toBe(false);
    },
  );

  it.each(["light", "dark"] as const)(
    "round trips %s and transparency, removes defaults",
    (theme) => {
      const storage = memoryStorage();
      const repo = createLocalPreferences(() => storage);
      const prefs = { ...DEFAULT_PREFERENCES, theme, reduceTransparency: true };
      repo.save("theme", theme);
      repo.save("reduceTransparency", true);
      expect(storage.data.get("p152:v1:pref:theme")).toBe(theme);
      expect(storage.data.get("p152:v1:pref:reduceTransparency")).toBe("1");
      expect(repo.load()).toEqual(prefs);
      repo.save("theme", "system");
      expect(storage.data.get(PREFERENCE_KEYS.reduceTransparency)).toBe("1");
      repo.save("reduceTransparency", false);
      expect(storage.data.size).toBe(0);
    },
  );

  it.each(["", "Dark", "system", "dark ", "true", "__proto__", '"light"', "x".repeat(1024)])(
    "rejects unknown appearance values %#",
    (value) => {
      const storage = memoryStorage({
        [PREFERENCE_KEYS.theme]: value,
        [PREFERENCE_KEYS.reduceTransparency]: value,
      });
      expect(createLocalPreferences(() => storage).load()).toEqual(DEFAULT_PREFERENCES);
    },
  );

  it("uses the browser localStorage by default", () => {
    const repository = createLocalPreferences();
    repository.save("sceneTipDismissed", true);
    expect(localStorage.getItem(PREFERENCE_KEYS.sceneTipDismissed)).toBe("1");
    expect(repository.load()).toEqual({ ...DEFAULT_PREFERENCES, sceneTipDismissed: true });
  });

  it("falls back to the defaults when reading window.localStorage throws", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const repository = createLocalPreferences();
    expect(repository.load()).toEqual({ ...DEFAULT_PREFERENCES, sceneTipDismissed: false });
    expect(() => repository.save("sceneTipDismissed", true)).not.toThrow();
  });
});

it("the external prepaint script uses exactly the two display keys", () => {
  const source = readFileSync("public/appearance.js", "utf8");
  expect(Array.from(source.matchAll(/getItem\("([^"]+)"\)/g), (match) => match[1])).toEqual([
    PREFERENCE_KEYS.theme,
    PREFERENCE_KEYS.reduceTransparency,
  ]);
});

// The script runs before the bundle and cannot import it. Both readers must agree on any content.
it.each([null, "", "light", "dark", "system", "DARK", " dark", "1", "0", "true", "<b>"])(
  "the prepaint script and the application read %j the same way",
  (value) => {
    const root = document.documentElement;
    delete root.dataset["theme"];
    root.classList.remove("no-glass");
    window.localStorage.clear();
    if (value !== null)
      for (const key of [PREFERENCE_KEYS.theme, PREFERENCE_KEYS.reduceTransparency])
        window.localStorage.setItem(key, value);
    runInNewContext(readFileSync("public/appearance.js", "utf8"), {
      document,
      localStorage: window.localStorage,
    });
    const { theme, reduceTransparency } = createLocalPreferences().load();
    expect(root.dataset["theme"] ?? "system").toBe(theme);
    expect(root.classList.contains("no-glass")).toBe(reduceTransparency);
    delete root.dataset["theme"];
    root.classList.remove("no-glass");
    window.localStorage.clear();
  },
);
