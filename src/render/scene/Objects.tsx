import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useShellLayout, useSceneView, useSetupDocument, type SceneObject } from "../../state";
import { createDisplay } from "./MoveOverlay";
import { bindMovement } from "./movement";
import type { Material, DeskSpec, StudioConfig } from "../../core";
import { requestShadowUpdate } from "./imperative";
import { ObjectLayer } from "./objectLayer";
import { useAdaptiveQuality } from "./useAdaptiveQuality";
import type { Quality } from "../math/quality";

interface Props {
  readonly onQualityChange: (quality: Quality) => void;
  readonly objects: readonly SceneObject[];
  readonly desk: DeskSpec;
  readonly overlay: RefObject<HTMLDivElement | null>;
  readonly materials: ReadonlyMap<string, Material>;
  readonly contact: StudioConfig["lighting"]["contactShadow"];
}

/** On-demand projection only. The layer owns the resources of the primitive, including its instances. */
export function Objects({ objects, desk, overlay, materials, contact, onQualityChange }: Props) {
  const moved = useAdaptiveQuality(onQualityChange);
  const deskHeightMm = desk.heightMm;
  const camera = useThree((state) => state.camera);
  const { t } = useTranslation();
  const display = useRef<ReturnType<typeof createDisplay> | null>(null);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const layer = useMemo(() => new ObjectLayer(materials, contact), [materials, contact]);
  useLayoutEffect(() => {
    layer.update(objects, deskHeightMm);
    requestShadowUpdate(gl);
    invalidate();
  }, [layer, objects, deskHeightMm, gl, invalidate]);
  useLayoutEffect(() => {
    const root = overlay.current;
    if (!root) return;
    const screen = createDisplay(root, desk, objects, layer, camera, invalidate, t);
    display.current = screen;
    const stop = useSetupDocument.subscribe((next, prev) => {
      if (
        next.selectedId !== prev.selectedId ||
        next.setup?.alertSettings !== prev.setup?.alertSettings
      )
        invalidate();
    });
    const controls = useSceneView.subscribe((s, p) => {
      if (s.holding !== p.holding) invalidate();
    });
    const layout = useShellLayout.subscribe((next, prev) => {
      if (next.freeZone !== prev.freeZone) invalidate();
    });
    // The lazy scene dock may mount after the last on-demand frame.
    const viewport = root.closest("[data-scene-status]");
    const mounts = new MutationObserver(() => invalidate());
    const container = viewport?.querySelector("[data-scene-controls]");
    if (container) mounts.observe(container, { childList: true });
    const unbind = bindMovement({
      canvas: gl.domElement,
      camera,
      desk,
      objects,
      layer,
      display: screen,
      refresh() {
        moved.current = true;
        requestShadowUpdate(gl);
        invalidate();
      },
      lock(holding) {
        useSceneView.setState({ holding });
      },
    });
    return () => {
      stop();
      layout();
      controls();
      mounts.disconnect();
      unbind();
      display.current = null;
    };
  }, [gl, layer, desk, objects, camera, invalidate, overlay, t, moved]);
  useFrame(({ size }) => display.current?.draw(size.width, size.height), -0.5);
  useLayoutEffect(() => () => layer.dispose(), [layer]);
  return <primitive object={layer.root} />;
}
