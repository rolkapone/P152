/**
 * `window.__p152perf` (ADR-3D-08, ADR-APP-08): render counters for the E2E perf test.
 * Loaded ONLY in the E2E build (VITE_E2E === "true", see SceneCanvas.tsx); absent from the
 * production bundle (checked by scripts/check-bundle.mjs).
 *
 * - `drawCalls`, `triangles`: worst frame since the last `measure()` / page load, shadow
 *   pass included (renderer.info, reset at each frame);
 * - `measure(ms | {frames})`: renders continuously (shadow pass included once) and returns the
 *   frame rate and the worst counters, because the scene is otherwise rendered on demand;
 * - `deskRect(includeObjects)`: screen rectangle of the desk and optionally the equipment,
 *   from the actual mesh vertices and instance transforms in CSS px (US-005, US-010);
 * - `geometries`, `textures`: GPU memory counted after the last rendered frame;
 * - `deskSize()`: size of the desk drawn (mm, bounding box of top and legs, US-006 UX-10);
 * - `viewDirection()`: unit direction of the camera (orientation kept after a change of desk).
 * The desk is changed through the Desk panel in the E2E tests (US-006), never through here.
 */
import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Box3,
  InstancedMesh,
  Matrix4,
  Vector3,
  type DirectionalLight,
  type Mesh,
  type PerspectiveCamera,
} from "three";
import { useSetupDocument } from "../../state";
import type { SetupV1 } from "../../core";
import { requestShadowUpdate } from "./imperative";
import { ObjectProbe, type ObjectControls } from "./objectProbe";

