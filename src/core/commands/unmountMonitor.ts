import { objectSpecOf } from "../catalog/object";
import type { Catalog } from "../catalog/validate";
import { deskFootprint } from "../geometry/deskFootprint";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import { err, ok, type Result } from "../result";
import { SetupV1Schema, type SetupV1 } from "../schema/setupV1";
import { deskSpecOf } from "./desk";

/** Project the visible centre onto the closest part of the top, ignoring overlaps (UX-6). */
export function unmountMonitor(
  setup: SetupV1,
  catalog: Catalog,
  monitorId: string,
  now: string,
): Result<SetupV1, "invalid"> {
  const desk = deskSpecOf(catalog, setup.desk);
  const index = setup.objects.findIndex((item) => item.id === monitorId);
  const monitor = setup.objects[index];
  if (
    !desk ||
    monitor?.type !== "monitor" ||
    monitor.mount?.socket !== "vesa" ||
    !SetupV1Schema.shape.updatedAt.safeParse(now).success
  )
    return err("invalid");
  const scene = resolveSceneObjects(catalog, setup.objects);
  if (scene.length !== setup.objects.length) return err("invalid");
  const standing = { ...monitor, mount: null, params: { ...monitor.params, stand: "stand" } };
  const spec = objectSpecOf(catalog, standing);
  if (!spec) return err("invalid");
  const centre = scene[index]!.transform;
  const transform = { ...centre };
  let distance = Infinity;
  for (const rect of deskFootprint(desk)) {
    const x = Math.max(rect.minX, Math.min(rect.maxX, centre.x));
    const z = Math.max(rect.minZ, Math.min(rect.maxZ, centre.z));
    const delta = Math.hypot(x - centre.x, z - centre.z);
    if (delta < distance) {
      distance = delta;
      transform.x = x;
      transform.z = z;
    }
  }
  const objects = setup.objects.with(index, { ...standing, transform });
  return ok({ ...setup, objects, updatedAt: now });
}
