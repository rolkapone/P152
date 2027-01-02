import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const scene = (page: Page) => page.locator("[data-scene-status]");
const field = (page: Page, name: string) => page.getByRole("spinbutton", { name, exact: true });
const live = (page: Page) => page.getByRole("status");
async function start(page: Page, item?: string) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Objects" }).press("Enter");
  await waitForScene(page);
  await button(page, "Got it").press("Enter");
  if (item) await button(page, "Add " + item).press("Enter");
}

test.beforeEach(async ({ page }, info) => {
  const width = info.project.name === "chromium-1366" ? 1366 : 1024;
  await page.setViewportSize({ width, height: 768 });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    function capture(page: Page, name: string) {
      return page.screenshot({
        path: `test-results/s7-undo/${page.viewportSize()!.width}-${colorScheme}-${name}.png`,
        animations: "disabled",
      });
    }

    test("toolbar, tooltip, focus and verdict after moving a monitor", async ({ page }) => {
      await start(page);
      await expect(button(page, "Undo")).toBeDisabled();
      await expect(button(page, "Redo")).toBeDisabled();
      await page.keyboard.press("Escape");
      await capture(page, "empty");
      await button(page, "Add Monitor").click();
      const x = field(page, "X mm");
      const before = Number(await x.inputValue());
      await scene(page).press("ArrowLeft");
      await expect(x).toHaveValue(String(before - 10));
      const undo = button(page, "Undo Move Monitor");
      await page.mouse.move(440, 60, { steps: 2 });
      await undo.hover();
      await expect(page.getByRole("tooltip")).toHaveText("Undo Move Monitor");
      await capture(page, "move");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("tooltip")).toHaveCount(0);
      await undo.click();
      const redo = button(page, "Redo Move Monitor");
      await expect(button(page, "Undo Add Monitor")).toBeFocused();
      await expect(x).toHaveValue(String(before));
      await expect(live(page)).toHaveText("Undone. Move Monitor. It fits.");
      await expect(page.getByText("Monitor added", { exact: true })).toHaveCount(0);
      await page.mouse.move(0, 0);
      await capture(page, "redo");
      // A second press keeps undoing. Without anything left, the focus moves to Redo.
      await page.keyboard.press("Enter");
      await expect(button(page, "Redo Add Monitor")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(redo).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(undo).toBeFocused();
      await expect(x).toHaveValue(String(before - 10));
      await expect(live(page)).toHaveText("Redone. Move Monitor. It fits.");
    });

    test("solution, rotation and two undos share history even with Alerts closed", async ({
      page,
    }) => {
      await start(page);
      await page.evaluate(() => window.__p152perf!.objects.show("fit-pair"));
      const issue = button(page, "Doesn't fit · 1 issue");
      await issue.press("Enter");
      const pair = button(page, /^Center two 21.5 in monitors/);
      await pair.press("Enter");
      const local = page.locator("[data-undo-fix]");
      await expect(local).toBeFocused();
      await expect(button(page, /^Undo Center two 21.5 in monitors/)).toBeEnabled();
      await expect(button(page, "It fits")).toBeVisible();
      await expect(page.getByRole("article")).toHaveText([/Monitor 1 · 445/, /Monitor 2 · 445/]);
      await capture(page, "solution");
      await page
        .getByRole("combobox", { name: "Selected item" })
        .selectOption({ label: "Keyboard" });
      await scene(page).press("r");
      await expect(local).toHaveCount(0);
      await expect(field(page, "Rotation °")).toHaveValue("15");
      await page.keyboard.press("Control+z");
      await expect(scene(page)).toBeFocused();
      await expect(field(page, "Rotation °")).toHaveValue("0");
      await expect(local).toBeVisible();
      const panel = button(page, "Properties and alerts panel");
      await panel.press("Enter");
      await panel.press("Control+z");
      await expect(panel).toBeFocused();
      await expect(panel).toHaveAttribute("aria-expanded", "false");
      await expect(issue).toBeVisible();
      await expect(live(page)).toHaveText(/^Undone. Center two 21.5 in monitors.*1 issue\.$/);
      await panel.press("Enter");
      await expect(local).toHaveCount(0);
      await panel.press("Control+y");
      await expect(local).toBeVisible();
      await panel.press("Control+Shift+z");
      await expect(local).toHaveCount(0);
      await expect(field(page, "Rotation °")).toHaveValue("15");
    });
  });
}

