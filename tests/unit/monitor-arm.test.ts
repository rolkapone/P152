import { Box3, Vector3 } from "three";
import { expect, it } from "vitest";
import { objectFootprint, objectSpec } from "../../src/core";
import { mountedMonitor } from "../../src/core/geometry/monitorArm";
import { monitorArmGeometries } from "../../src/render/generators/monitorArm";
import { monitorGeometries } from "../../src/render/generators/monitor";
import { testCatalog } from "./helpers/fixtures";
import { boundsOf, expectBounds, expectSlots } from "./helpers/objectGeometry";

const catalog = testCatalog();
const clamp = { x: -355, z: -320, rotationY: 0 };

it.each([
  [400, 450, 30, 100],
  [250, 300, 15, 75],
  [500, 800, 80, 100],
])("matches the clamp, post, traverse, pivot and plate at H=%i R=%i T=%i", (h, r, t, vesa) => {
  const arm = objectSpec(
    catalog,
    "monitor-arm.generic",
    h === 400 ? {} : { poleHeight: h, reach: r, clampDeskThickness: t, vesa },
  );
  if (arm?.type !== "monitor-arm") throw new Error("Missing arm");
  const x = Math.sqrt(0.96) * r;
  const z = 0.2 * r;
  const y = h - 60;
  expect(arm.contact).toEqual({ x, y, z });
  expect(arm.vesaMm).toBe(vesa);
  const parts = objectFootprint(arm);
  expect(parts.filter((p) => p.role === "base")).toEqual([
    {
      role: "base",
      corners: [
        [-40, -30],
        [40, -30],
        [40, 30],
        [-40, 30],
      ],
      minY: 0,
      maxY: 10,
    },
  ]);
  expect(parts.slice(1).map(({ minY, maxY }) => [minY, maxY])).toEqual([
    [10, h],
    [y - 16, y + 16],
    [y - 16, y + 16],
    [y - 60, y + 60],
  ]);
  expect(parts[1]!.corners).toEqual([
    [-16, -16],
    [16, -16],
    [16, 16],
    [-16, 16],
  ]);
  expect(parts[3]!.corners[0]).toEqual([x - 16, z - 40]);
  expect(parts[4]!.corners).toEqual([
    [x - 60, z - 8],
    [x + 60, z - 8],
    [x + 60, z],
    [x - 60, z],
  ]);
  const slots = monitorArmGeometries(arm);
  expect(slots).toHaveLength(1);
  expect(expectSlots(arm, slots, 1, 2500)).toBe(444);
  const geometry = slots[0]!.geometry;
  const vertices = geometry.getAttribute("position");
  // Read back each solid from the merged, non-indexed slot (box 12, cylinder 96 triangles).
  let start = 0;
  function solid(triangles: number) {
    const points = Array.from({ length: 3 * triangles }, () =>
      new Vector3().fromBufferAttribute(vertices, start++),
    );
    return new Box3().setFromPoints(points);
  }
  expectBounds(solid(12), parts[0]!);
  const back = solid(12);
  expect(back.max.z * 1000).toBeCloseTo(-30);
  expect(back.min.y * 1000).toBeCloseTo(-t - 32);
  const jaw = solid(12);
  const screw = solid(96);
  const pad = solid(96);
  expect(pad.max.y * 1000).toBeCloseTo(-t);
  expect(screw.max.y).toBeCloseTo(pad.min.y);
  for (const piece of [jaw, screw, pad]) expect(piece.max.z * 1000 + 30).toBeLessThan(38);
  expectBounds(solid(96), parts[1]!);
  const beam = solid(12);
  expectBounds(beam, parts[2]!);
  const length = Math.hypot(x, z - 24);
  expect(beam.max.x * 1000).toBeCloseTo(x + (12 * (z - 24)) / length);
  expect(beam.max.z * 1000).toBeCloseTo(z - 24 + (12 * x) / length);
  expectBounds(solid(96), parts[3]!);
  expectBounds(solid(12), parts[4]!);
  expect(start).toBe(vertices.count);
  geometry.dispose();

  const display = objectSpec(
    catalog,
    "monitor.generic",
    h === 400
      ? {}
      : h === 250
        ? { diagonalIn: 19, depth: 15, bezel: 3 }
        : { diagonalIn: 49, ratio: "32:9", depth: 80, bezel: 15, curveRadius: 1000 },
  );
  if (display?.type !== "monitor") throw new Error("Missing monitor");
  const mounted = mountedMonitor(arm, clamp, display);
  const panel = objectFootprint(mounted.spec, mounted.transform);
  expect(panel).toHaveLength(1);
  expect(panel[0]!.role).toBe("overhang");
  expect(panel[0]!.minY).toBeGreaterThan(0);
  const meshes = monitorGeometries(mounted.spec);
  expect(meshes.map((m) => m.slot)).toEqual(["body", "screen"]);
  const bounds = boundsOf(meshes).translate(
    new Vector3(mounted.transform.x / 1000, 0, mounted.transform.z / 1000),
  );
  expectBounds(bounds, panel[0]!);
  expect(bounds.min.z * 1000).toBeCloseTo(clamp.z + z);
  expect(bounds.getCenter(new Vector3()).y * 1000).toBeCloseTo(y);
  if (h === 400) {
    expect(mounted.transform.x).toBeCloseTo(85.91, 2);
    expect(mounted.transform.z).toBe(-210);
    expect(bounds.max.y * 1000).toBeCloseTo(515.11, 2);
  }
  for (const mesh of meshes) mesh.geometry.dispose();
});
