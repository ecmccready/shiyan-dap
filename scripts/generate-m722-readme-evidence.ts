/**
 * Generate the README "Verified evidence" section from sealed M722 receipts.
 *   npx tsx scripts/generate-m722-readme-evidence.ts
 *   npx tsx scripts/generate-m722-readme-evidence.ts --check
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  buildM722Evidence,
  M722_GITHUB,
  M722_RECEIPT_DIR,
  M722_PAIRED_SAVINGS_FILE,
  M722_RECEIPT_FILES,
  M722_SAVINGS_COLUMN,
  type EvidencePart,
} from "../src/lib/published-evidence/m722-verified-evidence";

const root = process.cwd();
const readmePath = path.join(root, "README.md");
const start = "<!-- m722-verified-evidence:start -->";
const end = "<!-- m722-verified-evidence:end -->";

function load(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(root, M722_RECEIPT_DIR, name), "utf8")) as Record<string, unknown>;
}

for (const name of M722_RECEIPT_FILES) {
  const raw = load(name);
  const key = name === "m722-protocol.json" ? "protocolSha256" : "receiptSha256";
  const body = { ...raw };
  delete body[key];
  assert.equal(sha256Canonical(body), raw[key], "SHA-256 mismatch in " + name);
}

{
  const derived = load(M722_PAIRED_SAVINGS_FILE);
  const body = { ...derived };
  delete body.receiptSha256;
  assert.equal(sha256Canonical(body), derived.receiptSha256, "SHA-256 mismatch in " + M722_PAIRED_SAVINGS_FILE);
  const hashed = [
    ...(derived.inputs as { path: string; fileSha256: string }[]),
    derived.generatedBy as { path: string; fileSha256: string },
  ];
  for (const input of hashed) {
    const actual = createHash("sha256").update(readFileSync(path.join(root, input.path))).digest("hex");
    assert.equal(actual, input.fileSha256, "Derived paired savings are out of date for " + input.path);
  }
}

const evidence = buildM722Evidence();

function render(parts: EvidencePart[]): string {
  return parts
    .map((part) => {
      if (typeof part === "string") return part;
      const text = part.code ? "`" + part.text + "`" : part.text;
      if (part.path) {
        readFileSync(path.join(root, part.path));
        return "[" + text + "](" + part.path + ")";
      }
      if (part.commit) return "[" + text + "](" + M722_GITHUB + "/commit/" + part.commit + ")";
      return text;
    })
    .join("");
}

const lines = [
  start,
  "## Verified evidence",
  "",
  "> **" + evidence.claim + "**",
  "",
  evidence.summary,
  "",
  "| Test | Seed | Full-build wins | Amortized wins | " + M722_SAVINGS_COLUMN + " | Verdict | Receipt |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...evidence.rows.map(
    (r) =>
      "| " + [r.stage, r.seed, r.full, r.amortized, r.pairedSaving, "`" + r.verdict + "`", "[" + r.file + "](" + r.path + ")"].join(" | ") + " |"
  ),
  "",
  render(evidence.billing),
  "",
  render(evidence.savings),
  "",
  evidence.disclosure,
  "",
  "### Method in brief",
  "",
  ...evidence.method.map((m) => "- " + render(m)),
  "",
  "### Limits",
  "",
  ...evidence.limits.map((m) => "- " + render(m)),
  "",
  "Generated from the sealed receipts by `npx tsx scripts/generate-m722-readme-evidence.ts`. Verify without writing: `npx tsx scripts/generate-m722-readme-evidence.ts --check`.",
  end,
];
const section = lines.join("\n");

const readme = readFileSync(readmePath, "utf8");
let next: string;
const a = readme.indexOf(start);
const b = readme.indexOf(end);
if (a >= 0 || b >= 0) {
  assert.ok(a >= 0 && b > a, "Malformed generated-section markers in README.md");
  next = readme.slice(0, a) + section + readme.slice(b + end.length);
} else {
  // The public overview before "## Trajectory" uses plain-language labels (M681).
  throw new Error("README.md is missing the generated verified-evidence markers after ## Trajectory.");
}

if (process.argv.includes("--check")) {
  assert.equal(readme, next, "README.md verified evidence is out of date; regenerate it.");
  console.log("PASS [README M722 verified evidence matches sealed receipts]");
} else {
  writeFileSync(readmePath, next);
  console.log("Wrote README M722 verified evidence");
}
