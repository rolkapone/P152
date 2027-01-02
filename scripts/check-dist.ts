// Hash every relative path and file digest, independent of ZIP order, mtime and permissions.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderHeadersFile } from "../config/security-headers.mjs";

export function artifactName(root: string) {
  const tree = createHash("sha256");
  function visit(prefix: string) {
    const entries = readdirSync(join(root, prefix), { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    for (const entry of entries) {
      const path = prefix + entry.name;
      if (entry.name.startsWith(".") || path === "_worker.js" || path === "_redirects") {
        throw new Error("Fichier incompatible avec le site statique");
      }
      if (entry.isDirectory()) visit(path + "/");
      else if (entry.isFile()) {
        const bytes = readFileSync(join(root, path));
        tree.update(path).update("\0").update(createHash("sha256").update(bytes).digest());
      } else throw new Error("Lien ou fichier spécial interdit");
    }
  }
  visit("");
  if (readFileSync(join(root, "_headers"), "utf8") !== renderHeadersFile()) {
    throw new Error("dist/_headers différent de la configuration de production");
  }
  for (const name of ["404.html", "index.html"]) {
    if (!readFileSync(join(root, name)).length) throw new Error(name + " vide");
  }
  return "dist-" + tree.digest("hex");
}

if (import.meta.main) {
  const name = artifactName("dist");
  if (process.argv[2] === "--name") console.log("name=" + name);
  else if (name !== process.argv[2]) throw new Error("Empreinte SHA-256 de dist incorrecte");
}
