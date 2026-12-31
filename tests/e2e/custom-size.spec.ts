import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { customRadio, deskGroup, drawnDeskSize } from "./helpers/desk";
import { expectDeskInFreeZone } from "./helpers/framing";
import { waitForScene } from "./helpers/perf";

// US-007. All changes go through the panel. The E2E probe only reads the rendered geometry.
const panel = (page: Page) => page.getByRole("complementary", { name: "Desk and objects" });
const summary = (page: Page) => panel(page).getByRole("region", { name: "Selected" });
const range = (page: Page) =>
  panel(page).getByText("Width 80–240 cm, depth 50–100 cm, height 60–130 cm.");
const field = (page: Page, axis: "Width" | "Depth" | "Height") =>
  panel(page).getByRole("spinbutton", { name: axis + " cm", exact: true });

async function open(page: Page) {
  await page.goto("/");
  await waitForScene(page);
  if (!(await panel(page).isVisible())) {
    await page.getByRole("button", { name: "Desk and objects panel", exact: true }).click();
  }
  await deskGroup(page).getByText("Custom size", { exact: true }).click();
  await expect(customRadio(page)).toBeChecked();
}

async function expectSize(page: Page, width: number, depth: number, height: number) {
  await expect
    .poll(async () => {
      const size = await drawnDeskSize(page);
      return size && [size.width, size.depth, size.height].map(Math.round);
    })
    .toEqual([width, depth, height]);
}

test("keeps Custom checked even at preset dimensions and remembers a different height (UX-1,6,8,10)", async ({
  page,
}) => {
  await open(page);
  await expect(customRadio(page)).toBeFocused();
  await expectSize(page, 1400, 700, 740);
  await expect(summary(page)).toContainText("Custom, 140 × 70 cm");
  for (const [axis, value] of [
    ["Width", "140"],
    ["Depth", "70"],
    ["Height", "74"],
  ] as const) {
    await page.keyboard.press("Tab");
    const input = field(page, axis);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(value);
    await expect(input).toHaveAccessibleDescription(value + "0 mm");
  }
  const height = field(page, "Height");
  await height.fill("75");
  await expectSize(page, 1400, 700, 740);
  await height.press("Enter");
  await expectSize(page, 1400, 700, 750);
  await expect(summary(page)).toContainText("1400 × 700 × 750 mm");
  await expect(summary(page)).not.toContainText("Standard");
  await expect(customRadio(page)).toBeChecked();
  await deskGroup(page).getByText("Standard desk", { exact: true }).click();
  await expect(deskGroup(page).getByRole("radio", { name: /Standard desk/ })).toBeFocused();
  await expect(panel(page).getByRole("spinbutton")).toHaveCount(0);
  await expectSize(page, 1400, 700, 740);
  await deskGroup(page).getByText("Custom size", { exact: true }).click();
  await expect(height).toHaveValue("75");
  await expectSize(page, 1400, 700, 750);
});

test("applies keyboard steps, stepper modifiers, focused wheel and valid blur (UX-3)", async ({
  page,
}) => {
  await open(page);
  const width = field(page, "Width");
  await width.press("ArrowUp");
  await expect(width).toHaveValue("141");
  await width.press("Shift+ArrowUp");
  await expect(width).toHaveValue("141.1");
  await width.press("Control+ArrowDown");
  await expectSize(page, 1311, 700, 740);
  await panel(page)
    .getByRole("button", { name: "Decrease width" })
    .click({ modifiers: ["Shift"] });
  await expect(width).toHaveValue("131");
  await panel(page)
    .getByRole("button", { name: "Increase width" })
    .click({ modifiers: ["Control"] });
  await expect(width).toHaveValue("141");
  await expect(width).toBeFocused();
  await width.hover();
  await page.mouse.wheel(0, -100);
  await expect(width).toHaveValue("142");
  await width.fill("150.5");
  await expectSize(page, 1420, 700, 740);
  await width.press("Tab");
  await expect(field(page, "Depth")).toBeFocused();
  await expectSize(page, 1505, 700, 740);
  await expect(width).toHaveAccessibleDescription("1505 mm");
});

test("keeps the range and the last field's error fully in view, Escape restores the height (UX-4,5)", async ({
  page,
}) => {
  await open(page);
  const height = field(page, "Height");
  // Default reduced-motion mode. Do not scroll to the range or error before checking.
  await expect(range(page)).toBeInViewport({ ratio: 1 });
  await expect(deskGroup(page).getByText("Custom size", { exact: true })).toBeInViewport({
    ratio: 1,
  });
  await expect(height).toBeInViewport({ ratio: 1 });
  await height.fill("140");
  await height.press("Enter");
  const error = panel(page).getByRole("alert");
  const message = "Enter a height between 60 and 130 cm (600–1300 mm).";
  await expect(error).toHaveText(message);
  await expect(error).toBeInViewport({ ratio: 1 });
  await expect(error.locator("svg")).toBeVisible();
  await expect(height).toBeFocused();
  await expect(height).toHaveAttribute("aria-invalid", "true");
  await expect(height).toHaveAccessibleDescription("1400 mm " + message);
  await expectSize(page, 1400, 700, 740);
  await height.press("Escape");
  await expect(height).toHaveValue("74");
  await expect(error).toHaveCount(0);
  await expect(height).toHaveAccessibleDescription("740 mm");
  await expect(height).toHaveAttribute("aria-invalid", "false");

  // Two earlier errors push the third down. Enter must reveal its own error and keep focus.
  for (const [axis, draft] of [
    ["Width", "79"],
    ["Depth", "101"],
    ["Height", "140"],
  ] as const) {
    const input = field(page, axis);
    await input.fill(draft);
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-invalid", "true");
  }
  await expect(error).toHaveCount(3);
  await expect(error.filter({ hasText: message })).toBeInViewport({ ratio: 1 });
  await expect(height).toBeFocused();
  await expectSize(page, 1400, 700, 740);
});

