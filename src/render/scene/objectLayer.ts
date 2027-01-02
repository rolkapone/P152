/** Scene-owned resources. Identical objects share one instanced draw per material slot. */
import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Vector3,
  type MeshStandardMaterial,
  type Raycaster,
  type Intersection,
  type Texture,
} from "three";
import {
  localBases,
  objectRestHeightMm,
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
  owners: number[];
}

/** Group only equal, fully resolved specifications, independent of input parameter order. */
function batches(objects: readonly PlacedObject[], deskHeightMm: number): Batch[] {
  const groups = new Map<string, Batch>();
  for (const [index, item] of objects.entries()) {
    const { spec, transform } = item;
    // A clamp and its moving metal share one draw, with an independent swivel per arm.
    const key = spec.type === "monitor-arm" ? "arm:" + index : JSON.stringify(spec);
    const group: Batch = groups.get(key) ?? { spec, poses: [], owners: [] };
    group.owners.push(index);
    const y = deskHeightMm + objectRestHeightMm(item, objects);
    group.poses.push(
      new Matrix4()
        .makeRotationY(spec.type === "monitor-arm" ? 0 : transform.rotationY * DEG2RAD)
        .setPosition(mmToM(transform.x), mmToM(y), mmToM(transform.z)),
    );
    groups.set(key, group);
  }
  return [...groups.values()];
}

function addContacts(batch: Batch, planes: Matrix4[], owners: number[], lift: number) {
  const { spec, poses } = batch;
  if (spec.type === "mousepad" || spec.type === "monitor-arm") return;
  const base = spec.type === "monitor" ? spec.base : spec;
  if (!base) return;
  const { widthMm: w, depthMm: d } = base;
  const shadow = (
    owner: number,
    pose: Matrix4,
    width: number,
    depth: number,
    x = 0,
    z = 0,
    turn = 0,
  ) => {
    const local = new Matrix4()
      .makeRotationY(turn)
      .setPosition(mmToM(x), lift, mmToM(z))
      .scale(new Vector3(mmToM(width), 1, mmToM(depth)));
    planes.push(local.premultiply(pose));
    owners.push(owner);
  };
  for (const [index, pose] of poses.entries()) {
    const owner = batch.owners[index]!;
    if (spec.type === "speakers") {
      for (const { x, turn } of cabinetPoses(spec))
        shadow(owner, pose, w * 1.3, d * 1.3, x, 0, turn);
      continue;
    }
    shadow(owner, pose, w * 1.3, d * 1.3);
    if (spec.type === "pc-case") {
      for (const x of [26 - w / 2, w / 2 - 26])
        for (const z of [30 - d / 2, d / 2 - 30]) shadow(owner, pose, 62, 54, x, z);
    }
  }
}

// Absolute offsets from the original instance buffer avoid drift on repeated previews.
function instanceRange(mesh: InstancedMesh, start: number, count: number) {
  const attr = mesh.instanceMatrix;
  const end = (start + count) * 16;
  const base = attr.array.slice(start * 16, end);
  return (x: number, y: number, z: number, turn = 0, cx = 0, cz = 0) => {
    if (turn) {
      const c = Math.cos(turn),
        s = Math.sin(turn);
      for (let p = start * 16, i = 0; p < end; p += 4, i += 4) {
        const origin = i % 16 === 12;
        const u = base[i]! - (origin ? cx : 0),
          v = base[i + 2]! - (origin ? cz : 0);
        attr.array[p] = u * c + v * s + (origin ? x + cx : 0);
        attr.array[p + 2] = v * c - u * s + (origin ? z + cz : 0);
        if (origin) attr.array[p + 1] = base[i + 1]! + y;
      }
    } else {
      attr.array.set(base, start * 16);
      for (let p = start * 16 + 12, i = 12; p < end; p += 16, i += 16) {
        attr.array[p] = base[i]! + x;
        attr.array[p + 1] = base[i + 1]! + y;
        attr.array[p + 2] = base[i + 2]! + z;
      }
    }
    attr.needsUpdate = true;
  };
}

