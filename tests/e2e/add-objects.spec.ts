import { expect, test, type Page } from "./fixtures";
import { expectDeskInFreeZone } from "./helpers/framing";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name: "Add " + name, exact: true });
const toggle = (page: Page) =>
  page.getByRole("button", { name: "Desk and objects panel", exact: true });
const origins = (page: Page, mesh: string) =>
  page.evaluate((name) => window.__p152perf!.objects.originsMm(name), mesh);

// One scene startup per desktop configuration, checking both placement orders across the suite.
test("library buttons place all five models, including mat supports, then fall back at the centre", async ({
  page,
}, info) => {
  const reverse = info.project.name === "chromium-1920";
  const names = ["Monitor", "Keyboard", "Mouse", "PC case", "Desk mat"];
  await page.goto("/");
  await waitForScene(page);
  if ((page.viewportSize()?.width ?? 1366) < 1024) await toggle(page).click();
  await page.getByRole("tab", { name: "Desk", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Add your first object" })).toBeVisible();
  for (const name of reverse ? names.toReversed() : names) {
    if (reverse) await button(page, name).click();
    else {
      await page.keyboard.press("Tab");
      await expect(button(page, name)).toBeFocused();
      await page.keyboard.press(name === "Mouse" ? "Space" : "Enter");
    }
    await expect(button(page, name)).toBeFocused();
    await expect(page.getByText(name + " added", { exact: true })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByText("5 objects on desk", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const objects = window.__p152perf!.objects;
        return {
          keyboard: objects.originsMm("keyboard:body"),
          mouse: objects.originsMm("mouse:body"),
          mat: objects.originsMm("mousepad:surface"),
          monitor: objects.originsMm("monitor:stand"),
          tower: objects.originsMm("pc-case:feet"),
        };
      }),
    )
    .toEqual({
      keyboard: [[45, 744, 120]],
      mouse: [[395, 744, 110]],
      mat: [[115, 740, 105]],
      monitor: [[45, 740, -220]],
      tower: [[-535, 740, -65]],
    });
  await expectDeskInFreeZone(page, true);

  // Two 900 × 400 mats cannot fit side by side or front to back on 1400 × 700.
  await button(page, "Desk mat").click();
  await expect
    .poll(() => origins(page, "mousepad:surface"))
    .toEqual([
      [115, 740, 105],
      [0, 740, 0],
    ]);
  await expect(page.getByText("6 objects on desk", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 683, height: 384 });
  await toggle(page).click();
  await expect(page.getByRole("toolbar", { name: "View" })).toHaveCount(0);
  const mouse = button(page, "Mouse");
  // Exercise the real handler without paying for 43 intermediate software renders.
  await mouse.evaluate((element) => {
    for (let i = 0; i < 43; i++) (element as HTMLButtonElement).click();
  });
  await expect(page.getByText("49 objects on desk", { exact: true })).toBeInViewport({ ratio: 1 });
  await mouse.click();
  await expect(mouse).toBeFocused();
  const limit = "Limit of 50 objects reached.";
  await expect(mouse).toHaveAccessibleDescription(limit);
  await expect(page.getByText(limit, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Mouse added. 50 objects on desk. " + limit,
  );
  await page.keyboard.press("Enter");
  await expect(page.getByText("50 objects on desk", { exact: true })).toBeVisible();
  await expect.poll(async () => (await origins(page, "mouse:body")).length).toBe(45);
  await page.keyboard.press("Escape");
  await expect(toggle(page)).toBeFocused();
  await expect(page.getByRole("toolbar", { name: "View" })).toBeVisible();
});

test.describe("touch library", () => {
  test.use({ hasTouch: true });
  test("a local failure stays visible and retryable above the hidden scene error", async ({
    page,
  }, info) => {
    const narrow = info.project.name === "chromium-1366";
    await page.setViewportSize(narrow ? { width: 320, height: 568 } : { width: 390, height: 844 });
    await page.route("**/assets/SceneCanvas-*.js", (route) => route.abort());
    await page.goto("/");
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await toggle(page).tap();
    await expect(retry).toHaveCount(0);
    await page.getByRole("tab", { name: "Objects" }).tap();
    const mat = button(page, "Desk mat");
    await page.evaluate(() => {
      const uuid = crypto.randomUUID.bind(crypto);
      crypto.randomUUID = () => {
        crypto.randomUUID = uuid;
        throw new Error("No ID");
      };
    });
    await mat.tap();
    const error = page.getByRole("alert");
    await expect(error).toHaveText("Couldn’t add Desk mat. Try again.");
    await expect(error).toBeInViewport({ ratio: 1 });
    await expect(mat).toBeInViewport({ ratio: 1 });
    await mat.tap();
    await expect(error).toHaveCount(0);
    await expect(page.getByText("Desk mat added", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(toggle(page)).toBeFocused();
    await expect(retry).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.getByRole("region", { name: "Properties" })).toContainText(
      "900 × 400 × 4 mm",
    );
    await expect(page.getByText("1 object on desk", { exact: true })).toBeVisible();
  });
});
