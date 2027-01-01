import { Box3, Vector3 } from "three";
import { expect, it } from "vitest";
import { objectFootprint, objectSpec } from "../../src/core";
import { controllerStandGeometries } from "../../src/render/generators/controllerStand";
import { lampGeometries } from "../../src/render/generators/lamp";
import { speakersGeometries } from "../../src/render/generators/speakers";
import { testCatalog } from "./helpers/fixtures";
import { boundsOf, expectBounds, expectSlots } from "./helpers/objectGeometry";

const catalog = testCatalog();
const axis = new Vector3(0, 1, 0);

it.each([
  [150, 200, 260, 1000, 12],
  [90, 110, 150, 400, 0],
  [250, 300, 400, 1600, 30],
  [100, 130, 170, 1000, 12],
  [200, 260, 330, 1000, 12],
])(
  "keeps both %i × %i × %i cabinets on their own axes before rotating the pair",
  (width, depth, height, spacing, toeIn) => {
    const spec = objectSpec(
      catalog,
      "speakers.generic",
      width === 150 ? {} : { width, depth, height, spacing, toeIn },
    );
    if (spec?.type !== "speakers") throw new Error("Missing speakers");
    const slots = speakersGeometries(spec);
    expectSlots(spec, slots, 4, 4000);
    expect(slots).toHaveLength(4);
    const pose = { x: 70, z: -35, rotationY: 37 };
    const parts = objectFootprint(spec, pose);
    expect(parts).toHaveLength(2);
    for (const [i, part] of parts.entries()) {
      const sign = i ? 1 : -1;
      const center = (sign * spacing) / 2;
      const turn = (-sign * toeIn * Math.PI) / 180;
      const corners = [
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [width / 2, depth / 2],
        [-width / 2, depth / 2],
      ] as const;
      expect(part).toMatchObject({ role: "base", minY: 0, maxY: height });
      for (const [k, [x, z]] of corners.entries()) {
        const point = new Vector3(x, 0, z).applyAxisAngle(axis, turn);
        point.x += center;
        point.applyAxisAngle(axis, (37 * Math.PI) / 180);
        expect(part.corners[k]![0]).toBeCloseTo(pose.x + point.x, 5);
        expect(part.corners[k]![1]).toBeCloseTo(pose.z + point.z, 5);
      }
      const bounds = new Box3();
      for (const { geometry } of slots) {
        const positions = geometry.getAttribute("position");
        for (let j = 0; j < positions.count; j++) {
          const p = new Vector3().fromBufferAttribute(positions, j);
          if (p.x * sign <= 0) continue;
          p.x -= center / 1000;
          bounds.expandByPoint(p.applyAxisAngle(axis, -turn));
        }
      }
      expectBounds(bounds, { ...part, corners });
      expect(bounds.min.y).toBeCloseTo(0, 6);
    }
    slots.forEach((s) => s.geometry.dispose());
  },
);

it.each([
  [110, 100, 150],
  [80, 80, 100],
  [200, 180, 260],
])("keeps the stand at %i × %i × %i with and without the controller", (width, depth, height) => {
  for (const showController of [true, false]) {
    const spec = objectSpec(
      catalog,
      "controller-stand.generic",
      width === 110 && showController ? {} : { width, depth, height, showController },
    );
    if (spec?.type !== "controller-stand") throw new Error("Missing stand");
    const slots = controllerStandGeometries(spec);
    expectSlots(spec, slots, 3, 2000);
    expect(slots.some((s) => s.slot === "accent")).toBe(showController);
    const parts = objectFootprint(spec);
    expect(parts).toEqual([
      {
        role: "base",
        minY: 0,
        maxY: height,
        corners: [
          [-width / 2, -depth / 2],
          [width / 2, -depth / 2],
          [width / 2, depth / 2],
          [-width / 2, depth / 2],
        ],
      },
    ]);
    expectBounds(boundsOf(slots), parts[0]!);
    expect(boundsOf(slots).min.y).toBeCloseTo(0, 6);
    slots.forEach((s) => s.geometry.dispose());
  }
});

it.each([
  [160, 450, 140, 250],
  [100, 300, 80, 0],
  [220, 650, 220, 500],
])(
  "matches lamp base Ø%i, height %i, head Ø%i and reach %i",
  (baseDiameter, height, headDiameter, reach) => {
    const spec = objectSpec(
      catalog,
      "lamp.generic",
      height === 450 ? {} : { baseDiameter, height, headDiameter, reach },
    );
    if (spec?.type !== "lamp") throw new Error("Missing lamp");
    expect(spec.on).toBe(false);
    const slots = lampGeometries(spec);
    expectSlots(spec, slots, 3, 3000);
    expect(slots).toHaveLength(3);
    const parts = objectFootprint(spec);
    expect(parts.map((p) => p.role)).toEqual(
      reach ? ["base", "overhang", "overhang", "overhang"] : ["base", "overhang", "overhang"],
    );
    const r = baseDiameter / 2;
    const h = headDiameter / 2;
    expect(parts[0]).toMatchObject({
      minY: 0,
      corners: [
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ],
    });
    expect(parts.at(-1)).toMatchObject({
      minY: height - 60,
      maxY: height,
      corners: [
        [-reach - h, -h],
        [-reach + h, -h],
        [-reach + h, h],
        [-reach - h, h],
      ],
    });
    const body = slots.find((s) => s.slot === "body")!.geometry.getAttribute("position");
    let start = 0;
    for (const [index, part] of parts.slice(0, -1).entries()) {
      const count = index < 2 ? 96 : 12;
      const points = Array.from({ length: 3 * count }, () =>
        new Vector3().fromBufferAttribute(body, start++),
      );
      expectBounds(new Box3().setFromPoints(points), part);
    }
    expect(start).toBe(body.count);
    expectBounds(boundsOf(slots.filter((s) => s.slot !== "body")), parts.at(-1)!);
    expect(boundsOf(slots).min.y).toBeCloseTo(0, 6);
    slots.forEach((s) => s.geometry.dispose());
  },
);
