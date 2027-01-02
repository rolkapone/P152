/**
 * Single trust pipeline for setup documents (ADR-APP-03, threat model SR-01):
 * local storage, imported files, other tabs and, later, share links all go through
 * `parseSetup`. It never throws on any input; it returns a `Result`.
 *
 * 1. size (declared size before reading, then UTF-8 length) <= 1 MiB
 * 2. JSON.parse (no reviver)
 * 3. structure guard: no `__proto__` / `constructor` / `prototype` key, bounded depth
 * 4. envelope: format and integer schemaVersion (newer / unsupported versions refused)
 * 5. migrations to the current version
 * 6. strict schema (<= 50 objects, bounded numbers and strings)
 * 7. semantic checks against the catalog (ids, bounds, enums, materials, mounts, style)
 * 8. normalisation (missing params filled with catalog defaults, canonical key order)
 */
import type { Catalog } from "../catalog/validate";
import { DESK_TYPE } from "../catalog/validate";
import { isCaseFanCount, isValidParamValue } from "../catalog/params";
import { objectSpecOf } from "../catalog/object";
import { canMount } from "../commands/properties";
import type { ObjectType } from "../catalog/schema";
import { deepFreeze } from "../json/freeze";
import { inspectJsonTree, isPlainRecord } from "../json/guard";
import { formatJsonPath } from "../json/path";
import { err, ok, type Result } from "../result";
import {
  CURRENT_SCHEMA_VERSION,
  MAX_JSON_DEPTH,
  MAX_OBJECTS,
  MAX_SETUP_BYTES,
  MIN_SUPPORTED_SCHEMA_VERSION,
  SETUP_FORMAT,
} from "../schema/limits";
import { migrate } from "../schema/migrations";
import { SetupV1Schema, type ParamValue, type SetupObject, type SetupV1 } from "../schema/setupV1";
import { importError, type ImportError } from "./errors";
import { utf8ByteLength } from "./utf8";

const UTF8_BOM = "\uFEFF";

export interface ParseSetupOptions {
  /** Size announced by the source (e.g. `File.size`), checked before anything else. */
  readonly declaredBytes?: number;
}

/** To call on `File.size` before reading the file at all. */
export function checkDeclaredSize(bytes: number): ImportError | null {
  return Number.isFinite(bytes) && bytes >= 0 && bytes <= MAX_SETUP_BYTES
    ? null
    : importError("tooLarge");
}

type Path = readonly (string | number)[];

/**
 * Catalog entries found by the semantic checks, handed to the normalisation: each entry is
 * looked up once, so the normalisation has no "unknown entry" case to handle.
 */
interface CatalogEntries {
  readonly desk: ObjectType;
  readonly objects: readonly { readonly object: SetupObject; readonly entry: ObjectType }[];
}

function checkParams(
  params: Readonly<Record<string, ParamValue>>,
  entry: ObjectType,
  base: Path,
): ImportError | null {
  for (const [key, value] of Object.entries(params)) {
    const def = Object.hasOwn(entry.params, key) ? entry.params[key] : undefined;
    const path = formatJsonPath([...base, "params", key]);
    if (def === undefined) return importError("unknownParam", path);
    if (!isValidParamValue(def, value)) return importError("invalidParam", path);
  }
  if (entry.id === "pc-case.generic") {
    const fans = Object.hasOwn(params, "fans") ? params["fans"] : entry.params["fans"]?.default;
    if (!isCaseFanCount(fans))
      return importError("invalidParam", formatJsonPath([...base, "params", "fans"]));
  }
  return null;
}

function checkMaterials(
  materials: Readonly<Record<string, string>>,
  entry: ObjectType,
  catalog: Catalog,
  base: Path,
): ImportError | null {
  for (const [slot, materialId] of Object.entries(materials)) {
    if (!entry.slots.some((s) => s.id === slot) || !catalog.materials.has(materialId)) {
      return importError("invalidMaterial", formatJsonPath([...base, "materials", slot]));
    }
  }
  return null;
}

function checkEntry(
  item: {
    readonly catalogId: string;
    readonly catalogVersion: number;
    readonly params: Readonly<Record<string, ParamValue>>;
    readonly materials: Readonly<Record<string, string>>;
  },
  expectedType: string | null,
  catalog: Catalog,
  base: Path,
): Result<ObjectType, ImportError> {
  const entry = catalog.objectTypes.get(item.catalogId);
  if (entry === undefined) {
    return err(importError("unknownCatalogItem", formatJsonPath([...base, "catalogId"])));
  }
  const isDesk = entry.type === DESK_TYPE;
  const typeOk = expectedType === null ? isDesk : !isDesk && entry.type === expectedType;
  if (!typeOk) return err(importError("typeMismatch", formatJsonPath([...base, "catalogId"])));
  if (entry.version !== item.catalogVersion) {
    return err(importError("catalogVersionMismatch", formatJsonPath([...base, "catalogVersion"])));
  }
  const error =
    checkParams(item.params, entry, base) ?? checkMaterials(item.materials, entry, catalog, base);
  return error === null ? ok(entry) : err(error);
}

