import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const spin = (page: Page, name: string) => page.getByRole("spinbutton", { name, exact: true });
const row = (page: Page, name: string) =>
  page.locator("button[aria-pressed]").filter({ hasText: name });
const scene = (page: Page) => page.locator("[data-scene-status]");
async function start(page: Page, type: string) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Objects" }).press("Enter");
  await waitForScene(page);
  await button(page, "Got it").press("Enter");
  await button(page, "Add " + type).press("Enter");
}

test("after downsizing, a drag or inward arrow brings an outside mouse back", async ({ page }) => {
  await start(page, "Mouse");
  const x = spin(page, "X mm");
  await x.fill("1330");
  await x.press("Enter");
  await spin(page, "Y mm").fill("350");
  await spin(page, "Y mm").press("Enter");
  await page.getByRole("tab", { name: "Desk", exact: true }).press("Enter");
  await page.getByText("Compact desk", { exact: true }).first().click();
  await expect(x).toHaveValue("1130");
  await button(page, "Top").click();
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  const point = (mm: number) =>
    page.evaluate((value) => window.__p152perf!.projectMm(value, 755, 0), mm);
  await page.mouse.move(...(await point(630)));
  await page.mouse.down();
  await page.mouse.move(...(await point(580)), { steps: 4 });
  await page.mouse.up();
  await expect(x).toHaveValue("1000");
  await scene(page).press("Control+z");
  await expect(x).toHaveValue("1130");
  await scene(page).press("ArrowRight");
  await expect(x).toHaveValue("1130");
  await scene(page).press("ArrowLeft");
  await expect(x).toHaveValue("1000");
});

test("late selection controls appear without another camera or pointer event", async ({ page }) => {
  let release!: () => void;
  const dock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/SceneDock-*.js", async (route) => {
    await dock;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Objects" }).press("Enter");
    await button(page, "Add Keyboard").press("Enter");
    await waitForScene(page);
    await expect(page.locator("[data-selected] path").first()).toHaveAttribute("d", /^M/);
    await expect(page.locator("[data-view-dock]")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(button(page, "Got it")).toBeVisible();
  await expect(page.locator("[data-actions]")).toBeVisible();
  await expect(page.locator("[data-grip]")).toBeVisible();
});

test("Escape dismisses the tooltip before clearing selection from its button", async ({ page }) => {
  await start(page, "Keyboard");
  await scene(page).focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "−15°")).toBeFocused();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(button(page, "−15°")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-actions]")).toHaveCount(0);
  await expect(scene(page)).toBeFocused();
});

test("the scene and selected row share movement keys, fields and browser keep their shortcuts", async ({
  page,
}) => {
  await start(page, "Keyboard");
  const item = row(page, "Keyboard");
  await item.press("Space");
  await expect(item).toBeFocused();
  const x = spin(page, "X mm");
  const before = Number(await x.inputValue());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowLeft");
  await scene(page).press("Control+ArrowLeft");
  await expect(x).toHaveValue(String(before + 10 - 1 - 100));
  await scene(page).press("r");
  const angle = spin(page, "Rotation °");
  await expect(angle).toHaveValue("15");
  await scene(page).press("Shift+r");
  await expect(angle).toHaveValue("0");
  const previous = await page.evaluate(() => window.__p152perf!.viewDirection());
  await scene(page).press("Alt+ArrowRight");
  await expect
    .poll(() => page.evaluate(() => window.__p152perf!.viewDirection()))
    .not.toEqual(previous);
  await expect(x).toHaveValue(String(before - 91));
  expect(
    await scene(page).evaluate((el) =>
      el.dispatchEvent(
        new KeyboardEvent("keydown", { key: "d", ctrlKey: true, cancelable: true, bubbles: true }),
      ),
    ),
  ).toBe(true);
  await x.focus();
  await page.keyboard.press("r");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(angle).toHaveValue("0");
  await expect(item).toHaveAttribute("aria-pressed", "true");
  await scene(page).press("Escape");
  await expect(item).toHaveAttribute("aria-pressed", "false");
  await item.press("Enter");
  await page.keyboard.press("Delete");
  await expect(scene(page)).toBeFocused();
  await expect(item).toHaveCount(0);
});

