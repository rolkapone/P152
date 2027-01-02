import { CSP, expect, test } from "./fixtures";
import { provokeCsp } from "./helpers/csp";

// Negative control, run explicitly with E2E_PROVOKE_CSP=1. The fixture MUST fail
// at teardown, even when only a secondary tab violates the production policy.
if (process.env["E2E_PROVOKE_CSP"] === "1") {
  test("negative control: blocked inline script", async ({ context }) => {
    const second = await context.newPage();
    await second.goto("/");
    await provokeCsp(second);
  });
}

// SEC-03a: the server sends the production headers and React Aria injects no inline <style>.
test("the document is served with the production security headers", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toBe(CSP);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect(headers["cache-control"]).toBe("no-store");
  expect(headers["x-robots-tag"]).toBeUndefined();
  expect(headers["strict-transport-security"]).toMatch(/^max-age=/);
});

test("React Aria uses the static stylesheet and injects no <style> element", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-scene-status="ready"]').waitFor();
  const pressable = page.locator("[data-react-aria-pressable]").first();
  await expect(pressable).toBeVisible();
  // Press interaction runs usePress handlers (and the effect that would inject the style).
  await pressable.hover();
  await page.mouse.down();
  await page.mouse.up();

  const info = await page.evaluate(() => ({
    styleElements: document.querySelectorAll("style").length,
    linkTag: document.getElementById("react-aria-pressable-style")?.tagName,
    touchAction: getComputedStyle(document.querySelector("[data-react-aria-pressable]")!)
      .touchAction,
  }));
  expect(info.styleElements).toBe(0);
  expect(info.linkTag).toBe("LINK");
  // Chrome serialises "pan-x pan-y pinch-zoom" as "manipulation".
  expect(info.touchAction).toBe("manipulation");
});
