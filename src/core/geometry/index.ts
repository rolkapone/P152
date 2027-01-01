/** Pure geometry of the setup (ADR-APP-07 `core/geometry`), millimetres. */
export {
  deskArea,
  deskBounds,
  deskFootprint,
  deskOutline,
  isOnDesk,
  polygonArea,
  type PointMm,
  type RectMm,
} from "./deskFootprint";
export {
  objectFootprint,
  localBases,
  objectRestHeightMm,
  objectSupportHeightMm,
  type FootprintPart,
  type PlacedObject,
} from "./objectFootprint";
export { placeObject } from "./placeObject";
export { armVolumes } from "./monitorArm";
export { lampVolumes, cabinetPoses } from "./accessories";
export { resolveSceneObjects } from "./resolveSceneObjects";
