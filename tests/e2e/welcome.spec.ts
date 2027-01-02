import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { test, expect, type Page, CSP } from "./fixtures";
import { waitForScene } from "./helpers/perf";
import { fixture } from "../unit/helpers/fixtures";

test.use({ firstLaunch: true });
const key = "p152:v1:setup:current",
  seen = "p152:v1:pref:welcomeSeen";
const storage = (page: Page, k = key) => page.evaluate((name) => localStorage.getItem(name), k);
const btn = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const guide = (page: Page) => page.getByRole("region", { name: "Guide" });
const scene = (page: Page) => page.locator("[data-scene-status]");
const welcome = (page: Page) => page.getByRole("dialog", { name: "Welcome to Deskfit" });
const live = (page: Page) => page.getByRole("status");
const alerts = (page: Page) => page.getByRole("heading", { name: /^Alerts/ });
const radio = (page: Page) => page.getByRole("radio", { name: /Standard desk/ });
const start = "Start with a desk";
async function launch(page: Page) {
  const res = await page.goto("/");
  expect(res?.headers()["content-security-policy"]).toBe(CSP);
  await waitForScene(page);
  await expect(btn(page, start)).toBeFocused();
}
async function replay(page: Page) {
  await btn(page, "Help").click();
  await btn(page, "Replay the guide").click();
  await expect(guide(page)).toContainText("1 of 3");
}
async function capture(page: Page, name: string) {
  const dark = await page.evaluate(
    () => getComputedStyle(document.documentElement).colorScheme === "dark",
  );
  await page.screenshot({
    path:
      "test-results/us020/" +
      page.context().browser()!.browserType().name() +
      "-" +
      page.viewportSize()!.width +
      "-" +
      (dark ? "dark" : "light") +
      "-" +
      name +
      ".png",
    animations: "disabled",
  });
}
async function audit(page: Page, selector: string) {
  const report = await new AxeBuilder({ page })
    .include(selector)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(report.violations.map((v) => [v.id, v.nodes.map((n) => n.failureSummary)])).toEqual([]);
  const box = page.locator(selector);
  await expect(box).toBeInViewport({ ratio: 1 });
  expect(await box.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  expect(
    await box
      .locator("button")
      .evaluateAll((nodes) =>
        Math.min(...nodes.map((n) => Math.min(n.clientWidth, n.clientHeight))),
      ),
  ).toBeGreaterThanOrEqual(24);
}
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    test("@cross-browser UX-2/4/5/6/8 keyboard through Done", async ({ page, browserName }) => {
      // Firefox on Windows can keep reporting the OS colour even with media emulation.
      // Set just the appearance preference, without a setup or a welcome flag.
      if (browserName === "firefox" && colorScheme === "dark")
        await page.addInitScript(() => localStorage.setItem("p152:v1:pref:theme", "dark"));
      const press = (key: string) => page.keyboard.press(key);
      await launch(page);
      await expect(page.locator("html")).toHaveCSS("color-scheme", colorScheme);
      await capture(page, "welcome");
      await expect(welcome(page)).toHaveCSS("width", "640px");
      await expect(welcome(page)).toHaveCSS("background-color", /^rgb\(/);
      await press("Shift+Tab");
      await expect(btn(page, "Close")).toBeFocused();
      await press("Tab");
      await expect(btn(page, start)).toBeFocused();
      await press("Enter");
      await expect(radio(page)).toBeFocused();
      await capture(page, "desk");
      await expect(radio(page)).toBeChecked();
      await expect(guide(page)).toContainText("Pick a desk");
      await expect(btn(page, "Got it")).toHaveCount(0);
      await press("ArrowDown");
      await expect(radio(page)).not.toBeChecked();
      await press("ArrowUp");
      await expect(radio(page)).toBeChecked();
      await press("Space");
      await expect(btn(page, "Add Monitor")).toBeFocused();
      await capture(page, "objects");
      // Counting inserted messages also detects a transient duplicate within one frame.
      const messages = await live(page).evaluateHandle((node) => {
        const texts: string[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records)
            for (const child of record.addedNodes) texts.push(child.textContent ?? "");
        });
        observer.observe(node, { childList: true });
        return { texts, observer };
      });
      for (const name of ["Monitor", "Keyboard", "Mouse"]) {
        if (name !== "Monitor") await press("Tab");
        await expect(btn(page, "Add " + name)).toBeFocused();
        await press("Enter");
        await expect(btn(page, "Add " + name)).toBeFocused();
      }
      await expect(guide(page)).toContainText("3 of 3");
      await expect(live(page)).toContainText(/Mouse added.*3 of 3.*Check it fits/);
      expect(
        await messages.evaluate(({ texts, observer }) => {
          observer.disconnect();
          return texts;
        }),
      ).toEqual([
        expect.stringMatching(/^Monitor added.*1 of 3 added/),
        expect.stringMatching(/^Keyboard added.*2 of 3 added/),
        expect.stringMatching(/^Mouse added.*3 of 3 .*Check it fits/),
      ]);
      await capture(page, "check");
      for (
        let i = 0;
        i < 18 && !(await btn(page, "Show alerts").evaluate((b) => b === document.activeElement));
        i++
      )
        await press("Tab");
      await expect(btn(page, "Show alerts")).toBeFocused();
      await press("Enter");
      await expect(alerts(page)).toBeFocused();
      await expect(live(page)).toContainText("Guide complete. It fits");
      await expect(guide(page)).toContainText("Everything fits");
      await capture(page, "done");
      for (
        let i = 0;
        i < 20 && !(await btn(page, "Done").evaluate((b) => b === document.activeElement));
        i++
      )
        await press("Shift+Tab");
      await expect(btn(page, "Done")).toBeFocused();
      await press("Enter");
      await expect(scene(page)).toBeFocused();
      await expect(guide(page)).toHaveCount(0);
      await expect(btn(page, "Got it")).toBeVisible();
      expect(await storage(page, seen)).toBe("1");
    });
    test("UX-2/8 axe, 1024 and 200 percent reflow", async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await launch(page);
      await audit(page, "dialog[open]");
      await capture(page, "welcome");
      await page.setViewportSize({ width: 683, height: 384 });
      await audit(page, "dialog[open]");
      await capture(page, "zoom");
      await btn(page, start).click();
      await expect(radio(page)).toBeFocused();
      await capture(page, "desk");
      await audit(page, "#guide-host section");
      await btn(page, "Use this desk").click();
      await expect(btn(page, "Add Monitor")).toBeFocused();
      await btn(page, "Add Monitor").click();
      await capture(page, "add");
      await btn(page, "Check now").click();
      await expect(alerts(page)).toBeFocused();
      await audit(page, "#guide-host section");
      await capture(page, "done");
      await page.setViewportSize({ width: 1024, height: 768 });
      await audit(page, "#guide-host section");
      await btn(page, "Exit guide").click();
      await expect(scene(page)).toBeFocused();
    });
  });
}

