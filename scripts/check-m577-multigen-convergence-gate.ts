/**
 * M577 - multi-generation /convergence zero-drift convergence gate check.
 * Pass 3, PR 5 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 *   MG577_1: M576 E2E audit passes
 *   MG577_2: proof, ledger, and Merkle root recompute with zero drift
 *   MG577_3: 10/10 adversarial tamper/overclaim cases rejected
 *   MG577_4: banned terms, frozen prefixes only, sealed ACV unchanged
 *   MG577_5: CONVERGED_ZERO_DRIFT and deterministic gate digest
 *   MG577_6: zero banned terms, escape types, overclaims
 *   MG577_7: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM577MultiGenConvergenceManifest, isFrozenPath } from "../src/lib/multigen-successor/m577-multigen-convergence-gate";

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
  const gateFile = "src/lib/multigen-successor/m577-multigen-convergence-gate.ts";
  readRel(gateFile);
  readRel("scripts/check-m577-multigen-convergence-gate.ts");
  const m = buildM577MultiGenConvergenceManifest(ROOT);

  assert.equal(m.e2eAuditVerdict, "E2E_AUDIT_PASS", "MG577_1: E2E audit failed");
  console.log("MG577_1 PASS: M576 E2E audit " + m.e2eAuditVerdict + " (" + m.e2eAuditManifestSha256.slice(0, 16) + ")");

  assert.equal(m.zeroDrift, true, "MG577_2: drift detected");
  console.log("MG577_2 PASS: zero drift; proof " + m.proofSha256.slice(0, 12) + " ledger " + m.ledgerSha256.slice(0, 12) + " root " + m.merkleRootSha256);

  assert.equal(m.adversarialCaseCount, 10, "MG577_3: expected 10 adversarial cases");
  for (const p of m.adversarialCases) assert.equal(p.rejected, true, "MG577_3: adversarial case not rejected " + p.caseId);
  assert.equal(m.adversarialCasesRejected, 10, "MG577_3: rejected count");
  console.log("MG577_3 PASS: " + String(m.adversarialCasesRejected) + "/10 adversarial tamper/overclaim cases rejected");

  assert.equal(m.bannedTermMatches, 0, "MG577_4: banned terms");
  assert.deepEqual([...m.frozenPathsTouched], [], "MG577_4: frozen paths touched");
  assert.equal(m.driftScope, "STANDARD_FROZEN_PREFIXES_ONLY");
  assert.equal(m.sealedAcvUnchanged, true, "MG577_4: sealed files drifted");
  assert.equal(isFrozenPath("src/lib/multigen-successor/future-additive-file.ts"), false, "MG577_4: future additive file treated as drift");
  assert.equal(isFrozenPath("src/app/page.tsx"), true, "MG577_4: frozen front page not recognized");
  console.log("MG577_4 PASS: 0 banned terms; drift scored only against standard frozen prefixes; sealed ACV, front page, /successor unchanged");

  assert.equal(m.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "MG577_5: not converged");
  assert.equal(buildM577MultiGenConvergenceManifest(ROOT).manifestSha256, m.manifestSha256, "MG577_5: gate not deterministic");
  console.log("MG577_5 PASS: CONVERGED_ZERO_DRIFT (deterministic gate " + m.manifestSha256.slice(0, 16) + ")");

  const files = [gateFile, "scripts/check-m577-multigen-convergence-gate.ts"];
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
    for (const re of banned) assert.equal(re.test(content), false, "MG577_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(readRel(gateFile)), false, "MG577_6: overclaim " + String(re));
  }
  console.log("MG577_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = readRel(gateFile).split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m56[2-9]-|m57[0-2]-/i.test(l)), false, "MG577_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MG577_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MG577_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MG577_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MG577_7: sealed script drifted " + s);
  }
  console.log("MG577_7 PASS: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
