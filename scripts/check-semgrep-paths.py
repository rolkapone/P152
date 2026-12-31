"""Check include and exclude boundaries using the CI image and real Semgrep rules."""

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

CONFIG = Path(".semgrep/p152.yml").resolve(strict=True)
SAMPLE = """
const storage = localStorage;
const data = JSON.parse(raw);
const id = Math.random();
const markers = ["dangerouslySetInnerHTML", "__p152test", "http://example.invalid"];
"""

BASE = {"p152-react-dangerously-set-inner-html", "p152-plain-http-url"}
HOOK = {"p152-test-hook-reference"}
STORAGE = {"p152-storage-outside-persistence"}
JSON_PARSE = {"p152-json-parse-outside-io"}
RANDOM = {"p152-insecure-random"}
COMMON = BASE | HOOK | STORAGE | JSON_PARSE
EXPECTED = {
    "src/core/item.ts": COMMON | RANDOM,
    "src/state/item.ts": COMMON | RANDOM,
    "src/core/io/item.ts": (COMMON | RANDOM) - JSON_PARSE,
    "src/persistence/item.ts": (COMMON | RANDOM) - STORAGE,
    "src/item.test.ts": BASE,
    "src/ui/item.test.tsx": BASE,
    "src/nested/src/core/io/item.ts": COMMON,
    "src/nested/src/persistence/item.ts": COMMON,
    "nested/src/core/item.ts": set(),
}

with TemporaryDirectory() as temp:
    for path in EXPECTED:
        target = Path(temp, path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(SAMPLE, encoding="utf-8")
    output = subprocess.check_output(
        ["semgrep", "scan", "--metrics=off", "--disable-version-check", "--json",
         "--no-rewrite-rule-ids", "--config", str(CONFIG), "."],
        cwd=temp,
    )
    report = json.loads(output)
    if report["errors"] or set(report["paths"]["scanned"]) != set(EXPECTED):
        raise SystemExit("Semgrep did not scan all path fixtures successfully")
    actual = {path: set() for path in EXPECTED}
    for result in report["results"]:
        actual[result["path"]].add(result["check_id"])
    for path, expected in EXPECTED.items():
        if actual[path] != expected:
            raise SystemExit(f"{path}: expected {sorted(expected)}, got {sorted(actual[path])}")
    print(f"Semgrep path checks passed for {len(actual)} files")
