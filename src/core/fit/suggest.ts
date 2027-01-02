import type { DeskSpec } from "../catalog/desk";
import { objectSpecOf } from "../catalog/object";
import type { Catalog } from "../catalog/validate";
import { deskSpecOf, setDesk } from "../commands/desk";
import { editObject, type ObjectEdit } from "../commands/properties";
import { isOnDesk } from "../geometry/deskFootprint";
import { TOLERANCE_MM } from "../geometry/sat";
import { MAX_COORDINATE_MM } from "../schema/limits";
import type { SetupObject, SetupV1 } from "../schema/setupV1";
import { evaluateFit, type FitAlert, type OverflowAlert } from "./evaluate";
import { overflow } from "./overflow";
import { overlap } from "./overlap";
import { occupancy } from "./occupancy";
import { deskDepth } from "./depth";
import { fitScene, ROUND_OFF, type FitObject } from "./scene";

type Side = OverflowAlert["side"];
type Dimension = "diagonalIn" | "width" | "depth" | "spacing" | "standBaseD";

export type FixChange =
  | { kind: "move"; objectId: string; dxMm: number; dzMm: number }
  | { kind: "resizeDesk"; axis: "width" | "depth"; side: Side; mm: number }
  | { kind: "resizeObject"; objectId: string; param: Dimension; value: number }
  | {
      kind: "centerMonitors";
      leftId: string;
      rightId: string;
      diagonalIn: number;
      widthMm: number;
      gapMm: number;
    };

export interface FitFix {
  readonly source: SetupV1;
  readonly alert: FitAlert;
  readonly change: Readonly<FixChange>;
  readonly setup: SetupV1;
}

function identity(alert: FitAlert) {
  switch (alert.code) {
    case "occupancy":
      return alert.code;
    case "deskDepth":
      return [alert.code, alert.edge].join("/");
    case "viewingDistance":
      return [alert.code, alert.objectId].join("/");
    case "overflow":
      return [alert.code, alert.objectId, alert.side].join("/");
    case "overlap":
    case "keyboardClearance":
      return [alert.code, alert.objectId, alert.otherId].join("/");
  }
}

function magnitude(alert: FitAlert) {
  if (alert.code === "occupancy") return alert.fraction;
  if (alert.code === "keyboardClearance" || alert.code === "viewingDistance")
    return alert.targetMm - alert.mm;
  return alert.mm;
}

function edit(setup: SetupV1, catalog: Catalog, id: string, change: ObjectEdit) {
  const result = editObject(setup, catalog, id, change, setup.updatedAt);
  return result.ok ? result.value : null;
}

function numeric(catalog: Catalog, catalogId: string, key: string) {
  const def = catalog.objectTypes.get(catalogId)?.params[key];
  return def && "min" in def ? { ...def, step: def.step ?? 1 } : null;
}

function outward(delta: number) {
  return Math.abs(delta) <= ROUND_OFF
    ? 0
    : Math.sign(delta) * Math.ceil(Math.abs(delta) - ROUND_OFF);
}

/** When the shortest exit is blocked, try clearing the other desk axis. */
function axisExit(a: FitObject, b: FitObject, axis: "x" | "z") {
  const min = axis === "x" ? "minX" : "minZ";
  const max = axis === "x" ? "maxX" : "maxZ";
  const reach = (item: FitObject) => Math.max(...item.parts.map((p) => p[max]));
  const start = (item: FitObject) => Math.min(...item.parts.map((p) => p[min]));
  const positive = reach(b) - start(a);
  const negative = reach(a) - start(b);
  return positive <= negative ? positive : -negative;
}

/** Search in catalogue steps from the current value towards one bound. */
function firstStep(count: number, clears: (step: number) => boolean) {
  if (count < 1 || !Number.isSafeInteger(count) || !clears(count)) return;
  let low = 1,
    high = count;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (clears(mid)) high = mid;
    else low = mid + 1;
  }
  return low;
}

/** Keep distances to the fixed edge, including the saved poses of mounted monitors. */
function extend(setup: SetupV1, catalog: Catalog, desk: DeskSpec, side: Side, extra: number) {
  if (desk.shape !== "rect" || extra <= ROUND_OFF) return;
  const axis = side === "left" || side === "right" ? "width" : "depth";
  const def = numeric(catalog, desk.catalogId, axis);
  if (!def) return;
  const current = axis === "width" ? desk.widthMm : desk.depthMm;
  const mm = def.min + Math.ceil((current + extra - def.min - ROUND_OFF) / def.step) * def.step;
  if (!Number.isSafeInteger(mm) || mm > def.max) return;
  const shift = ((side === "left" || side === "back" ? 1 : -1) * (mm - current)) / 2;
  const coordinate = axis === "width" ? "x" : "z";
  const objects = setup.objects.map((item) => ({
    ...item,
    transform: { ...item.transform, [coordinate]: item.transform[coordinate] + shift },
  }));
  const next = { ...setup.desk, params: { ...setup.desk.params, [axis]: mm } };
  const result = setDesk({ ...setup, objects }, next, catalog, setup.updatedAt);
  if (!result.ok) return;
  const top = deskSpecOf(catalog, result.value.desk)!;
  if (
    result.value.objects.some(
      ({ transform: { x, z }, mount }) =>
        Math.max(Math.abs(x), Math.abs(z)) > MAX_COORDINATE_MM || (!mount && !isOnDesk(top, x, z)),
    )
  )
    return;
  return { setup: result.value, change: { kind: "resizeDesk", axis, side, mm } as const };
}

