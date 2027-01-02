import { expect, test } from "./fixtures";
import { expectIdle, waitForScene } from "./helpers/perf";

test("slow camera motion reduces DPR then shadows without editing the setup", async ({
  page,
}, info) => {
  const dark = info.project.name === "chromium-1920";
  if (dark) await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await waitForScene(page);
  await page.getByRole("button", { name: "Got it" }).click();
  await page.evaluate(() => window.__p152perf!.objects.show("depth-busy"));
  await page.getByRole("tab", { name: "Objects" }).click();
  await page.getByRole("button", { name: "Add Mouse", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undo Add Mouse" })).toBeEnabled();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  const verdict = page.getByRole("button", { name: /Doesn't fit/ });
  await verdict.click();
  await page.getByRole("button", { name: "Top", exact: true }).click();
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  // Each finding queues its own search on intersection. Visit every actionable
  // card and wait for each result, including both findings on the Speakers card.
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(6);
  for (const [index, results] of [
    ["Move Speakers left", "Move Speakers forward"],
    ["No one-click change fits everything. Try fewer or smaller objects."],
    ["Set desk depth"],
    ["Leave the strip in front of the keyboard clear."],
  ].entries()) {
    const card = cards.nth(index);
    await card.scrollIntoViewIfNeeded();
    for (const result of results) await expect(card).toContainText(result);
  }
  await verdict.click();
  // One SVG group contains both contour strokes, hatches, all badges and
  // their leaders. Compare the entire projection at the original camera pose.
  const marks = page.locator("svg g:has(> [data-hatch])");
  await expect(marks.locator("[data-error] path").first()).toHaveAttribute("d", /^M/);
  await expect(marks.locator("[data-warning] path").first()).toHaveAttribute("d", /^M/);
  await expect(marks.locator("[data-hatch]")).toHaveAttribute("d", /^M/);
  await expect(marks.locator('[data-fit-label][visibility="visible"]')).toHaveCount(4);
  const state = async () => ({
    ...(await page.evaluate(() => ({
      document: window.__p152perf!.documentState(),
      pose: window.__p152perf!.cameraPose(),
      saved: localStorage.getItem("p152:v1:setup:current"),
    }))),
    verdict: await verdict.innerText(),
    marks: await marks.evaluate((group) => group.outerHTML),
    issues: await cards.allTextContents(),
  });
  const render = () =>
    page.evaluate(() => {
      const probe = window.__p152perf!;
      return [probe.dpr, probe.shadowSize];
    });
  const before = await state();
  expect(before.document.setup.objects).toHaveLength(11);
  expect(before.saved).not.toBeNull();
  expect(before.issues.length).toBeGreaterThan(1);
  expect(await render()).toEqual([1, 2048]);
  for (const size of [2048, 512]) {
    await page.evaluate(() => window.__p152perf!.simulateSlowMotion());
    await expect.poll(render).toEqual([0.75, size]);
    await expectIdle(page);
    expect(await state()).toEqual(before);
  }
  await expect(page.locator("[data-error] path").first()).toHaveAttribute("d", /^M/);
  await expect(page.locator("[data-hatch]")).toHaveAttribute("d", /^M/);
  await page.screenshot({ path: info.outputPath("low-selected.png"), animations: "disabled" });
  await page.locator("[data-scene-status]").press("Escape");
  await expect(page.locator("[data-actions]")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("low-alerts.png"), animations: "disabled" });
});

test("reduced DPR follows display changes at fixed CSS size and fractional zoom", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForScene(page);
  const cdp = await context.newCDPSession(page);
  const viewport = page.viewportSize()!;
  const dpr = () => page.evaluate(() => [window.devicePixelRatio, window.__p152perf!.dpr]);
  await page.evaluate(() => window.__p152perf!.simulateSlowMotion());
  await expect.poll(dpr).toEqual([1, 0.75]);
  for (const deviceScaleFactor of [2, 1, 1.25, 2, 1]) {
    const zoom = deviceScaleFactor === 1.25;
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: zoom ? Math.round(viewport.width / deviceScaleFactor) : viewport.width,
      height: zoom ? Math.round(viewport.height / deviceScaleFactor) : viewport.height,
      deviceScaleFactor,
      mobile: false,
    });
    // CDP changes devicePixelRatio silently at constant CSS size. Turn the
    // camera to exercise the next demand frame without faking a resize.
    if (!zoom) await page.locator("[data-scene-status]").press("ArrowRight");
    await expect.poll(dpr).toEqual([deviceScaleFactor, deviceScaleFactor * 0.75]);
  }
});
