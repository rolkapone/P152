import { renderHook } from "@testing-library/react";
import { PerspectiveCamera } from "three";
import { afterEach, expect, test, vi } from "vitest";
import { useSceneView } from "../../state";
import { useAdaptiveQuality } from "./useAdaptiveQuality";

const scene = {
  camera: new PerspectiveCamera(),
  size: { width: 1366, height: 768 },
  viewport: { dpr: 1 },
};
let draw: (state: typeof scene) => void;
vi.mock("@react-three/fiber", () => ({
  useFrame: (callback: typeof draw) => {
    draw = callback;
  },
}));

const initial = useSceneView.getState();
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  useSceneView.setState(initial, true);
});

test("idle refreshes and resizes interrupt slow gestures, continuous slow movement still counts", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  useSceneView.getState().setStatus("ready");
  const change = vi.fn();
  const { unmount } = renderHook(() => useAdaptiveQuality(change));
  function move(ms: number) {
    now += ms;
    scene.camera.position.x += 0.001;
    draw(scene);
  }

  move(0);
  // A fast browser gets idle RAF callbacks between gestures, unlike a busy
  // renderer where the next draw arrives on the very next refresh.
  for (const gap of [150, 200, 500, 900]) {
    for (let elapsed = 0; elapsed < 4000; elapsed += gap) {
      vi.advanceTimersByTime(gap);
      move(gap);
    }
    expect(change).not.toHaveBeenCalled();
  }
  vi.advanceTimersByTime(100);
  for (const interrupt of [
    () => window.dispatchEvent(new Event("resize")),
    () => scene.size.width++,
    () => scene.size.height++,
    () => scene.viewport.dpr++,
    // Seen here before React passes the new density on to the renderer.
    () => vi.stubGlobal("devicePixelRatio", 2),
  ]) {
    for (let i = 0; i < 40; i++) move(50);
    interrupt();
    move(50);
    expect(change).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
  }
  for (let i = 0; i < 5; i++) move(500);
  expect(change).toHaveBeenCalledExactlyOnceWith("reduced");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
