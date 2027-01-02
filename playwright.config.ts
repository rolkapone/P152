import { defineConfig, devices } from "@playwright/test";

// One port per worktree: with a shared port, reuseExistingServer would test another branch.
const PORT = Number(process.env["E2E_PORT"] ?? 4173);
// Pin both ends to IPv4 loopback. On Windows, concurrent ::1 requests stalled
// while receiving even the preview HTML, before the scene could load.
const baseURL = `http://127.0.0.1:${PORT}`;
const isCI = Boolean(process.env["CI"]);
// E2E_GPU=1 (local only): render on the graphics card, much faster than SwiftShader. CI stays the reference.
const launchOptions =
  !isCI && process.env["E2E_GPU"] === "1"
    ? { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }
    : {};
// Le projet mobile est prévu mais désactivé au MVP (écran minimal 1366x768, cf. docs/design/ux/principes.md).
// Activer avec E2E_MOBILE=1.
const withMobile = process.env["E2E_MOBILE"] === "1";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  // Les captures de référence ne sont générées/comparées que dans l'image Playwright (ADR-OPS-05).
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: isCI,
  // Pas de retry : un test instable est un bug à signaler, pas à masquer (règle QA).
  retries: 0,
  // The 3D view renders with SwiftShader (CPU): parallel pages saturate the CPU and time out
  // in goto / waitForScene (US-004: 16 workers on 24 threads; US-005 QA: 4 workers with
  // --repeat-each=3, docs/qa/US-005.md). 2 workers locally, as in CI.
  workers: 2,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  // Runner CI (2 vCPU, SwiftShader) : chaque chargement de la scène prend ~15 s (4-5 s en local),
  // un test à plusieurs actions dépasse 30 s (docs/qa/ci-e2e-runner.md). Délais élargis, sans retry
  // et sans assouplir d'assertion ; les tests longs sont découpés.
  timeout: isCI ? 90_000 : 30_000,
  // Loads the 3D view once before the workers start (cold start, see global-setup.ts).
  globalSetup: "./tests/e2e/global-setup.ts",
  expect: {
    timeout: isCI ? 15_000 : 5_000,
    // Rendu WebGL logiciel (SwiftShader) : anti-crénelage légèrement variable.
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, threshold: 0.2, animations: "disabled" },
  },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "en-US",
  },
  projects: [
    {
      name: "chromium-1366",
      use: { ...devices["Desktop Chrome"], launchOptions, viewport: { width: 1366, height: 768 } },
    },
    {
      name: "chromium-1920",
      testIgnore: "**/perf-reference.spec.ts",
      use: { ...devices["Desktop Chrome"], launchOptions, viewport: { width: 1920, height: 1080 } },
    },
    {
      name: "firefox-1366",
      testMatch: "**/reference.spec.ts",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1366, height: 768 },
        // Linux CI uses Mesa with a virtual X display for Firefox WebGL2.
        headless: !(isCI && process.platform === "linux"),
        launchOptions: isCI ? { firefoxUserPrefs: { "webgl.force-enabled": true } } : {},
      },
    },
    // Opt in locally with E2E_FIREFOX=1 and --project firefox-help.
    ...(process.env["E2E_FIREFOX"] === "1"
      ? [
          {
            name: "firefox-help",
            testMatch: /(help|welcome)\.spec\.ts$/,
            grep: /@cross-browser/,
            use: {
              ...devices["Desktop Firefox"],
              launchOptions: { args: [] },
              viewport: { width: 1366, height: 768 },
            },
          },
        ]
      : []),
    ...(withMobile
      ? [
          {
            name: "chromium-mobile",
            testIgnore: "**/perf-reference.spec.ts",
            use: { ...devices["Pixel 7"], launchOptions, viewport: { width: 390, height: 844 } },
          },
        ]
      : []),
  ],
  // Sert le build E2E (pnpm build:e2e doit avoir été exécuté) avec les en-têtes de production
  // (config/security-headers.mjs, via le plugin Vite : preview.headers, ADR-OPS-06).
  webServer: {
    command: `pnpm exec vite preview --outDir dist-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
