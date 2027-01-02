import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const trigger = (page: Page) => button(page, "Alert settings");
const sheet = (page: Page) => page.getByRole("dialog", { name: "Alert settings" });
const fields = (page: Page) => sheet(page).getByRole("spinbutton");
const undo = "Undo Change alert settings";

test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize({
    width: info.project.name === "chromium-1366" ? 1366 : 1024,
    height: 768,
  });
  await page.goto("/");
  await waitForScene(page);
  await button(page, "Got it").click();
});
async function open(page: Page) {
  await trigger(page).press("Enter");
  await expect(sheet(page)).toBeVisible();
  await expect(fields(page).first()).toBeFocused();
}
async function values(page: Page, expected: string[]) {
  for (const [i, value] of expected.entries()) await expect(fields(page).nth(i)).toHaveValue(value);
}
async function fill(page: Page, inputs: string[]) {
  for (const [i, text] of inputs.entries()) await fields(page).nth(i).fill(text);
}
async function mat(page: Page) {
  // 900 × 500 / (1000 × 600) = 75%. The keyboard leaves 150 - 140 / 2 = 80 mm.
  await page.evaluate(() => window.__p152perf!.objects.show("fit-mat"));
  await button(page, "It fits · 2 tips").click();
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    const capture = (page: Page, state: string) =>
      page.screenshot({
        path: `test-results/s7-settings/${page.viewportSize()!.width}-${colorScheme}-${state}.png`,
        animations: "disabled",
      });
    test("one Save changes the verdict and one Undo restores all three thresholds", async ({
      page,
    }) => {
      await mat(page);
      const tips = page.locator('[data-fit-label="warning"][visibility="visible"]');
      await expect(tips).toHaveCount(2);
      await open(page);
      const [occupancy, margin, clearance] = [
        fields(page).nth(0),
        fields(page).nth(1),
        fields(page).nth(2),
      ];
      await expect(occupancy).toHaveAccessibleName("Maximum desk occupancy %");
      await expect(margin).toHaveAccessibleName("Comfort margin (depth) mm");
      await expect(clearance).toHaveAccessibleName("Free space in front of keyboard mm");
      await values(page, ["70", "100", "150"]);
      await capture(page, "settings");
      await occupancy.fill("105");
      await button(page, "Save").click();
      await expect(occupancy).toBeFocused();
      await expect(occupancy).toHaveAccessibleDescription("Enter a value from 10 to 100%.");
      await capture(page, "error");
      await fill(page, ["75", "125.5", "80"]);
      await expect(occupancy).toHaveAccessibleDescription("10–100%");
      await clearance.press("Enter");
      await expect(trigger(page)).toBeFocused();
      await expect(page.getByRole("status")).toHaveText("Alert settings saved. It fits.");
      await expect(page.getByText("Everything fits.")).toBeVisible();
      await expect(tips).toHaveCount(0);
      await expect(page.locator("[data-warning] path").first()).toHaveAttribute("d", "");
      await expect(button(page, undo)).toBeEnabled();
      await expect(page.getByText("Saved in this browser")).toBeVisible();
      await capture(page, "saved");
      await page.keyboard.press("Control+z");
      await expect(button(page, "It fits · 2 tips")).toBeVisible();
      await expect(tips).toHaveCount(2);
      await expect(button(page, "Undo")).toBeDisabled();
      await open(page);
      await values(page, ["70", "100", "150"]);
      await button(page, "Cancel").click();
      await page.keyboard.press("Control+y");
      await expect(button(page, "It fits")).toBeVisible();
    });

    test("valid and invalid fields pass axe", async ({ page }) => {
      await open(page);
      for (const invalid of [false, true]) {
        if (invalid) await fill(page, ["", "501", "text"]);
        const report = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(report.violations).toEqual([]);
      }
    });
  });
}

