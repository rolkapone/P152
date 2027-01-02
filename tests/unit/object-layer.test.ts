import {
  InstancedMesh,
  Matrix4,
  Texture,
  Vector3,
  type EventDispatcher,
  type MeshStandardMaterial,
} from "three";
import { describe, expect, it, vi } from "vitest";
import {
  addObject,
  createSetup,
  toStudioConfig,
  validateCatalog,
  type Catalog,
  type SetupV1,
} from "../../src/core";
import { ObjectLayer } from "../../src/render/scene/objectLayer";
import { objectSample } from "../../src/render/scene/objectSamples";
import { connectSceneDesk, createSceneDeskStore, createSetupDocumentStore } from "../../src/state";
import { readCatalogFiles, testCatalog } from "./helpers/fixtures";

// Canvas artwork is exercised in the browser. Track real Three textures here without a DOM.
vi.mock("../../src/render/generators/artwork", () => ({ createArtwork: () => new Texture() }));

function fixture(name = "reference", catalog: Catalog = testCatalog()) {
  const document = createSetupDocumentStore();
  const scene = createSceneDeskStore();
  const disconnect = connectSceneDesk(document, scene);
  const initial = createSetup(catalog, {
    id: "00000000-0000-4000-8000-000000000999",
    name: "Test desk",
    now: "2026-10-31T10:00:00.000Z",
  })!;
  const layer = new ObjectLayer(
    catalog.materials,
    toStudioConfig(catalog.studio).lighting.contactShadow,
  );
  const draw = () => {
    const { objects, desk } = scene.getState();
    layer.update(objects, desk!.heightMm);
  };
  const replace = (setup: SetupV1) => {
    document.setState({ setup });
    draw();
  };
  const load = (name: string) => replace(objectSample(catalog, initial, name));
  document.getState().open(catalog, objectSample(catalog, initial, name));
  draw();
  const mesh = (name: string) => layer.root.getObjectByName(name) as InstancedMesh;
  const release = () => {
    disconnect();
    layer.dispose();
  };
  return { document, scene, layer, mesh, release, load, replace, draw };
}

function origins(mesh: InstancedMesh) {
  const matrix = new Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    return new Vector3()
      .setFromMatrixPosition(matrix)
      .multiplyScalar(1000)
      .toArray()
      .map(Math.round);
  });
}

