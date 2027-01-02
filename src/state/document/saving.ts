import { create } from "zustand";
import type { Catalog, SetupRepository, SetupV1 } from "../../core";
import { useSetupDocument } from "./setupDocumentStore";

interface Saving {
  notice: "failed" | "saved" | null;
  status: "pending" | "saved" | "failed";
  blocked: "restore" | "conflict" | null;
  other: SetupV1 | null;
  keep(): void;
}

const initial: Saving = {
  notice: null,
  status: "pending",
  blocked: null,
  other: null,
  keep: () => {},
};
export const useSaving = create<Saving>(() => initial);

export function connectSaving(
  repository: SetupRepository,
  catalog: Catalog,
  fresh: () => SetupV1,
  uuid: () => string,
) {
  const update = useSaving.setState;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let revision = 0;
  let dirty = false;
  function cancel() {
    clearTimeout(timer);
    dirty = false;
    return ++revision;
  }
  async function flush() {
    const { setup } = useSetupDocument.getState();
    if (!dirty || !setup || useSaving.getState().blocked) return;
    const token = cancel();
    const result = await repository.saveCurrent(setup);
    if (token !== revision) return;
    if (!result.ok && result.error.code === "changed") return read(false);
    const { notice } = useSaving.getState();
    update({
      status: result.ok ? "saved" : "failed",
      notice: result.ok ? notice && "saved" : "failed",
    });
  }
  function keep() {
    update({ blocked: null, other: null });
    dirty = true;
    void flush();
  }
  async function read(start: boolean) {
    const token = cancel();
    const result = await repository.loadCurrent();
    if (revision !== token) return;
    const setup = result.ok ? result.value : null;
    const failed = !result.ok && result.error.code === "unavailable";
    if (start) {
      useSetupDocument.getState().open(catalog, setup ?? fresh(), uuid);
      update({
        ...initial,
        keep,
        notice: failed ? "failed" : null,
        blocked: result.ok || failed ? null : "restore",
        status: failed ? "failed" : "pending",
      });
      if (result.ok) keep();
    } else {
      update({ blocked: "conflict", other: setup, status: failed ? "failed" : "pending" });
    }
  }
  function visibility() {
    if (document.visibilityState === "hidden") void flush();
  }
  const unsubscribe = useSetupDocument.subscribe(({ setup, action }, previous) => {
    if (!setup || !previous.setup || setup === previous.setup) return;
    const { blocked, status } = useSaving.getState();
    if (blocked) {
      if (blocked === "restore" && (action?.kind === "new" || action?.kind === "import")) keep();
      return;
    }
    cancel();
    dirty = true;
    if (status !== "failed") update({ status: "pending", notice: null });
    timer = setTimeout(flush, 400);
  });
  const unwatch = repository.watch(() => void read(false));
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", visibility);
  void read(true);
  return () => {
    cancel();
    unsubscribe();
    unwatch();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", visibility);
  };
}
