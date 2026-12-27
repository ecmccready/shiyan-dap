/**
 * M558 - Sealed Ledger & Merkle Inclusion Replay Panel check.
 * Pass 3, PR 2 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 *   SL558_1: panel exists, server-safe, progressive disclosure
 *   SL558_2: eight hash-chained ledger entries covering M_0 -> M_1
 *   SL558_3: Merkle root and 8/8 inclusion proofs verified
 *   SL558_4: standalone replay reproduces; tampered entry rejected
 *   SL558_5: deterministic ledger digest
 *   SL558_6: zero banned terms, escape types, overclaims
 *   SL558_7: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  buildSealedSuccessorLedger,
  buildSealedSuccessorLedgerUncached,
  verifyInclusion,
  verifyLedgerChain,
} from "../src/components/successor-machine/SealedLedgerReplayPanel";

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
  const panelFile = "src/components/successor-machine/SealedLedgerReplayPanel.tsx";
  const panel = readRel(panelFile);
  const ledger = buildSealedSuccessorLedger();

  // SL558_1
  assert.equal(panel.includes('"use client"'), false, "SL558_1: panel must be server-safe");
  assert.equal((panel.match(/<details/g) ?? []).length >= 3, true, "SL558_1: progressive disclosure missing");
  assert.equal(panel.includes("data-sealed-ledger-replay-panel={M558_MILESTONE}"), true, "SL558_1: marker missing");
  console.log("SL558_1 PASS: SealedLedgerReplayPanel exists, server-safe, progressive disclosure");

  // SL558_2
  assert.equal(ledger.entries.length, 8, "SL558_2: expected 8 ledger entries");
  assert.equal(verifyLedgerChain(ledger.entries), true, "SL558_2: chain invalid");
  assert.deepEqual(
    ledger.entries.map((e) => e.kind),
    [
      "WORKLOAD_SPECIFIED",
      "M0_GENERATED_FROM_WORKLOAD",
      "M0_BENCHMARKED_CPU_LIVE_REFERENCE",
      "M1_CONSTRUCTED_RECURSIVE_BUILDER",
      "M1_EXECUTED_SAME_WORKLOAD",
      "INDEPENDENTLY_VERIFIED",
      "FULL_COST_ACCOUNTED",
      "PROMOTION_DECIDED_FAIL_CLOSED",
    ],
    "SL558_2: ledger step order",
  );
  console.log("SL558_2 PASS: 8 hash-chained entries from workload to fail-closed promotion; head " + ledger.ledgerHeadHash.slice(0, 16) + "...");

  // SL558_3
  const verified = ledger.inclusionProofs.filter((ip) => verifyInclusion(ip.leafSha256, ip.steps, ledger.merkleRootSha256)).length;
  assert.equal(verified, 8, "SL558_3: inclusion proofs");
  const forged = ledger.inclusionProofs[0];
  assert.equal(verifyInclusion(ledger.entries[1].entryHash, forged.steps, ledger.merkleRootSha256), false, "SL558_3: forged leaf accepted");
  console.log("SL558_3 PASS: Merkle root " + ledger.merkleRootSha256 + "; " + String(verified) + "/8 inclusion proofs verified; forged leaf rejected");

  // SL558_4
  assert.equal(ledger.replay.reproduced, true, "SL558_4: replay not reproduced");
  assert.equal(ledger.replay.tamperedEntryRejected, true, "SL558_4: tamper not rejected");
  console.log("SL558_4 PASS: standalone replay reproduced proof, chain, root; tampered entry rejected");

  // SL558_5
  assert.equal(buildSealedSuccessorLedgerUncached().ledgerSha256, ledger.ledgerSha256, "SL558_5: ledger not deterministic");
  console.log("SL558_5 PASS: deterministic ledger digest " + ledger.ledgerSha256.slice(0, 16) + "...");

  // SL558_6
  const files = [panelFile, "scripts/check-m558-sealed-ledger-panel.ts"];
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
    for (const re of banned) assert.equal(re.test(content), false, "SL558_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(panel), false, "SL558_6: overclaim " + String(re));
  }
  console.log("SL558_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // SL558_7
  const importLines = panel.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m5(4[7-9]|5[0-6])-|successor-machine-proof/i.test(l)), false, "SL558_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "SL558_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "SL558_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "SL558_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "SL558_7: sealed script drifted " + s);
  }
  console.log("SL558_7 PASS: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
