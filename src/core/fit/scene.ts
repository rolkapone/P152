import type { DeskSpec } from "../catalog/desk";
import type { Catalog } from "../catalog/validate";
import type { PointMm, RectMm } from "../geometry/deskFootprint";
import {
  objectFootprint,
  objectRestHeightMm,
  type FootprintPart,
  type PlacedObject,
} from "../geometry/objectFootprint";
import { resolveSceneObjects } from "../geometry/resolveSceneObjects";
import { partAxes, range } from "../geometry/sat";
import type { AlertSettings, SetupV1 } from "../schema/setupV1";

export const ROUND_OFF = 1e-9;

export interface Volume extends FootprintPart, RectMm {
  readonly axes: readonly PointMm[];
}

export interface FitObject extends PlacedObject {
  readonly id: string;
  readonly parentId: string | undefined;
  readonly edgeClamp: boolean;
  readonly parts: readonly Volume[];
}

export interface FitContext {
  readonly desk: DeskSpec;
  readonly scene: readonly FitObject[];
  readonly settings: AlertSettings;
}

export function boundsOverlap(a: RectMm, b: RectMm, tolerance = 0) {
  return (
    a.maxX > b.minX + tolerance &&
    b.maxX > a.minX + tolerance &&
    a.maxZ > b.minZ + tolerance &&
    b.maxZ > a.minZ + tolerance
  );
}

function volume(part: FootprintPart): Volume {
  const [minX, maxX] = range(part, 1, 0);
  const [minZ, maxZ] = range(part, 0, 1);
  return { ...part, minX, maxX, minZ, maxZ, axes: partAxes(part) };
}

export function fitScene(setup: SetupV1, catalog: Catalog): FitObject[] {
  const items = resolveSceneObjects(catalog, setup.objects);
  const mats = items.filter(({ spec }) => spec.type === "mousepad");
  const parents = new Map(setup.objects.map((item) => [item.id, item.mount?.parentId]));
  return items.map((item) => {
    const { spec, transform } = item;
    const lift = mats.length ? objectRestHeightMm(item, mats) : 0;
    return {
      ...item,
      parentId: parents.get(item.id),
      edgeClamp: catalog.objectTypes.get(spec.catalogId)?.placement.edgeClamp === true,
      parts: objectFootprint(spec, transform, lift).map(volume),
    };
  });
}
