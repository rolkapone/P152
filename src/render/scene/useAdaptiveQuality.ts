import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import { Matrix4 } from "three";
import { useSceneView } from "../../state";
import { idleQuality, sampleQuality, type Quality } from "../math/quality";

// One scene per page. Retain the level even if context loss remounts the renderer.
let level: Quality = "full";
export function sessionQuality(): Quality {
  return level;
}

export function useAdaptiveQuality(onChange: (quality: Quality) => void) {
  const moved = useRef(false);
  const [pose] = useState(() => new Matrix4());
  const windowState = useRef(idleQuality(level));
  const intervals = useRef(0);
  const previous = useRef(0);
  const dimensions = useRef({ width: 0, height: 0, dpr: 0, native: 0 });
  const pending = useRef(0);
  const reset = useCallback(() => {
    windowState.current = idleQuality(level);
    intervals.current = 0;
  }, []);

  // The next render can be scheduled either before or after this callback.
  // If a whole refresh passes without one, sparse input is idle, not low FPS.
  const checkIdle = useCallback(() => {
    pending.current = requestAnimationFrame(reset);
  }, [reset]);

  useEffect(() => {
    const interrupt = () => {
      reset();
      moved.current = false;
    };
    document.addEventListener("visibilitychange", interrupt);
    window.addEventListener("resize", interrupt);
    return () => {
      cancelAnimationFrame(pending.current);
      document.removeEventListener("visibilitychange", interrupt);
      window.removeEventListener("resize", interrupt);
    };
  }, [reset]);

  // After the camera rig and overlay. No invalidate, timer or store write here.
  useFrame(({ camera, size, viewport }) => {
    if (level === "low") return;
    camera.updateMatrixWorld();
    const moving = moved.current || !pose.equals(camera.matrixWorld);
    moved.current = false;
    pose.copy(camera.matrixWorld);
    // A canvas resize or density change can reframe the camera independently
    // of window.resize. Exclude that frame as well as breaking the streak.
    const last = dimensions.current;
    // React applies a new display density one draw later than the browser reports it.
    const native = window.devicePixelRatio;
    const resized =
      last.width !== size.width ||
      last.height !== size.height ||
      last.dpr !== viewport.dpr ||
      last.native !== native;
    last.width = size.width;
    last.height = size.height;
    last.dpr = viewport.dpr;
    last.native = native;
    const clock = import.meta.env.VITE_E2E === "true" ? window.__p152perf?.qualityTime : undefined;
    const now = clock ?? performance.now();
    const active =
      clock !== null &&
      moving &&
      !resized &&
      !document.hidden &&
      useSceneView.getState().status === "ready";
    cancelAnimationFrame(pending.current);
    if (active) pending.current = requestAnimationFrame(checkIdle);
    const current = windowState.current;
    const next = sampleQuality(current, previous.current, now, ++intervals.current, active);
    previous.current = now;
    if (next === current) return;
    windowState.current = next;
    intervals.current = 0;
    if (next.quality !== level) {
      level = next.quality;
      onChange(level);
    }
  }, -0.25);

  return moved;
}
