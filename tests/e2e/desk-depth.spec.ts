import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const heading = (page: Page) => page.getByRole("heading", { name: /^Alerts/ });
const issue = "Doesn't fit · 1 issue";
const scene = (page: Page) => page.locator("[data-scene-status]");
const hatch = (page: Page) => page.locator("[data-hatch]");
const badge = (page: Page) => page.locator('[data-finding="deskDepth"][visibility="visible"]');
const tip = (page: Page) => page.locator('article[data-level="info"]');
const stand = (page: Page) =>
  page.evaluate(() => window.__p152perf!.objects.originsMm("monitor:stand"));

async function tabToShow(page: Page) {
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Alert settings")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Show Monitor and Keyboard")).toBeFocused();
}

test.beforeEach(async ({ page }, info) => {
  const width = info.project.name === "chromium-1366" ? 1366 : 1024;
  await page.setViewportSize({ width, height: 768 });
  await page.goto("/");
  await waitForScene(page);
  await button(page, "Got it").click();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    async function start(page: Page, fixture: string) {
      const name = "depth-" + fixture + (colorScheme === "dark" ? "-walnut" : "");
      await page.evaluate((n) => window.__p152perf!.objects.show(n), name);
      // The fixture changes the desk, which has its own deferred live announcement.
      if (fixture === "tip")
        await expect(page.getByRole("status")).toHaveText("Desk selected. 120 by 65 cm. It fits.");
      await button(page, "Top").click();
      await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
    }
    function capture(page: Page, state: string) {
      return page.screenshot({
        path:
          "test-results/s7-depth/" +
          page.viewportSize()!.width +
          "-" +
          colorScheme +
          "-" +
          state +
          ".png",
        animations: "disabled",
      });
    }

    test("550 mm desk, both findings, projected extension, keyboard history and axe", async ({
      page,
    }) => {
      await start(page, "both");
      await button(page, issue).press("Enter");
      await expect(heading(page)).toBeFocused();
      await expect(heading(page)).toHaveText("Alerts 2");
      const grow = button(page, /^Set desk depth to 600\smm/);
      const shrink = button(page, /^Set stand depth to 210\smm/);
      await expect(grow).toContainText("Keep object positions");
      await expect(shrink).toContainText("Monitor");
      await expect(page.getByRole("article").first()).toContainText(
        "You need 50 mm more for Monitor, Keyboard and a 200 mm margin.",
      );
      await expect(tip(page)).toContainText("Monitor · 400 mm to the front edge.");
      await expect(badge(page)).toHaveText("50 mm short");
      // Top is square-on. Compare the projected band with the actual 1200 × 550 mm top.
      // The 1.5 px outline straddles the boundary and is not part of the footprint.
      const bounds = await hatch(page).evaluate((path) => {
        const { width, height } = (path as SVGPathElement).getBBox();
        return { width, height };
      });
      const [[x, y], [right, front]] = await page.evaluate(() => {
        const p = window.__p152perf!;
        return [p.projectMm(-600, 740, -275), p.projectMm(600, 740, 275)] as const;
      });
      expect(Math.abs(bounds.width - (right - x))).toBeLessThan(1);
      expect(Math.abs(bounds.height - ((front - y) * 50) / 550)).toBeLessThan(1);
      const label = await badge(page).locator("rect").boundingBox();
      expect(label!.y).toBeGreaterThan(front + bounds.height);
      expect(Math.abs(label!.x + label!.width - right)).toBeLessThan(2);
      await capture(page, "both");
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(axe.violations).toEqual([]);

      await tabToShow(page);
      await page.keyboard.press("Space");
      await expect(scene(page)).toBeFocused();
      await expect(page.getByRole("combobox", { name: "Selected item" })).toHaveValue(/000001$/);
      await button(page, issue).press("Enter");
      await tabToShow(page);
      await page.keyboard.press("Tab");
      await expect(grow).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(button(page, "Undo")).toBeFocused();
      await expect(heading(page)).toHaveText("Alerts 1");
      await expect(tip(page)).toContainText("450 mm");
      await expect(button(page, "It fits")).toBeVisible();
      await expect(hatch(page)).toHaveAttribute("d", "");
      await expect(badge(page)).toHaveCount(0);
      await expect.poll(() => stand(page)).toEqual([[0, 740, -170]]);
      await page.keyboard.press("Space");
      await expect(grow).toBeFocused();
      await expect(badge(page)).toHaveText("50 mm short");
      await expect.poll(() => stand(page)).toEqual([[0, 740, -145]]);
      await page.keyboard.press("Control+y");
      await expect(badge(page)).toHaveCount(0);
      await expect(tip(page)).toContainText("450 mm");
      await expect(page.getByRole("status")).toHaveText(
        "Redone. Set desk depth to 600 mm. It fits.",
      );
    });

    test("depth alone, smaller stand and Everything fits", async ({ page }) => {
      // 650 - (130 + 20) = 500, exactly the 27-inch threshold.
      await start(page, "only");
      await button(page, issue).press("Space");
      await expect(heading(page)).toHaveText("Alerts 1");
      await expect(badge(page)).toHaveText("50 mm short");
      const shrink = button(page, /^Set stand depth to 210\smm/);
      await expect(shrink).toBeInViewport({ ratio: 1 });
      await capture(page, "depth");
      await tabToShow(page);
      await page.keyboard.press("Tab");
      await expect(button(page, /^Set desk depth to 700\smm/)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(shrink).toBeFocused();
      await page.keyboard.press("Space");
      await expect(button(page, "Undo")).toBeFocused();
      await expect(page.getByText("Stand depth changed")).toBeVisible();
      await expect(page.getByText("Everything fits.")).toBeVisible();
      await expect(heading(page)).toHaveText("Alerts 0");
      await expect(hatch(page)).toHaveAttribute("d", "");
      await capture(page, "corrected");
      await page.keyboard.press("Control+z");
      await expect(shrink).toBeFocused();
      await expect(badge(page)).toHaveText("50 mm short");
      await page.keyboard.press("Control+Shift+z");
      await expect(page.getByText("Everything fits.")).toBeVisible();
    });

    test("Screen distance alone leaves the verdict green and the gesture quiet", async ({
      page,
    }) => {
      await start(page, "tip");
      const verdict = button(page, "It fits");
      await expect(verdict).toHaveAttribute("data-level", "success");
      await verdict.click();
      await expect(heading(page)).toHaveText("Alerts 1");
      await expect(tip(page)).toContainText(
        "Monitor · 450 mm to the front edge. For a 27″ screen, try 500 mm. This doesn’t affect fit.",
      );
      await expect(tip(page).getByRole("button")).toHaveCount(1);
      await expect(hatch(page)).toHaveAttribute("d", "");
      await capture(page, "tip");
      await button(page, "Show Monitor · Screen distance").press("Enter");
      await expect(scene(page)).toBeFocused();
      const live = page.getByRole("status");
      await expect(live).toHaveCount(1);
      await expect(live).toHaveText("Top view.");
      const announcements = await live.evaluateHandle((node) => {
        const messages: string[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            for (const child of record.addedNodes) messages.push(child.textContent ?? "");
            if (record.type === "characterData") messages.push(node.textContent ?? "");
          }
        });
        observer.observe(node, { childList: true, subtree: true, characterData: true });
        return { messages, observer };
      });
      const [from, to] = await page.evaluate(() => {
        const p = window.__p152perf!;
        return [p.projectMm(0, 740, -145), p.projectMm(0, 740, -215)] as const;
      });
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move(...to, { steps: 4 });
      await expect(page.locator("[data-dimensions]")).toBeVisible();
      await expect(heading(page)).toHaveText("Alerts 1");
      await expect(live).toHaveText("Top view.");
      expect(await announcements.evaluate(({ messages }) => messages)).toEqual([]);
      await page.mouse.up();
      await expect(heading(page)).toHaveText("Alerts 0");
      await expect(live).toHaveText(/^Monitor moved\..*It fits\.$/);
      const messages = await announcements.evaluate(({ messages, observer }) => {
        observer.disconnect();
        return messages;
      });
      expect(messages).toEqual([await live.textContent()]);
    });

    test("ten objects, multiple errors, numbered names and plural verbs", async ({ page }) => {
      await start(page, "busy");
      const picker = page.getByRole("combobox", { name: "Selected item" });
      await expect(picker.locator("option")).toHaveCount(11);
      await button(page, /Doesn't fit/).click();
      const cards = page.getByRole("article");
      await expect(cards.filter({ hasText: "Speakers extend 35" })).toHaveCount(1);
      await expect(tip(page)).toHaveCount(2);
      const depth = cards.filter({ hasText: "Insufficient desk depth" });
      await expect(depth).toContainText("50 mm more for Monitor 2, Keyboard");
      const order = await cards.evaluateAll((nodes) =>
        nodes.map((el) => el.getAttribute("data-level")),
      );
      expect(order).toEqual(
        [...order].sort(
          (a, b) =>
            ["error", "warning", "info"].indexOf(a!) - ["error", "warning", "info"].indexOf(b!),
        ),
      );
      await button(page, "Show Monitor 2 and Keyboard").click();
      await expect(scene(page)).toBeFocused();
      await expect(picker).toHaveValue(/000002$/);
      await expect(badge(page)).toHaveText("50 mm short");
      await depth.scrollIntoViewIfNeeded();
      await capture(page, "busy");
    });
  });
}