test("toolbar keeps focus on turn and duplicates Speakers inward at the front right corner", async ({
  page,
}) => {
  await start(page, "Speakers");
  for (const [name, value] of [
    ["X mm", "1400"],
    ["Y mm", "0"],
  ] as const) {
    const field = spin(page, name);
    await field.fill(value);
    await field.press("Enter");
  }
  const turn = button(page, "+15°");
  await turn.click();
  await expect(turn).toBeFocused();
  await expect(spin(page, "Rotation °")).toHaveValue("15");
  await button(page, "Duplicate").click();
  await expect(row(page, "Speakers 2")).toHaveAttribute("aria-pressed", "true");
  await expect(spin(page, "X mm")).toHaveValue("1360");
  await expect(spin(page, "Y mm")).toHaveValue("40");
  await button(page, "Delete").click();
  await expect(scene(page)).toBeFocused();
  await expect(row(page, "Speakers")).toHaveCount(1);
  await expect(row(page, "Speakers 1")).toHaveCount(0);
});

test("free rotation cancels on Escape and commits on release, click opens the angle field", async ({
  page,
}) => {
  await start(page, "Keyboard");
  const keys = () => page.evaluate(() => window.__p152perf!.objects.originsMm("keyboard:keycaps"));
  await expect.poll(keys).toHaveLength(104);
  const original = await keys();
  const grip = page.locator("[data-grip]");
  const angle = spin(page, "Rotation °");
  async function drag() {
    const { x, y, cx, cy } = await grip.evaluate((el) => {
      const box = el.getBoundingClientRect(),
        parent = el.closest("[data-scene-status]")!.getBoundingClientRect();
      return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        cx: parent.x + Number(el.getAttribute("data-cx")),
        cy: parent.y + Number(el.getAttribute("data-cy")),
      };
    });
    const a = (37 * Math.PI) / 180;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(
      cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
      cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
      { steps: 2 },
    );
    await expect(page.locator("[data-actions]")).toBeHidden();
  }
  await drag();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(angle).toHaveValue("0");
  await expect(grip).toBeVisible();
  expect(await keys()).toEqual(original);
  await drag();
  const preview = await keys();
  // Clockwise around the default keyboard centre. Both samples round to the nearest mm.
  const a = (37 * Math.PI) / 180;
  const errors = original.map((key, i) => {
    const x = key[0]! - 45,
      z = key[2]! - 120;
    return Math.max(
      Math.abs(preview[i]![0]! - (45 + x * Math.cos(a) - z * Math.sin(a))),
      Math.abs(preview[i]![2]! - (120 + x * Math.sin(a) + z * Math.cos(a))),
    );
  });
  expect(Math.max(...errors)).toBeLessThan(1.3);
  await page.mouse.up();
  await expect(angle).toHaveValue("37");
  expect(await keys()).toEqual(preview);
  await grip.click();
  await expect(angle).toBeFocused();
});

test("removing a rotated arm puts the monitor back on its stand", async ({ page }) => {
  await start(page, "Monitor");
  await button(page, "Add Monitor arm").click();
  const stands = () => page.evaluate(() => window.__p152perf!.objects.originsMm("monitor:stand"));
  await expect.poll(stands).toHaveLength(0);
  await button(page, "+15°").click();
  await button(page, "Delete").click();
  await expect.poll(stands).toHaveLength(1);
  await row(page, "Monitor").click();
  await expect(spin(page, "Rotation °")).toHaveValue("15");
});