function checkMounts(setup: SetupV1, catalog: Catalog): ImportError | null {
  const items = new Map<string, SetupObject>();
  for (const [index, object] of setup.objects.entries()) {
    if (items.has(object.id)) {
      return importError("duplicateId", formatJsonPath(["objects", index, "id"]));
    }
    items.set(object.id, object);
  }
  for (const [index, object] of setup.objects.entries()) {
    if (object.mount === null) continue;
    const path = formatJsonPath(["objects", index, "mount", "parentId"]);
    // Only one level: canMount requires an unmounted arm and an exclusive socket.
    const arm = items.get(object.mount.parentId);
    const screen = objectSpecOf(catalog, object);
    if (
      !arm ||
      object.mount.socket !== "vesa" ||
      screen?.type !== "monitor" ||
      screen.stand !== "vesa" ||
      !canMount(setup, catalog, object.id, screen, arm)
    )
      return importError("invalidMount", path);
  }
  return null;
}

function checkAgainstCatalog(
  setup: SetupV1,
  catalog: Catalog,
): Result<CatalogEntries, ImportError> {
  const desk = checkEntry(setup.desk, null, catalog, ["desk"]);
  if (!desk.ok) return desk;
  const objects: { readonly object: SetupObject; readonly entry: ObjectType }[] = [];
  for (const [index, object] of setup.objects.entries()) {
    const checked = checkEntry(object, object.type, catalog, ["objects", index]);
    if (!checked.ok) return checked;
    objects.push({ object, entry: checked.value });
  }
  const mountError = checkMounts(setup, catalog);
  if (mountError !== null) return err(mountError);
  const style = setup.environment.stylePreset;
  if (style !== null && !catalog.styles.has(style)) {
    return err(importError("unknownStyle", "environment.stylePreset"));
  }
  return ok({ desk: desk.value, objects });
}

function withDefaults(
  params: Readonly<Record<string, ParamValue>>,
  entry: ObjectType,
): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const [key, def] of Object.entries(entry.params)) {
    const given = Object.hasOwn(params, key) ? params[key] : undefined;
    out[key] = given ?? def.default;
  }
  return out;
}

function normalize(setup: SetupV1, entries: CatalogEntries): SetupV1 {
  return {
    ...setup,
    desk: { ...setup.desk, params: withDefaults(setup.desk.params, entries.desk) },
    objects: entries.objects.map(({ object, entry }) => ({
      ...object,
      params: withDefaults(object.params, entry),
    })),
  };
}

function parseDocument(raw: unknown, catalog: Catalog): Result<SetupV1, ImportError> {
  const guard = inspectJsonTree(raw, MAX_JSON_DEPTH);
  if (guard !== null) {
    const code =
      guard.code === "nonFinite"
        ? "invalid"
        : guard.code === "tooDeep"
          ? "tooDeep"
          : "forbiddenKey";
    return err(importError(code, formatJsonPath(guard.path)));
  }
  if (!isPlainRecord(raw) || raw["format"] !== SETUP_FORMAT) {
    return err(importError("notSetup"));
  }
  const version = raw["schemaVersion"];
  if (typeof version !== "number" || !Number.isInteger(version)) {
    return err(importError("notSetup", "schemaVersion"));
  }
  if (version > CURRENT_SCHEMA_VERSION) return err(importError("newerVersion", "schemaVersion"));
  if (version < MIN_SUPPORTED_SCHEMA_VERSION) {
    return err(importError("unsupportedVersion", "schemaVersion"));
  }

  const migrated = migrate(raw, version);
  if (!migrated.ok) return err(importError("migrationFailed", "schemaVersion"));
  const doc = migrated.value;

  const objects = doc["objects"];
  if (Array.isArray(objects) && objects.length > MAX_OBJECTS) {
    return err(importError("tooManyObjects", "objects"));
  }

  const parsed = SetupV1Schema.safeParse(doc);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return err(importError("invalid", issue === undefined ? "" : formatJsonPath(issue.path)));
  }

  const entries = checkAgainstCatalog(parsed.data, catalog);
  if (!entries.ok) return entries;

  const setup = normalize(parsed.data, entries.value);
  // Defaults and decimal expansion can make even the compact export larger than the input.
  if (utf8ByteLength(JSON.stringify(setup), MAX_SETUP_BYTES) > MAX_SETUP_BYTES)
    return err(importError("tooLarge"));
  return ok(deepFreeze(setup));
}

export function parseSetup(
  input: string,
  catalog: Catalog,
  options: ParseSetupOptions = {},
): Result<SetupV1, ImportError> {
  if (options.declaredBytes !== undefined) {
    const sizeError = checkDeclaredSize(options.declaredBytes);
    if (sizeError !== null) return err(sizeError);
  }
  if (typeof input !== "string") return err(importError("notJson"));
  if (input.length > MAX_SETUP_BYTES || utf8ByteLength(input, MAX_SETUP_BYTES) > MAX_SETUP_BYTES) {
    return err(importError("tooLarge"));
  }
  let raw: unknown;
  try {
    // A UTF-8 BOM (U+FEFF) left by some editors is not JSON whitespace: strip it.
    raw = JSON.parse(input.startsWith(UTF8_BOM) ? input.slice(UTF8_BOM.length) : input);
  } catch {
    return err(importError("notJson"));
  }
  return parseDocument(raw, catalog);
}