async function importFile(page: Page, text: string, fromWelcome = false) {
  const picker = page.waitForEvent("filechooser");
  if (fromWelcome) await btn(page, "Import a setup").click();
  else {
    await btn(page, "File").click();
    await page.getByRole("menuitem", { name: /Import/ }).click();
  }
  await (
    await picker
  ).setFiles({ name: "setup.json", mimeType: "application/json", buffer: Buffer.from(text) });
}
const full = fixture("valid", "full");

test("UX-1 delayed guide keeps framing, Escape remembers dismissal without a setup", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/Guide-*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await waitForScene(page);
  await expect(btn(page, "Got it")).toHaveCount(0);
  const corners = () =>
    page.evaluate(() =>
      [-700, 700].flatMap((x) =>
        [-350, 350].flatMap((z) => [0, 740].map((y) => window.__p152perf!.projectMm(x, y, z))),
      ),
    );
  const before = await corners();
  release();
  await expect(btn(page, start)).toBeFocused();
  expect(await corners()).toEqual(before);
  const bounds = (await welcome(page).boundingBox())!;
  for (const p of before) expect(p[1]).toBeLessThan(bounds.y);
  await page.keyboard.press("Escape");
  await expect(scene(page)).toBeFocused();
  expect(await storage(page, seen)).toBe("1");
  await page.evaluate((k) => localStorage.removeItem(k), key);
  await page.reload();
  await waitForScene(page);
  await expect(btn(page, "Got it")).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

for (const state of ["valid", "corrupt", "denied"]) {
  test("UX-1 direct Studio " + state, async ({ page }) => {
    const value =
      state === "valid" ? fixture("valid", "minimal") : state === "corrupt" ? "{broken" : null;
    const loads: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/Guide-")) loads.push(r.url());
    });
    await page.addInitScript(
      ({ key, value }) => {
        if (value === null)
          Object.defineProperty(window, "localStorage", {
            get() {
              throw new DOMException("blocked", "SecurityError");
            },
          });
        else localStorage.setItem(key, value);
      },
      { key, value },
    );
    await page.goto("/");
    await waitForScene(page);
    await expect(btn(page, "Got it")).toBeVisible();
    await capture(page, state);
    if (state === "corrupt") {
      await expect(page.getByRole("alert")).toContainText("couldn't restore");
      await btn(page, "Start new").click();
      await expect(page.getByText("Saved in this browser")).toBeVisible();
    } else if (state === "valid")
      expect(JSON.parse((await storage(page))!).desk.params.width).toBe(1200);
    else await expect(page.getByText("Couldn't save in this browser")).toBeVisible();
    await expect(welcome(page)).toHaveCount(0);
    expect(loads).toEqual([]);
    await replay(page);
    await btn(page, "Exit guide").click();
    await expect(scene(page)).toBeFocused();
  });
}

