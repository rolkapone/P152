/** Public API of the pure core (ADR-APP-07). Other layers import from here. */
export * from "./result";
export * from "./schema";
export * from "./catalog";
export * from "./geometry";
export * from "./fit";
export { createSnap } from "./snap";
export * from "./io";
export * from "./commands";
export type * from "./ports";
export { APP_NAME } from "./appInfo";
