import { clipPolygon } from "../geometry/clipPolygon";
import { deskFootprint, type PointMm, type RectMm } from "../geometry/deskFootprint";
import { TOLERANCE_MM } from "../geometry/sat";
import { ROUND_OFF, type FitContext, type FitObject } from "./scene";

export interface DeskDepthAlert {
  readonly code: "deskDepth";
  readonly severity: "error";
  readonly monitorId: string;
  readonly keyboardId: string;
  readonly mm: number;
  readonly marginMm: number;
  readonly edge: "main" | "wing";
  readonly polygon: readonly PointMm[];
}

export interface ViewingDistanceAlert {
  readonly code: "viewingDistance";
  readonly severity: "info";
  readonly objectId: string;
  readonly diagonalIn: number;
  readonly mm: number;
  readonly targetMm: number;
}

// Product guidance, independent of personal clearance settings.
const distances = [
  { throughIn: 24, mm: 450 },
  { throughIn: 32, mm: 500 },
  { throughIn: Infinity, mm: 600 },
];

/** Split the L into strips running from the back to each distinct front edge. */
function strips(desk: FitContext["desk"]): RectMm[] {
  const top = deskFootprint(desk);
  const main = top[0]!,
    wing = top[1];
  if (!wing) return [main];
  return [
    wing.maxX === main.maxX ? { ...main, maxX: wing.minX } : { ...main, minX: wing.maxX },
    { ...wing, minZ: main.minZ },
  ];
}

const tolerance = TOLERANCE_MM + ROUND_OFF;

function footprint({ id, parts }: FitObject) {
  return {
    id,
    parts,
    minX: Math.min(...parts.map((p) => p.minX)),
    maxX: Math.max(...parts.map((p) => p.maxX)),
  };
}

// Project only the shared strip. Treat the panel and stand as one union there.
function depthIn(parts: FitObject["parts"], left: number, right: number) {
  let back = Infinity,
    front = -Infinity;
  for (const part of parts) {
    if (Math.min(right, part.maxX) - Math.max(left, part.minX) <= tolerance) continue;
    let points = part.corners;
    if (part.minX < left) points = clipPolygon(points, ([x]) => x - left);
    if (part.maxX > right) points = clipPolygon(points, ([x]) => right - x);
    for (const [, z] of points) {
      back = Math.min(back, z);
      front = Math.max(front, z);
    }
  }
  return front - back;
}

export function deskDepth({ desk, scene, settings }: FitContext): DeskDepthAlert[] {
  const monitors = scene.filter((o) => o.spec.type === "monitor").map(footprint);
  const keyboards = scene.filter((o) => o.spec.type === "keyboard").map(footprint);
  const marginMm = settings.depthMarginMm;
  const edges = strips(desk);
  const worst: (DeskDepthAlert | undefined)[] = [];
  for (const m of monitors) {
    for (const k of keyboards) {
      // One limiting edge per pair, then one determining pair per extension.
      let shortage = TOLERANCE_MM,
        edge = -1;
      for (const [i, strip] of edges.entries()) {
        const left = Math.max(strip.minX, m.minX, k.minX);
        const right = Math.min(strip.maxX, m.maxX, k.maxX);
        if (right - left <= tolerance) continue;
        const required = depthIn(m.parts, left, right) + depthIn(k.parts, left, right) + marginMm;
        const mm = required - (strip.maxZ - strip.minZ);
        if (mm > shortage + ROUND_OFF) {
          shortage = mm;
          edge = i;
        }
      }
      if (edge < 0 || shortage <= (worst[edge]?.mm ?? 0) + ROUND_OFF) continue;
      const { minX, maxX, maxZ } = edges[edge]!;
      worst[edge] = {
        code: "deskDepth",
        severity: "error",
        monitorId: m.id,
        keyboardId: k.id,
        mm: shortage,
        marginMm,
        edge: edge === 0 ? "main" : "wing",
        polygon: [
          [minX, maxZ],
          [maxX, maxZ],
          [maxX, maxZ + shortage],
          [minX, maxZ + shortage],
        ],
      };
    }
  }
  return worst.filter((a) => a !== undefined);
}

// Corners 2 and 3 form the front face. Its nearest point may be at the notch.
function faceGap(a: PointMm, b: PointMm, { minX, maxX, maxZ }: RectMm) {
  const [near, far] = a[1] >= b[1] ? [a, b] : [b, a];
  if (Math.max(a[0], b[0]) <= minX + tolerance || Math.min(a[0], b[0]) >= maxX - tolerance)
    return Infinity;
  const x = Math.max(minX, Math.min(maxX, near[0]));
  if (x === near[0]) return maxZ - near[1];
  const t = (x - near[0]) / (far[0] - near[0]);
  return maxZ - (near[1] + t * (far[1] - near[1]));
}

export function viewingDistance({ desk, scene }: FitContext): ViewingDistanceAlert[] {
  const edges = strips(desk);
  const alerts: ViewingDistanceAlert[] = [];
  for (const { id, spec, parts } of scene) {
    if (spec.type !== "monitor") continue;
    const { corners } = parts.find((p) => p.role === "overhang")!;
    let gap = Infinity;
    for (const edge of edges) gap = Math.min(gap, faceGap(corners[2]!, corners[3]!, edge));
    const { diagonalIn } = spec;
    const targetMm = distances.find((d) => diagonalIn <= d.throughIn)!.mm;
    if (gap < -tolerance || gap >= targetMm - tolerance) continue;
    alerts.push({
      code: "viewingDistance",
      severity: "info",
      objectId: id,
      diagonalIn,
      mm: Math.max(0, gap),
      targetMm,
    });
  }
  return alerts;
}
