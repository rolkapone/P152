/** Deterministic placement in the desk frame, in mm (US-010, ADR-3D-06). */
import type { DeskSpec } from "../catalog/desk";
import type {
  LampSpec,
  MonitorArmSpec,
  MonitorSpec,
  ObjectSpec,
  SpeakersSpec,
} from "../catalog/object";
import type { Transform } from "../schema/setupV1";
import { accessoryTranslations } from "./accessories";
import { deskFootprint, type PointMm, type RectMm } from "./deskFootprint";
import { mountedMonitor } from "./monitorArm";
import {
  objectFootprint,
  objectSupportHeightMm,
  type FootprintPart,
  type PlacedObject,
} from "./objectFootprint";

// Centres on the 1400 × 700 study. Scale on the main arm.
const STUDY: Record<ObjectSpec["type"], PointMm> = {
  monitor: [45, -220],
  "monitor-arm": [-355, -320],
  "controller-stand": [-515, 100],
  speakers: [0, -205],
  lamp: [600, 50],
  keyboard: [45, 120],
  mouse: [395, 110],
  "pc-case": [-535, -65],
  mousepad: [115, 105],
};
const TOLERANCE = 0.5;
const ROUND_OFF = 1e-7;
const MONITOR_GAP = 10;
type Line = [nx: number, nz: number, offset: number];
type Strip = [nx: number, nz: number, low: number, high: number];

/** Project the rectangle onto a unit separating axis. */
function range(part: FootprintPart, nx: number, nz: number) {
  const values = part.corners.map(([x, z]) => nx * x + nz * z);
  return [Math.min(...values), Math.max(...values)] as const;
}

interface Obstacle {
  owner: PlacedObject;
  part: FootprintPart;
  axes: readonly PointMm[];
}

// The traverse and the two cabinets have their own axes even at zero object rotation.
function partAxes(part: FootprintPart): PointMm[] {
  const [x, z] = part.corners[0]!;
  const dx = part.corners[1]![0] - x;
  const dz = part.corners[1]![1] - z;
  if (Math.abs(dx) < ROUND_OFF || Math.abs(dz) < ROUND_OFF) return [];
  const length = Math.hypot(dx, dz);
  return [
    [dx / length, dz / length],
    [-dz / length, dx / length],
  ];
}

function obstacles(scene: readonly PlacedObject[]): Obstacle[] {
  return scene.flatMap((owner) => {
    const { spec, transform } = owner;
    return objectFootprint(spec, transform, objectSupportHeightMm(owner, scene)).map((part) => ({
      owner,
      part,
      axes: [[1, 0], [0, 1], ...partAxes(part)] as PointMm[],
    }));
  });
}

function isAccessory(spec: ObjectSpec) {
  return spec.type === "speakers" || spec.type === "lamp" || spec.type === "controller-stand";
}

function canHidePanel(spec: ObjectSpec) {
  return (
    spec.type !== "monitor" &&
    spec.type !== "keyboard" &&
    spec.type !== "mouse" &&
    spec.type !== "mousepad"
  );
}

/** A panel needs an unobstructed view along its own +Z, including on an L return. */
function blockedView(
  moving: FootprintPart,
  fixed: FootprintPart,
  rotationY: number,
  gap: number,
  panel: "moving" | "fixed" | "both",
  line: (nx: number, nz: number, offset: number) => void,
  accessory = false,
) {
  const radians = (rotationY * Math.PI) / 180;
  const nx = Math.cos(radians);
  const nz = -Math.sin(radians);
  const [a, b] = range(moving, nx, nz);
  const [c, d] = range(fixed, nx, nz);
  const low = c - b - gap;
  const high = d - a + gap;
  line(nx, nz, low);
  line(nx, nz, high);
  const overlaps = (x: number, z: number) => {
    const u = nx * x + nz * z;
    return u > low + ROUND_OFF && u < high - ROUND_OFF;
  };
  if (panel === "both") return overlaps;

  // Reverse the translation when the moving part is the screen.
  const sign = panel === "fixed" ? 1 : -1;
  const fx = -nz * sign;
  const fz = nx * sign;
  const tall = (lift: number) =>
    panel === "fixed" ? moving.maxY + lift > fixed.minY : fixed.maxY > moving.minY + lift;
  if (accessory) {
    // A low base can share the panel's width only when wholly in front of it.
    const base = (panel === "fixed" ? moving : fixed).role === "base";
    const front = range(fixed, fx, fz)[1] - range(moving, fx, fz)[0];
    if (base) line(fx, fz, front);
    return (x: number, z: number, lift: number) =>
      overlaps(x, z) && (tall(lift) || (base && fx * x + fz * z < front - ROUND_OFF));
  }
  const behind = range(fixed, fx, fz)[0] - range(moving, fx, fz)[1];
  line(fx, fz, behind);
  return (x: number, z: number, lift: number) =>
    tall(lift) && overlaps(x, z) && fx * x + fz * z > behind + ROUND_OFF;
}

