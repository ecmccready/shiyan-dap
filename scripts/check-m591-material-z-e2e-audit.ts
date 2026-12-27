/**
 * M591 - /material-z end-to-end UI/UX and honesty audit check.
 * Pass 3, PR 4 of 5 in the M578-M592 Computational Material Z sequence.
 *
 *   MZ591_1: audit module and check exist
 *   MZ591_2: 21/21 audit checks pass (E2E_AUDIT_PASS)
 *   MZ591_3: audit manifest deterministic
 *   MZ591_4: proof, ledger, and Merkle root consistent with recomputation
 *   MZ591_5: single-run and OOD verdicts honestly NOT_PROMOTED
 *   MZ591_6: zero banned terms, escape types, overclaims
 *   MZ591_7: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM591MaterialZE2eAuditManifest } from "../src/lib/material-z/m591-material-z-e2e-audit";
import { buildMaterialZConstitutiveProof } from "../src/components/material-z/MaterialZConstitutiveCard";
import { buildMaterialZLedger } from "../src/components/material-z/MaterialZLedgerPanel";

const ROOT = path.resolve(__dirname, "..");

const MZ_PASS3_FILES: readonly string[] = [
  "src/components/material-z/MaterialZConstitutiveCard.tsx",
  "scripts/check-m588-material-z-card.ts",
  "src/components/material-z/MaterialZLedgerPanel.tsx",
  "scripts/check-m589-material-z-ledger-panel.ts",
  "src/app/material-z/page.tsx",
  "scripts/check-m590-material-z-route.ts",
  "src/lib/material-z/m591-material-z-e2e-audit.ts",
  "scripts/check-m591-material-z-e2e-audit.ts",
  "src/lib/material-z/m592-material-z-convergence-gate.ts",
  "scripts/check-m592-material-z-convergence-gate.ts",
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

function bannedTermPatterns(): RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
}

function main(): void {
  const started = Date.now();
  const auditFile = "src/lib/material-z/m591-material-z-e2e-audit.ts";
  readRel(auditFile);
  readRel("scripts/check-m591-material-z-e2e-audit.ts");
  console.log("MZ591_1 PASS: audit module and check exist");

  const a = buildM591MaterialZE2eAuditManifest(ROOT);
  for (const c of a.checks) if (!c.passed) console.log("  FAIL " + c.checkId + ": " + c.description);
  assert.equal(a.checkCount, 21, "MZ591_2: expected 21 checks");
  assert.equal(a.verdict, "E2E_AUDIT_PASS", "MZ591_2: " + a.failedCheckIds.join(", "));
  console.log("MZ591_2 PASS: " + String(a.passedCount) + "/" + String(a.checkCount) + " E2E_AUDIT_PASS");

  assert.equal(buildM591MaterialZE2eAuditManifest(ROOT).manifestSha256, a.manifestSha256, "MZ591_3: audit not deterministic");
  console.log("MZ591_3 PASS: deterministic audit manifest " + a.manifestSha256.slice(0, 16));

  const p = buildMaterialZConstitutiveProof();
  const l = buildMaterialZLedger();
  assert.equal(a.proofSha256, p.proofSha256);
  assert.equal(a.ledgerSha256, l.ledgerSha256);
  assert.equal(a.merkleRootSha256, l.merkleRootSha256);
  console.log("MZ591_4 PASS: proof " + p.proofSha256.slice(0, 12) + " ledger " + l.ledgerSha256.slice(0, 12) + " root " + l.merkleRootSha256.slice(0, 12));

  assert.equal(a.singleRunVerdict, p.structuralMemory.singleRunVerdict);
  assert.equal(a.oodVerdict, "NOT_PROMOTED");
  assert.equal(a.oodNonWinPreserved, true);
  console.log("MZ591_5 PASS: single-run " + a.singleRunVerdict + "; OOD " + a.oodVerdict + " preserved " + String(a.oodNonWinPreserved));

  const files = [auditFile, "scripts/check-m591-material-z-e2e-audit.ts"];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of bannedTermPatterns()) assert.equal(re.test(content), false, "MZ591_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i, /canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(readRel(auditFile)), false, "MZ591_6: overclaim " + String(re));
  }
  console.log("MZ591_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = readRel(auditFile).split("\n").filter((x) => /^\s*(import|export)\b.*\bfrom\b/.test(x));
  assert.equal(importLines.some((x) => /m5(7[89]|8[0-7])-/i.test(x)), false, "MZ591_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (f) => f !== "tsconfig.tsbuildinfo" && !f.startsWith(".next/") && f !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MZ591_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MZ591_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !MZ_PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MZ591_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MZ591_7: sealed script drifted " + s);
  }
  console.log("MZ591_7 PASS: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
