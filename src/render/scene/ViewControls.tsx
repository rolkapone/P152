/**
 * React binding of the view rig (viewRig.ts): creates it for the canvas camera, registers it
 * as the `ViewController` of the state store and drives it before each frame. The free zone
 * between the panels (Studio shell) is read when a view is framed (UX-8).
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { PerspectiveCamera } from "three";
import type { DeskSpec, PlacedObject, StudioConfig } from "../../core";
import { useSceneView, useShellLayout, useSetupDocument } from "../../state";
import { ViewRig } from "./viewRig";

interface ViewControlsProps {
  readonly config: StudioConfig;
  /** Desk shown now: a change reframes the view, keeping its orientation (US-006). */
  readonly desk: DeskSpec;
  readonly objects: readonly PlacedObject[];
  readonly groupReframes: boolean;
  readonly reducedMotion: boolean;
}

export function ViewControls({
  config,
  desk,
  objects,
  groupReframes,
  reducedMotion,
}: ViewControlsProps) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const rig = useRef<ViewRig | null>(null);
  const reduced = useRef(reducedMotion);
  const scene = useRef({ desk, objects });

  useLayoutEffect(() => {
    reduced.current = reducedMotion;
    rig.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    const store = useSceneView.getState();
    const next = new ViewRig({
      camera,
      element,
      config,
      reducedMotion: reduced.current,
      invalidate,
      onPointerViewChange: () => useSceneView.getState().notifyPointerViewChange(),
      freeZone: () => useShellLayout.getState().freeZone,
      ...scene.current,
    });
    rig.current = next;
    const detach = store.attachController(next);
    const release = useSceneView.subscribe((state, previous) => {
      if (state.holding !== previous.holding) next.holdObject(state.holding);
    });
    const unsubscribe = useShellLayout.subscribe((state, previous) => {
      if (state.freeZone !== previous.freeZone) next.freeZoneChanged();
    });
    return () => {
      unsubscribe();
      release();
      detach();
      next.dispose();
      rig.current = null;
    };
  }, [camera, element, config, invalidate]);

  // The initial desk is read by the constructor. Later, install the new camera limits
  // before the next frame can render a taller desk.
  useLayoutEffect(() => {
    scene.current = { desk, objects };
    const { action, preview } = useSetupDocument.getState();
    const restoring = !preview && (action?.kind === "undo" || action?.kind === "redo");
    rig.current?.setDesk(desk, groupReframes, objects, restoring);
  }, [desk, groupReframes, objects]);

  useFrame((_, delta) => rig.current?.frame(delta), -1);

  return null;
}
