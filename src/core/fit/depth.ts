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

// Project the union once. A mounted display has only the panel, no saved stand.
function footprint({ id, parts }: FitObject) {
  return {
    id,
    minX: Math.min(...parts.map((p) => p.minX)),
    maxX: Math.max(...parts.map((p) => p.maxX)),
    depth: Math.max(...parts.map((p) => p.maxZ)) - Math.min(...parts.map((p) => p.minZ)),
  };
}

export function deskDepth({ desk, scene, settings }: FitContext): DeskDepthAlert[] {
  const monitors = scene.filter((o) => o.spec.type === "monitor").map(footprint);
  const keyboards = scene.filter((o) => o.spec.type === "keyboard").map(footprint);
  const marginMm = settings.depthMarginMm;
  const alerts: DeskDepthAlert[] = [];
  for (const [i, { minX, maxX, minZ, maxZ }] of strips(desk).entries()) {
    let worst: DeskDepthAlert | undefined;
    for (const m of monitors) {
      for (const k of keyboards) {
        // Only a shared run towards the user requires room for both footprints.
        const shared = Math.min(maxX, m.maxX, k.maxX) - Math.max(minX, m.minX, k.minX);
        if (shared <= ROUND_OFF) continue;
        const mm = m.depth + k.depth + marginMm - (maxZ - minZ);
        if (mm <= (worst?.mm ?? TOLERANCE_MM) + ROUND_OFF) continue;
        worst = {
          code: "deskDepth",
          severity: "error",
          monitorId: m.id,
          keyboardId: k.id,
          mm,
          marginMm,
          edge: i === 0 ? "main" : "wing",
          polygon: [
            [minX, maxZ],
            [maxX, maxZ],
            [maxX, maxZ + mm],
            [minX, maxZ + mm],
          ],
        };
      }
    }
    if (worst) alerts.push(worst);
  }
  return alerts;
}

export function viewingDistance({ desk, scene }: FitContext): ViewingDistanceAlert[] {
  const edges = strips(desk);
  const alerts: ViewingDistanceAlert[] = [];
  for (const { id, spec, parts } of scene) {
    if (spec.type !== "monitor") continue;
    const panel = parts.find((p) => p.role === "overhang")!;
    let gap = Infinity;
    for (const { minX, maxX, maxZ } of edges) {
      if (panel.maxX <= minX + ROUND_OFF || panel.minX >= maxX - ROUND_OFF) continue;
      if (panel.minX >= minX && panel.maxX <= maxX) {
        gap = Math.min(gap, maxZ - panel.maxZ);
        continue;
      }
      // At the notch the nearest point may lie between two rotated corners.
      const face = clipPolygon(
        clipPolygon(panel.corners, ([x]) => x - minX),
        ([x]) => maxX - x,
      );
      for (const [, z] of face) gap = Math.min(gap, maxZ - z);
    }
    const { diagonalIn } = spec;
    const targetMm = distances.find((d) => diagonalIn <= d.throughIn)!.mm;
    if (gap < -TOLERANCE_MM - ROUND_OFF || gap >= targetMm - TOLERANCE_MM - ROUND_OFF) continue;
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
