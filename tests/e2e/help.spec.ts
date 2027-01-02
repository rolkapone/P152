import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import type { Route } from "@playwright/test";
import { test, expect, type Page } from "./fixtures";
import { waitForScene } from "./helpers/perf";

const setupKey = "p152:v1:setup:current";
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const radio = (page: Page, name: string) => page.getByRole("dialog").getByRole("radio", { name });
const glass = (page: Page) => page.getByRole("switch", { name: "Reduce transparency" });
const privacy = (page: Page) => button(page, /^Privacy/);
const sheet = (page: Page) => page.getByRole("dialog");
const read = (page: Page) => page.evaluate((key) => localStorage.getItem(key), setupKey);
// Read an opaque pixel above the desk from the renderer's PNG, independent of CSS.
function backdrop(page: Page) {
  return page.evaluate(async () => {
    const frame = new Image();
    frame.src = await window.__p152perf!.objects.capture();
    await frame.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(
      frame,
      Math.floor(frame.width / 2),
      Math.floor(frame.height / 10),
      1,
      1,
      0,
      0,
      1,
      1,
    );
    const pixel = ctx.getImageData(0, 0, 1, 1).data;
    const rgb = pixel.slice(0, 3);
    if (pixel[3] === 255 && Math.min(...rgb) > 150) return "light";
    if (pixel[3] === 255 && Math.max(...rgb) < 100) return "dark";
    return Array.from(pixel);
  });
}
async function intercept(page: Page, pattern: string) {
  let resolve!: (route: Route) => void;
  const promise = new Promise<Route>((release) => {
    resolve = release;
  });
  await page.route(pattern, (route) => resolve(route));
  return { promise };
}
const chunk = "**/assets/HelpContent-*.js";
const capture = (page: Page, name: string) =>
  page.screenshot({
    path: "test-results/us025/" + page.viewportSize()!.width + "-" + name + ".png",
    animations: "disabled",
  });
