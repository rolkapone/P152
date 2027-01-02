// Invoked only by deploy.yml. No checkout or execution of PR code, even before approval.
import { execFileSync } from "node:child_process";

const repository = "rolkapone/P152";
type Api = (path: string) => unknown;

export function releaseArtifact(sha: string, api: Api) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Commit invalide");
  const prefix = "repos/" + repository + "/actions/";
  // Never filter on success: a pending/failed latest run must not expose an older green one.
  const { workflow_runs: runs } = api(
    prefix + "workflows/ci.yml/runs?event=push&branch=main&per_page=1&head_sha=" + sha,
  ) as {
    workflow_runs: {
      id: number;
      event: string;
      head_branch: string;
      head_sha: string;
      head_repository: { full_name: string };
      status: string;
      conclusion: string;
      path: string;
    }[];
  };
  const run = runs[0];
  if (
    !run ||
    !Number.isSafeInteger(run.id) ||
    run.id <= 0 ||
    run.path !== ".github/workflows/ci.yml" ||
    run.event !== "push" ||
    run.head_branch !== "main" ||
    run.head_sha !== sha ||
    run.head_repository.full_name !== repository ||
    run.status !== "completed" ||
    run.conclusion !== "success"
  ) {
    throw new Error("CI push main absente, étrangère ou non verte pour ce commit");
  }
  const endpoint = prefix + "runs/" + run.id;
  const { jobs } = api(endpoint + "/jobs?filter=latest&per_page=100") as {
    jobs: { name: string; conclusion: string; head_sha: string }[];
  };
  const verdicts = jobs.filter((job) => job.name === "ci-ok");
  if (
    verdicts.length !== 1 ||
    verdicts[0]?.conclusion !== "success" ||
    verdicts[0].head_sha !== sha
  ) {
    throw new Error("ci-ok absent, ambigu ou non vert");
  }
  const { artifacts, total_count } = api(endpoint + "/artifacts?per_page=100") as {
    total_count: number;
    artifacts: { name: string; expired: boolean; id: number }[];
  };
  const bundles = artifacts.filter((a) => /^dist-[0-9a-f]{64}$/.test(a.name));
  const bundle = bundles[0];
  if (
    artifacts.length !== total_count ||
    bundles.length !== 1 ||
    !bundle ||
    bundle.expired !== false ||
    !Number.isSafeInteger(bundle.id) ||
    bundle.id <= 0
  ) {
    throw new Error("Dossier dist absent, ambigu ou expiré, relancer toute la CI de main");
  }
  return { run: run.id, name: bundle.name, id: bundle.id };
}

export function requireEnabled(value: string | undefined) {
  if (value !== "true")
    throw new Error("Publication refusée : DEPLOY_ENABLED doit valoir true avec l’accord de Carol");
}

export function verifyTag(
  { GITHUB_REF: ref, GITHUB_SHA: sha, GITHUB_REPOSITORY: repo }: NodeJS.ProcessEnv,
  git: (...args: string[]) => string,
) {
  if (
    repo !== repository ||
    !ref?.startsWith("refs/tags/v") ||
    !sha ||
    !/^[0-9a-f]{40}$/.test(sha)
  ) {
    throw new Error("Source refusée");
  }
  // One live snapshot, including the peeled commit of an annotated tag. Never trust a cached ref.
  const head = git("rev-parse", "HEAD");
  const mainRef = "refs/heads/main";
  const peeled = ref + "^{}";
  const rows = git("ls-remote", "--exit-code", "origin", mainRef, ref, peeled).split("\n");
  const refs = new Map<string, string>();
  for (const row of rows) {
    const [oid, name] = row.split("\t");
    if (!name || !oid || !/^[0-9a-f]{40}$/.test(oid) || refs.has(name))
      throw new Error("Références distantes invalides");
    refs.set(name, oid);
  }
  const tag = refs.get(ref);
  const commit = refs.get(peeled) ?? tag;
  if (!tag || (sha !== commit && sha !== tag)) throw new Error("Tag distant absent ou déplacé");
  if (commit !== refs.get(mainRef) || commit !== head)
    throw new Error("Seule la tête actuelle de main est autorisée");
  return { main: head, tag };
}

export function recheckRelease(
  env: NodeJS.ProcessEnv,
  git: (...args: string[]) => string,
  api: Api,
) {
  const { EXPECTED_MAIN, EXPECTED_TAG, RUN_ID, ARTIFACT_ID, ARTIFACT } = env;
  if (!EXPECTED_MAIN || git("rev-parse", "HEAD") !== EXPECTED_MAIN)
    throw new Error("main a changé depuis la préparation");
  const artifact = releaseArtifact(EXPECTED_MAIN, api);
  if (
    artifact.name !== ARTIFACT ||
    String(artifact.run) !== RUN_ID ||
    String(artifact.id) !== ARTIFACT_ID
  ) {
    throw new Error("CI ou artefact modifié après préparation");
  }
  // Last remote operation before the separate upload step, even for a re-run.
  if (verifyTag(env, git).tag !== EXPECTED_TAG) throw new Error("Tag remplacé après préparation");
}

if (import.meta.main) {
  requireEnabled(process.env.DEPLOY_ENABLED);
  const git = (...args: string[]) =>
    execFileSync("git", args, { encoding: "utf8", timeout: 15000 }).trim();
  const api: Api = (path) =>
    JSON.parse(
      execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 4_000_000, timeout: 30000 }),
    );
  if (process.argv[2] === "--recheck") {
    recheckRelease(process.env, git, api);
  } else {
    const source = verifyTag(process.env, git);
    const artifact = releaseArtifact(source.main, api);
    for (const [key, value] of Object.entries({ ...source, ...artifact }))
      console.log(key + "=" + value);
  }
}