/**
 * Search the arrangement of contact lines, not a sampled grid. For each SAT axis, the two
 * lines bound the strip of translations where the moving and fixed projections overlap.
 * The table outline, including the notch of an L, also contributes contact lines. A free
 * polygon has a vertex at an intersection, even for an exact fit or a rotated neighbour.
 */
function placementSpace(
  zones: readonly RectMm[],
  spec: ObjectSpec,
  preferred: Transform,
  fixed: readonly Obstacle[],
  pads: readonly PlacedObject[],
  panelGap = 0,
  moving = objectFootprint(spec, { x: 0, z: 0, rotationY: preferred.rotationY }),
) {
  const lines = new Map<string, Line>();
  const line = (nx: number, nz: number, offset: number) =>
    lines.set([nx, nz, offset.toFixed(7)].join(), [nx, nz, offset]);
  line(1, 0, preferred.x);
  line(0, 1, preferred.z);
  for (const part of moving) {
    const [left, right] = range(part, 1, 0);
    const [back, front] = range(part, 0, 1);
    for (const zone of zones) {
      line(1, 0, zone.minX - left);
      line(1, 0, zone.maxX - right);
      line(0, 1, zone.minZ - back);
      line(0, 1, zone.maxZ - front);
    }
  }
  const blocked: ((x: number, z: number, lift: number) => boolean)[] = [];
  // Four corners on the L do not guarantee that a tilted edge clears the notch.
  const wing = zones[1];
  if (wing) {
    const main = zones[0]!;
    const left = wing.minX === main.minX;
    const x0 = left ? wing.maxX : main.minX;
    const x1 = left ? main.maxX : wing.minX;
    const notch: FootprintPart = {
      role: "base",
      minY: 0,
      maxY: 0,
      corners: [
        [x0, wing.minZ],
        [x1, wing.minZ],
        [x1, wing.maxZ],
        [x0, wing.maxZ],
      ],
    };
    for (const part of moving) {
      const tilted = partAxes(part);
      if (!tilted.length || spec.type === "monitor-arm") continue;
      const axes: PointMm[] = [[1, 0], [0, 1], ...tilted];
      const strips = axes.map(([nx, nz]): Strip => {
        const [a, b] = range(part, nx, nz);
        const [c, d] = range(notch, nx, nz);
        line(nx, nz, c - b);
        line(nx, nz, d - a);
        return [nx, nz, c - b, d - a];
      });
      blocked.push((x, z) => !separated(strips, x, z, ROUND_OFF));
    }
  }
  const conflicts = moving.flatMap((part) => {
    // At desk height the lamp cannot be lifted. Ignore low objects under
    // its beam and head, but always keep the panel's visibility constraint.
    const relevant =
      spec.type === "lamp"
        ? fixed.filter(
            ({ owner, part: other }) => owner.spec.type === "monitor" || part.minY < other.maxY,
          )
        : fixed;
    return relevant.map(({ owner, part: other, axes }) => {
      const panel = spec.type === "monitor" && part.role === "overhang";
      const fixedPanel = owner.spec.type === "monitor" && other.role === "overhang";
      if (panel && fixedPanel) {
        const angles = new Set([preferred.rotationY, owner.transform.rotationY]);
        for (const angle of angles)
          blocked.push(
            blockedView(part, other, angle, angles.size === 1 ? panelGap : 0, "both", line),
          );
      } else if (
        panel &&
        canHidePanel(owner.spec) &&
        (other.maxY > part.minY || isAccessory(owner.spec))
      ) {
        blocked.push(
          blockedView(part, other, preferred.rotationY, 0, "moving", line, isAccessory(owner.spec)),
        );
      } else if (
        fixedPanel &&
        canHidePanel(spec) &&
        (part.maxY > other.minY || isAccessory(spec))
      ) {
        blocked.push(
          blockedView(part, other, owner.transform.rotationY, 0, "fixed", line, isAccessory(spec)),
        );
      }
      const separating = axes.concat(partAxes(part));
      const strips: Strip[] = separating.map(([nx, nz]) => {
        const [a, b] = range(part, nx, nz);
        const [c, d] = range(other, nx, nz);
        line(nx, nz, c - b);
        line(nx, nz, d - a);
        // Contact on the inside of a mat is legal too. Include its straight edges and
        // the inset at which the whole base clears even its rounded corners.
        const pad =
          spec.type === "mousepad" ? spec : owner.spec.type === "mousepad" ? owner.spec : null;
        if (pad && part.role === "base" && other.role === "base") {
          const low = Math.min(c - a, d - b);
          const high = Math.max(c - a, d - b);
          for (const t of [low, high, (low + high) / 2, low + pad.cornerMm, high - pad.cornerMm])
            line(nx, nz, t);
        }
        return [nx, nz, c - b, d - a];
      });
      return { part, other, owner, strips };
    });
  });
  const bounds =
    zones.length === 1 && isAccessory(spec)
      ? accessoryTranslations(zones[0]!, moving, ROUND_OFF)
      : null;
  const supported = (x: number, z: number) => {
    if (bounds) return bounds.contains(x, z);
    // Only the shoe needs support. Raised arm hardware still participates in SAT below.
    // The panel has its own placement space and must stay inside the desk outline.
    for (const part of moving) {
      if (spec.type === "monitor-arm" && part.role === "overhang") continue;
      for (const [dx, dz] of part.corners) {
        if (
          !zones.some(
            (rect) =>
              x + dx >= rect.minX - ROUND_OFF &&
              x + dx <= rect.maxX + ROUND_OFF &&
              z + dz >= rect.minZ - ROUND_OFF &&
              z + dz <= rect.maxZ + ROUND_OFF,
          )
        )
          return false;
      }
    }
    return true;
  };
  const fits = (x: number, z: number) => {
    if (!supported(x, z)) return false;
    const candidate = { spec, transform: { x, z, rotationY: preferred.rotationY } };
    const lift = pads.length ? objectSupportHeightMm(candidate, pads) : 0;
    if (blocked.some((test) => test(x, z, lift))) return false;
    for (const { part, other, owner, strips } of conflicts) {
      if (part.maxY + lift <= other.minY + TOLERANCE || part.minY + lift >= other.maxY - TOLERANCE)
        continue;
      if (separated(strips, x, z)) continue;
      // In reverse order, a new pad can lift a compatible device without translating it.
      if (spec.type === "mousepad" && objectSupportHeightMm(owner, [candidate]) >= spec.heightMm)
        continue;
      return false;
    }
    return true;
  };
  const edges = [...lines.values()];
  return { fits, edges: bounds ? edges.filter(bounds.intersects) : edges };
}