async function open(page: Page, theme = "System") {
  await button(page, "Help").press("Enter");
  await expect(sheet(page)).toHaveAccessibleName("Help");
  await expect(button(page, "Replay the guide")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(radio(page, theme)).toBeFocused();
}
async function audit(page: Page, min: number) {
  const result = await new AxeBuilder({ page })
    .include("dialog[open]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.failureSummary)])).toEqual([]);
  const measures = await sheet(page).evaluate((dialog) => ({
    overflow: dialog.scrollWidth - dialog.clientWidth,
    min: Math.min(
      ...Array.from(dialog.querySelectorAll("button"), (b) =>
        Math.min(b.offsetWidth, b.offsetHeight),
      ),
    ),
    font: Math.min(
      ...Array.from(dialog.querySelectorAll("*"), (e) => parseFloat(getComputedStyle(e).fontSize)),
    ),
    surface: getComputedStyle(dialog).backgroundColor,
  }));
  expect(measures.overflow).toBe(0);
  expect(measures.min).toBeGreaterThanOrEqual(min);
  expect(measures.font).toBeGreaterThanOrEqual(14);
  expect(measures.surface).toMatch(/^rgb\(/);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });
    test("Help and Privacy share one modal, keyboard loop, shortcuts blocked, AA", async ({
      page,
    }) => {
      const requests: string[] = [];
      page.on("request", (r) => requests.push(r.url()));
      await page.goto("/");
      await waitForScene(page);
      await page.getByRole("tab", { name: "Objects" }).click();
      await button(page, "Add Monitor").click();
      await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
      expect(requests.some((url) => url.includes("HelpContent"))).toBe(false);
      const original = await read(page);
      const camera = await page.evaluate(() => window.__p152perf!.viewDirection());
      await open(page);
      await expect(sheet(page)).toHaveCSS("width", "688px");
      await expect(button(page, "Replay the guide")).toHaveCount(1);
      await expect(sheet(page)).toContainText("Alt + arrows");
      await expect(sheet(page)).toContainText("Mounted monitor? Move the arm.");
      await expect(sheet(page)).toContainText(
        "Deskfit saves your setup only in this browser. No account, cookies or tracking.",
      );
      await expect(sheet(page)).toContainText("Keep a copy or start fresh from the File menu.");
      await expect(radio(page, "System")).toHaveCSS("outline-style", "solid");
      await expect(radio(page, "System")).toHaveCSS("transition-duration", "0s");
      expect(
        await sheet(page)
          .locator("h3")
          .evaluateAll(
            (nodes) =>
              nodes[0]!.getBoundingClientRect().top === nodes[1]!.getBoundingClientRect().top,
          ),
      ).toBe(true);
      await capture(page, scheme + "-help");
      await audit(page, 24);
      for (const target of [
        glass(page),
        privacy(page),
        button(page, "Close"),
        button(page, "Replay the guide"),
        radio(page, "System"),
      ]) {
        await page.keyboard.press("Tab");
        await expect(target).toBeFocused();
      }
      await page.keyboard.press("Shift+Tab");
      await expect(button(page, "Replay the guide")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(button(page, "Close")).toBeFocused();
      for (const key of ["Control+z", "Delete", "r", "Alt+ArrowDown", "ArrowLeft"])
        await page.keyboard.press(key);
      await page.mouse.click(10, 10);
      await expect(sheet(page)).toBeVisible();
      await privacy(page).focus();
      const before = requests.length;
      await page.keyboard.press("Enter");
      await expect(sheet(page)).toHaveAccessibleName("Privacy");
      await expect(sheet(page).getByRole("heading", { name: "Privacy" })).toBeFocused();
      await expect(sheet(page).getByRole("heading", { level: 3 })).toHaveText([
        "What stays here",
        "Keep a copy",
        "Start fresh",
        "Remove all local data",
      ]);
      await expect(sheet(page)).toContainText(
        "If saving fails or pauses, export before closing the tab.",
      );
      await expect(sheet(page)).toContainText("File → Export setup (.json)");
      await expect(sheet(page)).toContainText("File → New setup → Start new");
      await expect(sheet(page)).toContainText("Delete exported files separately.");
      expect(requests.slice(before)).toEqual([]);
      expect(await page.context().cookies()).toEqual([]);
      expect(
        requests.filter(
          (url) => /^https?:/.test(url) && new URL(url).origin !== new URL(page.url()).origin,
        ),
      ).toEqual([]);
      await capture(page, scheme + "-privacy");
      await audit(page, 32);
      for (const [key, name] of [
        ["Shift+Tab", "Back to Help"],
        ["Tab", "Close"],
        ["Tab", "Back to Help"],
        ["Shift+Tab", "Close"],
      ] as const) {
        await page.keyboard.press(key);
        await expect(button(page, name)).toBeFocused();
      }
      for (const action of ["Escape", "Close", "Back to Help"]) {
        if (action !== "Escape") await privacy(page).press("Enter");
        await page.keyboard.press("Control+z");
        if (action === "Escape") await page.keyboard.press("Escape");
        else await button(page, action).click();
        await expect(privacy(page)).toBeFocused();
        await expect(sheet(page)).toHaveAccessibleName("Help");
      }
      await page.keyboard.press("Escape");
      await expect(button(page, "Help")).toBeFocused();
      await expect(button(page, "Undo Add Monitor")).toBeEnabled();
      expect(await read(page)).toBe(original);
      expect(await page.evaluate(() => window.__p152perf!.viewDirection())).toEqual(camera);
    });

    test("system, manual theme, scene and opacity change live and persist before first paint", async ({
      page,
    }) => {
      await page.goto("/");
      await waitForScene(page);
      const html = page.locator("html");
      const toolbar = page.locator("header");
      const before = await toolbar.boundingBox();
      await expect.poll(() => backdrop(page)).toBe(scheme);
      const other = scheme === "light" ? "dark" : "light";
      const otherName = other === "dark" ? "Dark" : "Light";
      const frames = () => page.evaluate(() => window.__p152perf!.frames);
      await open(page);
      const first = await frames();
      await page.emulateMedia({ colorScheme: other });
      await expect(html).toHaveCSS("color-scheme", other);
      // Before backdrop(): its capture draws a frame by itself and would hide a missing redraw.
      await expect.poll(frames).toBeGreaterThan(first);
      await expect.poll(() => backdrop(page)).toBe(other);
      await expect(radio(page, "System")).toBeFocused();
      await page.emulateMedia({ colorScheme: scheme });
      await expect.poll(() => backdrop(page)).toBe(scheme);
      await page.keyboard.press(other === "dark" ? "ArrowLeft" : "ArrowRight");
      await expect(radio(page, otherName)).toBeChecked();
      await expect(radio(page, otherName)).toBeFocused();
      await expect(html).toHaveAttribute("data-theme", other);
      await expect.poll(() => backdrop(page)).toBe(other);
      await page.emulateMedia({ colorScheme: other });
      await page.emulateMedia({ colorScheme: scheme });
      await expect(html).toHaveCSS("color-scheme", other);
      await expect.poll(() => backdrop(page)).toBe(other);
      await page.keyboard.press("Space");
      await page.keyboard.press("Tab");
      await expect(glass(page)).toBeFocused();
      await page.keyboard.press("Space");
      await expect(glass(page)).toBeChecked();
      await expect(html).toHaveClass(/no-glass/);
      expect(
        await sheet(page).evaluate(
          (dialog) => getComputedStyle(dialog, "::backdrop").backdropFilter,
        ),
      ).toBe("none");
      for (const pane of await page.locator("header,aside").all()) {
        await expect(pane).toHaveCSS("backdrop-filter", "none");
        await expect(pane).toHaveCSS("background-color", /^rgb\(/);
      }
      expect(await toolbar.boundingBox()).toEqual(before);
      await button(page, "Close").click();
      await expect(button(page, "Help")).toBeFocused();
      await expect(button(page, "Undo")).toBeDisabled();
      await capture(page, other + "-manual");
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          if (
            document.documentElement?.hasAttribute("data-theme") &&
            document.documentElement.classList.contains("no-glass")
          ) {
            performance.mark("manual-theme");
            observer.disconnect();
          }
        });
        observer.observe(document, {
          subtree: true,
          attributes: true,
          attributeFilter: ["data-theme", "class"],
        });
      });
      await page.reload();
      await waitForScene(page);
      await expect(html).toHaveAttribute("data-theme", other);
      await expect(html).toHaveClass(/no-glass/);
      await expect.poll(() => backdrop(page)).toBe(other);
      await page.waitForFunction(() => performance.getEntriesByName("first-paint").length > 0);
      expect(
        await page.evaluate(
          () =>
            performance.getEntriesByName("manual-theme")[0]!.startTime <=
            performance.getEntriesByName("first-paint")[0]!.startTime,
        ),
      ).toBe(true);
      await open(page, otherName);
      await expect(glass(page)).toBeChecked();
      await glass(page).click();
      await expect(html).not.toHaveClass(/no-glass/);
      await expect(toolbar).not.toHaveCSS("backdrop-filter", "none");
      await radio(page, "System").click();
      await expect(html).not.toHaveAttribute("data-theme");
      await expect.poll(() => backdrop(page)).toBe(scheme);
    });

    test("1024px, ten objects, save failure, busy alerts and 200% zoom", async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.addInitScript((k) => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name === k) throw new DOMException("full", "QuotaExceededError");
          set.call(this, name, value);
        };
      }, setupKey);
      await page.goto("/");
      await waitForScene(page);
      await button(page, "Got it").click();
      await page.evaluate(() => window.__p152perf!.objects.show("depth-busy"));
      await expect(
        page.getByRole("combobox", { name: "Selected item" }).locator("option"),
      ).toHaveCount(11);
      const failure = page.getByText("Couldn't save in this browser", { exact: true });
      const verdict = button(page, /^Doesn't fit/);
      await expect(failure).toBeVisible();
      await expect(
        page.getByRole("article").filter({ hasText: "Speakers extend 35" }),
      ).toContainText("Doesn't fit");
      await expect(
        page.getByRole("article").filter({ hasText: "Monitor 2, Keyboard" }),
      ).toContainText("Doesn't fit");
      const header = page.getByRole("banner");
      await expect(header).not.toContainText(/\bError\b/);
      let right = 0;
      for (const node of [
        button(page, "Desk and objects panel"),
        button(page, "File"),
        failure,
        button(page, "Help"),
        verdict,
        button(page, "Properties and alerts panel"),
      ]) {
        const box = (await node.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(right);
        right = box.x + box.width;
        expect(right).toBeLessThanOrEqual(1024);
      }
      await capture(page, scheme + "-busy");
      await open(page);
      await privacy(page).click();
      await audit(page, 32);
      await button(page, "Back to Help").click();
      await page.setViewportSize({ width: 683, height: 384 });
      await expect(sheet(page)).toBeInViewport({ ratio: 1 });
      await audit(page, 24);
      const mouse = sheet(page).getByRole("heading", { name: "Mouse" });
      const keys = sheet(page).getByRole("heading", { name: /Keyboard/ });
      expect((await keys.boundingBox())!.y).toBeGreaterThan((await mouse.boundingBox())!.y);
      await sheet(page).evaluate((e) => (e.scrollTop = 0));
      await capture(page, scheme + "-zoom-help");
      await button(page, "Close").focus();
      await page.keyboard.press("Shift+Tab");
      await expect(privacy(page)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Enter");
      await expect(sheet(page).getByRole("heading", { name: "Privacy" })).toBeInViewport({
        ratio: 1,
      });
      await audit(page, 32);
      await capture(page, scheme + "-zoom-privacy");
      await page.keyboard.press("Shift+Tab");
      await expect(button(page, "Back to Help")).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Escape");
      await expect(privacy(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(button(page, "Help")).toBeFocused();
    });
  });
}

