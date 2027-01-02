import {
  checkDeclaredSize,
  err,
  importError,
  parseSetup,
  serializeSetup,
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
  const blob = new Blob([serializeSetup(setup)], { type: "application/json" });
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