function separated(strips: readonly Strip[], x: number, z: number, tolerance = TOLERANCE) {
  for (const strip of strips) {
    const projection = strip[0] * x + strip[1] * z;
    if (projection <= strip[2] + tolerance || projection >= strip[3] - tolerance) return true;
  }
  return false;
}

function* contacts(
  edges: readonly Line[],
  preferred: Transform,
  project: boolean,
): Generator<PointMm> {
  yield [preferred.x, preferred.z];
  for (let i = 0; i < edges.length; i++) {
    const [a, b, c] = edges[i]!;
    // The closest point on an angled obstacle can be between two vertices.
    if (project && a !== 0 && b !== 0) {
      const t = c - a * preferred.x - b * preferred.z;
      yield [preferred.x + a * t, preferred.z + b * t];
    }
    for (let j = 0; j < i; j++) {
      const [d, e, f] = edges[j]!;
      const determinant = a * e - b * d;
      if (Math.abs(determinant) < 1e-10) continue;
      const x = (c * e - b * f) / determinant;
      const z = (a * f - c * d) / determinant;
      yield [x, z];
    }
  }
}

function distanceSquared(a: Transform, b: Transform) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
}

function search(
  zones: readonly RectMm[],
  spec: ObjectSpec,
  preferred: Transform,
  fixed: readonly Obstacle[],
  pads: readonly PlacedObject[],
  project = false,
): Transform | null {
  return nearest(placementSpace(zones, spec, preferred, fixed, pads), preferred, project);
}

