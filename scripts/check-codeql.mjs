// Read the SARIF produced by one CodeQL analyze step, without GitHub API credentials.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

class InvalidReport extends Error {}

function check(condition, message) {
  if (!condition) throw new InvalidReport(message);
}

function list(value) {
  check(Array.isArray(value), "Missing or malformed SARIF array");
  return value;
}

// SARIF 2.1.0 uses driver rules or a query pack in tool.extensions.
// An index belongs to its component. Never look up a result by index alone across packs.
function resolveRule(result, driver, extensions) {
  const ref = result.rule;
  const component = ref?.toolComponent;
  const id = ref?.id ?? result.ruleId;
  const index = ref?.index ?? result.ruleIndex;
  check(result.ruleId === undefined || result.ruleId === id, "Conflicting rule IDs");
  check(result.ruleIndex === undefined || result.ruleIndex === index, "Conflicting rule indices");
  check(id !== undefined || index !== undefined, "Missing rule reference");
  if (index !== undefined) check(Number.isInteger(index) && index >= 0, "Invalid rule index");

  let components = [driver, ...extensions];
  if (component !== undefined) {
    check(
      component.index !== undefined || component.name !== undefined || component.guid !== undefined,
      "Empty rule component",
    );
    components = extensions.filter(
      (pack, i) =>
        (component.index === undefined || component.index === i) &&
        (component.name === undefined || component.name === pack.name) &&
        (component.guid === undefined || component.guid === pack.guid),
    );
    check(components.length === 1, "Unknown or ambiguous rule component");
  } else if (index !== undefined) {
    components = [driver];
  }

  const matches = components.flatMap((pack) =>
    (pack.rules ?? []).filter(
      (rule, i) => (index === undefined || i === index) && (id === undefined || rule.id === id),
    ),
  );
  check(matches.length === 1, "Unknown or ambiguous rule reference");
  return matches[0];
}

function securityScore(rule) {
  const score = rule.properties?.["security-severity"];
  if (score === undefined) {
    check(!rule.properties?.tags?.includes("security"), "Missing security score");
    return undefined;
  }
  check(
    (typeof score === "number" || (typeof score === "string" && /^\d+(\.\d+)?$/.test(score))) &&
      Number(score) >= 0 &&
      Number(score) <= 10,
    "Invalid security score",
  );
  return Number(score);
}

function inspect(run, language) {
  const driver = run.tool?.driver;
  check(driver?.name === "CodeQL", "Expected CodeQL SARIF");
  const category = run.automationDetails?.id;
  check(
    category === "/language:" + language || category === "/language:" + language + "/",
    "Wrong CodeQL language",
  );
  const extensions = list(run.tool.extensions ?? []);
  const rules = [driver, ...extensions].flatMap((pack) => list(pack.rules ?? []));
  check(
    rules.every((r) => typeof r.id === "string" && r.id.length),
    "Invalid rule ID",
  );
  const scores = new Map(rules.map((r) => [r, securityScore(r)]));
  check(
    [...scores.values()].some((score) => score > 0),
    "No security queries in SARIF",
  );
  for (const invocation of list(run.invocations ?? [])) {
    check(invocation.executionSuccessful === true, "CodeQL invocation failed");
  }

  let blocked = 0;
  for (const result of list(run.results)) {
    const rule = resolveRule(result, driver, extensions);
    // SARIF level (including "error") is not a security score.
    if (list(result.suppressions ?? []).some((s) => s.status === "accepted")) continue;
    if (result.baselineState === "absent") continue;
    if (scores.get(rule) >= 7) blocked++;
  }
  return blocked;
}

try {
  const [, , dir, language] = process.argv;
  check(
    dir && ["javascript-typescript", "actions"].includes(language),
    "Missing SARIF directory or invalid language",
  );
  // The pinned action may produce separate reports for quality and risk assessment.
  const reports = readdirSync(dir).filter(
    (f) => f.endsWith(".sarif") && !/\.(quality|csra)\.sarif$/.test(f),
  );
  check(reports.length === 1, "Expected exactly one code scanning SARIF report");
  const report = JSON.parse(readFileSync(join(dir, reports[0]), "utf8"));
  check(
    report.version === "2.1.0" && list(report.runs).length > 0,
    "Invalid SARIF version or empty runs",
  );
  const blocked = report.runs.reduce((sum, run) => sum + inspect(run, language), 0);
  console.log("CodeQL %s — %d open High/Critical finding(s)", language, blocked);
  if (blocked) process.exitCode = 1;
} catch (error) {
  // Avoid echoing raw report contents into the workflow command stream.
  const reason =
    error instanceof InvalidReport ? error.message : "Missing or malformed SARIF report";
  console.error("CodeQL guard failed: %s", reason);
  process.exitCode = 2;
}
