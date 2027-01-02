/** Build geometry in catalog millimetres, then convert once when the slot is complete. */
import { BoxGeometry, type BufferGeometry, type Matrix4 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mmToM } from "../math/units";

export type Artwork = "screen" | "case-details";
export interface SlotGeometry {
  readonly swivel?: (angle: number) => void;
  readonly slot: string;
  readonly geometry: BufferGeometry;
  readonly artwork?: Artwork;
  readonly instances?: readonly { matrix: Matrix4; colorSlot: string }[];
}

export function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  radius = 0,
  segments = 1,
): BufferGeometry {
  const geometry = radius
    ? new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, Math.min(w, h, d) * 0.49))
    : new BoxGeometry(w, h, d);
  return geometry.translate(x, y, z);
}

/** One mesh per material slot. Consumes the source geometries, including indexed ones. */
export function slotGeometry(
  slot: string,
  sources: BufferGeometry[],
  artwork?: Artwork,
): SlotGeometry {
  const parts = sources.map((geo) => (geo.index === null ? geo : geo.toNonIndexed()));
  const geometry = mergeGeometries(parts, false);
  for (const geo of new Set([...sources, ...parts])) geo.dispose();
  if (!geometry) throw new Error(`Incompatible geometry in ${slot}`);
  const scale = mmToM(1);
  geometry.scale(scale, scale, scale);
  return artwork ? { slot, geometry, artwork } : { slot, geometry };
}
