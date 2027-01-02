import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const heading = (page: Page) => page.getByRole("heading", { name: /^Alerts/ });
const live = (page: Page) => page.getByRole("status");
const hatch = (page: Page) => page.locator("[data-hatch]");
const issue = "Doesn't fit · 1 issue";
const right = "Properties and alerts panel";
const point = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => window.__p152perf!.projectMm(x, 740, z), [x, z] as const);
const stands = (page: Page) =>
  page.evaluate(() => window.__p152perf!.objects.originsMm("monitor:stand"));
const pose = (page: Page) => page.evaluate(() => window.__p152perf!.cameraPose());

async function start(page: Page, fixture: string) {
  await page.goto("/");
  await waitForScene(page);
  await button(page, "Got it").click();
  await page.evaluate(
    (name) =>
      window.__p152perf!.objects.show(
        name +
          (name.startsWith("fit-") && matchMedia("(prefers-color-scheme: dark)").matches
            ? "-walnut"
            : ""),
      ),
    fixture,
  );
}
async function keyboard(page: Page) {
  await start(page, "keyboard");
  await button(page, "Top").click();
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  // A 440 mm keyboard at x = 600 extends 120 mm past the right edge at x = 700.
  return { mid: await point(page, 0, 0), edge: await point(page, 600, 0) };
}
async function capture(page: Page, name: string) {
  if (page.viewportSize()?.width !== 1366) return;
  const dark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  await page.screenshot({
    path: "test-results/s6-app/" + name + (dark ? "-dark" : "-light") + ".png",
    animations: "disabled",
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    test("compact desk, second monitor, width and Undo by keyboard", async ({ page }) => {
      await start(page, "fit-start");
      await expect(button(page, "It fits")).toBeVisible();
      await page.getByRole("tab", { name: "Objects" }).press("Enter");
      await button(page, "Add Monitor").press("Enter");
      // 950 + 27 × 25.4 × 8 / sqrt(337) + 7 - 1000 = 255.86 mm.
      const before = [
        [-180, 740, -165],
        [450, 740, -165],
      ];
      await expect.poll(() => stands(page)).toEqual(before);
      await expect(live(page)).toHaveText("Monitor 2 added. 3 objects on desk. " + issue + ".");
      await expect(button(page, issue)).toHaveAccessibleDescription(
        "Based on the dimensions you entered",
      );
      await button(page, issue).press("Space");
      await expect(heading(page)).toBeFocused();
      await expect(heading(page)).toHaveText("Alerts 3");
      await expect(page.getByRole("article").first()).toContainText(
        "Monitor 2 extends 256 mm past the right edge of the desk.",
      );
      await page.keyboard.press("Tab");
      await expect(button(page, "Alert settings")).toBeFocused();
      await page.keyboard.press("Enter");
      const settings = page.getByRole("dialog", { name: "Alert settings" });
      await expect(settings.getByRole("spinbutton").first()).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(settings.getByRole("button", { name: "Save" })).toBeFocused();
      await page.keyboard.press("Control+z");
      await page.keyboard.press("Escape");
      await expect(button(page, "Alert settings")).toBeFocused();
      await expect(button(page, "Undo Add Monitor 2")).toBeEnabled();
      await expect.poll(() => stands(page)).toEqual(before);
      await page.keyboard.press("Tab");
      const show = button(page, "Show Monitor 2");
      await expect(show).toBeFocused();
      const camera = await pose(page);
      await page.keyboard.press("Enter");
      expect(await pose(page)).toEqual(camera);
      const wide = button(page, /^Set desk width to 1260\smm/);
      await expect(wide).toContainText("Keep object positions");
      await expect(page.locator('[data-fit-label="error"][visibility="visible"]')).toHaveText(
        "256 mm",
      );
      await expect(wide).toBeInViewport({ ratio: 1 });
      await capture(page, "overflow-free");
      await page.keyboard.press("Tab");
      await expect(wide).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(button(page, "Undo")).toBeFocused();
      await expect(button(page, "It fits")).toBeVisible();
      await expect(heading(page)).toHaveText("Alerts 2");
      await expect(page.getByRole("article")).toHaveText([/Monitor 1 · 445/, /Monitor 2 · 445/]);
      await expect(hatch(page)).toHaveAttribute("d", "");
      // Widening on the right moves the origin right by 130, not the objects.
      await expect
        .poll(() => stands(page))
        .toEqual([
          [-310, 740, -165],
          [320, 740, -165],
        ]);
      await capture(page, "fits");
      await page.keyboard.press("Space");
      await expect(wide).toBeFocused();
      await expect(live(page)).toHaveText("Undone. Set desk width to 1260 mm. " + issue + ".");
      await expect.poll(() => stands(page)).toEqual(before);
    });

    test("Top and Front, both monitors resized together and restored", async ({ page }) => {
      await start(page, "fit-pair");
      await button(page, "Top").click();
      await button(page, issue).click();
      const pair = button(page, /^Center two 21.5 in monitors/);
      await expect(pair).toContainText("990 mm wide with a 10 mm gap");
      await expect(hatch(page)).toHaveAttribute("d", /^M/);
      const top = await hatch(page).getAttribute("d");
      await capture(page, "overflow-top");
      await button(page, "Front").click();
      await expect(hatch(page)).not.toHaveAttribute("d", top!);
      await capture(page, "overflow-front");
      await pair.click();
      await expect(button(page, "It fits")).toBeVisible();
      await expect
        .poll(() => stands(page))
        .toEqual([
          [-250, 740, -165],
          [250, 740, -165],
        ]);
      await button(page, "Undo").click();
      await expect(pair).toBeFocused();
      await expect
        .poll(() => stands(page))
        .toEqual([
          [-180, 740, -165],
          [450, 740, -165],
        ]);
    });

    test("case and keyboard, one issue and a blocked strip", async ({ page }) => {
      await start(page, "fit-case");
      await button(page, issue).click();
      await expect(heading(page)).toHaveText("Alerts 2");
      // Half widths 220 + 105 minus 265 between centres.
      await expect(page.getByRole("article").first()).toContainText(
        "PC case and Keyboard overlap by 60 mm.",
      );
      await expect(page.locator("[data-error] path").first()).toHaveAttribute("d", /^M.*ZM/);
      await button(page, "Show PC case").click();
      await expect(page.getByRole("spinbutton", { name: "X mm" })).toHaveValue("765");
      await button(page, issue).click();
      await expect(button(page, "Move Keyboard left 60 mm")).toBeVisible();
      await capture(page, "overlap");
      await button(page, "Move PC case right 60 mm").click();
      await expect(hatch(page)).toHaveAttribute("d", "");
      await button(page, "Undo").click();
      await button(page, "Move Keyboard left 60 mm").click();
      await expect(button(page, "It fits")).toBeVisible();
    });

    test("a crowded desk details only the selected object", async ({ page }) => {
      await start(page, "fit-pair");
      await page.getByRole("tab", { name: "Objects" }).click();
      for (const name of ["PC case", "Speakers", "Speakers"])
        await button(page, "Add " + name).click();
      await button(page, /Doesn't fit/).click();
      const articles = page.getByRole("article");
      await expect(articles.filter({ hasText: "Speakers 1 extend " })).not.toHaveCount(0);
      const marks = page.locator('[data-fit-label="error"][visibility="visible"]');
      await page.getByRole("combobox", { name: "Selected item" }).selectOption("");
      await expect.poll(() => marks.count()).toBeGreaterThan(1);
      const all = (await hatch(page).getAttribute("d"))!;
      await button(page, "Show Monitor 2").click();
      // Fewer hatched areas, while every problem keeps its outline.
      await expect
        .poll(async () => (await hatch(page).getAttribute("d"))!.split("Z").length)
        .toBeLessThan(all.split("Z").length);
      await expect(marks.filter({ hasText: "256 mm" })).toHaveCount(1);
    });

    test("desk mat, two tips and a partial Undo", async ({ page }) => {
      await start(page, "fit-mat");
      await button(page, "Top").click();
      await button(page, "It fits · 2 tips").click();
      // 900 × 500 / (1000 × 600) = 75%, keyboard front at 150 - 70.
      const cards = page.getByRole("article");
      await expect(cards.first()).toContainText("80 mm");
      await expect(cards.last()).toContainText("75% full");
      await expect(page.locator('[data-fit-label="warning"][visibility="visible"]')).toHaveCount(2);
      await expect(button(page, /^Set desk width to 1080/)).toBeVisible();
      await capture(page, "tips");
      await button(page, "Move Keyboard back 70 mm").click();
      await expect(button(page, "It fits · 1 tip")).toBeVisible();
      await button(page, /^Set desk width to 1080/).click();
      await expect(button(page, "It fits")).toBeVisible();
      await button(page, "Undo").click();
      await expect(cards).toHaveCount(1);
      await expect(cards).toContainText("75% full");
      await expect(button(page, /^Set desk width to 1080/)).toBeFocused();
      await button(page, "Undo").press("Control+z");
      await expect(button(page, "Move Keyboard back 70 mm")).toBeFocused();
      await expect(button(page, "It fits · 2 tips")).toBeVisible();
    });

    test("frozen list and silent drag until Escape", async ({ page }) => {
      const { mid, edge } = await keyboard(page);
      const message = await live(page).textContent();
      await page.mouse.move(...mid);
      await page.mouse.down();
      await page.mouse.move(...edge, { steps: 3 });
      await expect(hatch(page)).toHaveAttribute("d", /^M/);
      await expect(live(page)).toHaveText(message!);
      await expect(page.getByText("Everything fits.")).toBeVisible();
      await capture(page, "drag");
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await expect(hatch(page)).toHaveAttribute("d", "");
      await expect(live(page)).toHaveText(message!);
    });
    test("drop outside with inspector closed, then return to the desk", async ({ page }) => {
      const { mid, edge } = await keyboard(page);
      await button(page, right).click();
      await page.mouse.move(...mid);
      await page.mouse.down();
      await page.mouse.move(...edge);
      await page.mouse.up();
      await expect(button(page, right)).toHaveAttribute("aria-expanded", "false");
      await expect(live(page)).toContainText(issue);
      await button(page, issue).click();
      await expect(page.getByRole("article")).toContainText("120 mm");
      await page.mouse.move(...edge);
      await page.mouse.down();
      await page.mouse.move(...mid);
      await page.mouse.up();
      await expect(button(page, "It fits")).toBeVisible();
    });

    test("axe, visible verdict, drawers and 200% reflow", async ({ page }) => {
      await start(page, "fit-pair");
      await button(page, issue).click();
      await expect(button(page, /Center two/)).toBeVisible();
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(result.violations).toEqual([]);
      for (const [width, height] of [
        [1024, 768],
        [683, 384],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(page.locator("[data-layout]")).toHaveAttribute(
          "data-layout",
          width < 1024 ? "narrow" : "wide",
        );
        await page.getByRole("link", { name: "Skip to alerts" }).press("Enter");
        await expect(heading(page)).toBeFocused();
        await expect(button(page, issue)).toBeInViewport({ ratio: 1 });
        const cards = page.getByRole("article");
        await expect(cards).toHaveCount(3);
        expect(
          await cards.evaluateAll((rows) => rows.every((el) => el.scrollWidth <= el.clientWidth)),
        ).toBe(true);
      }
      await expect(page.getByRole("toolbar")).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(button(page, right)).toBeFocused();
      await button(page, issue).click();
      await button(page, "Show Monitor 2").click();
      await expect(button(page, right)).toBeFocused();
      await expect(page.getByRole("toolbar")).toBeVisible();
    });
  });
}
