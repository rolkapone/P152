import AxeBuilder from "@axe-core/playwright";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fixture } from "../unit/helpers/fixtures";
import { CSP, expect, test, type Page } from "./fixtures";
import { measurePerf, waitForScene } from "./helpers/perf";

const key = "p152:v1:setup:current";
const original = "{private content";
const saved = "Saved in this browser";
const restore = "We couldn't restore your last setup.";
const valid = fixture("valid", "full");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const file = (page: Page) => button(page, "File");
const live = (page: Page) => page.getByRole("status");
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), key);
const dialog = (page: Page) => page.getByRole("dialog");
const input = (page: Page) => page.locator('input[type="file"]');

async function start(page: Page) {
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toBe(CSP);
  await waitForScene(page);
  await button(page, "Got it").click();
}
async function add(page: Page, name: string) {
  await page.getByRole("tab", { name: "Objects" }).press("Enter");
  await button(page, "Add " + name).press("Enter");
}
async function menu(page: Page) {
  await file(page).press("Enter");
  await expect(item(page, "New setup")).toBeFocused();
}
async function choose(page: Page, text: string, fromMenu = false) {
  const picker = page.waitForEvent("filechooser");
  if (fromMenu) {
    await menu(page);
    await item(page, "Import setup…").press("Enter");
  } else await button(page, "Import a file").click();
  await (
    await picker
  ).setFiles({ name: "private.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(input(page)).toHaveValue("");
}
async function download(page: Page, first = false) {
  if (!first) await menu(page);
  const event = page.waitForEvent("download");
  if (first) await button(page, "Export first").press("Enter");
  else await item(page, "Export setup (.json)").click();
  const result = await event;
  expect(result.suggestedFilename()).toBe("deskfit-setup.json");
  return readFile(await result.path(), "utf8");
}

test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize({
    width: info.project.name === "chromium-1366" ? 1366 : 1024,
    height: 768,
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    const capture = (page: Page, name: string) =>
      page.screenshot({
        path: `test-results/s7-save/${page.viewportSize()!.width}-${colorScheme}-${name}.png`,
        animations: "disabled",
      });

    test("File keyboard order, export first, cancel, New and Undo", async ({ page }) => {
      await start(page);
      await add(page, "Monitor");
      await expect(page.getByText(saved, { exact: true })).toBeVisible();
      await capture(page, "saved");
      await menu(page);
      await capture(page, "menu");
      await page.keyboard.press("Control+z");
      await expect(button(page, "Undo Add Monitor")).toBeEnabled();
      await page.keyboard.press("ArrowUp");
      await expect(item(page, "Export setup (.json)")).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Tab");
      await expect(item(page, "Import setup…")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(file(page)).toBeFocused();
      await menu(page);
      await page.keyboard.press("Enter");
      await expect(dialog(page)).toHaveAccessibleName("Start a new setup?");
      const cancel = button(page, "Cancel");
      await expect(cancel).toBeFocused();
      await capture(page, "new");
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(button(page, "Start new")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(button(page, "Export first")).toBeFocused();
      const text = await download(page, true);
      expect(text).toEqual(await stored(page));
      await expect(button(page, "Setup exported.")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(file(page)).toBeFocused();
      await menu(page);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Control+z");
      await button(page, "Start new").press("Enter");
      await expect(file(page)).toBeFocused();
      await expect(live(page)).toHaveText("New setup created. Nothing to check yet.");
      await expect(button(page, "Undo New setup")).toBeEnabled();
      await page.keyboard.press("Control+z");
      await expect(button(page, "Undo Add Monitor")).toBeEnabled();
      await expect(page.getByRole("spinbutton", { name: "Diagonal in" })).toHaveValue("27");
    });

    test("a failed write keeps work in memory and export available", async ({ page }) => {
      await page.addInitScript((k) => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name === k) throw new DOMException("private", "QuotaExceededError");
          set.call(this, name, value);
        };
      }, key);
      await start(page);
      await add(page, "Speakers");
      await expect(page.getByRole("banner")).toContainText("Couldn't save in this browser");
      await capture(page, "failed");
      expect(await stored(page)).toBeNull();
      const text = await download(page);
      expect(JSON.parse(text).objects[0].type).toBe("speakers");
      await expect(button(page, "Undo Add Speakers")).toBeEnabled();
      await expect(page.getByText(saved)).toHaveCount(0);
    });

    test("restore banner survives invalid import and Cancel until Start new", async ({ page }) => {
      await page.addInitScript(([k, raw]) => localStorage.setItem(k, raw), [
        key,
        original,
      ] as const);
      await start(page);
      const banner = page.getByRole("alert").filter({ hasText: restore });
      await expect(banner).toBeVisible();
      await expect(page.getByText(saved)).toHaveCount(0);
      await capture(page, "restore");
      await choose(page, "private data");
      await expect(banner).toBeVisible();
      await choose(page, valid);
      await expect(button(page, "Cancel")).toBeFocused();
      await button(page, "Cancel").click();
      await expect(button(page, "Import a file")).toBeFocused();
      expect(await stored(page)).toBe(original);
      await button(page, "Start new").click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(banner).toHaveCount(0);
      await expect(page.getByText(saved)).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem("p152:v1:setup:recovered"))).toBe(
        original,
      );
    });

    test("51 objects, unreadable JSON, then a valid setup with a mounted monitor", async ({
      page,
    }) => {
      await start(page);
      await add(page, "Keyboard");
      const tooMany = JSON.stringify({ ...JSON.parse(valid), objects: Array(51).fill({}) });
      await choose(page, tooMany, true);
      const alert = page.getByRole("alert");
      await expect(alert).toHaveText(
        "This setup has too many objects (50 max). Choose another file.",
      );
      await capture(page, "error");
      await choose(page, "private<script>");
      await expect(alert).toHaveText("This file isn't a valid setup. Choose another file.");
      await expect(page.locator("body")).not.toContainText("private");
      await expect(dialog(page)).toHaveCount(0);
      await choose(page, valid);
      await expect(dialog(page)).toHaveAccessibleName("Replace current setup?");
      await expect(button(page, "Cancel")).toBeFocused();
      await capture(page, "replace");
      await page.keyboard.press("Escape");
      await expect(button(page, "Import a file")).toBeFocused();
      await choose(page, valid);
      await button(page, "Replace setup").click();
      await expect(alert).toHaveCount(0);
      await expect(file(page)).toBeFocused();
      await expect(live(page)).toHaveText(/^Setup imported\. /);
      await expect(button(page, "Undo Import setup")).toBeEnabled();
      await expect(page.getByText("9 objects on desk")).toBeVisible();
      await page.keyboard.press("Control+z");
      await expect(page.getByText("1 object on desk")).toBeVisible();
      await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
      await page.keyboard.press("Control+y");
      await add(page, "Monitor");
      await expect(page.getByText("10 objects on desk", { exact: true })).toBeVisible();
      await expect(button(page, "Undo Add Monitor 2")).toBeEnabled();
    });

    test("file menu and replacement dialog pass axe", async ({ page }) => {
      await start(page);
      await menu(page);
      for (const open of [false, true]) {
        if (open) await page.keyboard.press("Enter");
        const report = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(report.violations).toEqual([]);
      }
    });
  });
}