test("UX-1 failed optional chunk preserves menus, scene and editing", async ({ page }) => {
  await page.route("**/assets/Guide-*.js", (route) => route.abort());
  await page.goto("/");
  await waitForScene(page);
  await expect(btn(page, "Got it")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Objects" }).click();
  await btn(page, "Add Keyboard").click();
  await expect(btn(page, "Undo Add Keyboard")).toBeEnabled();
  await btn(page, "Help").click();
  await expect(btn(page, "Replay the guide")).toBeVisible();
});

test("UX-2/3 import invalid, retry, cancel and confirm without guide", async ({ page }) => {
  await launch(page);
  await importFile(page, "{private", true);
  await expect(welcome(page).getByRole("alert")).toBeVisible();
  await expect(welcome(page)).not.toContainText("private");
  await importFile(page, full, true);
  await expect(btn(page, "Cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(btn(page, "Import a setup")).toBeFocused();
  expect(await storage(page, seen)).toBeNull();
  await importFile(page, full, true);
  await btn(page, "Replace setup").click();
  await expect(btn(page, "File")).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(guide(page)).toHaveCount(0);
  await expect(btn(page, "Got it")).toBeVisible();
  expect(await storage(page, seen)).toBe("1");
  await expect.poll(async () => JSON.parse((await storage(page))!).name).toBe("Gaming corner");
});

test("UX-3/5/6 ten objects replay, Help pause, history and export", async ({ page }) => {
  await launch(page);
  await btn(page, "Close").click();
  await expect(scene(page)).toBeFocused();
  await page.evaluate(() => window.__p152perf!.objects.show("depth-busy"));
  await expect.poll(async () => JSON.parse((await storage(page))!).objects.length).toBe(10);
  const before = await storage(page);
  const history = await page
    .locator("[data-history]")
    .evaluateAll((nodes) => nodes.map((b) => b.outerHTML));
  await replay(page);
  await btn(page, "Use this desk").click();
  await expect(btn(page, "Check now")).toBeFocused();
  await expect(guide(page)).toContainText("Your objects are here");
  await btn(page, "Help").click();
  await btn(page, /^Privacy/).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(btn(page, "Help")).toBeFocused();
  await expect(guide(page)).toContainText("2 of 3");
  await capture(page, "busy");
  await btn(page, "Check now").click();
  await expect(alerts(page)).toBeFocused();
  await expect(guide(page)).toContainText("You found the limit");
  await expect(page.getByRole("article").filter({ hasText: "Speakers extend 35" })).toContainText(
    "Doesn't fit",
  );
  await btn(page, "Done").click();
  await expect(scene(page)).toBeFocused();
  expect(
    await page.locator("[data-history]").evaluateAll((nodes) => nodes.map((b) => b.outerHTML)),
  ).toEqual(history);
  await btn(page, "File").click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Export/ }).click();
  expect(await readFile(await (await download).path(), "utf8")).toBe(before);
  expect(await storage(page)).toBe(before);
});

test("UX-4/5 invalid custom input and active preset, Undo, Delete, New and import", async ({
  page,
}) => {
  await launch(page);
  await btn(page, start).click();
  await page.getByText("Custom size", { exact: true }).first().click();
  const width = page.getByRole("spinbutton", { name: /Width/ }).first();
  await width.fill("999");
  await btn(page, "Use this desk").click();
  await expect(width).toHaveAttribute("aria-invalid", "true");
  await expect(guide(page)).toContainText("1 of 3");
  await width.press("Escape");
  await page.getByText("Standard desk", { exact: true }).first().click();
  await expect(btn(page, "Add Monitor")).toBeFocused();
  await btn(page, "Add Mouse").click();
  await btn(page, "Check now").click();
  await expect(alerts(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(guide(page)).toContainText("Try a monitor");
  await page.keyboard.press("Control+y");
  await btn(page, "Delete").click();
  await expect(guide(page)).toContainText("Try a monitor");
  await importFile(page, full);
  await btn(page, "Replace setup").click();
  await expect(guide(page)).toContainText("3 of 3");
  await btn(page, "Show alerts").click();
  await btn(page, "File").click();
  await page.getByRole("menuitem", { name: "New setup" }).click();
  await btn(page, "Start new").click();
  await expect(guide(page)).toContainText("Try a monitor");
  await page.keyboard.press("Control+z");
  await expect(guide(page)).toContainText("3 of 3");
  await btn(page, "Exit guide").click();
  await expect(btn(page, "Redo New setup")).toBeEnabled();
});

test("UX-6/7 Monitor 2 at 1160 mm, verified fix and Undo", async ({ page }) => {
  await launch(page);
  await btn(page, start).click();
  await page.getByText("Standard desk", { exact: true }).first().click();
  await expect(btn(page, "Add Monitor")).toBeFocused();
  const x = page.getByRole("spinbutton", { name: "X mm" });
  await btn(page, "Add Monitor").click();
  await x.fill("370");
  await x.press("Enter");
  await btn(page, "Add Keyboard").click();
  await btn(page, "Add Monitor").click();
  await x.fill("1160");
  await x.press("Enter");
  await expect(guide(page)).toContainText("See what sticks out");
  await btn(page, "Properties and alerts panel").click();
  await btn(page, /^Doesn't fit/).click();
  await expect(alerts(page)).toBeFocused();
  await expect(live(page)).toContainText("Guide complete. Doesn't fit");
  await expect(guide(page)).toContainText("You found the limit");
  // Width 612 mm, right edge at 1160 + 306 - 1400 = 66 mm beyond the desk.
  const row = page.getByRole("article").filter({ hasText: "Monitor 2 extends 66 mm" });
  await expect(row).toContainText("Doesn't fit");
  const fix = row.getByRole("button", { name: /^Move Monitor 2 left 66/ });
  await expect(fix).toBeVisible();
  await capture(page, "overflow");
  await fix.click();
  await expect(btn(page, /^It fits/)).toBeVisible();
  await expect(guide(page)).toContainText("Everything fits");
  await btn(page, "Undo").click();
  await expect(fix).toBeFocused();
  await expect(guide(page)).toContainText("You found the limit");
});

test("UX-1/3/8 loss of 3D suspends the guide, Try again resumes without a reset", async ({
  page,
}) => {
  await launch(page);
  await page.keyboard.press("Enter");
  await expect(radio(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(btn(page, "Add Monitor")).toBeFocused();
  await btn(page, "Add Monitor").click();
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(page.getByRole("heading", { name: "The 3D view stopped" })).toBeFocused();
  await expect(guide(page)).toHaveCount(0);
  await capture(page, "lost");
  await btn(page, "Try again").click();
  await waitForScene(page);
  await expect(guide(page)).toContainText("1 of 3 added");
  await expect(btn(page, "Undo Add Monitor")).toBeEnabled();
  await btn(page, "Exit guide").click();
  await expect(scene(page)).toBeFocused();
  await expect(live(page)).toHaveText("Guide closed.");
});

test("UX-1/3/5 a remote change waits for consent and invalidates the old verdict", async ({
  page,
  context,
}) => {
  await launch(page);
  await btn(page, start).click();
  await btn(page, "Use this desk").click();
  await btn(page, "Add Keyboard").click();
  await btn(page, "Check now").click();
  await expect(btn(page, "Done")).toBeVisible();
  await expect.poll(async () => JSON.parse((await storage(page))!).objects.length).toBe(1);
  const remote = await context.newPage();
  await remote.goto("/");
  await waitForScene(remote);
  await expect(welcome(remote)).toHaveCount(0);
  await btn(remote, "File").click();
  await remote.getByRole("menuitem", { name: "New setup" }).click();
  await btn(remote, "Start new").click();
  await expect(page.getByRole("alert")).toContainText("changed in another tab");
  await expect(btn(page, "Done")).toBeVisible();
  await btn(page, "Use saved setup").click();
  await btn(page, "Replace setup").click();
  await expect(guide(page)).toContainText("Try a monitor");
  await expect(btn(page, "Check now")).toHaveCount(0);
  await expect(btn(page, "File")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(guide(page)).toContainText("1 of 3 added");
});

test("UX-3/4/5/8 Skip, replay, dismissed tip, real overlap and keyboard Escape", async ({
  page,
}) => {
  await launch(page);
  await btn(page, "Skip and explore on my own").click();
  await expect(scene(page)).toBeFocused();
  await btn(page, "Got it").click();
  await replay(page);
  await page.getByText("Basic desk", { exact: true }).first().click();
  await expect(btn(page, "Add Monitor")).toBeFocused();
  for (const name of ["Monitor", "Keyboard", "Mouse"]) await btn(page, "Add " + name).click();
  for (const [name, value] of [
    ["X mm", "600"],
    ["Y mm", "230"],
  ] as const) {
    const field = page.getByRole("spinbutton", { name });
    await field.fill(value);
    await field.press("Enter");
  }
  await expect(
    page
      .getByRole("article")
      .filter({ hasText: /overlap/i })
      .first(),
  ).toBeVisible();
  await expect(guide(page)).toContainText("Check Alerts to see what needs more room");
  await scene(page).focus();
  await page.keyboard.press("Escape");
  await expect(guide(page)).toContainText("3 of 3");
  await btn(page, "Show alerts").click();
  await expect(alerts(page)).toBeFocused();
  await expect(guide(page)).toContainText("You found the limit");
  await replay(page);
  await expect(guide(page)).toHaveCount(1);
  await btn(page, "Exit guide").click();
  await expect(btn(page, "Got it")).toHaveCount(0);
});

test("UX-3/5 refused welcome write, collapsed library, object limit and replay", async ({
  page,
}) => {
  await page.addInitScript((k) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) throw new DOMException("full", "QuotaExceededError");
      write.call(this, name, value);
    };
  }, seen);
  await launch(page);
  await btn(page, start).click();
  expect(await storage(page, seen)).toBeNull();
  await page.getByRole("tab", { name: "Objects" }).click();
  await btn(page, "Add your first object").click();
  await btn(page, "Use this desk").click();
  const mouse = btn(page, "Add Mouse");
  await expect(btn(page, "Add Monitor")).toBeFocused();
  // A full, valid 10 x 5 grid of mice, with no overlapping objects.
  const data = JSON.parse(full);
  const object = data.objects[2];
  data.objects = Array.from({ length: 50 }, (_, i) => ({
    ...object,
    id: "00000000-0000-4000-8000-" + String(i + 100).padStart(12, "0"),
    transform: { x: (i % 10) * 100 - 450, z: Math.floor(i / 10) * 130 - 260, rotationY: 0 },
  }));
  await importFile(page, JSON.stringify(data));
  await btn(page, "Replace setup").click();
  await replay(page);
  await btn(page, "Use this desk").click();
  await expect(btn(page, "Check now")).toBeFocused();
  await expect(mouse).toHaveAttribute("aria-disabled", "true");
  await mouse.focus();
  await page.keyboard.press("Enter");
  await expect(guide(page)).toContainText("2 of 3");
  await expect(page.getByText("50 objects on desk", { exact: true })).toBeVisible();
  await btn(page, "Exit guide").click();
  await expect(welcome(page)).toHaveCount(0);
});

test("UX-6/8 depth and viewing advice, axe through the three steps", async ({ page }) => {
  await launch(page);
  await btn(page, start).click();
  await audit(page, "#guide-host section");
  await btn(page, "Use this desk").click();
  await audit(page, "#guide-host section");
  for (const name of ["Monitor", "Keyboard", "Mouse"]) await btn(page, "Add " + name).click();
  await page.evaluate(() => window.__p152perf!.objects.show("depth-both"));
  await expect(guide(page)).toContainText("Check Alerts to see what needs more room");
  await audit(page, "#guide-host section");
  await btn(page, "Show alerts").click();
  await expect(alerts(page)).toBeFocused();
  await expect(btn(page, /^Set desk depth to 600/)).toBeVisible();
  await page.evaluate(() => window.__p152perf!.objects.show("depth-tip"));
  await expect(guide(page)).toContainText("Everything fits");
  await expect(btn(page, "Show Monitor · Screen distance")).toBeVisible();
});

test("UX-1/8 a late download never interrupts a user already editing", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/Guide-*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await waitForScene(page);
  await page.getByRole("tab", { name: "Objects" }).click();
  await btn(page, "Add Mouse").click();
  release();
  await expect(btn(page, "Got it")).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
  await expect(btn(page, "Add Mouse")).toBeFocused();
  await expect(btn(page, "Undo Add Mouse")).toBeEnabled();
});

test("UX-6 no automatic solution keeps the manual advice and counts as complete", async ({
  page,
}) => {
  const data = JSON.parse(full);
  data.desk.params.width = 2400;
  data.desk.params.depth = 600;
  data.objects = [320, 945, 1570, 2195].map((x, i) => ({
    ...data.objects[4],
    id: "00000000-0000-4000-8000-00000000010" + i,
    params: { diagonalIn: 27 },
    mount: null,
    transform: { x: x - 1200, z: 300 - 465, rotationY: 0 },
  }));
  await page.addInitScript(({ key, json }) => localStorage.setItem(key, json), {
    key,
    json: JSON.stringify(data),
  });
  await page.goto("/");
  await waitForScene(page);
  await expect(btn(page, "Got it")).toBeVisible();
  await replay(page);
  await btn(page, "Use this desk").click();
  await expect(btn(page, "Check now")).toBeFocused();
  await btn(page, "Check now").click();
  const card = page.getByRole("article").filter({ hasText: "Monitor 4 extends 101 mm" });
  await expect(card).toContainText("Try fewer or smaller objects.");
  await expect(card.getByRole("button")).toHaveCount(1);
  await expect(guide(page)).toContainText("You found the limit");
  await btn(page, "Done").click();
  await expect(scene(page)).toBeFocused();
});

const chunk = "**/assets/Guide-*.js";
const leftPanel = (page: Page) => btn(page, "Desk and objects panel");
const widthField = (page: Page) => page.getByRole("spinbutton", { name: /Width/ }).first();

test("rev020-1 failed scene still reports invalid File imports", async ({ page }) => {
  await page.route("**/assets/SceneCanvas-*.js", (route) => route.abort());
  await page.goto("/");
  await expect(btn(page, "Try again")).toBeVisible();
  await importFile(page, "{private");
  const toolbar = page.getByRole("banner");
  await expect(toolbar.getByRole("alert")).toBeVisible();
  await expect(toolbar.getByRole("alert")).toContainText("isn't a valid setup");
  await expect(toolbar.getByRole("alert")).not.toContainText("private");
  await expect(toolbar.getByRole("button", { name: "Import a file" })).toBeVisible();
});

for (const [width, height] of [
  [320, 640],
  [683, 384],
  [1024, 768],
] as const) {
  test("rev020-2 reachable guide and unobscured input at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await launch(page);
    await btn(page, start).click();
    async function visibleControls() {
      await expect(guide(page)).toBeInViewport({ ratio: 1 });
      for (const button of await guide(page).getByRole("button").all()) {
        await expect(button).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() =>
            button.evaluate((node) => {
              const { x, y, width, height } = node.getBoundingClientRect();
              return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
            }),
          )
          .toBe(true);
      }
    }
    await visibleControls();
    await page.getByText("Custom size", { exact: true }).first().click();
    const field = widthField(page);
    await field.click();
    await expect(field).toBeFocused();
    await expect(field).toBeInViewport({ ratio: 1 });
    await visibleControls();
    expect(
      await field.evaluate((node) => {
        const { top, bottom, left, right } = node.getBoundingClientRect();
        return [top + 2, bottom - 2].every(
          (y) => document.elementFromPoint((left + right) / 2, y) === node,
        );
      }),
    ).toBe(true);
    await capture(page, "custom");
    await btn(page, "Use this desk").click();
    await expect(btn(page, "Add Monitor")).toBeFocused();
    await visibleControls();
    await btn(page, "Add Monitor").click();
    await visibleControls();
    await btn(page, "Add Keyboard").click();
    await btn(page, "Add Mouse").click();
    await expect(guide(page)).toContainText("3 of 3");
    await visibleControls();
    await btn(page, "Show alerts").click();
    await expect(alerts(page)).toBeFocused();
    await visibleControls();
    await capture(page, "review-done");
    await btn(page, "Done").click();
    await expect(scene(page)).toBeFocused();
  });
}

test("rev020-3 invalid width in a collapsed panel gets focus", async ({ page }) => {
  await launch(page);
  await btn(page, start).click();
  await page.getByText("Custom size", { exact: true }).first().click();
  const field = widthField(page);
  await field.fill("999");
  await leftPanel(page).click();
  await expect(leftPanel(page)).toHaveAttribute("aria-expanded", "false");
  await btn(page, "Use this desk").click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeInViewport({ ratio: 1 });
  await expect(guide(page)).toContainText("1 of 3");
});

async function slowReplay(page: Page) {
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), {
    key,
    data: fixture("valid", "minimal"),
  });
  await page.goto("/");
  await waitForScene(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(chunk, async (route) => {
    await held;
    await route.continue();
  });
  const request = page.waitForRequest(chunk);
  await btn(page, "Help").click();
  await btn(page, "Replay the guide").click();
  await request;
  return release;
}
test("rev020-4 slow replay preserves the user's typing", async ({ page }) => {
  const release = await slowReplay(page);
  const field = widthField(page);
  await field.fill("13");
  release();
  await expect(guide(page)).toContainText("1 of 3");
  await expect(field).toBeFocused();
  await page.keyboard.type("5");
  await expect(field).toHaveValue("135");
});
test("rev020-4 slow replay waits for an open confirmation", async ({ page }) => {
  const release = await slowReplay(page);
  await btn(page, "File").click();
  await page.getByRole("menuitem", { name: "New setup" }).click();
  const loaded = page.waitForEvent(
    "requestfinished",
    (r) => r.url().includes("/Guide-") && r.url().endsWith(".js"),
  );
  release();
  await loaded;
  await expect(btn(page, "Cancel")).toBeFocused();
  await expect(page.locator("#guide-host")).toBeEmpty();
  await page.keyboard.press("Escape");
  await expect(guide(page)).toContainText("1 of 3");
  await expect(btn(page, "File")).toBeFocused();
});

