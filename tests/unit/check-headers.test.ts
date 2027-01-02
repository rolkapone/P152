import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { headersForPath } from "../../config/security-headers.mjs";
import { checkHeaders } from "../../scripts/check-headers";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn().mockResolvedValue(undefined) }));

describe("HTTP release check", () => {
  let base: string;
  let dist: string;
  let fault = "";
  const requests: string[] = [];
  const index = '<script src="/assets/test.js"></script>';
  const content: Record<string, string | Buffer> = {
    "index.html": index,
    "404.html": "missing",
    "assets/test.js": "export {}",
    "assets/scene.js": "export const scene = 1",
    "assets/test.css": "a{}",
    "fonts/font.woff2": Buffer.from([0, 255, 1, 128]),
    "LICENSE.txt": "notice",
  };
  const server = createServer((req, res) => {
    const path = req.url!;
    requests.push(path);
    const asset = path === "/assets/test.js";
    const missing = path === "/__deskfit-missing__";
    const headers = headersForPath(path);
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    if (fault === "absent" && missing) res.removeHeader("Cross-Origin-Resource-Policy");
    if (fault === "modified" && asset) res.setHeader("Content-Security-Policy", "default-src *");
    if (path.endsWith(".js")) res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    if (path.endsWith(".css"))
      res.setHeader(
        "Content-Type",
        fault === "type"
          ? "text/plain"
          : fault === "types"
            ? ["text/css", "text/plain"]
            : "text/css",
      );
    if (fault === "duplicate") res.setHeader("X-Content-Type-Options", ["nosniff", "nosniff"]);
    if (fault === "robots") res.setHeader("X-Robots-Tag", "noindex");
    if (fault === "cache") res.setHeader("Cache-Control", "no-cache");
    res.statusCode = missing && fault !== "fallback" ? 404 : 200;
    if (fault === "redirect") res.writeHead(302, { Location: "/" });
    if (path === "/index.html" && fault.startsWith("location:"))
      res.writeHead(308, { Location: fault.slice(9) });
    if (path === "/index.html" && fault === "double-location")
      res.writeHead(301, ["Location", "/", "Location", "/"]);
    const file = path === "/" ? "index.html" : path === "/404" ? "404.html" : path.slice(1);
    res.end(
      path === fault
        ? "unexpected"
        : (content[file] ?? (fault === "other-404" ? "host page" : "missing")),
    );
  });

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "deskfit-http-"));
    mkdirSync(join(dist, "assets"));
    mkdirSync(join(dist, "fonts"));
    for (const [file, body] of Object.entries(content)) writeFileSync(join(dist, file), body);
    writeFileSync(join(dist, "_headers"), "private config");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing port");
    base = "http://127.0.0.1:" + address.port;
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dist, { recursive: true, force: true });
  });

  it.each([
    ["absent", "/__deskfit-missing__ — Cross-Origin-Resource-Policy absent"],
    ["modified", "/assets/test.js — Content-Security-Policy modifié"],
    ["duplicate", "X-Content-Type-Options en double"],
    ["type", "/assets/test.css — Content-Type incorrect"],
    ["types", "/assets/test.css — Content-Type incorrect"],
    ["robots", "X-Robots-Tag en production"],
    ["cache", "Cache-Control modifié"],
    ["fallback", "HTTP 200, attendu 404"],
    ["redirect", "HTTP 302"],
    ["location:/other", "redirection interdite"],
    ["location://example.test/", "redirection interdite"],
    ["location:/?extra", "redirection interdite"],
    ["double-location", "redirection interdite"],
  ] as const)("rejects %s", async (kind, message) => {
    fault = kind;
    await expect(checkHeaders(base, { dist })).rejects.toThrow(message);
  });

  it.each([
    "/index.html",
    "/assets/test.js",
    "/assets/scene.js",
    "/fonts/font.woff2",
    "/LICENSE.txt",
    "/404",
  ])("compares the bytes of %s", async (path) => {
    fault = path;
    await expect(checkHeaders(base, { dist })).rejects.toThrow(path + " — fichier différent");
  });
  it("checks all files except _headers, allowing only an index redirect to the verified root", async () => {
    for (const location of ["/", base + "/"]) {
      requests.length = 0;
      fault = "location:" + location;
      await checkHeaders(base, { dist });
      expect(requests.slice().sort()).toEqual(
        [
          "/",
          "/index.html",
          "/404",
          "/assets/test.js",
          "/assets/scene.js",
          "/assets/test.css",
          "/fonts/font.woff2",
          "/LICENSE.txt",
          "/__deskfit-missing__",
        ].sort(),
      );
    }
  });

  it("compares the 404 page of the published site", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fault = "other-404";
    await expect(checkHeaders(base, { dist })).resolves.toBe("/assets/test.js");
    await expect(checkHeaders(base, { dist, retry: true })).rejects.toThrow("404 — contenu");
    warn.mockRestore();
  });

  it("requires noindex on previews", async () => {
    fault = "";
    await expect(checkHeaders(base, { dist, preview: true })).rejects.toThrow(
      "X-Robots-Tag absent",
    );
    fault = "robots";
    await expect(checkHeaders(base, { dist, preview: true })).resolves.toBe("/assets/test.js");
  });

  it("stops after ten attempts or as soon as propagation finishes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      fault = "duplicate";
      requests.length = 0;
      await expect(checkHeaders(base, { dist, retry: true })).rejects.toThrow("en double");
      expect(requests).toHaveLength(10);
      fault = "modified";
      warn.mockImplementationOnce(() => {
        fault = "";
      });
      await expect(checkHeaders(base, { dist, retry: true })).resolves.toBe("/assets/test.js");
      expect(warn).toHaveBeenCalledTimes(10);
    } finally {
      warn.mockRestore();
    }
  });

  it("shares the global deadline across retries even if individual requests could continue", async () => {
    fault = "duplicate";
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(deadline.signal);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => deadline.abort());
    try {
      requests.length = 0;
      await expect(checkHeaders(base, { dist, retry: true })).rejects.toThrow("Délai global");
      expect(timeout.mock.calls.filter(([ms]) => ms === 90_000)).toHaveLength(1);
      expect(requests).toHaveLength(1);
    } finally {
      warn.mockRestore();
      timeout.mockRestore();
    }
  });

  it.each(["http://example.test", "https://user@example.test", "https://example.test/path"])(
    "refuses %s before making a request",
    async (url) => {
      await expect(checkHeaders(url, { dist })).rejects.toThrow("URL racine");
    },
  );
});
