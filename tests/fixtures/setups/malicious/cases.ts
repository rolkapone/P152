import { fixture, fixtures } from "../../../unit/helpers/fixtures";

const full = fixture("valid", "full");

// Generate the largest cases in memory instead of committing megabytes of padding.
export const malicious: [string, string][] = [
  ...fixtures("malicious"),
  ["cycle", fixture("invalid", "mount-cycle")],
  ["future", fixture("invalid", "newer-version")],
  ["oversize", " ".repeat(1024 * 1024 + 1)],
  ["million-character name", full.replace("Gaming corner", "a".repeat(1_000_000))],
  ["51 objects", JSON.stringify({ ...JSON.parse(full), objects: Array(51).fill({}) })],
];
for (const key of ["__proto__", "constructor", "prototype"]) {
  for (const [index, prefix] of [
    "{",
    '"desk": {',
    '"objects": [\n    {',
    '"params": {',
    '"transform": {',
    '"mount": {',
    '"extensions": {',
  ].entries()) {
    const doc = full.replaceAll("\r\n", "\n");
    if (!doc.includes(prefix)) throw new Error("Missing fixture field: " + prefix);
    malicious.push([
      key + " " + index,
      doc.replace(prefix, prefix + '"' + key + '":{"polluted":true},'),
    ]);
  }
}
