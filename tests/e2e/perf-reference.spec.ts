import { writeFile } from "node:fs/promises";
import { expect, test } from "./fixtures";
import { PERF_BUDGET, waitForScene } from "./helpers/perf";

const gpu = !process.env["CI"] && process.env["E2E_GPU"] === "1";
// Test throughput, independent of the display refresh (59.94 Hz, 60 Hz…).
// Leave frame pacing intact for the rest of the suite.
if (gpu)
  test.use({
    launchOptions: async ({ launchOptions }, provide) => {
      await provide({
        ...launchOptions,
        args: [...(launchOptions.args ?? []), "--disable-frame-rate-limit", "--disable-gpu-vsync"],
      });
    },
  });

test("20 objects in orbit at 1366 × 768", async ({ page }, info) => {
  const minimum = Number(process.env["E2E_MIN_FPS"] ?? (gpu ? 60 : 0.25));
  expect(Number.isFinite(minimum) && minimum > 0).toBe(true);
  expect(page.viewportSize()).toEqual({ width: 1366, height: 768 });
  await page.goto("/");
  await waitForScene(page);
  const result = await page.evaluate(
    async (frames) => {
      const probe = window.__p152perf!;
      const readyMs = performance.now();
      await probe.objects.show("twenty", "orbit");
      const count = probe.documentState().setup.objects.length;
      const gl = document.querySelector("canvas")!.getContext("webgl2")!;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string;
      const samples = [];
      // World translation only: a lens change alone cannot fake the orbit.
      const position = () => probe.cameraPose().slice(12, 15);
      for (let i = 0; i < 3; i++) {
        const from = position();
        const measure = await probe.measure({ frames });
        const travel = Math.hypot(...position().map((v, axis) => v - from[axis]!));
        samples.push({ ...measure, cameraDisplacementM: travel });
      }
      const fps = samples.map((s) => s.fps).sort((a, b) => a - b)[1]!;
      return {
        count,
        renderer,
        readyMs,
        dpr: probe.dpr,
        shadowSize: probe.shadowSize,
        fps,
        samples,
      };
    },
    gpu ? 60 : 5,
  );
  const report = { viewport: page.viewportSize(), minimum, uncapped: gpu, ...result };
  const path = info.outputPath("fps-20.json");
  await writeFile(path, JSON.stringify(report, null, 2));
  await info.attach("fps-20", { path, contentType: "application/json" });
  expect(result.count).toBe(20);
  expect(result.dpr).toBe(1);
  expect(result.shadowSize).toBe(2048);
  if (gpu) expect(result.renderer).not.toMatch(/swiftshader|llvmpipe|software/i);
  for (const sample of result.samples) {
    expect(sample.cameraDisplacementM).toBeGreaterThan(0);
    expect(sample.drawCalls).toBeGreaterThan(0);
    expect(sample.drawCalls).toBeLessThanOrEqual(PERF_BUDGET.drawCalls);
    expect(sample.triangles).toBeLessThanOrEqual(PERF_BUDGET.triangles);
  }
  expect(result.fps).toBeGreaterThanOrEqual(minimum);
});
