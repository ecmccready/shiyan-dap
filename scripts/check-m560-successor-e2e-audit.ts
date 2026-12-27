/**
 * M560 - /successor E2E audit check.
 * Pass 3, PR 4 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 *   EA560_1: audit covers 19 checks
 *   EA560_2: all E2E checks pass across route, composition, UI/UX, navigation, honesty, evidence, hygiene
 *   EA560_3: single-run non-win and break-even N* preserved honestly
 *   EA560_4: deterministic audit manifest bound to proof, ledger, and Merkle root
 *   EA560_5: audit is read-only
 *   EA560_6: zero banned terms, escape types, overclaims
 *   EA560_7: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM560SuccessorE2eAuditManifest } from "../src/lib/successor-machine-proof/m560-successor-e2e-audit";

const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/successor-machine/SuccessorAdvantageCard.tsx",
  "scripts/check-m557-successor-advantage-card.ts",
  "src/components/successor-machine/SealedLedgerReplayPanel.tsx",
  "scripts/check-m558-sealed-ledger-panel.ts",
  "src/app/successor/page.tsx",
  "scripts/check-m559-successor-route.ts",
  "src/lib/successor-machine-proof/m560-successor-e2e-audit.ts",
  "scripts/check-m560-successor-e2e-audit.ts",
  "src/lib/successor-machine-proof/m561-successor-convergence-gate.ts",
  "src/app/pre-seed/page.tsx",
  "scripts/check-m561-successor-convergence-gate.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
] as const;

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function readRel(rel: string): string {
  const full = path.join(ROOT, rel);
  assert.equal(existsSync(full), true, "Missing required file: " + rel);
  return readFileSync(full, "utf8");
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function mergeBase(): string {
  try {
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "ignore" });
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  }
}

function main(): void {
  const started = Date.now();
  const auditFile = "src/lib/successor-machine-proof/m560-successor-e2e-audit.ts";
  readRel(auditFile);
  readRel("scripts/check-m560-successor-e2e-audit.ts");
  const m = buildM560SuccessorE2eAuditManifest(ROOT);

  // EA560_1
  assert.equal(m.checkCount, 19, "EA560_1: expected 19 audit checks");
  assert.equal(m.route, "/successor");
  console.log("EA560_1 PASS: audit covers " + String(m.checkCount) + " checks across /successor and its components");

  // EA560_2
  for (const c of m.checks) assert.equal(c.passed, true, "EA560_2: failed " + c.checkId + " (" + c.description + ")");
  assert.equal(m.verdict, "E2E_AUDIT_PASS", "EA560_2: audit failed");
  const areas = new Set(m.checks.map((c) => c.area));
  for (const a of ["ROUTE", "COMPOSITION", "UI_UX", "NAVIGATION", "HONESTY", "EVIDENCE", "HYGIENE"]) {
    assert.equal(areas.has(a as (typeof m.checks)[number]["area"]), true, "EA560_2: area missing " + a);
  }
  console.log("EA560_2 PASS: " + String(m.passedCount) + "/" + String(m.checkCount) + " E2E checks passed across 7 areas");

  // EA560_3
  assert.equal(m.singleRunVerdict, "NOT_PROMOTED_SINGLE_RUN_CONSTRUCTION_COST_EXCEEDS_GAIN", "EA560_3: single-run verdict drift");
  assert.equal(m.breakEvenRunsNStar, 111, "EA560_3: break-even drift");
  console.log("EA560_3 PASS: honesty preserved: " + m.singleRunVerdict + ", break-even N*=" + String(m.breakEvenRunsNStar));

  // EA560_4
  assert.equal(buildM560SuccessorE2eAuditManifest(ROOT).manifestSha256, m.manifestSha256, "EA560_4: audit not deterministic");
  console.log(
    "EA560_4 PASS: deterministic audit " +
      m.manifestSha256.slice(0, 16) +
      "...; proof " +
      m.proofSha256.slice(0, 12) +
      "...; ledger " +
      m.ledgerSha256.slice(0, 12) +
      "...; root " +
      m.merkleRootSha256.slice(0, 12) +
      "...",
  );

  // EA560_5
  assert.equal(gitLines("status --short -- reports").length, 0, "EA560_5: audit wrote reports");
  console.log("EA560_5 PASS: audit is read-only; reports/ untouched");

  // EA560_6
  const files = [auditFile, "scripts/check-m560-successor-e2e-audit.ts"];
  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "EA560_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(readRel(auditFile)), false, "EA560_6: overclaim " + String(re));
  }
  console.log("EA560_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // EA560_7
  const importLines = readRel(auditFile).split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m5(4[7-9]|5[0-6])-|successor-machine-proof/i.test(l)), false, "EA560_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "EA560_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "EA560_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "EA560_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "EA560_7: sealed script drifted " + s);
  }
  console.log("EA560_7 PASS: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