function placement(item: PlacedObject, objects: readonly PlacedObject[]) {
  const { spec, transform } = item;
  const bases = localBases(item);
  const support = objectRestHeightMm(item, objects, bases);
  const ranges: ReturnType<typeof instanceRange>[] = [];
  const current = { ...transform };
  return {
    spec,
    transform: current,
    ranges,
    bases,
    support,
    translate(x: number, z: number, height: number, rotation = current.rotationY) {
      if (
        x === current.x &&
        z === current.z &&
        height === this.support &&
        rotation === current.rotationY
      )
        return;
      current.x = x;
      current.z = z;
      this.support = height;
      const dx = mmToM(x - transform.x),
        dy = mmToM(height - support),
        dz = mmToM(z - transform.z);
      current.rotationY = rotation;
      for (const apply of ranges)
        apply(
          dx,
          dy,
          dz,
          (rotation - transform.rotationY) * DEG2RAD,
          mmToM(transform.x),
          mmToM(transform.z),
        );
    },
  };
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
  private owners = new Map<InstancedMesh, number[]>();
  private rows: ReturnType<typeof placement>[] = [];
  private readonly hits: Intersection[] = [];
  private height = 0;

  pick(ray: Raycaster) {
    this.hits.length = 0;
    for (const mesh of this.owners.keys()) mesh.raycast(ray, this.hits);
    let nearest = Infinity,
      index = -1;
    for (const hit of this.hits) {
      if (hit.distance >= nearest) continue;
      nearest = hit.distance;
      const mesh = hit.object as InstancedMesh;
      const owners = this.owners.get(mesh)!;
      index = owners[Math.floor((hit.instanceId! * owners.length) / mesh.count)]!;
    }
    return index;
  }

  pose(index: number) {
    return this.rows[index]!;
  }

  /** Touch only the moving instance, its dependent screen, or equipment resting on a moving pad. */
  move(index: number, child: number, x: number, z: number) {
    const item = this.rows[index]!;
    const screen = this.rows[child];
    if (screen)
      screen.translate(
        screen.transform.x + (x - item.transform.x),
        screen.transform.z + (z - item.transform.z),
        0,
      );
    item.translate(x, z, item.support);
    if (item.spec.type === "mousepad") {
      for (const row of this.rows) {
        if (row.bases.length)
          row.translate(
            row.transform.x,
            row.transform.z,
            objectRestHeightMm(row, this.rows, row.bases),
          );
      }
    } else if (item.bases.length) {
      item.translate(x, z, objectRestHeightMm(item, this.rows, item.bases));
    }
  }

  rotate(index: number, child: number, rotation: number, origin: readonly PlacedObject[]) {
    const row = this.rows[index]!,
      pose = origin[index]!.transform;
    const screen = this.rows[child];
    if (screen) {
      const source = origin[child]!.transform;
      const turn = (rotation - pose.rotationY) * DEG2RAD,
        c = Math.cos(turn),
        s = Math.sin(turn);
      const x = source.x - pose.x,
        z = source.z - pose.z;
      screen.translate(pose.x + x * c + z * s, pose.z + z * c - x * s, 0, rotation);
    }
    row.translate(pose.x, pose.z, row.support, rotation);
    row.bases = localBases(row);
    this.move(index, -1, pose.x, pose.z);
  }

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
    if (
      deskHeightMm === this.height &&
      objects.length === this.rows.length &&
      objects.every(
        ({ spec, transform }, i) =>
          spec === this.rows[i]!.spec && transform.rotationY === this.rows[i]!.transform.rotationY,
      )
    ) {
      for (const [i, item] of objects.entries()) {
        this.rows[i]!.translate(
          item.transform.x,
          item.transform.z,
          objectRestHeightMm(item, objects, this.rows[i]!.bases),
        );
      }
      return;
    }
    const rows = objects.map((item) => placement(item, objects));
    const owners = new Map<InstancedMesh, number[]>();
    const contacts: number[] = [];
    const releases: Release[] = [];
    const meshes: InstancedMesh[] = [];
    const planes: Matrix4[] = [];
    try {
      for (const batch of batches(objects, deskHeightMm)) {
        const shapeKey = JSON.stringify({
          ...batch.spec,
          materials: undefined,
          arm: batch.spec.type === "monitor-arm" ? batch.owners[0] : undefined,
        });
        const parts = this.shapes.take(releases, shapeKey, () => geometries(batch.spec));
        for (const part of parts) {
          const swivel = part.swivel;
          const initial = objects[batch.owners[0]!]!.transform.rotationY * DEG2RAD;
          swivel?.(initial);
          const mesh = this.slot(batch, part, releases);
          meshes.push(mesh);
          owners.set(mesh, batch.owners);
          const stride = mesh.count / batch.owners.length;
          batch.owners.forEach((owner, i) => {
            const apply = instanceRange(mesh, i * stride, stride);
            rows[owner]!.ranges.push(
              swivel
                ? (x, y, z, turn = 0) => {
                    swivel(initial + turn);
                    apply(x, y, z);
                  }
                : apply,
            );
          });
        }
        addContacts(batch, planes, contacts, this.contact.liftY * 0.3);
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
        contacts.forEach((owner, i) => rows[owner]!.ranges.push(instanceRange(shadows, i, 1)));
        meshes.push(shadows);
      }
    } catch (error) {
      releases.forEach((release) => release());
      throw error;
    }
    this.dispose();
    this.height = deskHeightMm;
    this.rows = rows;
    this.owners = owners;
    // Keep a conservative broad phase across all translations on the largest desk.
    for (const mesh of meshes) mesh.boundingSphere!.radius += 5;
    this.releases = releases;
    if (meshes.length) this.root.add(...meshes);
  }

  dispose() {
    this.root.clear();
    this.rows = [];
    this.owners.clear();
    this.hits.length = 0;
    for (const release of this.releases) release();
    this.releases = [];
  }
}
