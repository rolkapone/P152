import { fixture } from "../unit/helpers/fixtures";
import { test, expect, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";
import { deskGroup } from "./helpers/desk";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("spinbutton", { name, exact: true });
const origins = (page: Page, name: string) =>
  page.evaluate((n) => window.__p152perf!.objects.originsMm(n), name);
const pose = (page: Page) => page.evaluate(() => window.__p152perf!.cameraPose());
const dimensions = (page: Page) => page.locator("[data-dimensions]");
const point = (page: Page, x: number, z: number, y = 740) =>
  page.evaluate(([x, y, z]) => window.__p152perf!.projectMm(x, y, z), [x, y, z] as const);
/** The resize and the view buttons animate the camera: wait until two reads agree. */
async function settled(page: Page) {
  let last: number[] | null = null;
  await expect
    .poll(async () => {
      const now = await pose(page);
      const same = last !== null && now.every((v, i) => Math.abs(v - last![i]!) < 1e-6);
      last = now;
      return same;
    })
    .toBe(true);
}
async function start(page: Page, items: string[], corner = false) {
  await page.goto("/");
  await waitForScene(page);
  await button(page, "Got it").click();
  if (corner) await deskGroup(page).getByText("Corner desk", { exact: true }).click();
  await page.getByRole("tab", { name: "Objects" }).click();
  for (const item of items) await button(page, "Add " + item).click();
  await button(page, "Top").click();
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  await settled(page);
}
async function drag(page: Page, x: number, z: number, toX: number, toZ: number) {
  await page.mouse.move(...(await point(page, x, z)));
  await page.mouse.down();
  await page.mouse.move(...(await point(page, toX, toZ)), { steps: 5 });
  await expect(dimensions(page)).toBeVisible();
}

test("UX-1/2/3/4/7 off-centre grip, mat, live dimensions, fixed camera and one announcement", async ({
  page,
}) => {
  await start(page, ["Keyboard", "Desk mat"]);
  const before = await pose(page);
  const status = page.getByRole("main").getByRole("status");
  await page.mouse.click(...(await point(page, -510, 120)));
  await expect(field(page, "X mm")).toHaveCount(0);
  await page.mouse.move(...(await point(page, 85, 120)));
  await expect(page.locator("[data-hover] path").first()).toHaveAttribute("d", /^M/);
  await page.mouse.down();
  await page.mouse.move(...(await point(page, 40, 170)), { steps: 5 });
  await expect(dimensions(page)).toContainText("700 mm from left edge");
  await expect(dimensions(page)).toContainText("180 mm from front edge");
  await expect(field(page, "X mm")).toHaveValue("700");
  await expect(field(page, "Y mm")).toHaveValue("180");
  await expect(page.locator("[data-guides] path").first()).toHaveAttribute("d", /^M.*L.*L/);
  await expect.poll(() => origins(page, "keyboard:body")).toEqual([[0, 744, 170]]);
  await page.mouse.move(...(await point(page, -540, 170)));
  await expect.poll(() => origins(page, "keyboard:body")).toEqual([[-580, 740, 170]]);
  await page.mouse.move(...(await point(page, 40, 170)));
  expect(await pose(page)).toEqual(before);
  await page.mouse.up();
  await expect(status).toHaveText(
    "Keyboard moved. 700 mm from left edge, 180 mm from front edge. It fits · 1 tip.",
  );
  await expect(dimensions(page)).toBeHidden();
  await expect(field(page, "X mm")).toHaveValue("700");
  await expect(field(page, "Y mm")).toHaveValue("180");
  expect(await pose(page)).toEqual(before);
  await expect(page.locator("g[data-selected] path").first()).toHaveAttribute("d", /^M/);
});

/** Turns the only keyboard to 30° from the panel and returns its Rotation field. */
async function rotateKeyboard(page: Page) {
  const rotation = field(page, "Rotation °");
  await rotation.fill("30");
  await rotation.press("Enter");
  await expect.poll(() => origins(page, "keyboard:body")).toEqual([[45, 740, 120]]);
  return rotation;
}

test("UX-4/8 Shift re-resolves without moving the mouse and Escape rolls back", async ({
  page,
}) => {
  await start(page, ["Keyboard"]);
  const snap = button(page, "Snap");
  await rotateKeyboard(page);
  await drag(page, 45, 120, 103, 170);
  await expect(dimensions(page)).toContainText("800 mm from left edge");
  await page.keyboard.down("Shift");
  await expect(dimensions(page)).toContainText("Free move");
  await expect(dimensions(page)).toContainText(/80[1-5] mm from left edge/);
  await expect(snap).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.up("Shift");
  await expect(dimensions(page)).toContainText("800 mm from left edge");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(dimensions(page)).toBeHidden();
  await expect.poll(() => origins(page, "keyboard:body")).toEqual([[45, 740, 120]]);
});

test("UX-4/7 Snap off persists after a drop and the rotation is kept", async ({ page }) => {
  await start(page, ["Keyboard"]);
  const snap = button(page, "Snap");
  const rotation = await rotateKeyboard(page);
  await snap.press("Space");
  await drag(page, 45, 120, 103, 170);
  await expect(dimensions(page)).toContainText("Free move");
  await page.mouse.up();
  await expect(field(page, "X mm")).toHaveValue(/^80[1-5]$/);
  await expect(rotation).toHaveValue("30");
  await expect(snap).toHaveAttribute("aria-pressed", "false");
});

test("UX-6 mounted panel only selects, clamp and screen travel together", async ({ page }) => {
  await start(page, ["Monitor", "Monitor arm"]);
  const original = await origins(page, "monitor:screen");
  await page.mouse.move(...(await point(page, 145, -210, 1080)));
  await page.mouse.down();
  await page.mouse.move(...(await point(page, 300, -30)));
  await page.mouse.up();
  await expect(page.getByRole("region", { name: "Properties" })).toContainText(
    "Moves with Monitor arm.",
  );
  await expect(dimensions(page)).toBeHidden();
  expect(await origins(page, "monitor:screen")).toEqual(original);
  await button(page, "Select arm").click();
  const x = (await origins(page, "monitor-arm:metal"))[0]![0]!;
  await page.keyboard.down("Shift");
  await drag(page, x, -320, x + 130, 140);
  await expect(dimensions(page)).toContainText("700 mm from front edge");
  const moved = await origins(page, "monitor-arm:metal");
  const screen = await origins(page, "monitor:screen");
  expect(moved[0]![2]).toBe(-320);
  expect(moved[0]![0]! - x).toBeGreaterThan(120);
  expect(screen[0]![0]! - original[0]![0]!).toBe(moved[0]![0]! - x);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(field(page, "Y mm")).toHaveCount(0);
  expect(await origins(page, "monitor:screen")).toEqual(screen);
});

test("UX-5 L notch returns to the nearest inner edge, while typed values are refused", async ({
  page,
}) => {
  await start(page, ["Keyboard"], true);
  const [[x, , z]] = (await origins(page, "keyboard:body")) as [[number, number, number]];
  await drag(page, x, z, -200, 80);
  await expect(dimensions(page)).toContainText("800 mm from front edge");
  await page.mouse.up();
  const y = field(page, "Y mm");
  await expect(y).toHaveValue("800");
  await y.fill("799");
  await y.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Choose a point on the desktop.");
  await expect.poll(() => origins(page, "keyboard:body")).toEqual([[-200, 740, -100]]);
});

for (const [width, height] of [
  [1024, 768],
  [683, 384],
  [390, 420],
] as const) {
  test("UX-9/10 readable dimensions and Snap at " + width + " CSS pixels", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await start(page, ["Keyboard"]);
    await page.setViewportSize({ width, height });
    const snap = button(page, "Snap");
    await expect(snap).toBeInViewport({ ratio: 1 });
    await button(page, "Front").focus();
    await page.keyboard.press("Tab");
    await expect(snap).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(button(page, "Front")).toBeFocused();
    await button(page, "Top").click();
    await expect
      .poll(() => page.evaluate(() => window.__p152perf!.viewDirection()[1]))
      .toBeLessThan(-0.99999);
    await settled(page);
    await drag(page, 45, 120, 180, -50);
    for (const label of await dimensions(page).locator("span").all()) {
      await expect(label).toBeInViewport({ ratio: 1 });
      const box = (await label.boundingBox())!;
      const bar = (await page.getByRole("toolbar").boundingBox())!;
      expect(box.y + box.height).toBeLessThan(bar.y);
    }
    await page.mouse.up();
    if (width < 1024) {
      const toggle = button(page, "Properties and alerts panel");
      await toggle.click();
      await expect(page.getByRole("toolbar")).toHaveCount(0);
      await page.getByRole("combobox", { name: "Selected item" }).focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      await expect(snap).toBeInViewport({ ratio: 1 });
    }
  });
}