/** Evaluate one displayed finding, never the entire list of possible fixes at once. */
export function suggestFixes(
  setup: SetupV1,
  catalog: Catalog,
  alert: FitAlert,
  alerts: readonly FitAlert[],
): FitFix[] {
  if (alert.code === "viewingDistance") return [];
  const resolved = deskSpecOf(catalog, setup.desk);
  const target = identity(alert);
  const before = new Map(alerts.map((a) => [identity(a), magnitude(a)]));
  if (!resolved || !before.has(target)) return [];
  const desk = resolved;
  const fixes: FitFix[] = [];
  const byId = (id: string) => setup.objects.find((item) => item.id === id);
  function offer(next: SetupV1 | null, change: FixChange) {
    if (!next || next === setup || fixes.length >= 3) return false;
    for (const finding of evaluateFit(next, catalog)) {
      const key = identity(finding);
      const previous = before.get(key);
      if (key === target || previous === undefined || magnitude(finding) > previous + ROUND_OFF)
        return false;
    }
    fixes.push({ source: setup, alert, change, setup: next });
    return true;
  }

  function move(id: string, dx: number, dz: number) {
    const objectId = byId(id)?.mount?.parentId ?? id;
    const dxMm = outward(dx),
      dzMm = outward(dz);
    const next = edit(setup, catalog, objectId, { kind: "translate", dxMm, dzMm });
    return offer(next, { kind: "move", objectId, dxMm, dzMm });
  }

  function grow(side: Side, extra: number) {
    const result = extend(setup, catalog, desk, side, extra);
    if (result) offer(result.setup, result.change);
  }

  function resize(item: SetupObject, param: Dimension, sign = -1) {
    if (fixes.length >= 3) return;
    const def = numeric(catalog, item.catalogId, param);
    if (!def) return;
    const current = Number(item.params[param] ?? def.default);
    const index = (current - def.min) / def.step;
    const start = sign < 0 ? Math.ceil(index) : Math.floor(index);
    const count = sign < 0 ? start : Math.floor((def.max - def.min) / def.step) - start;
    const at = (i: number) => def.min + (start + sign * i) * def.step;
    const change = (i: number) => ({ kind: "param", key: param, value: at(i) }) as const;
    // Probe only the target geometry. Final acceptance always checks the entire document.
    const ids = new Set(affected);
    for (const id of affected) {
      const parent = byId(id)?.mount?.parentId;
      if (parent) ids.add(parent);
    }
    const subset =
      alert.code === "occupancy"
        ? setup
        : {
            ...setup,
            objects: setup.objects.filter(
              (o) => ids.has(o.id) || (alert.code === "overlap" && o.type === "mousepad"),
            ),
          };
    const rule =
      alert.code === "overflow"
        ? overflow
        : alert.code === "overlap"
          ? overlap
          : alert.code === "deskDepth"
            ? deskDepth
            : occupancy;
    const step = firstStep(count, (i) => {
      const next = edit(subset, catalog, item.id, change(i));
      if (!next) return false;
      const context = { desk, scene: fitScene(next, catalog), settings: setup.alertSettings };
      return !rule(context).some((a) => identity(a) === target);
    });
    if (step)
      offer(edit(setup, catalog, item.id, change(step)), {
        kind: "resizeObject",
        objectId: item.id,
        param,
        value: at(step),
      });
  }

  const affected: string[] = [];
  switch (alert.code) {
    case "deskDepth": {
      // Round to the first catalogue step that the depth rule accepts.
      grow("front", alert.mm - TOLERANCE_MM);
      const monitor = byId(alert.monitorId);
      if (monitor && !monitor.mount && (monitor.params["stand"] ?? "stand") === "stand") {
        affected.push(alert.monitorId, alert.keyboardId);
        resize(monitor, "standBaseD");
      }
      return fixes;
    }
    case "overflow": {
      const { objectId, side, mm } = alert;
      affected.push(objectId);
      move(
        objectId,
        side === "left" ? mm : side === "right" ? -mm : 0,
        side === "back" ? mm : side === "front" ? -mm : 0,
      );
      grow(side, mm);
      break;
    }
    case "overlap": {
      const {
        objectId,
        otherId,
        direction: [x, z],
        mm,
      } = alert;
      affected.push(objectId, otherId);
      const axes: ("x" | "z")[] = Math.abs(x) >= Math.abs(z) ? ["x", "z"] : ["z", "x"];
      let geometry: FitObject[] | undefined;
      for (const id of affected) {
        const sign = id === objectId ? 1 : -1;
        const moved = axes.some((axis) => {
          const along = axis === "x" ? x : z;
          let delta: number;
          if (Math.abs(along) > ROUND_OFF) delta = (sign * mm) / along;
          else {
            geometry ??= fitScene(setup, catalog);
            const a = geometry.find((o) => o.id === objectId);
            const b = geometry.find((o) => o.id === otherId);
            if (!a || !b) return false;
            delta = sign * axisExit(a, b, axis);
          }
          return axis === "x" ? move(id, delta, 0) : move(id, 0, delta);
        });
        if (!moved && Math.abs(x * z) > ROUND_OFF) move(id, sign * mm * x, sign * mm * z);
      }
      break;
    }
    case "keyboardClearance": {
      const item = byId(alert.objectId);
      if (!item) return [];
      const angle = (item.transform.rotationY * Math.PI) / 180;
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      const missing = alert.targetMm - alert.mm;
      move(item.id, -dx * missing, -dz * missing);
      if (!alert.otherId) {
        grow(dz >= 0 ? "front" : "back", Math.abs(dz) * missing);
        grow(dx >= 0 ? "right" : "left", Math.abs(dx) * missing);
      }
      break;
    }
    case "occupancy": {
      const ratio = alert.fraction / alert.limit - 1;
      grow("right", desk.widthMm * ratio);
      grow("front", desk.depthMm * ratio);
      const mat = setup.objects
        .filter((item) => item.type === "mousepad")
        .sort((a, b) => matArea(b, catalog) - matArea(a, catalog))[0];
      if (mat) affected.push(mat.id);
      break;
    }
  }
  for (const id of affected) {
    const item = byId(id);
    if (item?.type === "monitor") resize(item, "diagonalIn");
    if (item?.type === "mousepad") {
      resize(item, "width");
      resize(item, "depth");
    }
    if (item?.type === "speakers") {
      resize(item, "spacing");
      if (alert.code === "overlap") resize(item, "spacing", 1);
    }
  }
  if (fixes.length < 3 && affected.some((id) => byId(id)?.type === "monitor")) {
    for (const pair of centeredPairs(setup, catalog, desk)) {
      if (offer(pair.setup, pair.change)) break;
    }
  }
  return fixes;
}

