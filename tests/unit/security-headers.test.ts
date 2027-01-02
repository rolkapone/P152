// SEC-03a: config/security-headers.mjs is the single source of the HTTP security headers.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, preview } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkHeaders } from "../../scripts/check-headers";
import {
  CSP,
  SECURITY_HEADERS,
  renderHeadersFile,
  securityHeadersPlugin,
} from "../../config/security-headers.mjs";

describe("security headers config", () => {
  it("has a strict CSP matching ADR-OPS-06", () => {
    expect(CSP).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; " +
        "connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; " +
        "form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
    );
    expect(CSP).not.toMatch(/unsafe-inline|unsafe-eval|unsafe-hashes|wasm-unsafe-eval/);
  });

  it("carries the other mandatory headers", () => {
    expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["Referrer-Policy"]).toBe("no-referrer");
    expect(SECURITY_HEADERS["Permissions-Policy"]).toContain("camera=()");
    expect(SECURITY_HEADERS["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(SECURITY_HEADERS["Cross-Origin-Resource-Policy"]).toBe("same-origin");
    expect(SECURITY_HEADERS["Strict-Transport-Security"]).toMatch(/^max-age=\d+$/);
  });

  it("renders a _headers file with every global header and LF endings", () => {
    const file = renderHeadersFile();
    expect(file).toContain("/appearance.js\n  Cache-Control: no-cache\n");
    expect(file).not.toContain("\r");
    expect(file.endsWith("\n")).toBe(true);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(file).toContain(`  ${name}: ${value}\n`);
    }
  });

  it("keeps the root out of caches and limits noindex to previews", () => {
    const file = renderHeadersFile();
    expect(file).toContain("\n/\n  Cache-Control: no-store\n");
    expect(file).toContain("\n/index.html\n  Cache-Control: no-store\n");
    expect(file).toContain("\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n");
    expect(file).not.toContain("X-Robots-Tag");
    expect(renderHeadersFile(true).match(/X-Robots-Tag: noindex/g)).toHaveLength(1);
  });
});

describe("dist/_headers", () => {
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "p152-headers-"));
    writeFileSync(
      join(dir, "index.html"),
      '<!doctype html><script type="module" src="/main.js"></script>',
    );
    writeFileSync(join(dir, "main.js"), "console.log('test')");
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it.each(["production", "preview"])(
    "checks real Vite responses and _headers in %s mode",
    async (mode) => {
      const options = {
        configFile: false,
        root: dir,
        mode,
        logLevel: "silent",
        build: { outDir: join(dir, mode) },
      } as const;
      const isPreview = mode === "preview";
      await build({ ...options, plugins: [securityHeadersPlugin()] });
      expect(readFileSync(join(dir, mode, "_headers"), "utf8")).toBe(renderHeadersFile(isPreview));
      const server = await preview({
        ...options,
        plugins: [securityHeadersPlugin()],
        preview: { host: "127.0.0.1", port: 0 },
      });
      try {
        const address = server.httpServer.address();
        if (!address || typeof address === "string") throw new Error("Missing Vite port");
        const url = "http://127.0.0.1:" + address.port;
        await expect(
          checkHeaders(url, { preview: isPreview, dist: join(dir, mode) }),
        ).resolves.toMatch(/^\/assets\//);
      } finally {
        await server.close();
      }
    },
  );

  it.skipIf(!existsSync("dist/_headers"))("the project build output matches too", () => {
    expect(readFileSync("dist/_headers", "utf8")).toBe(renderHeadersFile());
  });
});
