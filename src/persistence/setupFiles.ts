import {
  checkDeclaredSize,
  err,
  importError,
  parseSetup,
  serializeSetup,
  MAX_SETUP_BYTES,
  utf8ByteLength,
  type Catalog,
  type SetupV1,
} from "../core";

export async function readSetupFile(file: Pick<File, "size" | "text">, catalog: Catalog) {
  try {
    const size = checkDeclaredSize(file.size);
    if (size) return err(size);
    return parseSetup(await file.text(), catalog, { declaredBytes: file.size });
  } catch {
    return err(importError("invalid"));
  }
}

export function readSelection(input: HTMLInputElement, catalog: Catalog) {
  const file = input.files?.[0];
  input.value = "";
  return file && readSetupFile(file, catalog);
}

export function downloadSetup(setup: SetupV1) {
  const text = serializeSetup(setup);
  // Never hand out a copy that Deskfit would refuse to open again.
  if (utf8ByteLength(text, MAX_SETUP_BYTES) > MAX_SETUP_BYTES) throw new Error("too large");
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = "deskfit-setup.json";
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