test("two tabs keep each other's preferences, including when restoring one default", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForScene(page);
  const second = await context.newPage();
  await second.goto("/");
  await waitForScene(second);
  await open(page);
  await radio(page, "Dark").click();
  await open(second);
  await glass(second).click();
  await button(page, "Close").click();
  await button(page, "Got it").click();
  await second.reload();
  await waitForScene(second);
  await open(second, "Dark");
  await expect(glass(second)).toBeChecked();
  await radio(second, "System").click();
  await page.reload();
  await waitForScene(page);
  await expect(button(page, "Got it")).toHaveCount(0);
  await open(page);
  await expect(glass(page)).toBeChecked();
});

test("@cross-browser saved appearance applies while the application module is still blocked", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("p152:v1:pref:theme", "dark");
    localStorage.setItem("p152:v1:pref:reduceTransparency", "1");
  });
  const appearance = page.waitForResponse("**/appearance.js");
  const held = await intercept(page, "**/assets/index-*.js");
  await page.goto("/", { waitUntil: "commit" });
  expect((await appearance).headers()["cache-control"]).toContain("no-cache");
  const route = await held.promise;
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveClass(/no-glass/);
  await expect(html).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("#root")).toBeEmpty();
  await route.continue();
  await open(page, "Dark");
  await expect(glass(page)).toBeChecked();
});

