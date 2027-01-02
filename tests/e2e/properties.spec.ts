import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const picker = (page: Page) => page.getByRole("combobox", { name: "Selected item" });
const spin = (page: Page, name: string) => page.getByRole("spinbutton", { name, exact: true });
const origins = (page: Page, name: string) =>
  page.evaluate((mesh) => window.__p152perf!.objects.originsMm(mesh), name);
const right = (page: Page) => page.getByRole("button", { name: "Properties and alerts panel" });
async function start(page: Page, ...items: string[]) {
  await page.goto("/");
  await waitForScene(page);
  const narrow = page.viewportSize()!.width < 1024;
  if (narrow) await page.getByRole("button", { name: "Desk and objects panel" }).click();
  await page.getByRole("tab", { name: "Objects" }).click();
  for (const name of items)
    await page.getByRole("button", { name: "Add " + name, exact: true }).click();
  if (narrow) await right(page).click();
}

test("speakers keep the single cabinet size when spacing and toe-in change", async ({ page }) => {
  await start(page, "Speakers");
  const spacing = spin(page, "Spacing mm");
  await spacing.fill("900");
  await spacing.press("Tab");
  const toe = spin(page, "Toe-in °");
  await expect(toe).toBeFocused();
  await toe.press("ArrowUp");
  await expect(toe).toHaveValue("13");
  await expect(page.getByRole("region", { name: "Properties" })).toContainText(
    "150 × 200 × 260 mm",
  );
  await spin(page, "Width mm").fill("155");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Properties" })).toContainText(
    "155 × 200 × 260 mm",
  );
  await expect(spacing).toHaveValue("900");
});

test("desk lamp previews its height and offers a light switch without color temperature", async ({
  page,
}) => {
  await start(page, "Desk lamp");
  const height = spin(page, "Height mm");
  await height.fill("500");
  const panel = page.getByRole("region", { name: "Properties" });
  await expect(panel).toContainText("160 × 160 × 500 mm");
  await height.press("Escape");
  await expect(height).toHaveValue("450");
  const light = panel.getByRole("combobox", { name: "Light", exact: true });
  await light.selectOption({ label: "On" });
  await expect(light.locator("option:checked")).toHaveText("On");
  await expect(panel.getByText(/color temperature/i)).toHaveCount(0);
  await spin(page, "Reach mm").press("Home");
  await expect(spin(page, "Reach mm")).toHaveValue("0");
});

test("controller stand toggles the rendered gamepad and edits the base", async ({ page }) => {
  await start(page, "Controller stand");
  const choice = page.getByRole("combobox", { name: "Show controller" });
  const controller = () => origins(page, "controller-stand:accent");
  await expect.poll(controller).toHaveLength(1);
  await choice.selectOption({ label: "No" });
  await expect.poll(controller).toEqual([]);
  await spin(page, "Depth mm").press("End");
  await expect(page.getByRole("region", { name: "Properties" })).toContainText(
    "110 × 180 × 150 mm",
  );
  await choice.selectOption({ label: "Yes" });
  await expect.poll(controller).toHaveLength(1);
});

