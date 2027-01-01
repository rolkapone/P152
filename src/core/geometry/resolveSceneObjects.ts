import { objectSpecOf } from "../catalog/object";
import type { Catalog } from "../catalog/validate";
import type { SetupObject } from "../schema/setupV1";
import { mountedMonitor } from "./monitorArm";
import type { PlacedObject } from "./objectFootprint";

/** Resolve in document order even when the child precedes its arm. Never follow a chain. */
export function resolveSceneObjects(catalog: Catalog, objects: readonly SetupObject[]) {
  const resolved = objects.map((item) => ({ item, spec: objectSpecOf(catalog, item) }));
  const byId = new Map(resolved.map((entry) => [entry.item.id, entry]));
  const scene: (PlacedObject & { id: string })[] = [];
  const occupied = new Set<string>();
  for (const { item, spec } of resolved) {
    if (!spec) continue;
    const { id, transform, mount } = item;
    if (spec.type === "monitor" && mount) {
      const arm = byId.get(mount.parentId);
      if (
        mount.socket !== "vesa" ||
        arm?.spec?.type !== "monitor-arm" ||
        arm.item.mount ||
        occupied.has(mount.parentId)
      )
        continue;
      occupied.add(mount.parentId);
      scene.push({ id, ...mountedMonitor(arm.spec, arm.item.transform, spec) });
    } else if (spec.type !== "monitor-arm" || !mount) {
      scene.push({ id, spec, transform });
    }
  }
  return scene;
}
