import {
  err,
  ok,
  parseSetup,
  serializeSetup,
  MAX_SETUP_BYTES,
  utf8ByteLength,
  type Catalog,
  type SetupRepository,
} from "../core";

export const CURRENT = "p152:v1:setup:current";
export const RECOVERED = "p152:v1:setup:recovered";

export function createLocalSetup(
  catalog: Catalog,
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> = () => window.localStorage,
): SetupRepository {
  let expected: string | null = null;
  let unreadable = false;
  function isCurrent() {
    try {
      return storage().getItem(CURRENT) === expected;
    } catch {
      return false;
    }
  }
  return {
    isCurrent,
    async loadCurrent() {
      try {
        expected = storage().getItem(CURRENT);
        const result = expected === null ? ok(null) : parseSetup(expected, catalog);
        unreadable = !result.ok;
        return result;
      } catch {
        return err({ code: "unavailable" as const });
      }
    },
    async saveCurrent(setup) {
      // Synchronous through setItem, even when called from pagehide.
      try {
        const store = storage();
        const text = serializeSetup(setup);
        if (utf8ByteLength(text, MAX_SETUP_BYTES) > MAX_SETUP_BYTES)
          return err({ code: "quotaExceeded" as const });
        if (store.getItem(CURRENT) !== expected) return err({ code: "changed" as const });
        if (unreadable && expected !== null) store.setItem(RECOVERED, expected);
        store.setItem(CURRENT, text);
        expected = text;
        unreadable = false;
        return ok(undefined);
      } catch (error) {
        return err({
          code:
            error instanceof DOMException && error.name === "QuotaExceededError"
              ? ("quotaExceeded" as const)
              : ("unavailable" as const),
        });
      }
    },
    async clear() {
      storage().removeItem(CURRENT);
      expected = null;
      unreadable = false;
    },
    watch(onChange) {
      function changed(event: StorageEvent) {
        if (event.key !== CURRENT && event.key !== null) return;
        if (!isCurrent()) onChange();
      }
      window.addEventListener("storage", changed);
      return () => window.removeEventListener("storage", changed);
    },
  };
}
