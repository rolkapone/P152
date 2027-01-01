import { expect, test, type Page } from "./fixtures";
import { deskRect, expectDeskInFreeZone } from "./helpers/framing";
import { PERF_BUDGET, waitForScene } from "./helpers/perf";

// Keep CI short under SwiftShader. QA runs the same check for all 100 cycles on a free GPU.
const cycles = process.env["P152_OBJECT_CYCLES"] === "100" ? 100 : 1;

// Observe browser refreshes. Any continuous invalidate() keeps this check red.
async function expectIdle(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const probe = window.__p152perf!;
        const frames = probe.frames;
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        return probe.frames - frames;
      }),
    )
    .toBe(0);
}

test("the five models render on demand, batch duplicates and release their GPU resources", async ({
  page,
}, testInfo) => {
  if (cycles === 100) test.setTimeout(900_000);
  await page.goto("/");
  await waitForScene(page);
  const { empty, reference } = await page.evaluate(async () => {
    const objects = window.__p152perf!.objects;
    const empty = await objects.show("empty");
    const reference = await objects.show("reference", "live");
    return { empty, reference };
  });
  await expectIdle(page);
  // Check real vertices with the app camera, including the screen and tower above the top.
  await expectDeskInFreeZone(page, true);
  expect((await deskRect(page, true)).top).toBeLessThan((await deskRect(page)).top);
  const { twenty, removed } = await page.evaluate(async (cycles) => {
    const objects = window.__p152perf!.objects;
    const twenty = await objects.show("twenty", "orbit");
    const removed = [];
    for (let i = 0; i < cycles; i++) {
      if (i) await objects.show("reference", "detail");
      const { geometries, textures } = await objects.show("empty");
      removed.push([geometries, textures]);
    }
    return { twenty, removed };
  }, cycles);
  for (const [type, maxCalls, maxTriangles] of [
    ["monitor", 3, 2500],
    ["pc-case", 5, 3000],
    ["keyboard", 3, 2500],
    ["mouse", 2, 1200],
    ["mousepad", 1, 400],
  ] as const) {
    const slots = reference.draws.filter((s) => s.name.startsWith(type + ":"));
    expect(slots.length, type).toBeGreaterThan(0);
    expect(
      slots.reduce((sum, s) => sum + s.calls, 0),
      type,
    ).toBeLessThanOrEqual(maxCalls);
    expect(
      slots.reduce((sum, s) => sum + s.triangles, 0),
      type,
    ).toBeLessThanOrEqual(maxTriangles);
    for (const slot of slots) {
      expect(slot.calls, slot.name).toBe(1);
      expect(slot.triangles, slot.name).toBeGreaterThan(0);
      const repeated = twenty.draws.find((s) => s.name === slot.name);
      expect(repeated, slot.name).toMatchObject({
        calls: 1,
        count: slot.count * 4,
        triangles: slot.triangles * 4,
      });
    }
  }
  expect(reference.draws.find((s) => s.name === "keyboard:keycaps")?.count).toBe(104);
  for (const [name, origin] of [
    ["monitor:stand", [45, 740, -220]],
    ["pc-case:feet", [-535, 740, -65]],
    ["mousepad:surface", [115, 740, 105]],
    ["keyboard:body", [45, 744, 120]],
    ["mouse:body", [395, 744, 110]],
  ] as const) {
    expect(reference.draws.find((s) => s.name === name)?.originMm.map(Math.round)).toEqual(origin);
  }
  const mobile = testInfo.project.name === "chromium-mobile";
  expect(twenty.calls).toBeLessThanOrEqual(mobile ? 80 : PERF_BUDGET.drawCalls);
  expect(twenty.triangles).toBeLessThanOrEqual(mobile ? 150000 : PERF_BUDGET.triangles);
  expect(reference.geometries).toBeGreaterThan(empty.geometries);
  expect(reference.textures).toBeGreaterThan(empty.textures);
  for (const memory of removed) expect(memory).toEqual([empty.geometries, empty.textures]);
  await expectIdle(page);
  testInfo.annotations.push({
    type: "objects",
    description: JSON.stringify({ cycles, reference, twenty, empty }),
  });
});
