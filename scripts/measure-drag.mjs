// UX-11, manual only. Run node scripts/measure-drag.mjs against the E2E preview.
// Count actual completed frames, without measure()'s artificial continuous invalidation.
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: false });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    reducedMotion: "reduce",
  });
  await page.goto(process.argv[2] ?? "http://localhost:4173/");
  await page.waitForFunction(() => globalThis.__p152perf?.frames > 0);
  await page.getByRole("button", { name: "Got it" }).click();
  await page.evaluate(() => globalThis.__p152perf.objects.show("twenty"));
  await page.getByRole("button", { name: "Top", exact: true }).click();
  await page.waitForFunction(() => globalThis.__p152perf.viewDirection()[1] < -0.99999);
  const { start, left, right, config, pose } = await page.evaluate(() => {
    const p = globalThis.__p152perf;
    const gl = globalThis.document.querySelector("canvas").getContext("webgl2");
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      start: p.projectMm(-555, 744, 320),
      left: p.projectMm(-900, 740, 290),
      right: p.projectMm(-240, 740, 390),
      pose: p.cameraPose(),
      config: {
        browser: navigator.userAgent,
        cpuThreads: navigator.hardwareConcurrency,
        gpu: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
        width: globalThis.innerWidth,
        height: globalThis.innerHeight,
        dpr: p.dpr,
        snap: globalThis.document
          .querySelector('[role="toolbar"] button:last-child')
          .getAttribute("aria-pressed"),
      },
    };
  });
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(...left, { steps: 10 });
  await page.locator("[data-dimensions]:not([hidden])").waitFor();
  await page.evaluate(() => globalThis.__p152perf.recordDrag());
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(...right, { steps: 50 });
    await page.mouse.move(...left, { steps: 50 });
  }
  const { frames, after, fit } = await page.evaluate(() => ({
    fit: globalThis.__p152perf.fitSamples,
    frames: globalThis.__p152perf.finishDrag(),
    after: globalThis.__p152perf.cameraPose(),
  }));
  await page.mouse.up();
  if (frames.length < 2) throw new Error("Too few frames");
  const durations = fit.map((s) => s.ms).sort((a, b) => a - b);
  if (!fit.some((s) => s.alerts)) throw new Error("Missing active alerts");
  const gaps = frames
    .slice(1)
    .map((t, i) => t - frames[i])
    .sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        config,
        objects: 20,
        fit: {
          samples: fit.length,
          maxAlerts: Math.max(...fit.map((s) => s.alerts)),
          medianMs: durations[Math.floor(durations.length / 2)],
          p95Ms: durations[Math.floor(durations.length * 0.95)],
          worstMs: durations.at(-1),
        },
        cameraFixed: pose.every((v, i) => v === after[i]),
        frames: frames.length,
        fps: (1000 * gaps.length) / (frames.at(-1) - frames[0]),
        p95Ms: gaps[Math.floor(0.95 * gaps.length)],
        worstMs: gaps.at(-1),
        gapsOver33Ms: gaps.filter((g) => g > 1000 / 30).length,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
