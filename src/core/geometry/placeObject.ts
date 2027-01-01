/** Deterministic placement in the desk frame, in mm (US-010, ADR-3D-06). */
import type { DeskSpec } from "../catalog/desk";
import type { ObjectSpec } from "../catalog/object";
import type { Transform } from "../schema/setupV1";
import { deskFootprint, type PointMm, type RectMm } from "./deskFootprint";
import {
  objectFootprint,
  objectSupportHeightMm,
  type FootprintPart,
  type PlacedObject,
} from "./objectFootprint";

// Centres on the 1400 × 700 study. Scale on the main arm.
const STUDY: Record<ObjectSpec["type"], PointMm> = {
  monitor: [45, -220],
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

function obstacles(scene: readonly PlacedObject[]): Obstacle[] {
  return scene.flatMap((owner) => {
    const { spec, transform } = owner;
    const axes: PointMm[] = [
      [1, 0],
      [0, 1],
    ];
    if (transform.rotationY % 90 !== 0) {
      const angle = (transform.rotationY * Math.PI) / 180;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      axes.push([c, -s], [s, c]);
    }
    return objectFootprint(spec, transform, objectSupportHeightMm(owner, scene)).map((part) => ({
      owner,
      part,
      axes,
    }));
  });
}

/** A panel needs an unobstructed view along its own +Z, including on an L return. */
function blockedView(
  moving: FootprintPart,
  fixed: FootprintPart,
  rotationY: number,
  gap: number,
  line: (nx: number, nz: number, offset: number) => void,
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
  if (moving.role === "overhang" && fixed.role === "overhang") return overlaps;

  // Only a case entirely behind the screen can share its projected width.
  // Reverse the translation when the moving part is the screen.
  const sign = fixed.role === "overhang" ? 1 : -1;
  const fx = -nz * sign;
  const fz = nx * sign;
  const behind = range(fixed, fx, fz)[0] - range(moving, fx, fz)[1];
  line(fx, fz, behind);
  return (x: number, z: number) => overlaps(x, z) && fx * x + fz * z > behind + ROUND_OFF;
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
) {
  const moving = objectFootprint(spec, { x: 0, z: 0, rotationY: preferred.rotationY });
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
  // Screens must also clear each other's view. Compare the panel projections
  // along each screen's horizontal axis, even when the volumes are far apart.
  const blocked: ((x: number, z: number) => boolean)[] = [];
  const conflicts = moving.flatMap((part) =>
    fixed.map(({ owner, part: other, axes }) => {
      const panel = part.role === "overhang";
      const fixedPanel = other.role === "overhang";
      if (panel && fixedPanel) {
        const angles = new Set([preferred.rotationY, owner.transform.rotationY]);
        for (const angle of angles)
          blocked.push(blockedView(part, other, angle, angles.size === 1 ? panelGap : 0, line));
      } else if (panel && owner.spec.type === "pc-case") {
        blocked.push(blockedView(part, other, preferred.rotationY, 0, line));
      } else if (fixedPanel && spec.type === "pc-case") {
        blocked.push(blockedView(part, other, owner.transform.rotationY, 0, line));
      }
      const strips: Strip[] = axes.map(([nx, nz]) => {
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
    }),
  );
  const fits = (x: number, z: number) => {
    if (blocked.some((test) => test(x, z))) return false;
    // Both proposed orientations have axis-aligned edges. Each corner must be in the
    // union, not necessarily on the same arm. The removed corner reaches the outer edges.
    for (const part of moving)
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
    const candidate = { spec, transform: { x, z, rotationY: preferred.rotationY } };
    const lift = pads.length ? objectSupportHeightMm(candidate, pads) : 0;
    for (const { part, other, owner, strips } of conflicts) {
      if (part.maxY + lift <= other.minY + TOLERANCE || part.minY + lift >= other.maxY - TOLERANCE)
        continue;
      if (
        strips.some(([nx, nz, low, high]) => {
          const projection = nx * x + nz * z;
          return projection <= low + TOLERANCE || projection >= high - TOLERANCE;
        })
      )
        continue;
      // In reverse order, a new pad can lift a compatible device without translating it.
      if (spec.type === "mousepad" && objectSupportHeightMm(owner, [candidate]) >= spec.heightMm)
        continue;
      return false;
    }
    return true;
  };
  return { fits, edges: [...lines.values()] };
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
  const { fits, edges } = placementSpace(zones, spec, preferred, fixed, pads);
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

/** Plan the addition and any horizontal moves before committing a document change. */
export function planAddition(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
): PlacementPlan | null {
  const hasMonitor = scene.some((item) => item.spec.type === "monitor");
  const addingCase = spec.type === "pc-case" && hasMonitor;
  const addingScreen =
    spec.type === "monitor" && (hasMonitor || scene.some((item) => item.spec.type === "pc-case"));
  if (!addingCase && !addingScreen)
    return { transform: placeObject(desk, spec, scene), shifts: new Map() };

  const zones = deskFootprint(desk);
  const main = zones[0]!;
  const wing = zones[1];
  const pads = scene.filter((item) => item.spec.type === "mousepad");
  const fixed = obstacles(scene);
  const rotationY = desk.shape === "corner" && desk.orientation === "left" ? 90 : -90;
  const preferred = studyPosition(desk, main, spec);
  const turned = { ...preferred, rotationY };
  if (addingCase || !hasMonitor) {
    const straight = search(zones, spec, preferred, fixed, pads, addingCase);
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
    .filter(({ spec, transform }) => spec.type === "monitor" && transform.rotationY === 0);
  const z = Math.min(...facing.map((item) => item.transform.z));
  const row = facing
    .filter((item) => item.transform.z === z)
    .sort((a, b) => a.transform.x - b.transform.x);
  const moving = new Set(row.map(({ index }) => scene[index]));
  const others = fixed.filter(({ owner }) => !moving.has(owner));
  if (addingCase)
    return row.length ? makeRoomForCase(zones, spec, [preferred, turned], row, others, pads) : null;

  if (row.length) {
    const target = { ...preferred, z };
    // Prefer the usual gap, but take a tighter free spot before moving a screen.
    const free =
      insertMonitor(main, target, [], spec, fixed, pads, MONITOR_GAP) ??
      insertMonitor(main, target, [], spec, fixed, pads);
    if (free) return free;
    const grouped = insertMonitor(main, target, row, spec, others, pads);
    if (grouped) return grouped;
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

/** Single-object placement, including the original centre fallback. */
export function placeObject(
  desk: DeskSpec,
  spec: ObjectSpec,
  scene: readonly PlacedObject[],
): Transform {
  const zones = deskFootprint(desk);
  const main = zones[0]!;
  const preferred = studyPosition(desk, main, spec);
  const fixed = obstacles(scene);
  const pads = scene.filter((item) => item.spec.type === "mousepad");
  const rotationY = desk.shape === "corner" && desk.orientation === "left" ? 90 : -90;
  return (
    search(zones, spec, preferred, fixed, pads) ??
    search(zones, spec, { ...preferred, rotationY }, fixed, pads) ?? {
      x: 0,
      z: (main.minZ + main.maxZ) / 2,
      rotationY: 0,
    }
  );
}
