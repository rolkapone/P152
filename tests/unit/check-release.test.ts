import { mkdtempSync, rmSync, writeFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderHeadersFile } from "../../config/security-headers.mjs";
import { artifactName } from "../../scripts/check-dist";
import {
  recheckRelease,
  releaseArtifact,
  requireEnabled,
  verifyTag,
} from "../../scripts/check-release";

const sha = "a".repeat(40);
const run = {
  id: 21,
  event: "push",
  path: ".github/workflows/ci.yml",
  head_branch: "main",
  head_sha: sha,
  head_repository: { full_name: "rolkapone/P152" },
  status: "completed",
  conclusion: "success",
};
const verdict = { name: "ci-ok", head_sha: sha, conclusion: "success" };
const artifact = { id: 34, name: "dist-" + "b".repeat(64), expired: false };

function replies(runs: unknown[], jobs: unknown[] = [verdict], artifacts: unknown[] = [artifact]) {
  return (path: string) => {
    const actions = "repos/rolkapone/P152/actions/";
    if (
      path ===
      actions + "workflows/ci.yml/runs?event=push&branch=main&per_page=1&head_sha=" + sha
    )
      return { workflow_runs: runs };
    if (path === actions + "runs/21/jobs?filter=latest&per_page=100") return { jobs };
    if (path === actions + "runs/21/artifacts?per_page=100")
      return { total_count: artifacts.length, artifacts };
    throw new Error("Unexpected request");
  };
}

function select(...args: Parameters<typeof replies>) {
  return releaseArtifact(sha, replies(...args));
}

describe("release provenance", () => {
  const event = {
    GITHUB_REF: "refs/tags/v1",
    GITHUB_SHA: sha,
    GITHUB_REPOSITORY: "rolkapone/P152",
  };
  function remote(main = sha, tag = sha, peeled?: string) {
    return (command: string, ...args: string[]) => {
      if (command === "rev-parse" && args.join("") === "HEAD") return sha;
      expect([command, ...args]).toEqual([
        "ls-remote",
        "--exit-code",
        "origin",
        "refs/heads/main",
        event.GITHUB_REF,
        event.GITHUB_REF + "^{}",
      ]);
      const rows = [main + "\trefs/heads/main"];
      if (tag) rows.push(tag + "\t" + event.GITHUB_REF);
      if (peeled) rows.push(peeled + "\t" + event.GITHUB_REF + "^{}");
      return rows.join("\n");
    };
  }
  it("only accepts explicit enablement", () => {
    for (const value of [undefined, "", "false", "TRUE", "1"])
      expect(() => requireEnabled(value)).toThrow("DEPLOY_ENABLED");
    expect(() => requireEnabled("true")).not.toThrow();
  });
  it("accepts lightweight and annotated tags only at current main", () => {
    expect(verifyTag(event, remote())).toEqual({ main: sha, tag: sha });
    const tag = "c".repeat(40);
    expect(verifyTag(event, remote(sha, tag, sha))).toEqual({ main: sha, tag });
    expect(verifyTag({ ...event, GITHUB_SHA: tag }, remote(sha, tag, sha))).toEqual({
      main: sha,
      tag,
    });
  });
  it("refuses a previously green commit when main advances", () => {
    expect(verifyTag(event, remote()).main).toBe(sha);
    expect(() => verifyTag(event, remote("b".repeat(40)))).toThrow("tête actuelle");
  });
  it("re-reads the live tag after approval, refusing a move or deletion", () => {
    let target = sha;
    const git = (command: string, ...args: string[]) => remote(sha, target)(command, ...args);
    expect(verifyTag(event, git).tag).toBe(sha);
    target = "d".repeat(40);
    expect(() => verifyTag(event, git)).toThrow("déplacé");
    target = "";
    expect(() => verifyTag(event, git)).toThrow("absent");
  });

  it("rechecks the exact run, artifact and remote annotated tag immediately before upload", () => {
    const git = remote(sha, "f".repeat(40), sha);
    const prepared = verifyTag(event, git);
    const env = {
      ...event,
      EXPECTED_MAIN: prepared.main,
      EXPECTED_TAG: prepared.tag,
      RUN_ID: "21",
      ARTIFACT_ID: "34",
      ARTIFACT: artifact.name,
    };
    expect(() => recheckRelease(env, git, replies([run]))).not.toThrow();
    expect(() => recheckRelease(env, remote(sha, "e".repeat(40), sha), replies([run]))).toThrow(
      "Tag remplacé",
    );
    expect(() => recheckRelease(env, remote("d".repeat(40)), replies([run]))).toThrow(
      "tête actuelle",
    );
    expect(() => recheckRelease(env, git, replies([{ ...run, conclusion: "failure" }]))).toThrow(
      "CI push",
    );
    for (const override of [{ RUN_ID: "55" }, { ARTIFACT_ID: "56" }, { ARTIFACT: "other" }]) {
      expect(() => recheckRelease({ ...env, ...override }, git, replies([run]))).toThrow("modifié");
    }
  });

  it("rejects branches, foreign repositories and non-release tags", () => {
    for (const override of [
      { GITHUB_REF: "refs/heads/v1" },
      { GITHUB_REF: "refs/tags/other" },
      { GITHUB_REPOSITORY: "fork/P152" },
    ]) {
      expect(() => verifyTag({ ...event, ...override }, () => sha)).toThrow("refusée");
    }
  });
  it("selects only the production artifact from the exact push run", () => {
    expect(select([run], [verdict], [artifact, { name: "coverage" }])).toEqual({
      run: 21,
      id: 34,
      name: artifact.name,
    });
  });

  it.each([
    { event: "pull_request" },
    { head_branch: "feature" },
    { head_repository: { full_name: "fork/P152" } },
    { head_sha: "c".repeat(40) },
    { path: ".github/workflows/other.yml" },
    { conclusion: "failure" },
    { status: "in_progress" },
    { id: "21" },
  ])("rejects foreign, incomplete or stale CI %j", (override) => {
    expect(() => select([{ ...run, ...override }, run])).toThrow("CI push main");
  });

  it("requires a unique successful ci-ok on the commit", () => {
    for (const jobs of [
      [],
      [verdict, verdict],
      [{ ...verdict, head_sha: "other" }],
      [{ ...verdict, conclusion: "skipped" }],
    ]) {
      expect(() => select([run], jobs)).toThrow("ci-ok");
    }
  });

  it("refuses missing, ambiguous, expired or test artifacts", () => {
    for (const artifacts of [
      [],
      [artifact, artifact],
      [{ ...artifact, name: "dist-e2e" }],
      [{ ...artifact, expired: true }],
    ]) {
      expect(() => select([run], [verdict], artifacts)).toThrow("Dossier dist");
    }
  });

  it("binds bytes and paths, and refuses preview rules in production", () => {
    const root = mkdtempSync(join(tmpdir(), "deskfit-dist-"));
    try {
      const put = (name: string, body: string) => writeFileSync(join(root, name), body);
      put("_headers", renderHeadersFile());
      put("404.html", "missing");
      put("index.html", "release");
      const original = artifactName(root);
      put("index.html", "changed");
      expect(artifactName(root)).not.toBe(original);
      put("index.html", "release");
      expect(artifactName(root)).toBe(original);
      put("one", "file");
      const extra = artifactName(root);
      expect(extra).not.toBe(original);
      renameSync(join(root, "one"), join(root, "two"));
      expect(artifactName(root)).not.toBe(extra);
      put("_headers", renderHeadersFile(true));
      expect(() => artifactName(root)).toThrow("production");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
