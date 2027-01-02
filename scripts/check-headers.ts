// Node 24, no dependencies. Use raw field occurrences even for singleton headers.
import { readdirSync, readFileSync } from "node:fs";
import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { headersForPath } from "../config/security-headers.mjs";

type Options = { preview?: boolean; dist?: string; retry?: boolean };

function origin(input: string) {
  const url = new URL(input);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    url.href !== url.origin + "/" ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  )
    throw new Error("URL racine HTTPS requise (HTTP réservé à localhost)");
  return url.origin;
}

/** No line break in the log: a server could otherwise forge GitHub Actions commands. */
const oneLine = (error: unknown) => String((error as Error).message).replace(/\p{Cc}+/gu, " ");

const types: Record<string, RegExp> = {
  js: /^(text|application)\/javascript\s*(;|$)/i,
  css: /^text\/css\s*(;|$)/i,
};

function read(base: string, path: string, status: number, preview: boolean, signal: AbortSignal) {
  const url = new URL(path, base);
  const get = url.protocol === "https:" ? httpsGet : httpGet;
  return new Promise<Buffer | null>((resolve, reject) => {
    const headers = { "Accept-Encoding": "identity", "Cache-Control": "no-cache" };
    const request = get(url, { signal, headers, agent: false }, (res) => {
      res.on("error", reject);
      const fail = (reason: string) => {
        reject(new Error(path + " — " + reason));
        res.destroy();
      };
      // Only this alias may redirect. The canonical page was checked independently.
      if (path === "/index.html" && [301, 302, 303, 307, 308].includes(res.statusCode ?? 0)) {
        const locations = res.headersDistinct.location ?? [];
        if (locations.length !== 1 || (locations[0] !== "/" && locations[0] !== base + "/")) {
          return fail("redirection interdite, seule la racine du même site est autorisée");
        }
        resolve(null);
        res.destroy();
        return;
      }
      if (res.statusCode !== status) return fail("HTTP " + res.statusCode + ", attendu " + status);
      const expected = headersForPath(path, preview);
      for (const [name, value] of Object.entries(expected)) {
        const fields = res.headersDistinct[name.toLowerCase()] ?? [];
        if (!fields.length) return fail(name + " absent");
        if (fields.length !== 1) return fail(name + " en double");
        if (fields[0] !== value) return fail(name + " modifié, attendu " + value);
      }
      // With nosniff, browsers block scripts and styles served under another type.
      const type = types[/\.(js|css)$/.exec(path)?.[1] ?? ""];
      const given = res.headersDistinct["content-type"] ?? [];
      if (type && (given.length !== 1 || !type.test(given[0]!)))
        return fail("Content-Type incorrect ou en double");
      if (!preview && res.headersDistinct["x-robots-tag"])
        return fail("X-Robots-Tag en production");
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > (path === "/" ? 256 * 1024 : 25 * 1024 * 1024))
          return fail("réponse trop grande");
        chunks.push(chunk);
      });
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    request.on("error", (error) => reject(new Error(path + " — " + error.message)));
  });
}

function files(root: string, prefix = ""): string[] {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix + entry.name;
    if (entry.isDirectory()) return files(root, path + "/");
    if (!entry.isFile()) throw new Error("Fichier spécial interdit");
    return path === "_headers" ? [] : [path];
  });
}

export async function checkHeaders(
  input: string,
  { preview = false, dist = "dist", retry = false }: Options = {},
) {
  const base = origin(input);
  const deadline = AbortSignal.timeout(90_000);
  const paths = files(dist);
  if (!paths.includes("index.html")) throw new Error("index.html absent");
  const attempts = retry ? 10 : 1;
  for (let i = 1; i <= attempts; i++) {
    const get = (path: string, status = 200) =>
      read(base, path, status, preview, AbortSignal.any([deadline, AbortSignal.timeout(10_000)]));
    try {
      const index = readFileSync(join(dist, "index.html"));
      const page = await get("/");
      if (!page?.equals(index)) throw new Error("/ — version différente du dossier publié");
      const asset = page.toString().match(/<script\b[^>]*\bsrc="(\/assets\/[\w.-]+\.js)"/i)?.[1];
      if (!asset || !paths.includes(asset.slice(1)))
        throw new Error("/ — script local /assets/*.js introuvable");
      const alias = await get("/index.html");
      if (alias && !alias.equals(index))
        throw new Error("/index.html — fichier différent du dossier publié");
      for (const file of paths) {
        if (file === "index.html") continue;
        // Pages uses extensionless HTML URLs. Also check the actual error status separately.
        const path =
          file === "404.html" ? "/404" : "/" + file.split("/").map(encodeURIComponent).join("/");
        const body = await get(path);
        if (!body?.equals(readFileSync(join(dist, file))))
          throw new Error(path + " — fichier différent du dossier publié");
      }
      const missing = await get("/__deskfit-missing__", 404);
      // Vite preview has its own 404 body. Only the published site must serve ours.
      if (retry && !missing?.equals(readFileSync(join(dist, "404.html"))))
        throw new Error("404 — contenu différent de 404.html");
      deadline.throwIfAborted();
      return asset;
    } catch (error) {
      if (deadline.aborted)
        throw new Error("Délai global de 90 s dépassé — " + (error as Error).message, {
          cause: error,
        });
      if (i === attempts) throw error;
      console.warn("Propagation " + i + "/" + attempts + " — " + oneLine(error));
      await delay(4000, undefined, { signal: deadline }).catch((cause) => {
        throw new Error("Délai global de 90 s dépassé", { cause });
      });
    }
  }
}

if (import.meta.main) {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: {
        preview: { type: "boolean" },
        retry: { type: "boolean" },
        dist: { type: "string" },
      },
    });
    if (positionals.length !== 1) throw new Error("URL [--preview] [--dist dist] [--retry]");
    await checkHeaders(positionals[0]!, values);
    console.log("En-têtes et fichiers conformes, racine, index et erreur 404 vérifiés.");
  } catch (error) {
    console.error("Échec du contrôle des en-têtes — " + oneLine(error));
    process.exitCode = 1;
  }
}
