import { objectSpec, type ObjectSpec } from "../catalog/object";
import { defaultParams } from "../catalog/params";
import type { Catalog } from "../catalog/validate";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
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
  selectedId: string | null = null,
  automaticIds?: ReadonlySet<string>,
  options: { readonly allowOverflow?: boolean } = {},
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
  const params = defaultParams(entry.params);
  if (type === "monitor-arm") params["clampDeskThickness"] = desk.thicknessMm;
  const spec = objectSpec(catalog, entry.id, params);
  if (
    !spec ||
    spec.type !== type ||
    !spec.restsOn.includes(type === "monitor-arm" ? "desk-edge" : "desk")
  )
    return err("invalid");
  const scene = resolveSceneObjects(catalog, setup.objects);
  if (scene.length !== setup.objects.length) return err("invalid");
  // Direct callers without a session retain the original all-automatic layout.
  const canMove = (index: number) => automaticIds?.has(scene[index]!.id) ?? true;
  let mountIndex: number | undefined;
  if (spec.type === "monitor-arm" && selectedId && spec.canSupport.includes("monitor.vesa")) {
    const index = scene.findIndex((item) => item.id === selectedId);
    const screen = scene[index]?.spec;
    if (
      screen?.type === "monitor" &&
      canMove(index) &&
      screen.stand === "stand" &&
      !setup.objects[index]!.mount &&
      screen.vesaMm.includes(spec.vesaMm)
    )
      mountIndex = index;
  }
  const plan = planAddition(desk, spec, scene, mountIndex, canMove, options.allowOverflow);
  if (!plan) return err("noRoom");
  if (plan.spacingMm !== undefined) params["spacing"] = plan.spacingMm;
  if (plan.reachMm !== undefined) params["reach"] = plan.reachMm;
  const objects = [...setup.objects];
  if (mountIndex !== undefined) {
    const screen = objects[mountIndex]!;
    objects[mountIndex] = {
      ...screen,
      params: { ...screen.params, stand: "vesa" },
      mount: { parentId: id, socket: "vesa" },
    };
  }
  for (const [index, x] of plan.shifts) {
    const item = objects[index]!;
    if (item.transform.x !== x) objects[index] = { ...item, transform: { ...item.transform, x } };
  }
  const object: SetupObject = {
    id,
    type,
    catalogId: entry.id,
    catalogVersion: entry.version,
    params,
    transform: plan.transform,
    mount: null,
    materials: {},
    product: null,
    label: null,
  };
  objects.push(object);
  return ok({ ...setup, updatedAt: now, objects });
}
