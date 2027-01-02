/** E2E only. Snapshot the real scene after it has drawn the requested fixture. */
import {
  Matrix4,
  Vector3,
  type InstancedMesh,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import { useSetupDocument } from "../../state";
import { DEG2RAD } from "../math/units";
import { objectSample } from "./objectSamples";

// Target, azimuth, elevation and minimum horizontal/vertical coverage, in metres.
const SHOTS = {
  studio: [0, 0.55, 0, 24, 18, 2.1, 1.86],
  detail: [0, 0.932, 0, 20, 27, 1.93, 1.05],
  machine: [-0.51, 0.956, -0.01, 45, 14, 1.08, 0.75],
  inputs: [0.19, 0.76, 0.12, 8, 44, 0.86, 0.38],
  mouse: [0.395, 0.76, 0.11, 24, 42, 0.24, 0.15],
  front: [0, 0.664, 0, 0, 6, 2.03, 1.67],
  top: [0, 0.74, 0, 0, 90, 1.96, 1.14],
  orbit: [0, 0.65, 0, 18, 25, 3.35, 2.25],
} as const;
export type ObjectView = keyof typeof SHOTS | "live";

interface Draw {
  name: string;
  count: number;
  originMm: number[];
  calls: number;
  triangles: number;
}

export interface ObjectFrame {
  draws: Draw[];
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export interface ObjectControls {
  /** Read live instance positions without loading a fixture or invalidating the scene. */
  originsMm(name: string): number[][];
  show(name: string, view?: ObjectView): Promise<ObjectFrame>;
  capture(): Promise<string>;
}

interface Request {
  complete: (result: ObjectFrame) => void;
  previous: unknown;
  empty: boolean;
  draws?: Draw[];
}

export class ObjectProbe {
  private shot: ObjectView = "live";
  private turn = 0;
  private pending: Request | null = null;
  private capture: ((png: string) => void) | null = null;
  private readonly target = new Vector3();

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly camera: PerspectiveCamera,
    private readonly scene: Scene,
    private readonly invalidate: () => void,
  ) {}

  readonly controls: ObjectControls = {
    originsMm: (name) => {
      const mesh = this.scene.getObjectByName("objects")?.getObjectByName(name) as
        InstancedMesh | undefined;
      if (!mesh?.isInstancedMesh) return [];
      const matrix = new Matrix4();
      return Array.from({ length: mesh.count }, (_, index) => {
        mesh.getMatrixAt(index, matrix);
        return new Vector3()
          .setFromMatrixPosition(matrix)
          .multiplyScalar(1000)
          .toArray()
          .map(Math.round);
      });
    },
    show: (name, view = "live") => {
      if (this.pending || this.capture) throw new Error("Object probe busy");
      if (view !== "live" && !Object.hasOwn(SHOTS, view)) throw new Error("Unknown view");
      const { catalog, setup } = useSetupDocument.getState();
      if (!catalog || !setup) throw new Error("Scene not ready");
      const next = objectSample(catalog, setup, name);
      this.turn = 0;
      this.shot = view;
      return new Promise((complete) => {
        this.pending = {
          complete,
          previous: this.scene.getObjectByName("objects")?.children[0],
          empty: next.objects.length === 0,
        };
        useSetupDocument.setState({
          setup: next,
          selectedId: null,
          automaticIds: new Set(),
          past: [],
          future: [],
          action: null,
        });
        this.invalidate();
      });
    },
    capture: () =>
      new Promise((resolve) => {
        if (this.pending || this.capture) throw new Error("Object probe busy");
        this.capture = resolve;
        this.invalidate();
      }),
  };

  /** One-shot main-pass draw deltas per mesh, excluding the separate shadow pass. */
  private observe(mesh: InstancedMesh): Draw {
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const originMm = new Vector3().setFromMatrixPosition(matrix).multiplyScalar(1000).toArray();
    const row = { name: mesh.name, count: mesh.count, originMm, calls: 0, triangles: 0 };
    const before = mesh.onBeforeRender;
    const after = mesh.onAfterRender;
    const counts = this.gl.info.render;
    mesh.onBeforeRender = () => {
      row.calls = -counts.calls;
      row.triangles = -counts.triangles;
      mesh.onBeforeRender = before;
    };
    mesh.onAfterRender = () => {
      row.calls += counts.calls;
      row.triangles += counts.triangles;
      mesh.onAfterRender = after;
    };
    return row;
  }

  /** After the real rig, before WebGL. Only measure() drives a continuous orbit. */
  frame(delta: number) {
    if (this.pending && !this.pending.draws) {
      const root = this.scene.getObjectByName("objects");
      if (
        root &&
        (this.pending.empty
          ? !root.children.length
          : root.children.length && root.children[0] !== this.pending.previous)
      ) {
        this.pending.draws = root.children.map((mesh) => this.observe(mesh as InstancedMesh));
      }
    }
    if (this.shot === "live") return;
    const [x, y, z, az, el, width, height] = SHOTS[this.shot];
    if (this.shot === "orbit") this.turn += Math.min(delta, 0.1) * 0.65;
    const camera = this.camera;
    const half = Math.max(width / camera.aspect, height) / 2;
    const distance = half / Math.tan((camera.fov * DEG2RAD) / 2);
    this.target.set(x, y, z);
    camera.clearViewOffset();
    camera.position
      .setFromSphericalCoords(
        distance,
        Math.max(1e-6, (90 - el) * DEG2RAD),
        az * DEG2RAD + this.turn,
      )
      .add(this.target);
    camera.lookAt(this.target);
    if (this.shot === "top") {
      const side = half * camera.aspect;
      camera.projectionMatrix.makeOrthographic(-side, side, half, -half, camera.near, camera.far);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  }

  afterFrame() {
    if (this.pending?.draws) {
      const { render, memory } = this.gl.info;
      this.pending.complete({
        draws: this.pending.draws,
        calls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
      });
      this.pending = null;
    }
    if (this.capture) {
      this.capture(this.gl.domElement.toDataURL("image/png"));
      this.capture = null;
    }
  }
}
