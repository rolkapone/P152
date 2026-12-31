import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Exercise the CLI used by CI, including its file selection and exit status.
function guard(language: string, ...reports: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), "p152-codeql-"));
  try {
    reports.forEach((value, i) => {
      writeFileSync(
        join(dir, i + ".sarif"),
        typeof value === "string" ? value : JSON.stringify(value),
      );
    });
    const run = spawnSync(process.execPath, ["scripts/check-codeql.mjs", dir, language], {
      encoding: "utf8",
    });
    if (run.error) throw run.error;
    return run.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function report(language: string, results: unknown[], score: unknown = "7.0") {
  return {
    version: "2.1.0",
    runs: [
      {
        automationDetails: { id: "/language:" + language + "/" },
        tool: {
          driver: {
            name: "CodeQL",
            rules: [
              { id: "quality" },
              { id: "medium", properties: { "security-severity": "6.9" } },
            ],
          },
          extensions: [
            { name: "metadata" },
            {
              name: "queries",
              rules: [
                { id: "security", properties: { tags: ["security"], "security-severity": score } },
              ],
            },
          ],
        },
        results,
      },
    ],
  };
}

const alert = {
  ruleId: "security",
  rule: { id: "security", index: 0, toolComponent: { index: 1 } },
  level: "warning",
};

describe("CodeQL CI guard", () => {
  it.each(["javascript-typescript", "actions"])("checks real rule references in %s", (language) => {
    expect(guard(language, report(language, []))).toBe(0);
    expect(guard(language, report(language, [alert]))).toBe(1);
    expect(guard(language, report(language, [{ ruleId: "security" }], "9.8"))).toBe(1);
  });

  it("uses security scores, not levels, unused rules or closed findings", () => {
    expect(
      guard(
        "actions",
        report("actions", [
          { ruleIndex: 0, level: "error" },
          { ruleId: "medium", ruleIndex: 1, level: "error" },
          { ...alert, suppressions: [{ status: "accepted" }] },
          { ...alert, baselineState: "absent" },
        ]),
      ),
    ).toBe(0);
  });

  it("checks all runs and keeps outstanding suppressions blocking", () => {
    const data = report("actions", []);
    data.runs.push(
      ...report("actions", [{ ...alert, suppressions: [{ status: "underReview" }] }], 10).runs,
    );
    expect(guard("actions", data)).toBe(1);
  });

  it.each(["", "7oops", -1, 11, undefined])(
    "rejects malformed or missing security score %s",
    (score) => {
      const data = report("actions", [alert], score);
      if (score === undefined) {
        // JSON serialization omits undefined keys.
        const props = data.runs[0]?.tool.extensions[1]?.rules?.[0]?.properties;
        if (props) props["security-severity"] = undefined;
      }
      expect(guard("actions", data)).toBe(2);
    },
  );

  it.each([
    { ruleId: "unknown" },
    { ruleId: "medium", ruleIndex: 0 },
    { ...alert, ruleId: "quality" },
    { rule: { index: 0, toolComponent: { index: 99 } } },
  ])("rejects unresolved or contradictory rule references %j", (result) => {
    expect(guard("actions", report("actions", [result]))).toBe(2);
  });

  it("rejects duplicate IDs without a disambiguating reference", () => {
    const data = report("actions", [{ ruleId: "security" }]);
    data.runs[0]?.tool.driver.rules.push({ id: "security" });
    expect(guard("actions", data)).toBe(2);
  });

  it("rejects missing, unreadable, incomplete, duplicate, or unrelated reports", () => {
    const data = report("actions", []);
    expect(guard("actions")).toBe(2);
    expect(guard("actions", "{")).toBe(2);
    expect(guard("actions", { version: "2.1.0", runs: [] })).toBe(2);
    expect(guard("actions", data, data)).toBe(2);
    expect(guard("javascript-typescript", data)).toBe(2);
    expect(guard("actions", { ...data, runs: [{ ...data.runs[0], results: null }] })).toBe(2);
    expect(
      guard("actions", {
        ...data,
        runs: [{ ...data.runs[0], invocations: [{ executionSuccessful: false }] }],
      }),
    ).toBe(2);
  });
});
