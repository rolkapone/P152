/** Scene-owned resources. Identical objects share one instanced draw per material slot. */
import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Vector3,
  type MeshStandardMaterial,
  type Texture,
} from "three";
import {
  objectSupportHeightMm,
  cabinetPoses,
  type Material,
  type ObjectSpec,
  type PlacedObject,
  type StudioConfig,
} from "../../core";
import { createArtwork } from "../generators/artwork";
import { controllerStandGeometries } from "../generators/controllerStand";
import { lampGeometries } from "../generators/lamp";
import { speakersGeometries } from "../generators/speakers";
import { keyboardGeometries } from "../generators/keyboard";
import { monitorGeometries } from "../generators/monitor";
import { monitorArmGeometries } from "../generators/monitorArm";
import { mouseGeometries } from "../generators/mouse";
import { matGeometries } from "../generators/mousepad";
import { caseGeometries } from "../generators/pcCase";
import type { SlotGeometry } from "../generators/parts";
import { DEG2RAD, mmToM } from "../math/units";
import { createContactMaterial } from "./contactMaterial";
import { createMaterial } from "./materials";

type Release = () => void;
type Contact = StudioConfig["lighting"]["contactShadow"];
type Materials = ReadonlyMap<string, Material>;

/** Acquire replacements before releasing old references, including on a placement-only edit. */
class Pool<T> {
  private readonly entries = new Map<string, { resource: T; refs: number }>();
  constructor(private readonly free: (resource: T) => void) {}

  take(releases: Release[], key: string, create: () => T): T {
    const entry = this.entries.get(key) ?? { resource: create(), refs: 0 };
    entry.refs++;
    this.entries.set(key, entry);
    releases.push(() => {
      if (--entry.refs === 0) {
        this.entries.delete(key);
        this.free(entry.resource);
      }
    });
    return entry.resource;
  }
}

function geometries(spec: ObjectSpec): SlotGeometry[] {
  switch (spec.type) {
    case "speakers":
      return speakersGeometries(spec);
    case "controller-stand":
      return controllerStandGeometries(spec);
    case "lamp":
      return lampGeometries(spec);
    case "monitor":
      return monitorGeometries(spec);
    case "monitor-arm":
      return monitorArmGeometries(spec);
    case "pc-case":
      return caseGeometries(spec);
    case "keyboard":
      return keyboardGeometries(spec);
    case "mouse":
      return mouseGeometries(spec);
    case "mousepad":
      return matGeometries(spec);
  }
}

function finish(catalog: Materials, entry: Material, effect: string, image?: Texture) {
  // Keep the black matte finish. The studio rim catches only the grazing edge.
  const paint =
    effect === "mouse-body" && entry.id === "mat.matte-black"
      ? createMaterial({
          ...entry,
          sheen: 0.18,
          sheenRoughness: 0.64,
          sheenColor: catalog.get("mat.light-grey")?.baseColor ?? entry.baseColor,
        })
      : createMaterial(entry);
  if (effect === "mouse-accent") {
    paint.emissive.copy(paint.color);
    paint.emissiveIntensity = 0.85;
  }
  if (effect === "keycaps") paint.color.setScalar(1); // Colours come from the instances.
  if (effect === "bulb-off") {
    paint.emissiveIntensity = 0;
    paint.color.set("#fff1da");
  }
  if (image) {
    if (entry.emissive) {
      paint.emissiveMap = image;
      paint.emissiveIntensity *= effect === "screen" ? 0.95 / 0.55 : 0.6;
    } else paint.map = image;
  }
  if (paint.transparent) paint.depthWrite = false;
  return paint;
}

interface Batch {
  spec: ObjectSpec;
  poses: Matrix4[];
}

/** Group only equal, fully resolved specifications, independent of input parameter order. */
function batches(objects: readonly PlacedObject[], deskHeightMm: number): Batch[] {
  const groups = new Map<string, Batch>();
  for (const item of objects) {
    const { spec, transform } = item;
    const key = JSON.stringify(spec);
    const group = groups.get(key) ?? { spec, poses: [] };
    const y = deskHeightMm + objectSupportHeightMm(item, objects);
    group.poses.push(
      new Matrix4()
        .makeRotationY(transform.rotationY * DEG2RAD)
        .setPosition(mmToM(transform.x), mmToM(y), mmToM(transform.z)),
    );
    groups.set(key, group);
  }
  return [...groups.values()];
}