function nearest(
  { fits, edges }: ReturnType<typeof placementSpace>,
  preferred: Transform,
  project: boolean,
): Transform | null {
  let best: Transform | null = null;
  let distance = Infinity;
  for (const [x, z] of contacts(edges, preferred, project)) {
    const candidate = { x, z, rotationY: preferred.rotationY };
    const score = distanceSquared(preferred, candidate);
    if (score < distance && fits(x, z)) {
      if (score === 0) return preferred;
      distance = score;
      best = candidate;
    }
  }
  return best;
}

interface PlacementPlan {
  transform: Transform;
  spacingMm?: number;
  reachMm?: number;
  /** Scene index to replacement x. Keep all other fields and identities intact. */
  shifts: ReadonlyMap<number, number>;
}

interface RowMember {
  index: number;
  spec: ObjectSpec;
  transform: Readonly<Transform>;
}

/** At fixed z, every contact line gives a possible x for the entire row's centre. */
function fitRow(
  slots: readonly (ReturnType<typeof placementSpace> & { offset: number })[],
  preferredX: number,
  z: number,
): number | null {
  const candidates = new Set([preferredX]);
  for (const { offset, edges } of slots) {
    for (const [nx, nz, c] of edges) {
      if (Math.abs(nx) > ROUND_OFF) candidates.add((c - nz * z) / nx - offset);
    }
  }
  let best: number | null = null;
  let distance = Infinity;
  for (const center of candidates) {
    const score = Math.abs(center - preferredX);
    if (score < distance && slots.every(({ fits, offset }) => fits(center + offset, z))) {
      best = center;
      distance = score;
      if (score === 0) break;
    }
  }
  return best;
}

function insertMonitor(
  main: RectMm,
  preferred: Transform,
  row: readonly RowMember[],
  added: ObjectSpec,
  fixed: readonly Obstacle[],
  pads: readonly PlacedObject[],
  panelGap = 0,
): PlacementPlan | null {
  const width = row.reduce((sum, item) => sum + item.spec.widthMm + MONITOR_GAP, added.widthMm);
  if (width > main.maxX - main.minX + ROUND_OFF) return null;

  const prepare = (spec: ObjectSpec, index: number | null) => ({
    index,
    width: spec.widthMm,
    ...placementSpace([main], spec, preferred, fixed, pads, panelGap),
  });
  const existing = row.map(({ spec, index }) => prepare(spec, index));
  const next = prepare(added, null);
  let best: PlacementPlan | null = null;
  let distance = Infinity;
  // Keep the existing left-to-right order. Different stands can make only one
  // insertion feasible, even with identical panel widths.
  for (let i = row.length; i >= 0; i--) {
    let left = -width / 2;
    const slots = existing.toSpliced(i, 0, next).map((slot) => {
      const offset = left + slot.width / 2;
      left += slot.width + MONITOR_GAP;
      return { ...slot, offset };
    });
    const center = fitRow(slots, preferred.x, preferred.z);
    if (center === null || Math.abs(center - preferred.x) >= distance) continue;
    const shifts = new Map<number, number>();
    for (const { index, offset } of slots) {
      if (index !== null) shifts.set(index, center + offset);
    }
    best = { transform: { ...preferred, x: center + slots[i]!.offset }, shifts };
    distance = Math.abs(center - preferred.x);
    if (distance === 0) break;
  }
  return best;
}

/** Keep the row rigid. Minimise its translation first, then the case's travel. */
function makeRoomForCase(
  zones: readonly RectMm[],
  spec: ObjectSpec,
  poses: readonly Transform[],
  row: readonly RowMember[],
  others: readonly Obstacle[],
  pads: readonly PlacedObject[],
): PlacementPlan | null {
  const main = zones[0]!;
  const z = row[0]!.transform.z;
  const stationary = row.map(({ spec, transform }) => ({
    offset: transform.x,
    ...placementSpace([main], spec, transform, others, pads),
  }));
  let best: PlacementPlan | null = null;
  let shift = Infinity;
  let travel = Infinity;
  for (const pose of poses) {
    const { fits, edges } = placementSpace(zones, spec, pose, others, pads);
    for (const [x, zCase] of contacts(edges, pose, true)) {
      if (!fits(x, zCase)) continue;
      const transform = { x, z: zCase, rotationY: pose.rotationY };
      const tower = obstacles([{ spec, transform }]);
      const moving = row.map(({ spec, transform }) => ({
        offset: transform.x,
        ...placementSpace([main], spec, transform, tower, pads),
      }));
      // Use current x coordinates as offsets, so zero means no row movement.
      const dx = fitRow([...stationary, ...moving], 0, z);
      if (dx === null) continue;
      const score = distanceSquared(pose, transform);
      if (Math.abs(dx) > shift || (Math.abs(dx) === shift && score >= travel)) continue;
      shift = Math.abs(dx);
      travel = score;
      const shifts = new Map(row.map((item) => [item.index, item.transform.x + dx]));
      best = { transform, shifts };
    }
  }
  return best;
}