for (const width of [683, 1024]) {
  test(
    "rev020-5 Undo to empty restores Objects only in narrow windows " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 640 });
      await launch(page);
      await btn(page, start).click();
      await btn(page, "Use this desk").click();
      await btn(page, "Add Mouse").click();
      if (width === 1024) await leftPanel(page).click();
      await btn(page, "Check now").click();
      await expect(alerts(page)).toBeFocused();
      await page.keyboard.press("Control+z");
      await expect(guide(page)).toContainText("Try a monitor");
      await expect(leftPanel(page)).toHaveAttribute("aria-expanded", String(width < 1024));
      await expect(btn(page, "Properties and alerts panel")).toHaveAttribute(
        "aria-expanded",
        String(width >= 1024),
      );
      if (width < 1024) {
        await btn(page, "Add Monitor").click();
        await btn(page, "Check now").click();
        await btn(page, "File").click();
        await page.getByRole("menuitem", { name: "New setup" }).click();
        await expect(btn(page, "Cancel")).toBeFocused();
        await btn(page, "Start new").click();
        await expect(btn(page, "File")).toBeFocused();
        await expect(btn(page, "Add Monitor")).toBeVisible();
      }
    },
  );
}
test("rev020-6 a preset and step 2 share one announcement", async ({ page }) => {
  await launch(page);
  await btn(page, start).click();
  await page.getByText("Basic desk", { exact: true }).first().click();
  await expect(btn(page, "Add Monitor")).toBeFocused();
  await expect(live(page)).toContainText(
    /Basic desk selected\. \d+ by \d+ cm\. 2 of 3.*Try a monitor/,
  );
});
test("rev020-7 third addition while 3D is lost is announced on recovery", async ({ page }) => {
  await launch(page);
  await btn(page, start).click();
  await btn(page, "Use this desk").click();
  await btn(page, "Add Monitor").click();
  await btn(page, "Add Keyboard").click();
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(page.getByRole("heading", { name: "The 3D view stopped" })).toBeFocused();
  await btn(page, "Add Mouse").click();
  await expect(guide(page)).toHaveCount(0);
  await expect(live(page)).not.toContainText("Check it fits");
  await btn(page, "Try again").click();
  await waitForScene(page);
  await expect(guide(page)).toContainText("3 of 3");
  await expect(live(page)).toContainText(/3D view ready.*3 of 3.*Check it fits/);
});
test("rev020-8 failed Replay leaves layout and preference intact until retry succeeds", async ({
  page,
}) => {
  await page.addInitScript((k) => localStorage.setItem(k, "1"), seen);
  await page.goto("/");
  await waitForScene(page);
  await leftPanel(page).click();
  const pref = "p152:v1:pref:sidebarCollapsed";
  await expect.poll(() => storage(page, pref)).toBe("1");
  await page.route(chunk, (route) => route.fulfill({ status: 503, body: "" }));
  await btn(page, "Help").click();
  await btn(page, "Replay the guide").click();
  await expect(btn(page, "Try again")).toBeVisible();
  await expect(guide(page)).toHaveCount(0);
  await expect(leftPanel(page)).toHaveAttribute("aria-expanded", "false");
  expect(await storage(page, pref)).toBe("1");
  await expect(page.getByText(/Guide couldn’t load\./)).toBeVisible();
  await capture(page, "retry");
  await page.unroute(chunk);
  await btn(page, "Try again").click();
  await expect(radio(page)).toBeFocused();
  await expect(guide(page)).toContainText("1 of 3");
});