test("desk history preserves manual pan and zoom both ways", async ({ page }) => {
  await start(page);
  await page.getByRole("tab", { name: "Desk", exact: true }).press("Enter");
  await page.getByText("Compact desk", { exact: true }).first().click();
  const atWidth = (width: number) =>
    expect
      .poll(() => page.evaluate(() => window.__p152perf!.deskSize()?.width))
      .toBeCloseTo(width, 1);
  await atWidth(1000);
  const pose = () => page.evaluate(() => window.__p152perf!.cameraPose());
  const initial = await pose();
  await scene(page).press("Shift+ArrowLeft");
  await expect.poll(pose).not.toEqual(initial);
  const panned = await pose();
  await scene(page).press("=");
  await expect.poll(pose).not.toEqual(panned);
  const before = await pose();
  for (const [key, w] of [
    ["Control+z", 1400],
    ["Control+y", 1000],
  ] as const) {
    await scene(page).press(key);
    await atWidth(w);
    const after = await pose();
    for (const [i, n] of before.entries()) expect(after[i]).toBeCloseTo(n, 6);
  }
});

test("a rejected first step cannot merge its repeats with an earlier press", async ({ page }) => {
  await start(page, "Mouse");
  const x = field(page, "X mm");
  await x.fill("1380");
  await x.press("Enter");
  await scene(page).press("ArrowRight");
  await expect(x).toHaveValue("1390");
  await page.keyboard.down("Control");
  await page.keyboard.down("ArrowRight");
  await expect(x).toHaveValue("1390");
  await page.keyboard.up("Control");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  await expect(x).toHaveValue("1400");
  await page.keyboard.press("Control+z");
  await expect(x).toHaveValue("1390");
  await page.keyboard.press("Control+z");
  await expect(x).toHaveValue("1380");
});

test("fields keep native undo and holds of arrows and R undo in one step each", async ({
  page,
}) => {
  await start(page, "Keyboard");
  const x = field(page, "X mm");
  const before = await x.inputValue();
  await x.press("Control+a");
  await page.keyboard.press("8");
  await expect(x).toHaveValue("8");
  await x.press("Control+z");
  await expect(x).toHaveValue(before);
  await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
  await scene(page).focus();
  for (const key of ["ArrowRight", "r"]) {
    for (let i = 0; i < 3; i++) await page.keyboard.down(key);
    await page.keyboard.up(key);
  }
  await expect(field(page, "Rotation °")).toHaveValue("45");
  await expect(x).toHaveValue(String(Number(before) + 30));
  await page.keyboard.press("Control+z");
  await expect(field(page, "Rotation °")).toHaveValue("0");
  await page.keyboard.press("Control+z");
  await expect(x).toHaveValue(before);
  await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
});

test("drag locks shortcuts, Escape discards it and a complete drop is one entry", async ({
  page,
}) => {
  await start(page, "Keyboard");
  await button(page, "Top").press("Enter");
  await page.waitForFunction(() => window.__p152perf!.viewDirection()[1] < -0.99999);
  // Keyboard centre 745 from left and 230 from front on a 1400 × 700 desk.
  const [mid, to] = await page.evaluate(() => {
    const p = window.__p152perf!;
    return [p.projectMm(45, 754, 120), p.projectMm(165, 754, 120)] as const;
  });
  const x = field(page, "X mm");
  for (const cancel of [true, false]) {
    await page.mouse.move(...mid);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 3 });
    await expect(page.locator("[data-dimensions]")).toBeVisible();
    if (cancel) {
      await page.keyboard.press("Control+z");
      await expect(page.locator("[data-dimensions]")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.mouse.up();
    if (!cancel) {
      await expect(x).not.toHaveValue("745");
      await expect(button(page, "Undo Move Keyboard")).toBeEnabled();
      await page.keyboard.press("Control+z");
    }
    await expect(x).toHaveValue("745");
    await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
  }
});

test("ten objects keep their numbered action labels and pass axe", async ({ page }, info) => {
  await page.emulateMedia({
    colorScheme: info.project.name === "chromium-1920" ? "dark" : "light",
  });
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
  await expect(button(page, "Undo Add Controller stand 2")).toBeEnabled();
  await scene(page).press("Delete");
  await expect(button(page, "Undo Delete Controller stand 2")).toBeEnabled();
  await page.keyboard.press("Control+z");
  await expect(button(page, "Redo Delete Controller stand 2")).toBeEnabled();
  await expect(scene(page)).toHaveAccessibleName(/Controller stand 2 selected/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
});