function armTarget(main: RectMm, arm: MonitorArmSpec, chosen?: PlacedObject): Transform {
  const x = chosen
    ? chosen.transform.x - arm.contact.x
    : (STUDY["monitor-arm"][0] * (main.maxX - main.minX)) / 1400;
  return { x, z: main.minZ + arm.base.depthMm / 2, rotationY: 0 };
}

/** Intersect the clamp and panel constraints along the same rear-edge line. */
function fitArm(
  main: RectMm,
  arm: MonitorArmSpec,
  scene: readonly PlacedObject[],
  mountIndex?: number,
): PlacementPlan | null {
  const chosen = mountIndex === undefined ? undefined : scene[mountIndex];
  const fixed = obstacles(scene.filter((_, i) => i !== mountIndex));
  const target = armTarget(main, arm, chosen);
  const slots = [{ offset: 0, ...placementSpace([main], arm, target, fixed, []) }];
  if (chosen) {
    if (chosen.spec.type !== "monitor") return null;
    const panel = mountedMonitor(arm, { x: 0, z: 0, rotationY: 0 }, chosen.spec);
    if (panel.spec.heightMm <= panel.spec.panel.heightMm) return null;
    slots.push({
      offset: 0,
      ...placementSpace(
        [main],
        panel.spec,
        target,
        fixed,
        [],
        0,
        objectFootprint(panel.spec, panel.transform),
      ),
    });
  }
  const center = fitRow(slots, target.x, target.z);
  return center === null ? null : { transform: { ...target, x: center }, shifts: new Map() };
}

/** Project each cabinet's free space onto the pair axis. Its extrema occur at
 * contact vertices. This bounds all pitches before trying the 10 mm steps. */
function pitchBounds(
  zones: readonly RectMm[],
  spec: SpeakersSpec,
  preferred: Transform,
  fixed: readonly Obstacle[],
) {
  const origin = { x: 0, z: 0, rotationY: preferred.rotationY };
  const parts = objectFootprint({ ...spec, spacingMm: 0 }, origin);
  const extent = (part: FootprintPart) => {
    const { fits, edges } = placementSpace(zones, spec, preferred, fixed, [], 0, [part]);
    let min = Infinity;
    let max = -Infinity;
    for (const [x, z] of contacts(edges, preferred, false)) {
      const u = preferred.rotationY === 0 ? x : preferred.rotationY === 90 ? -z : z;
      if ((u < min || u > max) && fits(x, z)) {
        min = Math.min(min, u);
        max = Math.max(max, u);
      }
    }
    return { min, max };
  };
  const left = extent(parts[0]!);
  const right = extent(parts[1]!);
  return { min: right.min - left.max - ROUND_OFF, max: right.max - left.min + ROUND_OFF };
}

/** Minimise distance from the study first, then retain the longest feasible reach.
 * The 100 mm lower limit applies only to automatic adjustment at insertion. */
