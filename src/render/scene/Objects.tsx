import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import type { Material, PlacedObject, StudioConfig } from "../../core";
import { requestShadowUpdate } from "./imperative";
import { ObjectLayer } from "./objectLayer";

interface Props {
  readonly objects: readonly PlacedObject[];
  readonly deskHeightMm: number;
  readonly materials: ReadonlyMap<string, Material>;
  readonly contact: StudioConfig["lighting"]["contactShadow"];
}

/** No frame callback. The layer owns the resources of the primitive, including its instances. */
export function Objects({ objects, deskHeightMm, materials, contact }: Props) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const layer = useMemo(() => new ObjectLayer(materials, contact), [materials, contact]);
  useLayoutEffect(() => () => layer.dispose(), [layer]);
  useLayoutEffect(() => {
    layer.update(objects, deskHeightMm);
    requestShadowUpdate(gl);
    invalidate();
  }, [layer, objects, deskHeightMm, gl, invalidate]);
  return <primitive object={layer.root} />;
}