test("empty, malformed and out-of-range drafts never commit or trap focus on blur", async ({
  page,
}) => {
  await open(page);
  await fill(page, ["9.9", "-1", "501"]);
  await button(page, "Save").press("Enter");
  await expect(fields(page).first()).toBeFocused();
  await values(page, ["9.9", "-1", "501"]);
  await expect(sheet(page).locator("[aria-invalid=true]")).toHaveCount(3);
  const margin = fields(page).nth(1);
  await expect(margin).toHaveAccessibleDescription("Enter a value from 0 to 500 mm.");
  await fill(page, ["10", "", "abc"]);
  await fields(page).last().press("Enter");
  await expect(margin).toBeFocused();
  await values(page, ["10", "", "abc"]);
  await margin.fill("0");
  await expect(margin).toHaveAccessibleDescription("0–500 mm");
  await button(page, "Save").click();
  await expect(fields(page).last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await expect(button(page, "Undo")).toBeDisabled();
  await open(page);
  await values(page, ["70", "100", "150"]);
  await button(page, "Save").click();
  await expect(button(page, "Undo")).toBeDisabled();
});

test("Tab wraps, Cancel and Escape discard Reset, defaults are saved only on Save", async ({
  page,
}) => {
  await expect(page.getByRole("heading", { name: "Alerts 0" })).toBeVisible();
  await open(page);
  await page.keyboard.press("Shift+Tab");
  await expect(button(page, "Save")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(fields(page).first()).toBeFocused();
  await fill(page, ["100", "500", "0"]);
  await button(page, "Save").click();
  await open(page);
  await fields(page).last().press("Tab");
  const reset = button(page, "Reset to defaults");
  await expect(reset).toBeFocused();
  await reset.press("Control+z");
  await reset.press("Enter");
  await values(page, ["70", "100", "150"]);
  await button(page, "Cancel").press("Enter");
  await expect(trigger(page)).toBeFocused();
  await open(page);
  await values(page, ["100", "500", "0"]);
  await fill(page, ["10", "0", "500"]);
  await button(page, "Save").click();
  await open(page);
  await values(page, ["10", "0", "500"]);
  await reset.click();
  await page.keyboard.press("Escape");
  await open(page);
  await values(page, ["10", "0", "500"]);
  await fields(page).first().fill("105");
  await reset.click();
  await expect(sheet(page).locator("[aria-invalid=true]")).toHaveCount(0);
  await button(page, "Save").click();
  await open(page);
  await values(page, ["70", "100", "150"]);
});

test("percentage and millimetre decimals persist after reload, changing only one tip", async ({
  page,
}) => {
  await mat(page);
  await open(page);
  await fill(page, ["75,5", "150.25", "150.5"]);
  await button(page, "Save").click();
  await expect(button(page, "It fits · 1 tip")).toBeVisible();
  await expect(page.getByRole("article")).toContainText("80 mm");
  await page.reload();
  await waitForScene(page);
  await expect(button(page, "It fits · 1 tip")).toBeVisible();
  await open(page);
  await values(page, ["75.5", "150.25", "150.5"]);
  await button(page, "Save").click();
  await expect(button(page, "Undo")).toBeDisabled();
});

test("ten objects keep their selection and issues during keyboard editing", async ({ page }) => {
  await page.getByRole("tab", { name: "Objects" }).click();
  await page.evaluate(() => {
    for (const name of [
      "Monitor",
      "Monitor",
      "Speakers",
      "Keyboard",
      "Mouse",
      "PC case",
      "Desk mat",
      "Desk lamp",
      "Controller stand",
      "Monitor",
    ]) {
      document.querySelector<HTMLButtonElement>('[aria-label="Add ' + name + '"]')!.click();
    }
  });
  await expect(page.getByText("10 objects on desk", { exact: true })).toBeVisible();
  const verdict = page.getByRole("button", { name: /^Doesn't fit/ });
  await verdict.click();
  await open(page);
  await fields(page).first().press("End");
  await fields(page).first().press("Tab");
  await fields(page).nth(1).press("ArrowUp");
  await values(page, ["100", "101", "150"]);
  await button(page, "Save").click();
  await expect(trigger(page)).toBeFocused();
  await expect(verdict).toBeVisible();
  await expect(page.locator("[data-scene-status]")).toHaveAccessibleName(/Monitor 3 selected/);
});