test("@cross-browser slow then missing Help chunk leaves a closable modal and the unsaved work intact", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const held = await intercept(page, chunk);
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("tab", { name: "Objects" }).click();
  await button(page, "Add Speakers").click();
  await button(page, "Help").click();
  await expect(sheet(page)).toContainText("Loading help…");
  await audit(page, 32);
  await expect(button(page, "Close")).toBeFocused();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Tab");
  await expect(button(page, "Close")).toBeFocused();
  await (await held.promise).abort();
  await expect(sheet(page).getByRole("alert")).toContainText("Help couldn't load");
  await audit(page, 32);
  await capture(page, "failure");
  await page.unroute(chunk);
  await button(page, "Try again").press("Enter");
  await expect(button(page, "Replay the guide")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(radio(page, "System")).toBeFocused();
  await expect(sheet(page).getByRole("alert")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(button(page, "Help")).toBeFocused();
  await expect(button(page, "Undo Add Speakers")).toBeEnabled();
  await expect(page.getByRole("region", { name: "Properties" })).toContainText("Speakers");
  await page.keyboard.press("Control+z");
  await expect(button(page, "Redo Add Speakers")).toBeEnabled();
  expect(errors).toEqual([]);
});

test("Help during 3D loading and after context loss with refused storage", async ({ page }) => {
  const sceneRequest = await intercept(page, "**/assets/SceneCanvas-*.js");
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByRole("progressbar")).toBeVisible();
  await open(page);
  await radio(page, "Dark").click();
  await glass(page).click();
  await privacy(page).click();
  const text = await sheet(page).textContent();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await (await sceneRequest.promise).continue();
  await waitForScene(page);
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(page.getByRole("heading", { name: "The 3D view stopped" })).toBeFocused();
  await open(page, "Dark");
  await expect(glass(page)).toBeChecked();
  await privacy(page).click();
  expect(await sheet(page).textContent()).toBe(text);
});

test("invalid values, OS-enforced transparency and return to the personal choice", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("p152:v1:pref:theme", "DARK");
    localStorage.setItem("p152:v1:pref:reduceTransparency", "true");
  });
  await page.goto("/");
  await waitForScene(page);
  await open(page);
  const root = page.locator("html");
  await expect(root).not.toHaveAttribute("data-theme");
  await expect(glass(page)).not.toBeChecked();
  const cdp = await context.newCDPSession(page);
  const force = (value: string) =>
    cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value }],
    });
  for (const personal of [false, true]) {
    if (personal) await glass(page).click();
    await force("reduce");
    await expect(glass(page)).toBeDisabled();
    await expect(glass(page)).toBeChecked();
    await expect(glass(page)).toHaveAccessibleDescription("On in system settings");
    if (!personal) await audit(page, 24);
    await expect(page.locator("header")).toHaveCSS("backdrop-filter", "none");
    await expect(radio(page, "System")).toBeChecked();
    await radio(page, "System").focus();
    await page.keyboard.press("Tab");
    await expect(privacy(page)).toBeFocused();
    await force("no-preference");
    await expect(glass(page)).toBeEnabled();
    await expect(glass(page)).toBeChecked({ checked: personal });
  }
});

