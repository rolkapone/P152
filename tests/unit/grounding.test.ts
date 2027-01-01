import { InstancedMesh, Matrix4, Texture, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { createSetup, toStudioConfig } from "../../src/core";
import { ObjectLayer } from "../../src/render/scene/objectLayer";
import { connectSceneDesk, createSceneDeskStore, createSetupDocumentStore } from "../../src/state";
import { testCatalog } from "./helpers/fixtures";

// Canvas artwork is exercised in the browser.
vi.mock("../../src/render/generators/artwork", () => ({ createArtwork: () => new Texture() }));

type Type = Parameters<
  ReturnType<ReturnType<typeof createSetupDocumentStore>["getState"]>["add"]
>[0];

function fixture(...types: Type[]) {
  const catalog = testCatalog();
  const document = createSetupDocumentStore();
  const scene = createSceneDeskStore();
  const disconnect = connectSceneDesk(document, scene);
  const layer = new ObjectLayer(
    catalog.materials,
    toStudioConfig(catalog.studio).lighting.contactShadow,
  );
  const setup = createSetup(catalog, {
    id: "00000000-0000-4000-8000-000000000999",
    name: "Test desk",
    now: "2026-10-31T10:00:00.000Z",
  })!;
  let n = 0;
  document
    .getState()
    .open(catalog, setup, () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`);
  for (const type of types) expect(document.getState().add(type), type).toBe("added");
  const draw = () => layer.update(scene.getState().objects, scene.getState().desk!.heightMm);
  draw();
  /** Lowest drawn vertex of a type above the desktop, in mm. Contact shadows are not objects. */
  const gap = (type: Type) => {
    let low = Infinity;
    const matrix = new Matrix4();
    const point = new Vector3();
    layer.root.traverse((mesh) => {
      if (!(mesh instanceof InstancedMesh) || !mesh.name.startsWith(type + ":")) return;
      const position = mesh.geometry.getAttribute("position");
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        for (let v = 0; v < position.count; v++)
          low = Math.min(low, point.fromBufferAttribute(position, v).applyMatrix4(matrix).y);
      }
    });
    return low * 1000 - scene.getState().desk!.heightMm;
  };
  const index = (type: Type) => scene.getState().objects.findIndex((o) => o.spec.type === type);
  return {
    gap,
    index,
    draw,
    document,
    scene,
    move: (type: Type, x: number, z: number) => layer.move(index(type), -1, x, z),
    release() {
      disconnect();
      layer.dispose();
    },
  };
}

const standing = [
  "monitor",
  "speakers",
  "keyboard",
  "mouse",
  "mousepad",
  "lamp",
  "controller-stand",
  "pc-case",
] as const;

describe("everything stays on its surface", () => {
  it.each(standing)("%s rests on the desktop, before, during and after a move", (type) => {
    const f = fixture(type);
    expect(f.gap(type)).toBeCloseTo(0, 1);
    for (const [x, z] of [
      [-300, 100],
      [700, 350],
      [-700, -350],
      [0, 0],
    ] as const) {
      f.move(type, x, z);
      expect(f.gap(type), `${String(x)}, ${String(z)}`).toBeCloseTo(0, 1);
    }
    f.release();
  });

  it.each(standing.filter((type) => type !== "mousepad"))(
    "%s never sinks into the mat, even across its edge",
    (type) => {
      const f = fixture(type, "mousepad");
      const mat = f.scene.getState().objects[f.index("mousepad")]!;
      if (mat.spec.type !== "mousepad") throw new Error("mat");
      const { widthMm, heightMm } = mat.spec;
      const { x, z } = mat.transform;
      f.move(type, x, z);
      expect(f.gap(type), "inside").toBeCloseTo(heightMm, 1);
      f.move(type, x - widthMm / 2, z);
      expect(f.gap(type), "across the edge").toBeCloseTo(heightMm, 1);
      f.move(type, x - widthMm / 2 - 1000, z);
      expect(f.gap(type), "beside").toBeCloseTo(0, 1);
      f.release();
    },
  );
});