describe("the object layer follows the document (US-008)", () => {
  it("UX-9 turns the front from +Z to +X around the exact edited centre", () => {
    const f = fixture("keyboard");
    const { setup, select, edit, previewEdit } = f.document.getState();
    select(setup!.objects[0]!.id);
    edit({ kind: "x", value: 703 });
    edit({ kind: "y", value: 211 });
    const matrix = new Matrix4();
    const front = () => {
      f.draw();
      const body = f.mesh("keyboard:body");
      expect(origins(body)).toEqual([[3, 740, 139]]);
      body.getMatrixAt(0, matrix);
      return new Vector3(0, 0, 1).transformDirection(matrix);
    };
    previewEdit({ kind: "rotation", value: 90 });
    expect(front().x).toBeCloseTo(1);
    previewEdit(null);
    expect(front().z).toBeCloseTo(1);
    edit({ kind: "rotation", value: 90 });
    expect(front().x).toBeCloseTo(1);
    f.release();
  });

  it("uses separate cabinet contacts, an unlit diffuser and three stand slots", () => {
    const f = fixture("empty");
    let serial = 0;
    f.document.setState({ nextObjectId: () => "00000000-0000-4000-8000-00000000000" + ++serial });
    const { add } = f.document.getState();
    for (const kind of ["speakers", "lamp", "controller-stand"] as const)
      expect(add(kind)).toBe("added");
    f.draw();
    expect(origins(f.mesh("object-contacts"))).toEqual([
      [-500, 740, -205],
      [500, 740, -205],
      [600, 740, 50],
      [-515, 740, 100],
    ]);
    expect((f.mesh("lamp:bulb").material as MeshStandardMaterial).emissiveIntensity).toBe(0);
    expect(f.layer.root.children).toHaveLength(4 + 3 + 3 + 1);
    expect(f.layer.root.children.every((child) => child instanceof InstancedMesh)).toBe(true);
    const setup = structuredClone(f.document.getState().setup!);
    setup.objects[1]!.params["on"] = true;
    setup.objects[2]!.params["showController"] = false;
    f.replace(setup);
    expect(
      (f.mesh("lamp:bulb").material as MeshStandardMaterial).emissiveIntensity,
    ).toBeGreaterThan(0);
    expect(f.mesh("controller-stand:accent")).toBeUndefined();
    f.release();
  });

  it("draws one metal mesh and follows the arm even when the saved stand pose changes", () => {
    const f = fixture("monitor");
    const { setup, catalog } = f.document.getState();
    const result = addObject(
      setup!,
      catalog!,
      "monitor-arm",
      "00000000-0000-4000-8000-000000000002",
      setup!.updatedAt,
      setup!.objects[0]!.id,
    );
    if (!result.ok) throw new Error(result.error);
    const [screen, arm] = result.value.objects;
    f.replace({
      ...result.value,
      objects: [
        { ...arm!, transform: { x: -355, z: -320, rotationY: 0 } },
        { ...screen!, transform: { x: -600, z: 120, rotationY: 90 } },
      ],
    });
    expect(f.layer.root.children).toHaveLength(3);
    expect(origins(f.mesh("monitor-arm:metal"))).toEqual([[-355, 740, -320]]);
    expect(f.mesh("monitor:stand")).toBeUndefined();
    expect(origins(f.mesh("monitor:screen"))).toEqual([[86, 740, -210]]);
    const geometry = f.mesh("monitor:screen").geometry;
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.max.y * 1000).toBeCloseTo(508.11, 2);
    // The rear plate reaches from 30 to 40 mm behind the pivot, even in a live turn.
    const checkClamp = () => {
      const mesh = f.mesh("monitor-arm:metal");
      const matrix = new Matrix4();
      mesh.getMatrixAt(0, matrix);
      const position = mesh.geometry.getAttribute("position");
      const back = Array.from(
        { length: 36 },
        (_, i) => new Vector3().fromBufferAttribute(position, 36 + i).applyMatrix4(matrix).z * 1000,
      );
      expect(Math.min(...back)).toBeCloseTo(-360);
      expect(Math.max(...back)).toBeCloseTo(-350);
    };
    checkClamp();
    const objects = f.scene.getState().objects;
    for (const degrees of [315, 270, 180, 0, 270]) {
      f.layer.rotate(0, 1, degrees, objects);
      checkClamp();
    }
    expect(origins(f.mesh("monitor:screen"))).toEqual([[-465, 740, 121]]);
    f.document.getState().select(arm!.id);
    f.document.getState().edit({ kind: "rotation", value: 270 });
    f.draw();
    checkClamp();
    expect(origins(f.mesh("monitor:screen"))).toEqual([[-465, 740, 121]]);
    f.release();
  });

  it("uses the study placement in both orders and raises every object with the desk", () => {
    const f = fixture();
    for (const order of ["reference", "reverse"]) {
      f.load(order);
      expect(origins(f.mesh("monitor:stand"))).toEqual([[45, 740, -220]]);
      expect(origins(f.mesh("pc-case:feet"))).toEqual([[-535, 740, -65]]);
      expect(origins(f.mesh("mousepad:surface"))).toEqual([[115, 740, 105]]);
      expect(origins(f.mesh("keyboard:body"))).toEqual([[45, 744, 120]]);
      expect(origins(f.mesh("mouse:body"))).toEqual([[395, 744, 110]]);
    }
    const { chooseDesk, resizeDesk } = f.document.getState();
    chooseDesk("custom");
    resizeDesk("height", 990);
    f.draw();
    expect(origins(f.mesh("keyboard:body"))).toEqual([[45, 994, 120]]);
    expect(origins(f.mesh("pc-case:body"))).toEqual([[-535, 990, -65]]);
    f.release();
  });

  it("instances four identical workstations including the 416 keys", () => {
    const f = fixture("twenty");
    expect(f.scene.getState().objects).toHaveLength(20);
    expect(f.layer.root.children).toHaveLength(14); // 13 material slots and one contact pass
    expect(f.mesh("keyboard:keycaps").count).toBe(416);
    expect(f.mesh("keyboard:keycaps").instanceColor).not.toBeNull();
    expect(origins(f.mesh("monitor:stand"))).toEqual([
      [-675, 744, -115],
      [-525, 744, 115],
      [525, 744, -115],
      [675, 744, 115],
    ]);
    expect(origins(f.mesh("pc-case:feet")).every((p) => p[1] === 740)).toBe(true);
    f.release();
  });

  it("keeps shape and artwork across moves, but honours slot overrides and discards invalid entries", () => {
    const f = fixture();
    const { geometry, material } = f.mesh("monitor:screen");
    const { material: body } = f.mesh("monitor:body");
    f.load("reverse");
    expect(f.mesh("monitor:screen").geometry).toBe(geometry);
    expect(f.mesh("monitor:screen").material).toBe(material);
    const setup = f.document.getState().setup!;
    f.replace({
      ...setup,
      objects: setup.objects.map((o) =>
        o.type === "monitor"
          ? { ...o, materials: { body: "mat.graphite" } }
          : { ...o, catalogVersion: 999 },
      ),
    });
    expect(f.scene.getState().objects).toHaveLength(1);
    expect(f.mesh("monitor:screen").geometry).toBe(geometry);
    expect(f.mesh("monitor:body").material).not.toBe(body);
    f.document.getState().fail();
    expect(f.scene.getState().objects).toHaveLength(0);
    f.release();
  });

  it("loads only the fixed samples and recognized catalog variants", () => {
    const f = fixture();
    for (const name of ["minimum", "maximum", "curved", "vesa"]) f.load(name);
    expect(f.mesh("monitor:stand")).toBeUndefined();
    for (const name of [
      "monitor",
      "monitor/maximum",
      "keyboard/65",
      "mouse/large",
      "mousepad/xxl",
      "pc-case/mini-itx",
    ]) {
      f.load(name);
      expect(f.scene.getState().objects).toHaveLength(1);
    }
    for (const name of ["constructor", "keyboard/500", "mouse/large/extra"])
      expect(() => f.load(name)).toThrow();
    f.release();
  });

  it("never interprets extra studio data in any object geometry, instance or material", () => {
    const files = readCatalogFiles();
    const changed = validateCatalog({
      ...files,
      studio: {
        ...(files.studio as object),
        segments: 999,
        width: 99999,
        fans: -1,
        objects: { keys: 0 },
        color: "#ff0000",
      },
    });
    if (!changed.ok) throw new Error("Expected additional studio annotations to be accepted");
    const a = fixture();
    const b = fixture("reference", changed.value);
    for (const child of a.layer.root.children) {
      const m = a.mesh(child.name);
      const n = b.mesh(child.name);
      expect(n.geometry.getAttribute("position").array).toEqual(
        m.geometry.getAttribute("position").array,
      );
      expect(n.instanceMatrix.array).toEqual(m.instanceMatrix.array);
      expect(n.instanceColor?.array).toEqual(m.instanceColor?.array);
      expect((n.material as MeshStandardMaterial).color).toEqual(
        (m.material as MeshStandardMaterial).color,
      );
    }
    a.release();
    b.release();
  });

  // CI under V8 coverage took 5,631 ms for 100 real rebuilds (#53). Give only this
  // endurance test a 10 s guard. Assertions are synchronous and independent of elapsed time.
  it("releases every shape, instance, texture and material on each of 100 remove cycles", () => {
    const f = fixture("empty");
    const models = [
      "monitor:screen",
      "pc-case:feet",
      "keyboard:body",
      "mouse:body",
      "mousepad:surface",
    ];
    for (let cycle = 1; cycle <= 100; cycle++) {
      f.load("reference");
      expect(
        models.filter((name) => f.mesh(name)?.count !== 1),
        `missing models on cycle ${cycle}`,
      ).toEqual([]);
      const resources = new Set<EventDispatcher<{ dispose: unknown }>>(
        f.layer.root.children
          .flatMap((object) => {
            const mesh = object as InstancedMesh;
            const paint = mesh.material as MeshStandardMaterial;
            return [mesh, mesh.geometry, paint, paint.map, paint.emissiveMap];
          })
          .filter((resource) => resource != null),
      );
      // Observe the same native events as the renderer, without wrapping thousands of methods.
      const counts = new Map<object, number>();
      const onDispose = ({ target }: { target: object }) => {
        counts.set(target, (counts.get(target) ?? 0) + 1);
      };
      for (const resource of resources) resource.addEventListener("dispose", onDispose);
      f.load("empty");
      for (const resource of resources) resource.removeEventListener("dispose", onDispose);
      const failures = [...resources].filter((resource) => counts.get(resource) !== 1);
      expect(
        failures.map((resource) => resource.constructor.name),
        `dispose count on cycle ${cycle}`,
      ).toEqual([]);
      expect(f.layer.root.children).toHaveLength(0);
    }
    f.release();
  }, 10_000);
});

