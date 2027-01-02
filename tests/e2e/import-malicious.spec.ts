import { malicious } from "../fixtures/setups/malicious/cases";
import { expect, test } from "./fixtures";
import { waitForScene } from "./helpers/perf";

// Four batches: all the files in one test would be too long for a software renderer.
const batches = [0, 1, 2, 3].map((n) => malicious.filter((_, i) => i % 4 === n));
test("the malicious set is complete", () => {
  expect(malicious.length).toBeGreaterThanOrEqual(34);
  expect(batches.flat()).toHaveLength(malicious.length);
});
for (const [n, batch] of batches.entries())
  test(`SEC-05 malicious files are refused through the File menu, setup intact (${n + 1}/4)`, async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await page.goto("/");
    await waitForScene(page);
    // A setup that fits: no alert search still running while the elements are counted.
    await page.getByRole("tab", { name: "Objects" }).click();
    await page.getByRole("button", { name: "Add Keyboard", exact: true }).click();
    await expect(page.getByRole("button", { name: /^It fits/ })).toBeVisible();
    await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    const state = () =>
      page.evaluate(() => ({
        ...window.__p152perf!.documentState(),
        active: document.querySelectorAll("script, iframe, img, a[href^='http']").length,
        polluted: "polluted" in {},
      }));
    const before = await state();
    const elements = () => page.evaluate(() => document.querySelectorAll("*").length);
    const count = await elements();
    expect(before.setup.objects.length).toBeGreaterThan(0);
    for (const [name, text] of batch) {
      await test.step(name, async () => {
        const chooser = page.waitForEvent("filechooser");
        await page.getByRole("button", { name: "File", exact: true }).click();
        await page.getByRole("menuitem", { name: "Import setup…" }).click();
        await (
          await chooser
        ).setFiles({
          name: "setup.json",
          mimeType: "application/json",
          buffer: Buffer.from(text),
        });
        await expect(page.getByRole("alert")).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(await state()).toEqual(before);
        await page.getByRole("button", { name: "Dismiss" }).click();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await expect.poll(elements).toBe(count);
      });
    }
    expect(dialogs).toEqual([]);
  });