for (const gesture of ["drag", "rotation"]) {
  // One dialog per test: four gestures in a row exceed the time limit on a software renderer.
  for (const [name, action, title] of [
    ["Help", null, "Help"],
    ["Alert settings", null, "Alert settings"],
    ["File", "New setup", "Start a new setup?"],
    ["File", "Import setup…", "Replace current setup?"],
  ] as const) {
    test(`opening ${action ?? name} cancels the active ${gesture} before Escape`, async ({
      page,
    }) => {
      await start(page, ["Keyboard"]);
      const keys = () => origins(page, "keyboard:keycaps");
      await expect.poll(keys).toHaveLength(104);
      const original = await keys();
      if (gesture === "drag") {
        await drag(page, 45, 120, 103, 170);
      } else {
        const grip = page.locator("[data-grip]");
        await expect(grip).toBeVisible();
        const box = (await grip.boundingBox())!;
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 30, y + 18, { steps: 2 });
      }
      await expect.poll(keys).not.toEqual(original);
      await button(page, name).press("Enter");
      if (action) {
        const picker = action === "Import setup…" ? page.waitForEvent("filechooser") : null;
        await page.getByRole("menuitem", { name: action }).press("Enter");
        if (picker)
          await (
            await picker
          ).setFiles({
            name: "setup.json",
            mimeType: "application/json",
            buffer: Buffer.from(fixture("valid", "full")),
          });
      }
      const modal = page.getByRole("dialog", { name: title });
      await expect(modal).toBeVisible();
      await expect.poll(keys).toEqual(original);
      await page.mouse.move(20, 20);
      await page.keyboard.press("Escape");
      await expect(modal).toBeHidden();
      await expect(button(page, name)).toBeFocused();
      await page.mouse.up();
      await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
      expect(await keys()).toEqual(original);
    });
  }
}
