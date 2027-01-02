import { expect, it, vi } from "vitest";
import fc from "fast-check";
import { deskForChoice, parseSetup, serializeSetup, type SetupV1 } from "../../src/core";
import { readSetupFile } from "../../src/persistence/setupFiles";
import { malicious } from "../fixtures/setups/malicious/cases";
import { fixture, testCatalog } from "./helpers/fixtures";

const catalog = testCatalog();
const file = (text: string) => ({ size: Buffer.byteLength(text), text: vi.fn(async () => text) });
const load = (text: string) => readSetupFile(file(text), catalog);

it("checks declared bytes before reading and handles rejected reads and misleading sizes", async () => {
  const large = file(" ".repeat(1024 * 1024 + 1));
  expect(await readSetupFile(large, catalog)).toMatchObject({
    ok: false,
    error: { code: "tooLarge" },
  });
  expect(large.text).not.toHaveBeenCalled();
  expect(await readSetupFile({ ...large, size: 12 }, catalog)).toMatchObject({
    ok: false,
    error: { code: "tooLarge" },
  });
  expect(
    await readSetupFile(
      {
        size: 12,
        text: async () => {
          throw new Error("private");
        },
      },
      catalog,
    ),
  ).toEqual({ ok: false, error: { code: "invalid", path: "" } });
});
it.each(malicious)("rejects %s at the file boundary", async (name, text) => {
  const result = await load(text);
  expect(result.ok).toBe(false);
  if (name.includes(" "))
    expect(result).toMatchObject({
      error: {
        code:
          name === "51 objects"
            ? "tooManyObjects"
            : name === "million-character name"
              ? "invalid"
              : "forbiddenKey",
      },
    });
  expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
});
it("never throws on arbitrary text and JSON", async () => {
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.string({ unit: "binary" }), fc.json()), async (text) => {
      expect(typeof (await load(text)).ok).toBe("boolean");
    }),
    { numRuns: 200, seed: 18 },
  );
});
it("rejects C1 and bidi in both display fields", async () => {
  const full = fixture("valid", "full");
  for (const cp of [0x80, 0x85, 0x9f, 0x61c, 0x200e, 0x200f, 0x202a, 0x202e, 0x2066, 0x2069]) {
    const bad = String.fromCodePoint(cp);
    expect((await load(full.replace("Gaming corner", "name" + bad))).ok).toBe(false);
    expect((await load(full.replace('"label": null', '"label": "item' + bad + '"'))).ok).toBe(
      false,
    );
  }
});
it("exports and imports normalized setups with arms, a full desk, corners, custom sizes and nondefault thresholds", async () => {
  const parsed = parseSetup(fixture("valid", "full"), catalog);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const base = parsed.value;
  expect(base.objects.some((o) => o.mount)).toBe(true);
  const mouse = base.objects.find((o) => o.type === "mouse")!;
  const objects = Array.from({ length: 50 }, (_, i) => ({
    ...mouse,
    id: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
  }));
  const setups: SetupV1[] = [
    base,
    { ...base, objects },
    { ...base, desk: deskForChoice(catalog, "desk.corner/standard")! },
    {
      ...base,
      desk: { ...base.desk, params: { ...base.desk.params, width: 1512 } },
      alertSettings: { depthMarginMm: 12, keyboardClearanceMm: 35, occupancyMax: 0.65 },
    },
  ];
  for (const setup of setups)
    expect(await load(serializeSetup(setup))).toEqual({ ok: true, value: setup });
});

it("keeps a compact document at the exact byte limit importable", async () => {
  const parsed = parseSetup(fixture("valid", "full"), catalog);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const setup = { ...parsed.value, extensions: { note: "" } };
  const limit = 1024 * 1024;
  setup.extensions.note = "a".repeat(limit - Buffer.byteLength(JSON.stringify(setup)));
  const text = serializeSetup(setup);
  expect(Buffer.byteLength(text)).toBe(limit);
  expect(await load(text)).toEqual({ ok: true, value: setup });
});
