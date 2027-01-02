import { expect, test, type Page } from "./fixtures";
import { deskGroup, drawnDeskSize } from "./helpers/desk";
import { expectDeskInFreeZone } from "./helpers/framing";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name: "Add " + name, exact: true });
const toggle = (page: Page) =>
  page.getByRole("button", { name: "Desk and objects panel", exact: true });
const origins = (page: Page, mesh: string) =>
  page.evaluate((name) => window.__p152perf!.objects.originsMm(name), mesh);
const names = ["Monitor", "Keyboard", "Mouse", "PC case", "Desk mat"];

async function openDrawer(page: Page) {
  await expect(page.locator("[data-layout]")).toHaveAttribute("data-layout", "narrow");
  const left = toggle(page);
  if ((await left.getAttribute("aria-expanded")) === "false") await left.click();
  await expect(left).toHaveAttribute("aria-expanded", "true");
}

// One scene startup per desktop configuration, checking both placement orders across the suite.
test("library buttons place all five models, including mat supports, then stagger the second mat", async ({
  page,
}, info) => {
  const reverse = info.project.name === "chromium-1920";
  await page.goto("/");
  await waitForScene(page);
  if ((page.viewportSize()?.width ?? 1366) < 1024) await openDrawer(page);
  await page.getByRole("tab", { name: "Desk", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Add your first object" })).toBeVisible();
  if (!reverse) {
    await page.keyboard.press("Tab");
    await expect(button(page, "your first object")).toBeFocused();
  }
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

  // Two 900 × 400 mats cannot fit on 1400 × 700. Stagger by 40 from the first at x = 115.
  await button(page, "Desk mat").click();
  await expect
    .poll(() => origins(page, "mousepad:surface"))
    .toEqual([
      [115, 740, 105],
      [115 + 40, 740, 105],
    ]);
  await expect(page.getByText("6 objects on desk", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Doesn't fit · 1 issue" })).toBeVisible();
  await expect(page.getByRole("article")).toContainText(
    "Desk mat 2 and Desk mat 1 overlap by 400 mm.",
  );
  await page.setViewportSize({ width: 683, height: 384 });
  await openDrawer(page);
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
    /^Mouse 45 added\. 50 objects on desk\. Limit of 50 objects reached\. Doesn't fit · \d+ issues?\.$/,
  );
  await page.keyboard.press("Enter");
  await expect(page.getByText("50 objects on desk", { exact: true })).toBeVisible();
  await expect.poll(async () => (await origins(page, "mouse:body")).length).toBe(45);
  await page.setViewportSize({ width: reverse ? 390 : 568, height: 320 });
  await expect(page.getByText(limit, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("50 objects on desk", { exact: true })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 683, height: 384 });
  await page.keyboard.press("Escape");
  await expect(toggle(page)).toBeFocused();
  const bar = page.getByRole("toolbar", { name: "View" });
  await expect(bar).toBeVisible();
  const gap = await bar.evaluate((e) => window.innerHeight - e.getBoundingClientRect().bottom);
  expect(gap).toBe(info.project.name === "chromium-mobile" ? 8 : 20);
});

async function openLibrary(page: Page) {
  await page.goto("/");
  await waitForScene(page);
  if ((page.viewportSize()?.width ?? 1366) < 1024) await openDrawer(page);
  await page.getByRole("tab", { name: "Objects" }).click();
}

for (const [name, mesh, x, z] of [
  ["Speakers", "speakers:body", 0, -205],
  ["Desk lamp", "lamp:shade", 600, 50],
  ["Controller stand", "controller-stand:body", -515, 100],
] as const) {
  test("places " + name + " from Accessories on the default desk", async ({ page }) => {
    await openLibrary(page);
    await button(page, name).click();
    await expect(page.getByText(name + " added", { exact: true })).toBeVisible();
    await expect(page.getByText("1 object on desk", { exact: true })).toBeVisible();
    await expect.poll(() => origins(page, mesh)).toEqual([[x, 740, z]]);
  });
}

test("the lamp stays on the right beside the mounted screen and speakers", async ({ page }) => {
  await openLibrary(page);
  for (const name of ["Monitor", "Monitor arm", "Keyboard", "Mouse", "Desk mat", "Speakers"])
    await button(page, name).click();
  await expect.poll(() => origins(page, "monitor:screen")).toEqual([[45, 740, -210]]);
  await button(page, "Desk lamp").click();
  await expect(page.getByText("Desk lamp added", { exact: true })).toBeVisible();
  await expect.poll(() => origins(page, "lamp:shade")).toEqual([[600, 740, 50]]);
  expect(await origins(page, "monitor:screen")).toEqual([[45, 740, -210]]);
  expect(await origins(page, "mousepad:surface")).toEqual([[70, 740, 105]]);
  expect(await origins(page, "keyboard:body")).toEqual([[45, 744, 120]]);
  expect(await origins(page, "mouse:body")).toEqual([[395, 744, 110]]);
});

test("the arm replaces the selected monitor stand on the rear edge", async ({ page }) => {
  await openLibrary(page);
  await button(page, "Monitor").click();
  await expect.poll(() => origins(page, "monitor:stand")).toEqual([[45, 740, -220]]);
  await button(page, "Monitor arm").click();
  await expect(page.getByText("Monitor arm added", { exact: true })).toBeVisible();
  await expect(page.getByText("2 objects on desk", { exact: true })).toBeVisible();
  await expect.poll(() => origins(page, "monitor-arm:metal")).toEqual([[-396, 740, -320]]);
  expect(await origins(page, "monitor:stand")).toEqual([]);
  expect(await origins(page, "monitor:screen")).toEqual([[45, 740, -210]]);
});

test("the clamp and mounted panel follow the back edge during custom resizing", async ({
  page,
}) => {
  await openLibrary(page);
  await button(page, "Monitor").click();
  await button(page, "Monitor arm").click();
  await page.getByRole("tab", { name: "Desk", exact: true }).click();
  await deskGroup(page).getByText("Custom size", { exact: true }).click();
  const depth = page.getByRole("spinbutton", { name: "Depth cm", exact: true });
  for (const [cm, z] of [
    [100, -470],
    [50, -220],
    [70, -320],
  ] as const) {
    await depth.fill(String(cm));
    await depth.press("Enter");
    await expect.poll(async () => Math.round((await drawnDeskSize(page))!.depth)).toBe(cm * 10);
    await expect.poll(() => origins(page, "monitor-arm:metal")).toEqual([[-396, 740, z]]);
    await expect.poll(() => origins(page, "monitor:screen")).toEqual([[45, 740, z + 110]]);
    expect(await origins(page, "monitor:stand")).toEqual([]);
  }
});

test("two monitors share the rear row of the default desk", async ({ page }) => {
  await openLibrary(page);
  await button(page, "Monitor").click();
  await button(page, "Monitor").click();
  await expect
    .poll(() => origins(page, "monitor:stand"))
    .toEqual([
      [-266, 740, -220],
      [356, 740, -220],
    ]);
  await expect(page.getByText("2 objects on desk", { exact: true })).toBeVisible();
});

test("a second monitor beside the tower is placed with an issue", async ({ page }) => {
  await openLibrary(page);
  for (const name of names) await button(page, name).click();
  await expect.poll(() => origins(page, "mousepad:surface")).toEqual([[115, 740, 105]]);
  await button(page, "Monitor").click();
  await expect(page.getByRole("button", { name: /Doesn't fit/ })).toBeVisible();
  await expect(page.getByText("6 objects on desk", { exact: true })).toBeVisible();
  await expect(button(page, "Monitor")).toBeFocused();
  await expect.poll(() => origins(page, "monitor:stand")).toHaveLength(2);
  expect((await origins(page, "monitor:stand"))[0]).toEqual([45, 740, -220]);
});

test("the PC case cannot hide either monitor on the default desk", async ({ page }) => {
  await openLibrary(page);
  await button(page, "Monitor").click();
  await button(page, "Monitor").click();
  const pair = [
    [-266, 740, -220],
    [356, 740, -220],
  ];
  await expect.poll(() => origins(page, "monitor:stand")).toEqual(pair);
  await button(page, "PC case").click();
  await expect(page.getByRole("button", { name: /Doesn't fit/ })).toBeVisible();
  await expect(page.getByText("3 objects on desk", { exact: true })).toBeVisible();
  await expect(button(page, "PC case")).toBeFocused();
  await expect.poll(() => origins(page, "pc-case:feet")).toHaveLength(1);
  expect(await origins(page, "monitor:stand")).toEqual(pair);
});

// Intersection alone cannot detect a badge obscured by the sticky header.
async function expectCompactError(page: Page) {
  const card = page.getByRole("alert");
  await expect(card).toBeInViewport({ ratio: 1 });
  const header = await page.getByRole("banner").boundingBox();
  const bounds = await card.boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  const badge = card.locator('[data-icon="alert-triangle"]').locator("..");
  await expect(badge).toBeInViewport({ ratio: 1 });
  expect((await badge.boundingBox())!.height).toBe(32);
  for (const action of await card.getByRole("button").all()) {
    const box = await action.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.y + box!.height + 8).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
}

test.describe("touch library", () => {
  test.use({ hasTouch: true });
  test("a local failure stays visible and retryable above the hidden scene error", async ({
    page,
  }, info) => {
    const narrow = info.project.name === "chromium-1366";
    const portrait = narrow ? { width: 320, height: 568 } : { width: 390, height: 844 };
    await page.setViewportSize(portrait);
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
    const landscape = { width: narrow ? 568 : 390, height: 320 };
    await page.setViewportSize(landscape);
    await page.getByRole("tab", { name: "Objects" }).focus();
    await page.keyboard.press("Tab");
    await expect(button(page, "your first object")).toBeFocused();
    for (const name of names) {
      await page.keyboard.press("Tab");
      const row = button(page, name);
      await expect(row).toBeFocused();
      // IntersectionObserver clips against every scroll container, not just the viewport.
      await expect(row).toBeInViewport({ ratio: 1 });
      expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(mat).toHaveCSS("outline-style", "solid");
    const tabs = page.getByRole("tablist").locator("..");
    await expect(tabs).toHaveCSS("outline-style", "none");
    await expect(tabs).toHaveCSS("box-shadow", "none");
    await expect(error).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("0 objects on desk", { exact: true })).toBeInViewport({ ratio: 1 });
    await mat.tap();
    await expect(error).toHaveCount(0);
    await expect(page.getByText("Desk mat added", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await page.setViewportSize(portrait);
    await expect(page.getByText("Desk mat added", { exact: true })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(toggle(page)).toBeFocused();
    await expect(retry).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(landscape);
    await expectCompactError(page);
    await retry.press("Enter");
    const reload = page.getByRole("button", { name: "Reload page" });
    await expect(reload).toBeVisible();
    await expectCompactError(page);
    await openDrawer(page);
    await expect(reload).toHaveCount(0);
    await mat.press("Escape");
    await expect(toggle(page)).toBeFocused();
    await expectCompactError(page);
    await retry.press("Tab");
    await expect(reload).toBeFocused();
    await expect(reload).toHaveCSS("outline-style", "solid");
    await expectCompactError(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.getByRole("region", { name: "Properties" })).toContainText(
      "900 × 400 × 4 mm",
    );
    await expect(page.getByText("1 object on desk", { exact: true })).toBeVisible();
  });
});
