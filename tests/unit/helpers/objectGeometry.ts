import { Box3, Vector3 } from "three";
import { expect } from "vitest";
import type { FootprintPart, ObjectSpec } from "../../../src/core";
import type { SlotGeometry } from "../../../src/render/generators/parts";

/** At zero rotation compare all six extrema, not just the dimensions. */
export function expectBounds(bounds: Box3, part: FootprintPart) {
  const xs = part.corners.map(([x]) => x);
  const zs = part.corners.map(([, z]) => z);
  const expected = [
    Math.min(...xs),
    part.minY,
    Math.min(...zs),
    Math.max(...xs),
    part.maxY,
    Math.max(...zs),
  ];
  const actual = [...bounds.min.toArray(), ...bounds.max.toArray()];
  for (const [i, mm] of expected.entries()) {
    expect(Math.abs(actual[i]! * 1000 - mm), `${part.role} extremum ${i}`).toBeLessThanOrEqual(1);
  }
}

export function boundsOf(slots: SlotGeometry[]): Box3 {
  const bounds = new Box3();
  for (const { geometry, instances } of slots) {
    if (instances) {
      const positions = geometry.getAttribute("position");
      const point = new Vector3();
      for (const { matrix } of instances) {
        for (let i = 0; i < positions.count; i++) {
          bounds.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(matrix));
        }
      }
      continue;
    }
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox!);
  }
  return bounds;
}

/** Mesh budget before shadows. Runtime draw calls are collected separately by the E2E probe. */
export function expectSlots(
  spec: ObjectSpec,
  slots: SlotGeometry[],
  maxMeshes: number,
  maxTriangles: number,
) {
  expect(new Set(slots.map((s) => s.slot)).size).toBe(slots.length);
  expect(slots.length).toBeLessThanOrEqual(maxMeshes);
  let triangles = 0;
  for (const { slot, geometry, instances } of slots) {
    expect(Object.hasOwn(spec.materials, slot)).toBe(true);
    for (const key of ["position", "normal", "uv"]) {
      expect(geometry.getAttribute(key).array.every(Number.isFinite), `${slot} ${key}`).toBe(true);
    }
    const count = geometry.index?.count ?? geometry.getAttribute("position").count;
    expect(count).toBeGreaterThan(0);
    expect(count % 3).toBe(0);
    triangles += (count / 3) * (instances?.length ?? 1);
  }
  expect(triangles).toBeLessThanOrEqual(maxTriangles);
  return triangles;
}