test("reload flushes the latest edit, including across export and import", async ({ page }) => {
  await start(page);
  await add(page, "Monitor");
  await add(page, "Monitor arm");
  await page.locator("[data-scene-status]").press("ArrowLeft");
  const text = await download(page);
  const setup = JSON.parse(text);
  expect(setup.objects[0].mount.parentId).toBe(setup.objects[1].id);
  await page.reload();
  await expect(button(page, "Undo")).toBeDisabled();
  expect(await stored(page)).toEqual(text);
  await add(page, "Keyboard");
  await choose(page, text, true);
  await button(page, "Replace setup").click();
  await expect(page.getByText(saved)).toBeVisible();
  expect(await stored(page)).toEqual(text);
  await file(page).press("Control+z");
  await page.reload();
  await expect(button(page, "Undo")).toBeDisabled();
  expect(JSON.parse((await stored(page))!).objects).toHaveLength(3);
});

test("a second tab never replaces local edits, even when the external value becomes corrupt", async ({
  page,
  context,
}) => {
  await start(page);
  const second = await context.newPage();
  await second.goto("/");
  await expect(file(second)).toBeEnabled();
  await add(page, "Keyboard");
  await expect(button(second, "Use saved setup")).toBeVisible();
  await add(second, "Mouse");
  await expect(button(second, "Undo Add Mouse")).toBeEnabled();
  await button(second, "Use saved setup").click();
  await button(second, "Replace setup").click();
  await expect(button(second, "Undo Import setup")).toBeEnabled();
  await file(second).press("Control+z");
  await expect(button(second, "Undo Add Mouse")).toBeEnabled();
  await page.evaluate((k) => localStorage.setItem(k, "not JSON"), key);
  await expect(second.getByRole("alert")).toContainText("no longer available");
  await expect(button(second, "Use saved setup")).toHaveCount(0);
  expect(await stored(page)).toBe("not JSON");
  await button(second, "Save this setup").click();
  await expect(second.getByText(saved)).toBeVisible();
  expect(JSON.parse((await stored(page))!).objects[0].type).toBe("mouse");
});