test("Privacy instructions: export, New setup, Undo, then clear the disposable origin", async ({
  page,
  context,
}, info) => {
  await page.addInitScript((k) => localStorage.setItem(k, "{broken"), setupKey);
  await page.goto("/");
  await waitForScene(page);
  await expect(page.getByRole("alert")).toContainText("We couldn't restore");
  await open(page);
  await privacy(page).click();
  await expect(sheet(page)).toContainText("Only the latest unreadable setup is kept as a backup.");
  await button(page, "Back to Help").click();
  await button(page, "Close").click();
  await button(page, "Start new").click();
  await button(page, "Got it").click();
  await page.evaluate(() => window.__p152perf!.objects.show("depth-busy"));
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  const original = await read(page);
  expect(JSON.parse(original!).objects).toHaveLength(10);
  const writes: string[] = [];
  await page.exposeFunction("recordSetupWrite", (text: string) => writes.push(text));
  await page.evaluate((k) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k)
        void (window as unknown as { recordSetupWrite: (s: string) => void }).recordSetupWrite(
          value,
        );
      set.call(this, name, value);
    };
  }, setupKey);
  await open(page);
  await radio(page, "Dark").click();
  await glass(page).click();
  await button(page, "Close").click();
  await expect(button(page, "Undo")).toBeDisabled();
  await button(page, "Desk and objects panel").click();
  await button(page, "Properties and alerts panel").click();
  await button(page, "File").click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export setup (.json)" }).click();
  const file = info.outputPath("copy.json");
  await (await saving).saveAs(file);
  expect(await readFile(file, "utf8")).toEqual(original);
  expect(writes).toEqual([]);
  await button(page, "File").click();
  await page.getByRole("menuitem", { name: "New setup" }).click();
  await sheet(page).getByRole("button", { name: "Start new" }).click();
  await expect.poll(async () => JSON.parse((await read(page))!).objects).toEqual([]);
  expect(JSON.parse((await read(page))!)).toMatchObject({
    desk: { catalogId: "desk.rect", params: { width: 1400, depth: 700 } },
    alertSettings: { occupancyMax: 0.7, depthMarginMm: 100, keyboardClearanceMm: 150 },
  });
  const entries = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  const prefs = [
    "welcomeSeen",
    "sceneTipDismissed",
    "sidebarCollapsed",
    "inspectorCollapsed",
    "theme",
    "reduceTransparency",
  ].map((key) => "p152:v1:pref:" + key);
  expect(Object.keys(entries).sort()).toEqual(
    [setupKey, "p152:v1:setup:recovered", ...prefs].sort(),
  );
  expect(entries["p152:v1:setup:recovered"]).toBe("{broken");
  expect(entries["p152:v1:pref:welcomeSeen"]).toBe("1");
  expect(entries["p152:v1:pref:theme"]).toBe("dark");
  expect(entries["p152:v1:pref:reduceTransparency"]).toBe("1");
  await page.keyboard.press("Control+z");
  await expect(button(page, "Redo New setup")).toBeEnabled();
  await expect.poll(async () => JSON.parse((await read(page))!).objects.length).toBe(10);
  const origin = new URL(page.url()).origin;
  const blank = await context.newPage();
  await page.close();
  const cdp = await context.newCDPSession(blank);
  await cdp.send("Storage.clearDataForOrigin", { origin, storageTypes: "all" });
  const { origins } = await context.storageState();
  expect(origins.find((o) => o.origin === origin)?.localStorage ?? []).toEqual([]);
  expect(await readFile(file, "utf8")).toEqual(original);
});

for (const asset of [chunk, "**/assets/HelpContent-*.css"]) {
  test(
    "@cross-browser reopening Help retries a 503 without navigating: " + asset,
    async ({ page }) => {
      await page.route(asset, (route) => route.fulfill({ status: 503, body: "" }));
      await page.goto("/");
      const original = await page.evaluateHandle(() => document);
      await button(page, "Help").press("Enter");
      await expect(sheet(page).getByRole("alert")).toBeVisible();
      await page.keyboard.press("Escape");
      await page.unroute(asset);
      await open(page);
      await expect(sheet(page).locator("h3").first()).toHaveCSS("display", "flex");
      expect(await original.evaluate((doc) => doc === document)).toBe(true);
    },
  );
}
