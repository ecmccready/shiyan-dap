/**
 * M561 - successor zero-drift convergence gate check.
 * Pass 3, PR 5 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 *   CG561_1: M560 E2E audit passes
 *   CG561_2: proof, ledger, and Merkle root recompute with zero drift
 *   CG561_3: 10/10 adversarial tamper/overclaim probes rejected
 *   CG561_4: banned terms, frozen paths, sealed ACV unchanged
 *   CG561_5: CONVERGED_ZERO_DRIFT and deterministic gate digest
 *   CG561_6: zero banned terms, escape types, overclaims
 *   CG561_7: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM561SuccessorConvergenceManifest } from "../src/lib/successor-machine-proof/m561-successor-convergence-gate";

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
  const gateFile = "src/lib/successor-machine-proof/m561-successor-convergence-gate.ts";
  readRel(gateFile);
  readRel("scripts/check-m561-successor-convergence-gate.ts");
  const m = buildM561SuccessorConvergenceManifest(ROOT);

  // CG561_1
  assert.equal(m.e2eAuditVerdict, "E2E_AUDIT_PASS", "CG561_1: E2E audit failed");
  console.log("CG561_1 PASS: M560 E2E audit " + m.e2eAuditVerdict + " (" + m.e2eAuditManifestSha256.slice(0, 16) + "...)");

  // CG561_2
  assert.equal(m.zeroDrift, true, "CG561_2: drift detected");
  console.log(
    "CG561_2 PASS: zero drift; proof " +
      m.proofSha256.slice(0, 12) +
      "... ledger " +
      m.ledgerSha256.slice(0, 12) +
      "... root " +
      m.merkleRootSha256,
  );

  // CG561_3
  assert.equal(m.probeCount, 10, "CG561_3: expected 10 probes");
  for (const p of m.probes) assert.equal(p.rejected, true, "CG561_3: probe not rejected " + p.probeId);
  assert.equal(m.probesRejected, 10, "CG561_3: probes rejected count");
  console.log("CG561_3 PASS: " + String(m.probesRejected) + "/10 adversarial tamper/overclaim probes rejected");

  // CG561_4
  assert.equal(m.bannedTermMatches, 0, "CG561_4: banned terms or missing Pass 3 files");
  assert.deepEqual([...m.frozenPathsTouched], [], "CG561_4: unexpected or frozen paths touched");
  assert.equal(m.sealedAcvUnchanged, true, "CG561_4: sealed files drifted");
  console.log("CG561_4 PASS: 0 banned terms across 10 Pass 3 files; only Pass 3 files changed; sealed ACV, front page, README unchanged");

  // CG561_5
  assert.equal(m.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "CG561_5: not converged");
  assert.equal(buildM561SuccessorConvergenceManifest(ROOT).manifestSha256, m.manifestSha256, "CG561_5: gate not deterministic");
  console.log("CG561_5 PASS: CONVERGED_ZERO_DRIFT (deterministic gate " + m.manifestSha256.slice(0, 16) + "...)");

  // CG561_6
  const files = [gateFile, "scripts/check-m561-successor-convergence-gate.ts"];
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
    for (const re of banned) assert.equal(re.test(content), false, "CG561_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(readRel(gateFile)), false, "CG561_6: overclaim " + String(re));
  }
  console.log("CG561_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // CG561_7
  const importLines = readRel(gateFile).split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m5(4[7-9]|5[0-6])-|successor-machine-proof/i.test(l)), false, "CG561_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "CG561_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "CG561_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "CG561_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "CG561_7: sealed script drifted " + s);
  }
  console.log("CG561_7 PASS: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
