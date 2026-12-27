/**
 * M576 - /convergence E2E audit check.
 * Pass 3, PR 4 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 *   MG576_1: audit covers 21 checks
 *   MG576_2: all E2E checks pass across route, composition, UI/UX, navigation, honesty, evidence, hygiene
 *   MG576_3: single-run non-win, break-even compression, and OOD non-win preserved honestly
 *   MG576_4: deterministic audit manifest bound to proof, ledger, and Merkle root
 *   MG576_5: audit is read-only
 *   MG576_6: zero banned terms, escape types, overclaims
 *   MG576_7: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM576ConvergenceE2eAuditManifest } from "../src/lib/multigen-successor/m576-convergence-e2e-audit";

const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/multigen-successor/MultiGenConvergenceCard.tsx",
  "scripts/check-m573-multigen-card.ts",
  "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx",
  "scripts/check-m574-unseen-transfer-panel.ts",
  "src/app/convergence/page.tsx",
  "scripts/check-m575-convergence-route.ts",
  "src/lib/multigen-successor/m576-convergence-e2e-audit.ts",
  "scripts/check-m576-convergence-e2e-audit.ts",
  "src/lib/multigen-successor/m577-multigen-convergence-gate.ts",
  "scripts/check-m577-multigen-convergence-gate.ts",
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
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/app/successor/",
  "src/components/successor-machine/",
  "src/lib/successor-machine-proof/m561-",
  "src/lib/successor-machine-proof/m562-",
  "scripts/check-m561-",
  "scripts/check-m562-",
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
  const auditFile = "src/lib/multigen-successor/m576-convergence-e2e-audit.ts";
  readRel(auditFile);
  readRel("scripts/check-m576-convergence-e2e-audit.ts");
  const m = buildM576ConvergenceE2eAuditManifest(ROOT);

  assert.equal(m.checkCount, 21, "MG576_1: expected 21 audit checks");
  assert.equal(m.route, "/convergence");
  console.log("MG576_1 PASS: audit covers " + String(m.checkCount) + " checks across /convergence and its components");

  for (const c of m.checks) assert.equal(c.passed, true, "MG576_2: failed " + c.checkId + " (" + c.description + ")");
  assert.equal(m.verdict, "E2E_AUDIT_PASS", "MG576_2: audit failed");
  const areas = new Set(m.checks.map((c) => c.area));
  for (const a of ["ROUTE", "COMPOSITION", "UI_UX", "NAVIGATION", "HONESTY", "EVIDENCE", "HYGIENE"]) {
    assert.equal(areas.has(a as (typeof m.checks)[number]["area"]), true, "MG576_2: area missing " + a);
  }
  console.log("MG576_2 PASS: " + String(m.passedCount) + "/" + String(m.checkCount) + " E2E checks passed across 7 areas");

  assert.equal(m.gen3SingleRunVerdict, "NOT_PROMOTED", "MG576_3: single-run verdict drift");
  assert.equal(m.gen3ColdNStar, 3, "MG576_3: cold break-even drift");
  assert.equal(m.gen3Gen2GuidedNStar, 2, "MG576_3: guided break-even drift");
  assert.equal(m.oodNonWinPreserved, true, "MG576_3: OOD non-win not preserved");
  console.log(
    "MG576_3 PASS: honesty preserved: Gen-3 N=1 " + m.gen3SingleRunVerdict + ", N* " + String(m.gen3ColdNStar) + " -> " +
      String(m.gen3Gen2GuidedNStar) + ", OOD non-win preserved",
  );

  assert.equal(buildM576ConvergenceE2eAuditManifest(ROOT).manifestSha256, m.manifestSha256, "MG576_4: audit not deterministic");
  console.log(
    "MG576_4 PASS: deterministic audit " + m.manifestSha256.slice(0, 16) + "; proof " + m.proofSha256.slice(0, 12) +
      "; ledger " + m.ledgerSha256.slice(0, 12) + "; root " + m.merkleRootSha256.slice(0, 12),
  );

  assert.equal(gitLines("status --short -- reports").length, 0, "MG576_5: audit wrote reports");
  console.log("MG576_5 PASS: audit is read-only; reports/ untouched");

  const files = [auditFile, "scripts/check-m576-convergence-e2e-audit.ts"];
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
    for (const re of banned) assert.equal(re.test(content), false, "MG576_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(readRel(auditFile)), false, "MG576_6: overclaim " + String(re));
  }
  console.log("MG576_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = readRel(auditFile).split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m56[2-9]-|m57[0-2]-/i.test(l)), false, "MG576_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MG576_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MG576_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MG576_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MG576_7: sealed script drifted " + s);
  }
  console.log("MG576_7 PASS: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
