import { MAX_SETUP_BYTES } from "../schema/limits";
import { utf8ByteLength } from "./utf8";
import type { SetupV1 } from "../schema/setupV1";

/** Canonical text form of a setup (export file and local storage share this format). */
export function serializeSetup(setup: SetupV1): string {
  const text = `${JSON.stringify(setup, null, 2)}\n`;
  return utf8ByteLength(text, MAX_SETUP_BYTES) > MAX_SETUP_BYTES ? JSON.stringify(setup) : text;
}
