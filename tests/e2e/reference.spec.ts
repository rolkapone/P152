import { deskChoices } from "../../src/core";
import { testCatalog } from "../unit/helpers/fixtures";
import { CSP, expect, test } from "./fixtures";
import { chooseDesk, expectDeskDrawn } from "./helpers/desk";
import { waitForScene } from "./helpers/perf";

const large = deskChoices(testCatalog()).find(({ id }) => id === "desk.rect/large")!;

test("reference: move a keyboard over the edge and restore the whole setup and verdict", async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const setup = () => page.evaluate(() => window.__p152perf!.documentState().setup);
  const capture = async (name: string) => {
    await page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  };
  const checkIssue = async () => {
    await expectDeskDrawn(page, large);
    await expect
      .poll(() =>
        page.evaluate(() => window.__p152perf!.objects.originsMm("keyboard:body")[0]?.[0]),
      )
      .toBe(700);
    await button("Doesn't fit · 2 issues").click();
    await expect(page.getByRole("article").first()).toContainText(
      "Keyboard extends 120 mm past the right edge of the desk.",
    );
    // Mouse right edge (395 × 1600 / 1400 + 65 / 2) minus keyboard left (700 - 220).
    await expect(page.getByRole("article").first()).toContainText(
      "Keyboard and Mouse overlap by 4 mm.",
    );
    await expect(page.locator("[data-hatch]")).toHaveAttribute("d", /^M/);
  };

  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toBe(CSP);
  await waitForScene(page);
  await button("Got it").click();
  await chooseDesk(page, large);
  await page.getByRole("tab", { name: "Objects" }).click();
  for (const name of ["Monitor", "Mouse", "Keyboard"]) await button("Add " + name).click();
  await expect(button("It fits")).toBeVisible();
  await expect(page.getByText("3 objects on desk", { exact: true })).toBeVisible();
  await capture("fits");

  // Position from left edge + half width - desk width = 1500 + 220 - 1600.
  const x = page.getByRole("spinbutton", { name: "X mm", exact: true });
  await x.fill("1500");
  await x.press("Enter");
  // Front distance = 800 / 2 - 120 × 800 / 700, announced like the rounded field.
  await expect(page.getByRole("status")).toHaveText(
    "Keyboard moved. 1500 mm from left edge, 263 mm from front edge. Doesn't fit · 2 issues.",
  );
  await checkIssue();
  const before = await setup();
  expect(before.objects).toHaveLength(3);
  await capture("overflow");
  await page.reload();
  await waitForScene(page);
  expect(await setup()).toEqual(before);
  await checkIssue();
  await capture("restored");
});
