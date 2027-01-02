import { create } from "zustand";
import type { Catalog, SetupRepository, SetupV1 } from "../../core";
import { usePreferences } from "../preferences/preferencesStore";
import { useGuide } from "../shell/guide";
import { useSetupDocument } from "./setupDocumentStore";

interface Saving {
  notice: "failed" | "saved" | null;
  status: "pending" | "saved" | "failed";
  blocked: "restore" | "conflict" | null;
  other: SetupV1 | null;
  keep(): void;
  acceptOther(setup: SetupV1): boolean;
}

const initial: Saving = {
  notice: null,
  status: "pending",
  blocked: null,
  other: null,
  keep: () => {},
  acceptOther: () => false,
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
    if (!result.ok && useGuide.getState().phase === "welcome") useGuide.setState({ phase: null });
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
  function acceptOther(setup: SetupV1) {
    if (setup !== useSaving.getState().other) return false;
    if (!repository.isCurrent()) {
      void read(false);
      return false;
    }
    if (!useSetupDocument.getState().replace("import", setup)) return false;
    keep();
    return true;
  }
  async function read(start: boolean) {
    const token = cancel();
    const result = await repository.loadCurrent();
    if (revision !== token) return;
    const setup = result.ok ? result.value : null;
    const failed = !result.ok && result.error.code === "unavailable";
    if (start) {
      // Snapshot absence before opening the document and persisting the starter desk.
      useGuide.setState({
        phase: result.ok && !setup && !usePreferences.getState().welcomeSeen ? "welcome" : null,
      });
      useSetupDocument.getState().open(catalog, setup ?? fresh(), uuid);
      update({
        ...initial,
        keep,
        acceptOther,
        notice: failed ? "failed" : null,
        blocked: result.ok || failed ? null : "restore",
        status: failed ? "failed" : "pending",
      });
      if (result.ok) keep();
    } else {
      if (useGuide.getState().phase === "welcome") useGuide.setState({ phase: null });
      const error = failed || useSaving.getState().status === "failed";
      update({
        blocked: "conflict",
        other: setup,
        status: error ? "failed" : "pending",
        notice: error ? "failed" : null,
      });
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