// Second review of US-020.
async function lose3d(page: Page) {
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(page.getByRole("heading", { name: "The 3D view stopped" })).toBeFocused();
}
const rightPanel = (page: Page) => btn(page, "Properties and alerts panel");
async function oneObject(page: Page, width: number) {
  await page.setViewportSize({ width, height: 640 });
  await launch(page);
  await btn(page, start).click();
  await btn(page, "Use this desk").click();
  await btn(page, "Add Mouse").click();
  await expect(guide(page)).toContainText("1 of 3 added");
}

test("rev020b-1 Undo during a 3D failure keeps Try again uncovered in a narrow window", async ({
  page,
}) => {
  await oneObject(page, 683);
  await lose3d(page);
  await page.keyboard.press("Control+z");
  await expect(btn(page, "Undo Add Mouse")).toHaveCount(0);
  await expect(leftPanel(page)).toHaveAttribute("aria-expanded", "false");
  await btn(page, "Try again").click();
  await waitForScene(page);
  await expect(guide(page)).toContainText("Try a monitor");
  await expect(leftPanel(page)).toHaveAttribute("aria-expanded", "true");
  await expect(btn(page, "Add Monitor")).toBeVisible();
});

test("rev020b-2 Undo from Alerts moves the focus to the library it opens", async ({ page }) => {
  await oneObject(page, 683);
  await btn(page, "Check now").click();
  await expect(alerts(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(btn(page, "Add Monitor")).toBeFocused();
});

test("rev020b-3 the verdict stays readable during a 3D failure and does not end the guide", async ({
  page,
}) => {
  await oneObject(page, 683);
  await lose3d(page);
  await btn(page, /^It fits/).click();
  await expect(alerts(page)).toBeFocused();
  await expect(rightPanel(page)).toHaveAttribute("aria-expanded", "true");
  await rightPanel(page).click();
  await btn(page, "Try again").click();
  await waitForScene(page);
  await expect(guide(page)).toContainText("1 of 3 added");
});

test("rev020b-4 a pending announcement waits for Help to close", async ({ page }) => {
  await oneObject(page, 1366);
  await btn(page, "Add Keyboard").click();
  await lose3d(page);
  await btn(page, "Add Monitor").click();
  await btn(page, "Try again").click();
  await btn(page, "Help").press("Enter");
  await expect(page.getByRole("dialog", { name: "Help" })).toBeVisible();
  await waitForScene(page);
  await expect(live(page)).not.toContainText("3 of 3");
  await page.keyboard.press("Escape");
  await expect(live(page)).toContainText(/3 of 3.*Check it fits/);
});