for (const value of ["703", "370"])
  test("adding a monitor preserves the first at X=" + value, async ({ page }) => {
    await start(page, "Monitor");
    const x = spin(page, "X mm");
    const add = page.getByRole("button", { name: "Add Monitor", exact: true });
    const stands = () => origins(page, "monitor:stand");
    const narrow = page.viewportSize()!.width < 1024;

    await x.fill(value);
    await x.press("Enter");
    if (narrow) await page.getByRole("button", { name: "Desk and objects panel" }).click();
    await add.click();
    if (value === "703") {
      await expect(page.getByRole("button", { name: /Doesn't fit/ })).toBeVisible();
      await expect.poll(stands).toHaveLength(2);
      expect((await stands())[0]).toEqual([3, 740, -220]);
      if (narrow) await right(page).click();
      await expect(picker(page).locator("option:checked")).toHaveText("Monitor 2");
    } else {
      await expect.poll(stands).toHaveLength(2);
      expect((await stands())[0]).toEqual([-330, 740, -220]);
      await expect(page.getByRole("button", { name: /It fits/ })).toBeVisible();
    }
  });

for (const height of [768, 900]) {
  test(
    "UX-4 reveals the whole rejected field inside the inspector at 1366 × " + height,
    async ({ page }) => {
      await page.setViewportSize({ width: 1366, height });
      await start(page, "Monitor");
      const pane = page.getByRole("complementary", { name: "Properties and alerts" });
      const depth = spin(page, "Panel depth mm");
      await depth.fill("90");
      await pane.evaluate((node) => {
        node.scrollTop = 0;
      });
      await depth.press("Enter");
      const error = pane.getByRole("alert");
      await expect(error).toHaveText("Enter a panel depth between 15 and 80 mm.");
      await expect(depth).toHaveValue("90");
      await expect(depth).toBeFocused();
      for (const node of [pane.getByText("Panel depth", { exact: true }), depth, error]) {
        await expect(node).toBeInViewport({ ratio: 1 });
      }
      expect(await pane.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await pane.evaluate((node) => {
        node.scrollTop = 0;
      });
      await right(page).click();
      await right(page).click();
      await expect(error).toBeInViewport({ ratio: 1 });
      await expect(pane.getByText("Panel depth", { exact: true })).toBeInViewport({ ratio: 1 });
      await depth.press("Escape");
      await expect(depth).toHaveValue("40");
      await depth.fill("90");
      await page.keyboard.press("Tab");
      await expect(depth).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(spin(page, "Base width mm")).toBeFocused();
      await picker(page).selectOption({ index: 0 });
      await expect(error).toHaveCount(0);
      await picker(page).selectOption({ index: 1 });
      await expect(depth).toHaveValue("40");
    },
  );
}

test("UX-1/2/3/7/9 chooses a duplicate, previews, cancels and positions a keyboard", async ({
  page,
}) => {
  await start(page, "Monitor", "Monitor", "Keyboard");
  const select = picker(page);
  await select.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(select.locator("option:checked")).toHaveText("Monitor 2");
  await select.selectOption({ label: "Keyboard" });
  const x = spin(page, "X mm");
  const y = spin(page, "Y mm");
  await x.fill("703");
  await x.press("Tab");
  await expect(y).toBeFocused();
  await y.fill("211");
  const keyboard = () => origins(page, "keyboard:body");
  await expect.poll(keyboard).toEqual([[3, 740, 139]]);
  await y.press("Escape");
  await expect.poll(keyboard).not.toEqual([[3, 740, 139]]);
  await y.fill("211");
  await y.press("Tab");
  const rotation = spin(page, "Rotation °");
  await expect(rotation).toBeFocused();
  await rotation.fill("90");
  await rotation.press("Enter");
  await expect.poll(keyboard).toEqual([[3, 740, 139]]);
  await page.getByRole("combobox", { name: "Format" }).selectOption({ label: "TKL" });
  await expect(page.getByRole("region", { name: "Properties" })).toContainText("360 × 140 × 28 mm");
});

test("UX-6 switches to the arm and returns the stand at the projected centre", async ({ page }) => {
  await start(page, "Monitor", "Monitor arm");
  const select = picker(page);
  await select.selectOption({ label: "Monitor" });
  await expect(spin(page, "X mm")).toHaveCount(0);
  await page.getByRole("button", { name: "Select arm" }).click();
  await expect(select).toBeFocused();
  await spin(page, "X mm").fill("703");
  await page.keyboard.press("Enter");
  await expect.poll(() => origins(page, "monitor:screen")).toEqual([[444, 740, -210]]);
  await select.selectOption({ label: "Monitor" });
  const mount = page.getByRole("combobox", { name: "Mount", exact: true });
  await mount.selectOption({ label: "Desk stand" });
  await expect.poll(() => origins(page, "monitor:stand")).toEqual([[444, 740, -210]]);
  await mount.selectOption({ label: "Monitor arm" });
  await expect.poll(() => origins(page, "monitor:stand")).toEqual([]);
});

test("UX-8 supports desktop widths and a narrow 200% equivalent viewport in both themes", async ({
  page,
}) => {
  await start(page, "Monitor");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const width of [1920, 1366, 1024, 683, 390]) {
      await page.setViewportSize({ width, height: width < 1024 ? 384 : 768 });
      await expect(page.locator("[data-layout]")).toHaveAttribute(
        "data-layout",
        width < 1024 ? "narrow" : "wide",
      );
      if ((await right(page).getAttribute("aria-expanded")) === "false") await right(page).click();
      const last = spin(page, "Base depth mm");
      await last.focus();
      await expect(last).toBeInViewport({ ratio: 1 });
      const pane = page.locator("#studio-inspector");
      expect(await pane.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      if (width === 1366 || width === 683) {
        const result = await new AxeBuilder({ page })
          .include("#studio-inspector")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(result.violations).toEqual([]);
      }
      if (width < 1024) {
        await last.fill("200");
        await last.press("Escape");
        await expect(last).toHaveValue("190");
        await last.press("Escape");
        await expect(right(page)).toBeFocused();
      }
    }
  }
});