function fitLamp(
  desk: DeskSpec,
  spec: LampSpec,
  scene: readonly PlacedObject[],
): PlacementPlan | null {
  const zones = deskFootprint(desk);
  const fixed = obstacles(scene);
  const preferred = studyPosition(desk, zones[0]!, spec);
  const poses = [preferred];
  if (desk.shape === "corner")
    poses.push({ ...preferred, rotationY: desk.orientation === "left" ? 90 : -90 });
  for (const pose of poses) {
    // The base and stem are independent of reach. Their nearest feasible
    // location bounds the distance for every head and beam configuration.
    const upright = objectFootprint(spec, { ...pose, x: 0, z: 0 }).slice(0, 2);
    const closest = nearest(placementSpace(zones, spec, pose, fixed, [], 0, upright), pose, true);
    if (!closest) continue;
    const spaces = [];
    for (
      let reachMm = spec.reachMm;
      reachMm >= Math.min(100, spec.reachMm);
      reachMm -= spec.reachStepMm
    ) {
      const space = placementSpace(zones, { ...spec, reachMm }, pose, fixed, []);
      if (space.fits(closest.x, closest.z))
        return { transform: closest, reachMm, shifts: new Map() };
      spaces.push({ space, reachMm });
    }
    let best: PlacementPlan | null = null;
    let distance = Infinity;
    for (const { space, reachMm } of spaces) {
      const transform = nearest(space, pose, true);
      if (!transform) continue;
      const score = distanceSquared(pose, transform);
      if (score >= distance) continue;
      best = { transform, reachMm, shifts: new Map() };
      distance = score;
    }
    if (best) return best;
  }
  return null;
}

/** Before crossing to the left, check whether the study mat can clear the
 * lamp's foot at the target. Preserve all supported objects and custom poses. */
function planLamp(
  desk: DeskSpec,
  spec: LampSpec,
  scene: readonly PlacedObject[],
  canMove: (index: number) => boolean,
): PlacementPlan | null {
  const plan = fitLamp(desk, spec, scene);
  if (plan && plan.transform.x >= 0) return plan;
  const zones = deskFootprint(desk);
  const target = studyPosition(desk, zones[0]!, spec);
  const index = scene.findIndex((item, i) => item.spec.type === "mousepad" && canMove(i));
  const mat = scene[index];
  if (!mat || mat.spec.type !== "mousepad") return plan;
  const pose = studyPosition(desk, zones[0]!, mat.spec);
  if (mat.transform.rotationY !== 0 || distanceSquared(mat.transform, pose) > ROUND_OFF)
    return plan;
  const x = target.x - (spec.widthMm + mat.spec.widthMm) / 2;
  if (x >= pose.x || Math.abs(target.z - pose.z) >= (spec.depthMm + mat.spec.depthMm) / 2)
    return plan;
  const others = scene.toSpliced(index, 1);
  const space = placementSpace(zones, mat.spec, pose, obstacles(others), []);
  if (!space.fits(x, pose.z)) return plan;
  const shifted = scene.with(index, { spec: mat.spec, transform: { ...pose, x } });
  if (
    others.some(
      (item) => objectSupportHeightMm(item, scene) !== objectSupportHeightMm(item, shifted),
    )
  )
    return plan;
  const alternative = fitLamp(desk, spec, shifted);
  if (!alternative || distanceSquared(alternative.transform, target) > ROUND_OFF) return plan;
  return { ...alternative, shifts: new Map([[index, x]]) };
}

/** Plan the addition and any horizontal moves before committing a document change. */
export function planAddition(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
  mountIndex?: number,
  canMove: (index: number) => boolean = () => true,
  allowOverflow = false,
): PlacementPlan | null {
  const plan = searchAddition(desk, spec, scene, mountIndex, canMove, allowOverflow);
  if (plan || !allowOverflow) return plan;
  const chosen = mountIndex === undefined ? undefined : scene[mountIndex];
  return { transform: naturalPosition(desk, spec, scene, chosen), shifts: new Map() };
}

