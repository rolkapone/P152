// Conventional Commits check (lightweight; CI is the real gate).
import { readFileSync } from "node:fs";

// Git supplies the message path, which lives outside the checkout in a linked worktree.
const messagePath = process.argv[2];
if (!messagePath) {
  console.error("Expected the commit message file path from Git.");
  process.exit(1);
}
const msg = readFileSync(messagePath, "utf8").split("\n")[0] ?? "";
const re = /^(feat|fix|test|ci|docs|chore|sec|asset|refactor|perf)(\([\w./-]+\))?!?: .+/;
if (!re.test(msg) && !/^Merge /.test(msg)) {
  console.error(`Invalid commit message (Conventional Commits expected): "${msg}"`);
  process.exit(1);
}
