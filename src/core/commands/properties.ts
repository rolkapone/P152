import { objectSpecOf, type MonitorSpec } from "../catalog/object";
import { isValidParamValue } from "../catalog/params";
import { isEnumParam } from "../catalog/schema";
import type { Catalog } from "../catalog/validate";
import { isOnDesk } from "../geometry/deskFootprint";
import { err, ok, type Result } from "../result";
import { SetupV1Schema, type SetupObject, type SetupV1, type ParamValue } from "../schema/setupV1";
import { deskSpecOf } from "./desk";
import { unmountMonitor } from "./unmountMonitor";

export type ObjectEdit =
  | { kind: "param"; key: string; value: ParamValue }
  | { kind: "x" | "y" | "rotation"; value: number }
  | { kind: "position"; x: number; y: number }
  | { kind: "translate"; dxMm: number; dzMm: number }
  | { kind: "mount"; value: string | null };

/** Shared by the native list and the command. The diagonal rating is advisory. */
export function canMount(
  setup: SetupV1,
  catalog: Catalog,
  monitorId: string,
  screen: MonitorSpec,
  arm: SetupObject,
) {
  if (arm.type !== "monitor-arm" || arm.mount) return false;
  const spec = objectSpecOf(catalog, arm);
  return (
    spec?.type === "monitor-arm" &&
    spec.canSupport.includes("monitor.vesa") &&
    screen.vesaMm.includes(spec.vesaMm) &&
    !setup.objects.some((item) => item.id !== monitorId && item.mount?.parentId === arm.id)
  );
}

/** One edit of an instance. A null mount is the sole route back to a desk stand. */
export function editObject(
  setup: SetupV1,
  catalog: Catalog,
  id: string,
  change: ObjectEdit,
  now: string,
): Result<SetupV1, "invalid" | "outside"> {
  const index = setup.objects.findIndex((item) => item.id === id);
  const item = setup.objects[index];
  const spec = item && objectSpecOf(catalog, item);
  if (!item || !spec || !SetupV1Schema.shape.updatedAt.safeParse(now).success)
    return err("invalid");
  let next: SetupObject;
  if (change.kind === "mount") {
    if (spec.type !== "monitor") return err("invalid");
    if (change.value === null) return unmountMonitor(setup, catalog, id, now);
    const arm = setup.objects.find((entry) => entry.id === change.value);
    if (!arm || !canMount(setup, catalog, id, spec, arm)) return err("invalid");
    if (item.mount?.parentId === arm.id) return ok(setup);
    next = {
      ...item,
      mount: { parentId: arm.id, socket: "vesa" },
      params: { ...item.params, stand: "vesa" },
    };
  } else if (change.kind === "param") {
    const { key, value } = change;
    const params = catalog.objectTypes.get(item.catalogId)!.params;
    const def = Object.hasOwn(params, key) ? params[key] : undefined;
    if (!def || key === "stand" || !isValidParamValue(def, value)) return err("invalid");
    if (
      !isEnumParam(def) &&
      (typeof value !== "number" || !Number.isInteger((value - def.min) / (def.step ?? 1)))
    )
      return err("invalid");
    if ((item.params[key] ?? def.default) === value) return ok(setup);
    next = { ...item, params: { ...item.params, [key]: value } };
  } else {
    const arm = spec.type === "monitor-arm";
    if (item.mount) return err("invalid");
    const transform = { ...item.transform };
    if (change.kind === "rotation") {
      if (arm || !Number.isInteger(change.value) || change.value < 0 || change.value > 359)
        return err("invalid");
      transform.rotationY = change.value;
    } else {
      const desk = deskSpecOf(catalog, setup.desk);
      if (!desk) return err("invalid");
      if (change.kind === "translate") {
        // Automatic placement can start between millimetres. Keep its fractional origin.
        const { dxMm, dzMm } = change;
        if (!Number.isSafeInteger(dxMm) || !Number.isSafeInteger(dzMm) || (arm && dzMm !== 0))
          return err("invalid");
        transform.x += dxMm;
        transform.z += dzMm;
      } else {
        const x =
          change.kind === "position" ? change.x : change.kind === "x" ? change.value : undefined;
        const y =
          change.kind === "position" ? change.y : change.kind === "y" ? change.value : undefined;
        if (x !== undefined) {
          if (!Number.isInteger(x)) return err("invalid");
          transform.x = x - desk.widthMm / 2;
        }
        if (y !== undefined) {
          if (!Number.isInteger(y) || (arm && (change.kind === "y" || y !== desk.depthMm)))
            return err("invalid");
          transform.z = desk.depthMm / 2 - y;
        }
      }
      if (arm) transform.z = spec.base.depthMm / 2 - desk.depthMm / 2;
      if (!isOnDesk(desk, transform.x, transform.z)) return err("outside");
    }
    const { x, z, rotationY } = item.transform;
    if (transform.x === x && transform.z === z && transform.rotationY === rotationY)
      return ok(setup);
    next = { ...item, transform };
  }
  if (!objectSpecOf(catalog, next)) return err("invalid");
  return ok({ ...setup, objects: setup.objects.with(index, next), updatedAt: now });
}