function searchAddition(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
  mountIndex: number | undefined,
  canMove: (index: number) => boolean,
  allowOverflow: boolean,
): PlacementPlan | null {
  if (spec.type === "monitor-arm") return fitArm(deskFootprint(desk)[0]!, spec, scene, mountIndex);
  if (spec.type === "lamp") return planLamp(desk, spec, scene, canMove);
  if (spec.type === "speakers") {
    const zones = deskFootprint(desk);
    const preferred = studyPosition(desk, zones[0]!, spec);
    const fixed = obstacles(scene);
    const transform = fitAccessory(desk, zones, spec, preferred, fixed);
    if (transform) return { transform, shifts: new Map() };
    const spacing = spec.spacingRange;
    const step = spacing.step;
    const pitch = spec.spacingMm;
    const poses = [preferred];
    if (desk.shape === "corner")
      poses.push({ ...preferred, rotationY: desk.orientation === "left" ? 90 : -90 });
    const options = poses.map((pose) => ({ pose, ...pitchBounds(zones, spec, pose, fixed) }));
    for (
      let delta = step;
      delta <= Math.max(pitch - spacing.min, spacing.max - pitch);
      delta += step
    ) {
      for (const spacingMm of [pitch - delta, pitch + delta]) {
        if (spacingMm < spacing.min || spacingMm > spacing.max) continue;
        for (const { pose, min, max } of options) {
          if (spacingMm < min || spacingMm > max) continue;
          const transform = search(zones, { ...spec, spacingMm }, pose, fixed, [], true);
          if (transform) return { transform, spacingMm, shifts: new Map() };
        }
      }
    }
    return null;
  }
  const hasMonitor = scene.some((item) => item.spec.type === "monitor");
  const hasArm = scene.some((item) => item.spec.type === "monitor-arm");
  const addingCase = spec.type === "pc-case" && (hasMonitor || hasArm);
  const addingScreen =
    spec.type === "monitor" && (hasMonitor || scene.some((item) => canHidePanel(item.spec)));
  if (!addingCase && !addingScreen) {
    const transform = allowOverflow
      ? findPosition(desk, spec, scene)
      : placeObject(desk, spec, scene);
    return transform && { transform, shifts: new Map() };
  }

  const zones = deskFootprint(desk);
  const main = zones[0]!;
  const wing = zones[1];
  const pads = scene.filter((item) => item.spec.type === "mousepad");
  const fixed = obstacles(scene);
  const rotationY = desk.shape === "corner" && desk.orientation === "left" ? 90 : -90;
  const preferred = studyPosition(desk, main, spec);
  const turned = { ...preferred, rotationY };
  if (addingCase || !hasMonitor) {
    const straight = search(
      zones,
      spec,
      preferred,
      fixed,
      pads,
      addingCase || scene.some((item) => item.spec.type === "speakers"),
    );
    if (straight && (!addingCase || straight === preferred))
      return { transform: straight, shifts: new Map() };
    const rotated = search(zones, spec, turned, fixed, pads, addingCase);
    const transform =
      straight &&
      (!rotated || distanceSquared(preferred, straight) <= distanceSquared(preferred, rotated))
        ? straight
        : rotated;
    if (transform) return { transform, shifts: new Map() };
    if (!hasMonitor) return null;
  }
  const facing = scene
    .map(({ spec, transform }, index) => ({ index, spec, transform }))
    .filter(
      ({ spec, transform, index }) =>
        spec.type === "monitor" &&
        spec.stand !== "vesa" &&
        transform.rotationY === 0 &&
        canMove(index),
    );
  const z = Math.min(...facing.map((item) => item.transform.z));
  const row = facing
    .filter((item) => item.transform.z === z)
    .sort((a, b) => a.transform.x - b.transform.x);
  const moving = new Set(row.map(({ index }) => scene[index]));
  const others = fixed.filter(({ owner }) => !moving.has(owner));
  if (addingCase)
    return row.length ? makeRoomForCase(zones, spec, [preferred, turned], row, others, pads) : null;

  const manual = scene.some((item, index) => item.spec.type === "monitor" && !canMove(index));
  if (row.length || manual) {
    const target = row.length ? { ...preferred, z } : preferred;
    // Prefer the usual gap, but take a tighter free spot before moving a screen.
    const free =
      insertMonitor(main, target, [], spec, fixed, pads, MONITOR_GAP) ??
      insertMonitor(main, target, [], spec, fixed, pads);
    if (free) return free;
    const grouped = row.length && insertMonitor(main, target, row, spec, others, pads);
    if (grouped) return grouped;
  }
  // A fixed screen can be anywhere, including where its row cannot support another stand.
  if (hasArm || manual) {
    const transform = search([main], spec, preferred, fixed, pads);
    if (transform) return { transform, shifts: new Map() };
  }
  if (desk.shape !== "corner" || !wing) return null;
  const transform = search([wing], spec, { ...turned, z: wing.minZ }, fixed, pads);
  return transform && { transform, shifts: new Map() };
}

function studyPosition(desk: DeskSpec, main: RectMm, spec: ObjectSpec): Transform {
  const center = (main.minZ + main.maxZ) / 2;
  const [x, z] = STUDY[spec.type];
  // Keep the screen towards the rear on shallow arms. Shrinking its offset on a 600 mm
  // arm would leave 393 mm in front of the base for a 400 mm mat.
  const depth = main.maxZ - main.minZ;
  return {
    x: (x * desk.widthMm) / 1400,
    z: center + (z * (spec.type === "monitor" ? Math.max(depth, 700) : depth)) / 700,
    rotationY: 0,
  };
}