function matArea(item: SetupObject, catalog: Catalog) {
  const spec = objectSpecOf(catalog, item);
  return spec ? spec.widthMm * spec.depthMm : 0;
}

function* centeredPairs(setup: SetupV1, catalog: Catalog, desk: DeskSpec) {
  const screens = setup.objects
    .filter((item) => item.type === "monitor")
    .sort((a, b) => a.transform.x - b.transform.x);
  const [left, right] = screens;
  if (
    screens.length !== 2 ||
    !left ||
    !right ||
    left.transform.z !== right.transform.z ||
    screens.some((item) => item.mount || item.transform.rotationY % 360 !== 0)
  )
    return;
  const def = numeric(catalog, left.catalogId, "diagonalIn");
  if (!def) return;
  const cap = Math.min(
    def.max,
    ...screens.map((item) => Number(item.params["diagonalIn"] ?? def.default)),
  );
  const last = Math.floor((cap - def.min) / def.step);
  // The catalogue spans at most 61 half-inch sizes. Round outwards to keep a 10 mm gap.
  for (let i = 0; i <= Math.min(last, 60); i++) {
    const diagonalIn = def.min + (last - i) * def.step;
    const widths = screens.map(
      (item) => objectSpecOf(catalog, { ...item, params: { ...item.params, diagonalIn } })?.widthMm,
    );
    const [a, b] = widths;
    if (!a || !b || a + b + 10 > desk.widthMm) continue;
    const x1 = Math.floor((desk.widthMm - b - 10) / 2);
    const x2 = Math.ceil((desk.widthMm + a + 10) / 2);
    if (x1 < a / 2 || x2 + b / 2 > desk.widthMm) continue;
    let next: SetupV1 | null = setup;
    for (const screen of screens) {
      next = edit(next, catalog, screen.id, {
        kind: "param",
        key: "diagonalIn",
        value: diagonalIn,
      });
      if (!next) break;
      next = edit(next, catalog, screen.id, { kind: "x", value: screen === left ? x1 : x2 });
      if (!next) break;
    }
    if (next)
      yield {
        setup: next,
        change: {
          kind: "centerMonitors",
          leftId: left.id,
          rightId: right.id,
          diagonalIn,
          widthMm: x2 - x1 + (a + b) / 2,
          gapMm: x2 - x1 - (a + b) / 2,
        } as const,
      };
  }
}

/** Rebuild the proposed edit from the current document instead of trusting a displayed copy. */
export function recheckFix(setup: SetupV1, catalog: Catalog, fix: FitFix) {
  if (setup !== fix.source) return;
  const alerts = evaluateFit(setup, catalog);
  const target = identity(fix.alert);
  const alert = alerts.find((a) => identity(a) === target);
  if (!alert) return;
  return suggestFixes(setup, catalog, alert, alerts).find(({ change }) =>
    Object.entries(change).every(([key, value]) => Reflect.get(fix.change, key) === value),
  );
}
