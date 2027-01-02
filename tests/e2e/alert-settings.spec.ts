import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const trigger = (page: Page) => button(page, "Alert settings");
const sheet = (page: Page) => page.getByRole("dialog", { name: "Alert settings" });
const fields = (page: Page) => sheet(page).getByRole("spinbutton");
const undo = "Undo Change alert settings";
const key = "p152:v1:setup:current";
const saved = "Saved in this browser";
const stored = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).alertSettings, key);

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

test("desk depth at equality keeps the screen tip, one Undo restores the error and marks", async ({
  page,
}) => {
  // 550 - 260 (stand) - 140 (keyboard) = 150 mm. The panel remains 400 mm from the front.
  await page.evaluate(() => window.__p152perf!.objects.show("depth-both"));
  const issue = "Doesn't fit · 1 issue";
  const badge = page.locator('[data-finding="deskDepth"][visibility="visible"]');
  const hatch = page.locator("[data-hatch]");
  const tip = page.locator('article[data-level="info"]');
  const live = page.getByRole("status");
  async function checkError() {
    await expect(button(page, issue)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Alerts 2" })).toBeVisible();
    await expect(page.locator('article[data-level="error"]')).toContainText(
      "50 mm more for Monitor, Keyboard and a 200 mm margin.",
    );
    await expect(badge).toHaveText("50 mm short");
    await expect(hatch).toHaveAttribute("d", /^M/);
    await expect(tip).toContainText("Monitor · 400 mm to the front edge.");
  }
  await button(page, issue).press("Enter");
  await checkError();
  await page.keyboard.press("Tab");
  await expect(trigger(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fields(page).first()).toBeFocused();
  await values(page, ["70", "200", "150"]);
  await fields(page).nth(1).fill("150");
  await page.keyboard.press("Enter");
  await expect(trigger(page)).toBeFocused();
  await expect(button(page, "It fits")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alerts 1" })).toBeVisible();
  await expect(page.locator('article[data-level="error"]')).toHaveCount(0);
  await expect(tip).toContainText("Monitor · 400 mm to the front edge.");
  await expect(badge).toHaveCount(0);
  await expect(hatch).toHaveAttribute("d", "");
  await expect(live).toHaveText("Alert settings saved. It fits.");
  await expect(page.getByText(saved)).toBeVisible();
  expect((await stored(page)).depthMarginMm).toBe(150);
  await page.keyboard.press("Control+z");
  await checkError();
  await expect(live).toHaveText("Undone. Change alert settings. " + issue + ".");
  await expect(page.getByText(saved)).toBeVisible();
  expect((await stored(page)).depthMarginMm).toBe(200);
  await expect(button(page, "Undo")).toBeDisabled();
});

test("resizing an open sheet preserves the draft and the return focus", async ({ page }) => {
  await open(page);
  await fields(page).first().fill("73,25");
  await page.setViewportSize({ width: 800, height: 640 });
  await expect(page.locator('[data-layout="narrow"]')).toBeVisible();
  await expect(fields(page).first()).toBeFocused();
  await expect(fields(page).first()).toHaveValue("73,25");
  await page.keyboard.press("Shift+Tab");
  await expect(button(page, "Save")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await expect(trigger(page)).toBeInViewport();
  await open(page);
  await values(page, ["70", "100", "150"]);
});

test("a change in another tab pauses writes while the draft stays local and undoable", async ({
  page,
  context,
}) => {
  await expect(page.getByText(saved)).toBeVisible();
  await open(page);
  await fields(page).first().fill("62");
  const second = await context.newPage();
  await second.goto("/");
  await open(second);
  await fields(second).first().fill("88");
  await button(second, "Save").click();
  await expect(second.getByText(saved)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toContainText("Saving is paused");
  await expect(fields(page).first()).toHaveValue("62");
  await fields(page).first().press("Enter");
  await expect(trigger(page)).toBeFocused();
  await expect(page.getByRole("status")).toHaveText(
    "Alert settings changed. Nothing to check yet.",
  );
  await expect(button(page, undo)).toBeEnabled();
  await page.keyboard.press("Control+z");
  await open(page);
  await values(page, ["70", "100", "150"]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+y");
  expect((await stored(page)).occupancyMax).toBe(0.88);
  await button(page, "Save this setup").click();
  await expect(page.getByText(saved)).toBeVisible();
  expect((await stored(page)).occupancyMax).toBe(0.62);
});

test("opposite decimal steps preserve Redo and the stored settings", async ({ page }) => {
  await open(page);
  await fill(page, ["63.1", "127,2", "0.1"]);
  await button(page, "Save").click();
  await open(page);
  await fields(page).first().fill("90");
  await button(page, "Save").click();
  await page.keyboard.press("Control+z");
  await open(page);
  for (const field of await fields(page).all()) {
    await field.press("ArrowUp");
    await field.press("ArrowDown");
  }
  await values(page, ["63.1", "127.2", "0.1"]);
  await button(page, "Save").click();
  await expect(button(page, "Redo Change alert settings")).toBeEnabled();
  await expect(page.getByText(saved)).toBeVisible();
  expect(await stored(page)).toEqual({
    occupancyMax: 0.631,
    depthMarginMm: 127.2,
    keyboardClearanceMm: 0.1,
  });
});

test("the occupancy warning distinguishes a decimal limit from the measured area", async ({
  page,
}) => {
  await mat(page);
  await open(page);
  await fields(page).first().fill("74.9");
  await button(page, "Save").click();
  await expect(page.getByRole("article").last()).toContainText(
    "The desk is 75% full. Your limit is 74.9%.",
  );
  await expect(page.locator('[data-finding="occupancy"][visibility="visible"]')).toHaveText(
    "75% full",
  );
});

test("excess precision cannot round an invalid value into range", async ({ page }) => {
  await open(page);
  for (const draft of [
    ["100.000000000000001", "500.00000000000001", "0.0000001"],
    ["9.9999999999999999", "10,001", "150.123"],
  ]) {
    await fill(page, draft);
    await button(page, "Save").click();
    await expect(fields(page).first()).toBeFocused();
    await expect(sheet(page).locator("[aria-invalid=true]")).toHaveCount(3);
    await expect(fields(page).first()).toHaveAccessibleDescription("Use up to two decimal places.");
    await values(page, draft);
  }
  await page.keyboard.press("Escape");
  await expect(button(page, "Undo")).toBeDisabled();
});

async function restorePrecise(page: Page, margin: number) {
  await expect(page.getByText(saved)).toBeVisible();
  await page.evaluate(
    ([k, depthMarginMm]) => {
      const setup = JSON.parse(localStorage.getItem(k)!);
      setup.alertSettings = {
        occupancyMax: 0.7000000000000002,
        depthMarginMm,
        keyboardClearanceMm: 150,
      };
      localStorage.setItem(k, JSON.stringify(setup));
    },
    [key, margin] as const,
  );
  await page.reload();
  await waitForScene(page);
  await open(page);
}

test("legacy precision stays readable and survives a change to another field", async ({ page }) => {
  await restorePrecise(page, 1e-7);
  await expect(fields(page).nth(1)).toHaveValue("0.0000001");
  await expect(sheet(page).locator("[aria-invalid=true]")).toHaveCount(0);
  await fields(page).last().fill("151");
  await button(page, "Save").click();
  await expect(page.getByText(saved)).toBeVisible();
  expect(await stored(page)).toEqual({
    occupancyMax: 0.7000000000000002,
    depthMarginMm: 1e-7,
    keyboardClearanceMm: 151,
  });
});

test("Reset replaces even a legacy percentage nearly equal to the default", async ({ page }) => {
  await restorePrecise(page, 100);
  await button(page, "Reset to defaults").click();
  await values(page, ["70", "100", "150"]);
  await button(page, "Save").click();
  await expect(page.getByText(saved)).toBeVisible();
  expect((await stored(page)).occupancyMax).toBe(0.7);
  await expect(button(page, undo)).toBeEnabled();
});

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

test("a missing settings form stays closable and retries on reopening", async ({ page }) => {
  const pattern = "**/assets/AlertForm-*.js";
  await page.route(pattern, (route) => route.abort());
  await trigger(page).press("Enter");
  await expect(sheet(page).getByRole("alert")).toContainText("Settings couldn’t load");
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await page.unroute(pattern);
  await open(page);
  await values(page, ["70", "100", "150"]);
});