test("a delayed storage event cannot authorize a stale replacement", async ({ page }) => {
  await start(page);
  await add(page, "Keyboard");
  await expect(page.getByText(saved)).toBeVisible();
  await page.evaluate(
    ([k, raw]) => {
      localStorage.setItem(k, raw);
      window.dispatchEvent(new StorageEvent("storage", { key: k }));
    },
    [key, valid] as const,
  );
  await button(page, "Use saved setup").click();
  // Change the shared value without delivering its notification yet.
  await page.evaluate((k) => localStorage.removeItem(k), key);
  await button(page, "Replace setup").click();
  await expect(button(page, "Undo Add Keyboard")).toBeEnabled();
  await expect(page.getByRole("alert")).toContainText("no longer available");
  await expect(button(page, "Use saved setup")).toHaveCount(0);
  expect(await stored(page)).toBeNull();
});

test("50 coincident arms keep every collision but bound the drawn details", async ({
  page,
}, info) => {
  await page.setViewportSize(info.project.use.viewport!);
  const setup = JSON.parse(valid);
  const arm = setup.objects[3];
  setup.objects = Array.from({ length: 50 }, (_, i) => ({
    ...arm,
    id: "00000000-0000-4000-8000-" + String(i + 100).padStart(12, "0"),
  }));
  await page.addInitScript(([k, raw]) => localStorage.setItem(k, raw), [
    key,
    JSON.stringify(setup),
  ] as const);
  await start(page);
  const hatch = page.locator("[data-hatch]");
  await expect(hatch).toHaveAttribute("d", /M/);
  const paths = (await hatch.getAttribute("d"))!.split("M").length - 1;
  if (process.env["E2E_GPU"] === "1")
    console.log("50 arms", page.viewportSize(), paths, await measurePerf(page));
  // 50 × 49 / 2 pairs plus 50 rear overflows (330 + 30 > 700 / 2).
  await expect(button(page, "Doesn't fit · 1275 issues")).toBeVisible();
  await expect(page.locator("article p").filter({ hasText: "overlap by" })).toHaveCount(1225);
  expect(paths).toBeLessThanOrEqual(64);
});

test("real production dist validates the setup with Zod jitless and the production CSP", async ({
  page,
}, info) => {
  const { existsSync } = await import("node:fs");
  const { build } = await import("vite");
  // E2E-only CI shards do not download the production artifact.
  const outDir = existsSync("dist/index.html") ? "dist" : info.outputPath("dist");
  if (outDir !== "dist") await build({ build: { outDir }, logLevel: "error" });
  // Serve only files from the production artifact on this page, using its emitted CSP
  // and the same origin as the E2E preview. No second listening port.
  const files = new Map(
    (await readdir(outDir, { recursive: true })).map((file) => [
      "/" + file.replaceAll("\\", "/"),
      join(outDir, file),
    ]),
  );
  const headers = await readFile(join(outDir, "_headers"), "utf8");
  const policy = headers.match(/^ {2}Content-Security-Policy: (.+)$/m)?.[1];
  expect(policy).toBe(CSP);
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = files.get(path === "/" ? "/index.html" : path);
    return file
      ? route.fulfill({ path: file, headers: { "Content-Security-Policy": policy! } })
      : route.abort();
  });
  await page.addInitScript(([k, raw]) => localStorage.setItem(k, raw), [key, valid] as const);
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toBe(CSP);
  await expect(page.getByRole("banner")).toContainText("Gaming corner");
  expect(
    await page.evaluate(() => ({
      jitless: (window as Window & { __zod_globalConfig?: { jitless: boolean } }).__zod_globalConfig
        ?.jitless,
      probe: "__p152perf" in window,
    })),
  ).toEqual({ jitless: true, probe: false });
});

test("oversized and future files cannot reach the replacement dialog", async ({ page }) => {
  await start(page);
  await choose(page, "x".repeat(1024 * 1024 + 1), true);
  await expect(page.getByRole("alert")).toHaveText(
    "This file is too large (1 MB max). Choose another file.",
  );
  await choose(page, fixture("invalid", "newer-version"));
  await expect(page.getByRole("alert")).toHaveText(
    "This file was made with a newer version of the app.",
  );
  const bad = JSON.parse(valid);
  bad.desk.params.privateToken = 7;
  await choose(page, JSON.stringify(bad));
  await expect(page.getByRole("alert")).toHaveText(
    "This file isn't a valid setup. Choose another file.",
  );
  await expect(page.locator("body")).not.toContainText(
    /privateToken|desk\.params|private\.json|Error:|\bat .*:\d+:\d+/,
  );
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, "Undo")).toBeDisabled();
});