it("UX-2 updates support in both directions for a dragged device or mat, keeping the contacts", () => {
  const f = fixture();
  const keyboard = f.mesh("keyboard:body");
  const contacts = f.mesh("object-contacts");
  const initial = contacts.instanceMatrix.array.slice();
  expect(origins(keyboard)).toEqual([[45, 744, 120]]);
  // Still 75 mm over the edge of the mat, then clear of it.
  f.layer.move(3, -1, -480, 150);
  expect(origins(keyboard)).toEqual([[-480, 744, 150]]);
  f.layer.move(3, -1, -560, 150);
  expect(origins(keyboard)).toEqual([[-560, 740, 150]]);
  expect(contacts.instanceMatrix.array).not.toEqual(initial);
  f.layer.move(3, -1, 45, 120);
  expect(contacts.instanceMatrix.array).toEqual(initial);
  f.layer.move(2, -1, -600, -200);
  expect(origins(keyboard)).toEqual([[45, 740, 120]]);
  f.layer.move(2, -1, 115, 105);
  expect(origins(keyboard)).toEqual([[45, 744, 120]]);
  expect(contacts.instanceMatrix.array).toEqual(initial);
  f.release();
});

it("UX-2 isolates one keyboard in the batch of twenty, including all of its keys", () => {
  const f = fixture("twenty");
  const keys = f.mesh("keyboard:keycaps");
  const before = origins(keys);
  const body = origins(f.mesh("keyboard:body"));
  const [, y, z] = body[1]!;
  f.layer.move(8, -1, -535, z!);
  const after = origins(keys);
  expect(origins(f.mesh("keyboard:body"))).toEqual(body.with(1, [-535, y!, z!]));
  expect(after.slice(0, 104)).toEqual(before.slice(0, 104));
  expect(after.slice(208)).toEqual(before.slice(208));
  expect(after.slice(104, 208)).toEqual(before.slice(104, 208).map(([x, y, z]) => [x! + 20, y, z]));
  f.release();
});
