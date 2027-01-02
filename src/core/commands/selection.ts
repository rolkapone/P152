import type { Catalog } from "../catalog/validate";
import { objectSpecOf } from "../catalog/object";
import { deskFootprint, isOnDesk } from "../geometry/deskFootprint";
import { err, ok, type Result } from "../result";
import { MAX_OBJECTS } from "../schema/limits";
import { SetupObjectSchema, SetupV1Schema, type SetupV1 } from "../schema/setupV1";
import { deskSpecOf } from "./desk";
import { editObject } from "./properties";
import { unmountMonitor } from "./unmountMonitor";

export type SelectionEdit =
  | { kind: "duplicate"; id: string }
  | { kind: "delete" }
  | { kind: "turn"; degrees: 15 | -15 }
  | { kind: "step"; direction: "left" | "right" | "up" | "down"; mm: 1 | 10 | 100 };

// Top-view angles increase clockwise, the document uses right-handed Y rotations.
export function oppositeAngle(degrees: number) {
  return (360 - (Math.round(degrees) % 360)) % 360;
}

export function editSelection(
  setup: SetupV1,
  catalog: Catalog,
  id: string,
  change: SelectionEdit,
  now: string,
): Result<SetupV1, "limit" | "invalid" | "outside"> {
  const item = setup.objects.find((o) => o.id === id);
  const desk = deskSpecOf(catalog, setup.desk);
  if (!item || !desk || !SetupV1Schema.shape.updatedAt.safeParse(now).success)
    return err("invalid");
  if (change.kind === "delete") {
    const child = setup.objects.find((o) => o.mount?.parentId === id);
    const base = child ? unmountMonitor(setup, catalog, child.id, now) : ok(setup);
    if (!base.ok) return base;
    return ok({ ...setup, objects: base.value.objects.filter((o) => o.id !== id), updatedAt: now });
  }
  if (change.kind === "turn")
    return editObject(
      setup,
      catalog,
      id,
      { kind: "rotation", value: oppositeAngle(change.degrees - item.transform.rotationY) },
      now,
    );
  const arm = item.type === "monitor-arm";
  if (change.kind === "step") {
    const { direction, mm } = change;
    const dxMm = direction === "left" ? -mm : direction === "right" ? mm : 0;
    const dzMm = direction === "up" ? -mm : direction === "down" ? mm : 0;
    // A previous desk can leave the centre beyond both axes or inside an L cutout.
    // Land on the nearest edge in the requested direction, including either side of an L.
    const { x, z } = item.transform;
    if (!item.mount && !isOnDesk(desk, x, z) && !isOnDesk(desk, x + dxMm, z + dzMm)) {
      if (arm && dzMm) return err("invalid");
      let nearest = Infinity;
      let target: { x: number; y: number } | undefined;
      for (const rect of deskFootprint(desk)) {
        const u = Math.max(rect.minX, Math.min(rect.maxX, x));
        const v = Math.max(rect.minZ, Math.min(rect.maxZ, z));
        const distance = (x - u) ** 2 + (z - v) ** 2;
        if (distance >= nearest || (u - x) * dxMm + (v - z) * dzMm <= 0) continue;
        nearest = distance;
        target = {
          x: Math.round(desk.widthMm / 2 + u),
          y: arm ? desk.depthMm : Math.round(desk.depthMm / 2 - v),
        };
      }
      if (!target) return err("outside");
      return editObject(setup, catalog, id, { kind: "position", ...target }, now);
    }
    return editObject(setup, catalog, id, { kind: "translate", dxMm, dzMm }, now);
  }
  if (setup.objects.length >= MAX_OBJECTS) return err("limit");
  if (
    !SetupObjectSchema.shape.id.safeParse(change.id).success ||
    setup.objects.some((o) => o.id.toLowerCase() === change.id.toLowerCase())
  )
    return err("invalid");
  const base = item.mount ? unmountMonitor(setup, catalog, id, now) : ok(setup);
  if (!base.ok) return base;
  const source = base.value.objects.find((o) => o.id === id)!;
  const spec = objectSpecOf(catalog, source);
  if (!spec) return err("invalid");
  const pose = source.transform;
  const top = deskFootprint(desk);
  // A desk resize may have left even the original centre outside the top.
  const main = top[0]!;
  const half = spec.type === "monitor-arm" ? spec.base.widthMm / 2 : 0;
  const x = Math.max(main.minX + half, Math.min(main.maxX - half, pose.x));
  const z =
    spec.type === "monitor-arm"
      ? main.minZ + spec.base.depthMm / 2
      : isOnDesk(desk, x, pose.z)
        ? pose.z
        : Math.max(main.minZ, Math.min(main.maxZ, pose.z));
  for (const dx of [40, -40]) {
    if (x + dx < main.minX + half || x + dx > main.maxX - half) continue;
    for (const dz of arm ? [0] : [40, -40, 0]) {
      if (!isOnDesk(desk, x + dx, z + dz)) continue;
      const clone = { ...source, id: change.id, transform: { ...pose, x: x + dx, z: z + dz } };
      return ok({ ...setup, objects: [...setup.objects, clone], updatedAt: now });
    }
  }
  return err("outside");
}