function addContacts(batch: Batch, planes: Matrix4[], lift: number) {
  const { spec, poses } = batch;
  if (spec.type === "mousepad" || spec.type === "monitor-arm") return;
  const base = spec.type === "monitor" ? spec.base : spec;
  if (!base) return;
  const { widthMm: w, depthMm: d } = base;
  const shadow = (pose: Matrix4, width: number, depth: number, x = 0, z = 0, turn = 0) => {
    const local = new Matrix4()
      .makeRotationY(turn)
      .setPosition(mmToM(x), lift, mmToM(z))
      .scale(new Vector3(mmToM(width), 1, mmToM(depth)));
    planes.push(local.premultiply(pose));
  };
  for (const pose of poses) {
    if (spec.type === "speakers") {
      for (const { x, turn } of cabinetPoses(spec)) shadow(pose, w * 1.3, d * 1.3, x, 0, turn);
      continue;
    }
    shadow(pose, w * 1.3, d * 1.3);
    if (spec.type === "pc-case") {
      for (const x of [26 - w / 2, w / 2 - 26])
        for (const z of [30 - d / 2, d / 2 - 30]) shadow(pose, 62, 54, x, z);
    }
  }
}

export class ObjectLayer {
  readonly root = new Group();
  private readonly shapes = new Pool<SlotGeometry[]>((slots) =>
    slots.forEach((s) => s.geometry.dispose()),
  );
  private readonly paints = new Pool<MeshStandardMaterial>((paint) => paint.dispose());
  private readonly images = new Pool<Texture>((image) => image.dispose());
  private readonly shadows = new Pool<ReturnType<typeof createContactMaterial>>(
    ({ material, texture }) => {
      material.dispose();
      texture.dispose();
    },
  );
  private releases: Release[] = [];

  constructor(
    private readonly catalog: Materials,
    private readonly contact: Contact,
  ) {
    this.root.name = "objects";
  }

  private slot(batch: Batch, part: SlotGeometry, releases: Release[]) {
    const { spec, poses } = batch;
    const { slot, geometry, instances, artwork } = part;
    const entry = this.catalog.get(spec.materials[slot]!)!;
    const image = artwork
      ? this.images.take(releases, artwork, () => createArtwork(artwork))
      : undefined;
    const effect =
      spec.type === "lamp" && slot === "bulb" && !spec.on
        ? "bulb-off"
        : (artwork ?? (instances ? "keycaps" : spec.type === "mouse" ? "mouse-" + slot : ""));
    const paint = this.paints.take(releases, entry.id + "/" + effect, () =>
      finish(this.catalog, entry, effect, image),
    );
    const mesh = new InstancedMesh(geometry, paint, poses.length * (instances?.length ?? 1));
    releases.push(() => mesh.dispose());
    mesh.name = spec.type + ":" + slot;
    mesh.castShadow = mesh.receiveShadow = !paint.transparent && !artwork;
    const matrix = new Matrix4();
    const color = new Color();
    let i = 0;
    for (const pose of poses) {
      if (!instances) {
        mesh.setMatrixAt(i++, pose);
        continue;
      }
      for (const key of instances) {
        const material = this.catalog.get(spec.materials[key.colorSlot]!)!;
        mesh.setMatrixAt(i, matrix.multiplyMatrices(pose, key.matrix));
        mesh.setColorAt(i++, color.set(material.baseColor));
      }
    }
    mesh.computeBoundingSphere();
    return mesh;
  }

  update(objects: readonly PlacedObject[], deskHeightMm: number) {
    const releases: Release[] = [];
    const meshes: InstancedMesh[] = [];
    const planes: Matrix4[] = [];
    try {
      for (const batch of batches(objects, deskHeightMm)) {
        const shapeKey = JSON.stringify({ ...batch.spec, materials: undefined });
        const parts = this.shapes.take(releases, shapeKey, () => geometries(batch.spec));
        for (const part of parts) meshes.push(this.slot(batch, part, releases));
        addContacts(batch, planes, this.contact.liftY * 0.3);
      }
      if (planes.length) {
        const { material } = this.shadows.take(releases, "shadow", () =>
          createContactMaterial(this.contact.opacity),
        );
        const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        const shadows = new InstancedMesh(plane, material, planes.length);
        releases.push(() => {
          shadows.dispose();
          plane.dispose();
        });
        shadows.name = "object-contacts";
        shadows.renderOrder = 1;
        planes.forEach((pose, i) => shadows.setMatrixAt(i, pose));
        shadows.computeBoundingSphere();
        meshes.push(shadows);
      }
    } catch (error) {
      releases.forEach((release) => release());
      throw error;
    }
    this.dispose();
    this.releases = releases;
    if (meshes.length) this.root.add(...meshes);
  }

  dispose() {
    this.root.clear();
    for (const release of this.releases) release();
    this.releases = [];
  }
}