function nextMonitorX(
  spec: MonitorSpec,
  first: PlacedObject,
  scene: readonly PlacedObject[],
  zone: RectMm,
) {
  const { x, z } = first.transform;
  let left = x,
    right = x;
  let min = zone.minX,
    max = zone.maxX;
  for (const { owner, part } of obstacles(scene)) {
    const [a, b] = range(part, 1, 0);
    if (owner.spec.type === "monitor" && owner.transform.z === z) {
      left = Math.min(left, a);
      right = Math.max(right, b);
      continue;
    }
    if (part.maxY <= spec.heightMm - spec.panel.heightMm || part.minY >= spec.heightMm) continue;
    const [back, front] = range(part, 0, 1);
    if (back >= z + spec.panel.maxZ || front <= z + spec.panel.minZ) continue;
    if (b <= x) min = Math.max(min, b);
    if (a >= x) max = Math.min(max, a);
  }
  // Round the pitch up to the 10 mm grid while retaining the minimum gap.
  const onRight = max - right >= left - min;
  const pitch = (onRight ? right - x : x - left) + spec.widthMm / 2 + MONITOR_GAP;
  return x + (onRight ? 1 : -1) * Math.ceil(pitch / 10) * 10;
}

function naturalPosition(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
  chosen?: PlacedObject,
): Transform {
  const zones = deskFootprint(desk);
  const main = zones[0]!;
  const wing = zones[1];
  const target =
    spec.type === "monitor-arm" ? armTarget(main, spec, chosen) : studyPosition(desk, main, spec);
  const peers = scene.filter((item) => item.spec.type === spec.type);
  const first = peers[0];
  let zone = main;
  if (spec.type === "monitor" && first) {
    target.z = first.transform.z;
    if (wing && target.z > main.maxZ) zone = wing;
    target.x = nextMonitorX(spec, first, scene, zone);
  }
  const inset = spec.type === "monitor-arm" ? spec.base.widthMm / 2 : 0;
  const min = zone.minX + inset;
  const max = zone.maxX - inset;
  target.z = Math.max(zone.minZ, Math.min(zone.maxZ, target.z));
  target.x = Math.max(min, Math.min(max, target.x));

  // Stagger coincident copies along the row, including clamps on a full rear edge.
  const occupied = peers
    .filter(({ transform }) => Math.abs(transform.z - target.z) < 20)
    .map(({ transform }) => transform.x);
  const step = Math.min(40, (max - min) / (occupied.length + 1));
  for (let i = 0; i <= occupied.length; i++) {
    for (const x of [target.x + i * step, target.x - i * step]) {
      if (x >= min && x <= max && occupied.every((u) => Math.abs(u - x) >= step / 2))
        return { ...target, x };
    }
  }
  return target;
}

function fitAccessory(
  desk: DeskSpec,
  zones: readonly RectMm[],
  spec: ObjectSpec,
  preferred: Transform,
  fixed: readonly Obstacle[],
) {
  const straight = search(zones, spec, preferred, fixed, [], true);
  if (straight || desk.shape === "rect") return straight;
  return search(
    zones,
    spec,
    { ...preferred, rotationY: desk.orientation === "left" ? 90 : -90 },
    fixed,
    [],
    true,
  );
}

/** Single-object placement without changing parameters. */
export function placeObject(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
): Transform | null {
  const position = findPosition(desk, spec, scene);
  if (position || spec.type === "monitor-arm" || isAccessory(spec)) return position;
  const main = deskFootprint(desk)[0]!;
  return { x: 0, z: (main.minZ + main.maxZ) / 2, rotationY: 0 };
}

function findPosition(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
): Transform | null {
  const zones = deskFootprint(desk);
  const main = zones[0]!;
  if (spec.type === "monitor-arm") return fitArm(main, spec, scene)?.transform ?? null;
  const preferred = studyPosition(desk, main, spec);
  const fixed = obstacles(scene);
  if (isAccessory(spec)) return fitAccessory(desk, zones, spec, preferred, fixed);
  const pads = scene.filter((item) => item.spec.type === "mousepad");
  const rotationY = desk.shape === "corner" && desk.orientation === "left" ? 90 : -90;
  return (
    search(zones, spec, preferred, fixed, pads) ??
    search(zones, spec, { ...preferred, rotationY }, fixed, pads)
  );
}
