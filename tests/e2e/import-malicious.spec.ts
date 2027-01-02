import { malicious } from "../fixtures/setups/malicious/cases";
import { expect, test } from "./fixtures";
import { waitForScene } from "./helpers/perf";

test("SEC-05 every malicious file is refused through the File menu and the setup stays intact", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await page.goto("/");
  await waitForScene(page);
  await page.evaluate(() => window.__p152perf!.objects.show("depth-busy"));
  const state = () =>
    page.evaluate(() => ({
      ...window.__p152perf!.documentState(),
      nodes: document.querySelectorAll("script, iframe, img, a[href^='http']").length,
      polluted: "polluted" in {},
    }));
  const before = await state();
  expect(before.setup.objects.length).toBeGreaterThan(0);
  expect(malicious.length).toBeGreaterThanOrEqual(34);
  for (const [name, text] of malicious) {
    await test.step(name, async () => {
      await page.locator('input[type="file"]').setInputFiles({
        name: "setup.json",
        mimeType: "application/json",
        buffer: Buffer.from(text),
      });
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await state()).toEqual(before);
      await page.getByRole("button", { name: "Dismiss" }).click();
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }
  expect(dialogs).toEqual([]);
});