test("the fiftieth object disables duplicate and deletion frees a slot", async ({ page }) => {
  await start(page, "Mouse");
  await button(page, "Add Mouse").evaluate((el) => {
    for (let i = 1; i < 50; i++) (el as HTMLButtonElement).click();
  });
  await expect(button(page, "Duplicate")).toBeDisabled();
  await expect(page.getByText("Limit of 50 objects reached.", { exact: true })).toBeVisible();
  await scene(page).press("Delete");
  await row(page, "Mouse 49").click();
  await expect(button(page, "Duplicate")).toBeEnabled();
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [1024, 1366, 1920]) {
    test(`ten objects, unobstructed actions and 36 mm at ${width} in ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: width === 1920 ? 1080 : 768 });
      await start(page, "Monitor");
      await page.evaluate(
        (names) => {
          for (const t of names)
            document.querySelector<HTMLButtonElement>('[aria-label="Add ' + t + '"]')!.click();
        },
        [
          "Monitor",
          "Keyboard",
          "Mouse",
          "Desk mat",
          "Mouse",
          "Mouse",
          "Mouse",
          "Controller stand",
          "Controller stand",
        ],
      );
      await expect(row(page, "Controller stand 2")).toBeInViewport({ ratio: 1 });
      await expect(button(page, "Add Controller stand")).toBeInViewport({ ratio: 1 });
      await button(page, "Add an object").click();
      await row(page, "Monitor 2").click();
      const x = spin(page, "X mm");
      await x.fill("1130");
      await x.press("Enter");
      await expect(page.getByRole("button", { name: /Doesn't fit/ })).toBeVisible();
      for (const name of ["−15°", "+15°", "Duplicate", "Delete"])
        await expect(button(page, name)).toBeInViewport({ ratio: 1 });
      // Half a 27" 16:9 panel plus 7 mm of bezel extends 36 mm beyond x=1400.
      const label = page
        .locator('[data-fit-label="error"][visibility="visible"]')
        .filter({ hasText: /^36\s*mm$/ });
      await expect(label.locator("text")).toBeVisible();
      await expect(page.locator("[data-grip]")).toBeVisible();
      await expect
        .poll(() =>
          label.locator("rect").evaluate((rect) => {
            const items = [
              rect,
              document.querySelector("[data-actions]")!,
              document.querySelector("[data-grip]")!,
              ...document.querySelectorAll("[data-view-dock], aside, header"),
            ];
            const boxes = items.map((item) => item.getBoundingClientRect());
            const hits: string[] = [];
            for (const [i, a] of boxes.slice(0, 3).entries()) {
              if (
                a.width <= 0 ||
                a.height <= 0 ||
                a.left < 0 ||
                a.top < 0 ||
                a.right > innerWidth ||
                a.bottom > innerHeight
              )
                hits.push("clipped " + i);
              boxes.forEach((b, j) => {
                if (
                  j > i &&
                  a.left < b.right &&
                  a.right > b.left &&
                  a.top < b.bottom &&
                  a.bottom > b.top
                )
                  hits.push(items[i]!.tagName + " with " + items[j]!.outerHTML.slice(0, 80));
              });
            }
            return hits;
          }),
        )
        .toEqual([]);
    });
  }
}

test("selection controls pass axe in light and dark themes", async ({ page }, info) => {
  await page.emulateMedia({
    colorScheme: info.project.name === "chromium-1920" ? "dark" : "light",
  });
  await start(page, "Keyboard");
  await expect(button(page, "Duplicate")).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
});

test("clicking empty space clears selection and clicking the keyboard restores it", async ({
  page,
}) => {
  await start(page, "Keyboard");
  await button(page, "Top").click();
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  const item = row(page, "Keyboard");
  const point = await page.evaluate(() => {
    const p = window.__p152perf!;
    // Default keyboard centre is 745 mm from the left and 230 mm from the front.
    return {
      empty: p.projectMm(-540, 740, -200),
      keyboard: p.projectMm(745 - 700, 740 + 14, 350 - 230),
    };
  });
  await page.mouse.click(...point.empty);
  await expect(item).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-actions]")).toHaveCount(0);
  await page.mouse.click(...point.keyboard);
  await expect(item).toHaveAttribute("aria-pressed", "true");
  await expect(scene(page)).toHaveAccessibleName(/Keyboard selected.*Alt/);
  await expect(button(page, "Duplicate")).toBeVisible();
});
