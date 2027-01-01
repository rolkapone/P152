import { objectSpecOf } from "../catalog/object";
import type { Catalog } from "../catalog/validate";
import { planAddition } from "../geometry/placeObject";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import { err, ok, type Result } from "../result";
import { SetupV1Schema, type SetupV1 } from "../schema/setupV1";
import { deskSpecOf } from "./desk";

/** Restore a standing monitor. Its old footprint may now be occupied, including by the arm. */
export function unmountMonitor(
  setup: SetupV1,
  catalog: Catalog,
  monitorId: string,
  now: string,
): Result<SetupV1, "invalid" | "noRoom"> {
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
  const plan = planAddition(desk, spec, scene.toSpliced(index, 1));
  if (!plan) return err("noRoom");
  const objects = [...setup.objects];
  for (const [i, x] of plan.shifts) {
    const target = i < index ? i : i + 1;
    const item = objects[target]!;
    objects[target] = { ...item, transform: { ...item.transform, x } };
  }
  objects[index] = { ...standing, transform: plan.transform };
  return ok({ ...setup, objects, updatedAt: now });
}
