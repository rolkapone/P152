import { objectSpec, objectSpecOf, type ObjectSpec } from "../catalog/object";
import { defaultParams } from "../catalog/params";
import type { Catalog } from "../catalog/validate";
import type { PlacedObject } from "../geometry/objectFootprint";
import { planAddition } from "../geometry/placeObject";
import { err, ok, type Result } from "../result";
import { MAX_OBJECTS } from "../schema/limits";
import {
  SetupObjectSchema,
  SetupV1Schema,
  type SetupObject,
  type SetupV1,
} from "../schema/setupV1";
import { deskSpecOf } from "./desk";

export type AddObjectError = "limit" | "invalid" | "noRoom";

/** Pure addition. Identity and time are supplied by the session, selection stays outside SetupV1. */
export function addObject(
  setup: SetupV1,
  catalog: Catalog,
  type: ObjectSpec["type"],
  id: string,
  now: string,
): Result<SetupV1, AddObjectError> {
  if (setup.objects.length >= MAX_OBJECTS) return err("limit");
  if (
    !SetupObjectSchema.shape.id.safeParse(id).success ||
    !SetupV1Schema.shape.updatedAt.safeParse(now).success ||
    setup.objects.some((item) => item.id.toLowerCase() === id.toLowerCase())
  )
    return err("invalid");
  const entry = catalog.objectTypes.get(type + ".generic");
  const desk = deskSpecOf(catalog, setup.desk);
  if (!entry || !desk) return err("invalid");
  const spec = objectSpec(catalog, entry.id);
  if (!spec || spec.type !== type || !spec.restsOn.includes("desk")) return err("invalid");
  const scene: PlacedObject[] = [];
  for (const item of setup.objects) {
    const resolved = objectSpecOf(catalog, item);
    if (!resolved) return err("invalid");
    scene.push({ spec: resolved, transform: item.transform });
  }
  const plan = planAddition(desk, spec, scene);
  if (!plan) return err("noRoom");
  const objects = [...setup.objects];
  for (const [index, x] of plan.shifts) {
    const item = objects[index]!;
    if (item.transform.x !== x) objects[index] = { ...item, transform: { ...item.transform, x } };
  }
  const object: SetupObject = {
    id,
    type,
    catalogId: entry.id,
    catalogVersion: entry.version,
    params: defaultParams(entry.params),
    materials: {},
    transform: plan.transform,
    mount: null,
    product: null,
    label: null,
  };
  objects.push(object);
  return ok({ ...setup, updatedAt: now, objects });
}