test("reveals the fields and their range after an animated opening (UX-1,12)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  await expect(field(page, "Height")).toBeInViewport({ ratio: 1 });
  await expect(range(page)).toBeInViewport({ ratio: 1 });
  await expect(deskGroup(page).getByText("Custom size", { exact: true })).toBeInViewport({
    ratio: 1,
  });
  await expect(customRadio(page)).toBeFocused();
});

test("an empty draft does not trap Tab or replace the last valid desk (UX-4,5)", async ({
  page,
}) => {
  await open(page);
  const width = field(page, "Width");
  await width.fill("");
  await width.press("Tab");
  await expect(field(page, "Depth")).toBeFocused();
  await expect(width).toHaveAccessibleDescription("Enter a width in cm.");
  await expect(panel(page).getByRole("alert")).toHaveText("Enter a width in cm.");
  await expectSize(page, 1400, 700, 740);
  await page.keyboard.press("Shift+Tab");
  await expect(width).toBeFocused();
  await width.press("Escape");
  await expect(width).toHaveValue("140");
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
});

test("announces only the last dimensions of five steps at 400 ms (UX-9)", async ({ page }) => {
  await page.clock.install();
  await open(page);
  const live = page.getByRole("group", { name: /3D view of your desk/ }).getByRole("status");
  const ready = "3D view ready. Desk 140 by 70 cm.";
  await expect(live).toHaveText(ready);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  const changes = await live.evaluateHandle((node) => {
    const texts: string[] = [];
    new MutationObserver(() => texts.push(node.textContent ?? "")).observe(node, {
      childList: true,
    });
    return texts;
  });
  await field(page, "Width").focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowUp");
  await page.clock.runFor(399);
  await expect(live).toHaveText(ready);
  await page.clock.runFor(1);
  const announcement = "Custom desk. 145 by 70 cm, height 74 cm.";
  await expect(live).toHaveText(announcement);
  await page.clock.runFor(400);
  expect(await changes.jsonValue()).toEqual([announcement]);
  await page.clock.resume();
});

for (const [key, dimensions, disabled] of [
  ["Home", [800, 500, 600], "Decrease"],
  ["End", [2400, 1000, 1300], "Increase"],
] as const) {
  test(`frames the ${key} dimensions with at least 24 px free on all sides (UX-3,11)`, async ({
    page,
  }) => {
    await open(page);
    for (const axis of ["Width", "Depth", "Height"] as const) {
      await field(page, axis).press(key);
      await expect(
        panel(page).getByRole("button", { name: disabled + " " + axis.toLowerCase() }),
      ).toBeDisabled();
    }
    const [width, depth, height] = dimensions;
    await expectSize(page, width, depth, height);
    await expectDeskInFreeZone(page);
  });
}

for (const [scheme, width] of [
  ["light", 1366],
  ["dark", 1024],
] as const) {
  test(`keeps cm on the same line and passes axe with the fields open at ${width} px (${scheme}, UX-2,12)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.emulateMedia({ colorScheme: scheme });
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(range(page)).toBeInViewport({ ratio: 1 });
    await expect(summary(page).getByText("1400 × 700 × 740 mm")).toBeInViewport({ ratio: 1 });
    const sizes = deskGroup(page).getByText(/^\d+ ×\s\d+\scm$/);
    await expect(sizes).toHaveCount(8);
    expect(
      await sizes.evaluateAll((nodes) =>
        nodes.every((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getClientRects().length === 1 && node.scrollWidth <= node.clientWidth + 1;
        }),
      ),
    ).toBe(true);
    const controls = panel(page).getByRole("button", { name: /^(Increase|Decrease)/ });
    await expect(controls).toHaveCount(6);
    expect(
      await controls.evaluateAll((nodes) =>
        nodes.every((node) => {
          const box = node.getBoundingClientRect();
          return box.width >= 32 && box.height >= 32;
        }),
      ),
    ).toBe(true);
    if (scheme === "dark") {
      const depth = field(page, "Depth");
      await depth.fill("101");
      await depth.press("Enter");
      await expect(panel(page).getByRole("alert")).toHaveText(
        "Enter a depth between 50 and 100 cm (500–1000 mm).",
      );
    }
    const results = await new AxeBuilder({ page })
      .include('[aria-label="Desk and objects"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
}

test.describe("touch drawer", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test("accepts a custom width without horizontal overflow (UX-2,3,12)", async ({ page }) => {
    await open(page);
    const width = field(page, "Width");
    await expect(width).toHaveAttribute("inputmode", "decimal");
    await panel(page).getByRole("button", { name: "Increase width" }).tap();
    await expectSize(page, 1410, 700, 740);
    await expect(width).toHaveValue("141");
    expect(await panel(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  });
});