export interface PerfMeasure {
  readonly fps: number;
  readonly frames: number;
  readonly avgFrameMs: number;
  readonly maxFrameMs: number;
  /** Camera travel during the timed frames only. */
  readonly cameraDisplacementM: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

export interface ScreenRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface P152Perf {
  readonly qualityTime: number | null | undefined;
  readonly shadowSize: number;
  simulateSlowMotion(): Promise<void>;
  documentState(): { setup: SetupV1; history: string; selectedId: string | null };
  readonly objects: ObjectControls;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly frames: number;
  readonly geometries: number;
  readonly textures: number;
  readonly dpr: number;
  measure(sample?: number | { frames: number }): Promise<PerfMeasure>;
  deskRect(includeObjects?: boolean): ScreenRect | null;
  deskSize(): { width: number; depth: number; height: number } | null;
  readonly fitSamples: { ms: number; alerts: number }[];
  recordFit(ms: number, alerts: number): void;
  recordDrag(): void;
  finishDrag(): number[];
  projectMm(x: number, y: number, z: number): [number, number];
  cameraPose(): number[];
  viewDirection(): [number, number, number];
}

declare global {
  interface Window {
    __p152perf?: P152Perf;
  }
}

export default function PerfProbe() {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const objects = useMemo(
    () => new ObjectProbe(gl, camera as PerspectiveCamera, scene, invalidate),
    [gl, camera, scene, invalidate],
  );
  useFrame((_, delta) => objects.frame(delta));
  // Move the real camera before projection, replacing only the quality clock.
  const slow = useRef<{ startX: number; frame: number; done: () => void } | null>(null);
  useFrame(({ camera }) => {
    const run = slow.current;
    if (!run) return;
    run.frame++;
    // Five frames at 2 FPS span two seconds of uninterrupted camera motion.
    if (run.frame <= 5) {
      camera.position.x = run.startX + run.frame * 0.001;
      invalidate();
    } else {
      camera.position.x = run.startX;
      slow.current = null;
      run.done();
    }
  }, -0.75);

  useEffect(() => {
    let frames = 0;
    let drawCalls = 0;
    let triangles = 0;
    // GPU memory after the last rendered frame: between a change and the next frame the
    // disposed geometries are gone but the new ones are not uploaded yet.
    let geometries = 0;
    let textures = 0;
    let dragFrames: number[] | null = null;
    let lastFrame = gl.info.render.frame;
    const pixel = new Uint8Array(4);
    let synchronize = false;
    const stop = addAfterEffect(() => {
      // Fiber may end a demand loop with a callback that did not actually draw.
      if (lastFrame === gl.info.render.frame) return;
      lastFrame = gl.info.render.frame;
      // On an uncapped browser RAF can enqueue work faster than WebGL completes
      // it. Include a blocking one-pixel read in each reference frame.
      if (synchronize) {
        const ctx = gl.getContext();
        ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, pixel);
      }
      frames += 1;
      dragFrames?.push(performance.now());
      geometries = gl.info.memory.geometries;
      textures = gl.info.memory.textures;
      drawCalls = Math.max(drawCalls, gl.info.render.calls);
      triangles = Math.max(triangles, gl.info.render.triangles);
      objects.afterFrame();
    });

    let measuring = false;
    const measure: P152Perf["measure"] = (sample = 2000) =>
      new Promise((resolve) => {
        measuring = true;
        synchronize = typeof sample !== "number";
        drawCalls = 0;
        triangles = 0;
        requestShadowUpdate(gl);
        // Start after the baseline render. Time completed frame intervals.
        let startFrames = frames;
        let start: number | undefined;
        const from = new Vector3();
        let last = 0;
        let maxFrameMs = 0;
        const tick = () => {
          const now = performance.now();
          if (start === undefined) {
            startFrames = frames;
            start = last = now;
            from.copy(camera.position);
          }
          maxFrameMs = Math.max(maxFrameMs, now - last);
          last = now;
          const count = frames - startFrames;
          if (typeof sample === "number" ? now - start < sample : count < sample.frames) {
            invalidate();
            requestAnimationFrame(tick);
            return;
          }
          const seconds = (now - start) / 1000;
          measuring = false;
          synchronize = false;
          resolve({
            fps: count / seconds,
            frames: count,
            avgFrameMs: (seconds * 1000) / Math.max(count, 1),
            maxFrameMs,
            cameraDisplacementM: camera.position.distanceTo(from),
            drawCalls,
            triangles,
          });
        };
        invalidate();
        requestAnimationFrame(tick);
      });

    // Called by the test only (allocations are fine here, never in the render loop).
    const deskParts = (): Mesh[] | null => {
      // The desk itself (top and legs), not its soft contact shadow.
      const parts = ["desk-top", "desk-legs"].map((name) => scene.getObjectByName(name));
      return parts.every((part) => part !== undefined) ? (parts as Mesh[]) : null;
    };

    const deskRect = (includeObjects = false): ScreenRect | null => {
      const parts = deskParts();
      if (parts === null) return null;
      if (includeObjects) {
        for (const mesh of scene.getObjectByName("objects")?.children ?? []) {
          if (mesh instanceof InstancedMesh && mesh.name !== "object-contacts") parts.push(mesh);
        }
      }
      camera.updateMatrixWorld();
      const { clientWidth: width, clientHeight: height } = gl.domElement;
      const rect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      const point = new Vector3();
      const world = new Matrix4();
      for (const part of parts) {
        part.updateWorldMatrix(true, false);
        const position = part.geometry.getAttribute("position");
        const instances = part instanceof InstancedMesh ? part.count : 1;
        for (let instance = 0; instance < instances; instance++) {
          if (part instanceof InstancedMesh) {
            part.getMatrixAt(instance, world);
            world.premultiply(part.matrixWorld);
          } else world.copy(part.matrixWorld);
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(world).project(camera);
            const px = ((point.x + 1) / 2) * width;
            const py = ((1 - point.y) / 2) * height;
            rect.left = Math.min(rect.left, px);
            rect.right = Math.max(rect.right, px);
            rect.top = Math.min(rect.top, py);
            rect.bottom = Math.max(rect.bottom, py);
          }
        }
      }
      return rect;
    };

    const deskSize = () => {
      const parts = deskParts();
      if (parts === null) return null;
      const box = new Box3();
      for (const part of parts) box.expandByObject(part, true);
      const size = box.getSize(new Vector3()).multiplyScalar(1000);
      return { width: size.x, depth: size.z, height: size.y };
    };

    const viewDirection = (): [number, number, number] =>
      camera.getWorldDirection(new Vector3()).toArray();

    window.__p152perf = {
      get qualityTime() {
        // A benchmark must stay on the original tier even on SwiftShader.
        return measuring ? null : slow.current ? slow.current.frame * 500 : undefined;
      },
      get shadowSize() {
        const key = scene.getObjectByName("studio-key") as DirectionalLight;
        return key.shadow.map?.width ?? 0;
      },
      simulateSlowMotion: () =>
        new Promise((done) => {
          slow.current = { startX: camera.position.x, frame: 0, done };
          invalidate();
        }),
      documentState() {
        const { setup, past, future, selectedId } = useSetupDocument.getState();
        if (!setup) throw new Error("Scene not ready");
        const history = JSON.stringify({ past, future }, (_, value: unknown) =>
          value instanceof Set ? [...value] : value,
        );
        return { setup, history, selectedId };
      },
      objects: objects.controls,
      get drawCalls() {
        return drawCalls;
      },
      get triangles() {
        return triangles;
      },
      get frames() {
        return frames;
      },
      get geometries() {
        return geometries;
      },
      get textures() {
        return textures;
      },
      get dpr() {
        return gl.getPixelRatio();
      },
      measure,
      deskRect,
      deskSize,
      fitSamples: [],
      recordFit(ms, alerts) {
        if (dragFrames) this.fitSamples.push({ ms, alerts });
      },
      recordDrag() {
        this.fitSamples.length = 0;
        dragFrames = [];
      },
      finishDrag() {
        const samples = dragFrames ?? [];
        dragFrames = null;
        return samples;
      },
      projectMm(x, y, z) {
        const p = new Vector3(x, y, z).multiplyScalar(0.001).project(camera);
        const box = gl.domElement.getBoundingClientRect();
        return [box.left + ((1 + p.x) * box.width) / 2, box.top + ((1 - p.y) * box.height) / 2];
      },
      cameraPose: () => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements],
      viewDirection,
    };
    // The probe arrives after the first frames: render one full frame (shadow pass included).
    requestShadowUpdate(gl);
    invalidate();
    return () => {
      stop();
      delete window.__p152perf;
    };
  }, [gl, invalidate, camera, scene, objects]);

  return null;
}
