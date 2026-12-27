/**
 * M557 - Successor Advantage Card check.
 * Pass 3, PR 1 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 *   SA557_1: card and check exist; card is a server-safe component
 *   SA557_2: equation, full-cost accounting, N=1 vs break-even N* honesty
 *   SA557_3: proof is deterministic, independently verified, M_0 -> M_1 lineage holds
 *   SA557_4: promotion is fail-closed on full construction + execution cost
 *   SA557_5: Profile A/B/C honesty footer
 *   SA557_6: zero banned terms, escape types, protected paths, overclaims
 *   SA557_7: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  SUCCESSOR_ADVANTAGE_EQUATION,
  buildSuccessorMachineProof,
  buildSuccessorMachineProofUncached,
} from "../src/components/successor-machine/SuccessorAdvantageCard";

const ROOT = path.resolve(__dirname, "..");

export const PASS3_FILES: readonly string[] = [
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
  const cardFile = "src/components/successor-machine/SuccessorAdvantageCard.tsx";
  const card = readRel(cardFile);

  // SA557_1
  readRel("scripts/check-m557-successor-advantage-card.ts");
  assert.equal(card.includes('"use client"'), false, "SA557_1: card must be server-safe");
  assert.equal(card.includes("export function SuccessorAdvantageCard"), true, "SA557_1: component export missing");
  assert.equal(card.includes('data-successor-advantage-card={M557_MILESTONE}'), true, "SA557_1: card marker missing");
  console.log("SA557_1 PASS: SuccessorAdvantageCard exists and is server-safe");

  const proof = buildSuccessorMachineProof();
  const a = proof.accounting;

  // SA557_2
  assert.equal(SUCCESSOR_ADVANTAGE_EQUATION, "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)");
  assert.equal(card.includes("{SUCCESSOR_ADVANTAGE_EQUATION}"), true, "SA557_2: equation not rendered");
  for (const marker of ["C_construct", "C_exec", "N = 1", "break-even N*", "Single run, full cost"]) {
    assert.equal(card.includes(marker), true, "SA557_2: full-cost marker missing " + marker);
  }
  assert.equal(a.cConstruct > 0, true, "SA557_2: construction cost must be charged");
  console.log(
    "SA557_2 PASS: equation rendered; C_construct=" +
      a.cConstruct.toFixed(6) +
      " C_exec(M_1)=" +
      a.cExecM1.toFixed(6) +
      " N*=" +
      String(a.breakEvenRunsNStar),
  );

  // SA557_3
  const replay = buildSuccessorMachineProofUncached();
  assert.equal(replay.proofSha256, proof.proofSha256, "SA557_3: proof not deterministic");
  assert.equal(proof.verification.verified, true, "SA557_3: independent verification failed");
  assert.equal(proof.m0.workloadSha256, proof.m1.workloadSha256, "SA557_3: workload mismatch");
  assert.equal(proof.construction.candidateEvaluationCount, 20, "SA557_3: expected 20 metered candidates");
  console.log(
    "SA557_3 PASS: deterministic proof " +
      proof.proofSha256.slice(0, 16) +
      "...; " +
      proof.m0.sourceGenomeLabel +
      " -> " +
      proof.m1.sourceGenomeLabel +
      "; independently verified",
  );

  // SA557_4
  const vSingle = proof.m1.cpuLiveReference.usefulComputation / (a.cConstruct + a.cExecM1);
  assert.equal(Math.abs(vSingle - a.vM1SingleRunFullCost) < 1e-9, true, "SA557_4: single-run full-cost Value mismatch");
  if (a.vM1SingleRunFullCost <= a.vM0) {
    assert.equal(a.singleRunVerdict, "NOT_PROMOTED_SINGLE_RUN_CONSTRUCTION_COST_EXCEEDS_GAIN", "SA557_4: non-win promoted");
  }
  if (a.breakEvenRunsNStar !== null) {
    const n = a.breakEvenRunsNStar;
    const u = proof.m1.cpuLiveReference.usefulComputation;
    assert.equal((n * u) / (a.cConstruct + n * a.cExecM1) > a.vM0, true, "SA557_4: N* does not break even");
    assert.equal(((n - 1) * u) / (a.cConstruct + (n - 1) * a.cExecM1) > a.vM0, false, "SA557_4: N* not minimal");
  }
  console.log(
    "SA557_4 PASS: execution-only " +
      (a.executionOnlySuccessorAdvantage * 100).toFixed(2) +
      "%, single-run full-cost " +
      (a.singleRunFullCostSuccessorAdvantage * 100).toFixed(2) +
      "% -> " +
      a.singleRunVerdict +
      "; break-even N*=" +
      String(a.breakEvenRunsNStar),
  );

  // SA557_5
  for (const marker of [
    "Profile A CPU_LIVE",
    "Profile B SIMULATION_ONLY (canOverrideCpuGate: false)",
    "Profile C NOT_ESTABLISHED",
    "GPU/TPU NOT_AVAILABLE",
    "Physical chip NOT_ESTABLISHED",
    'Physical board remains "needs real board".',
  ]) {
    assert.equal(card.includes(marker), true, "SA557_5: honesty marker missing " + marker);
  }
  console.log("SA557_5 PASS: Profile A/B/C honesty footer present");

  // SA557_6
  const files = [cardFile, "scripts/check-m557-successor-advantage-card.ts"];
  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\s*" + "an" + "y\b"),
    new RegExp("\bas\s+" + "an" + "y\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\/glob" + "al\/", "i"),
  ];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "SA557_6: banned term " + String(re) + " in " + rel);
  }
  const overclaims = [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
  ];
  for (const re of overclaims) assert.equal(re.test(card), false, "SA557_6: overclaim " + String(re));
  console.log("SA557_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // SA557_7
  const importLines = card.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.some((l) => /m5(4[7-9]|5[0-6])-|successor-machine-proof/i.test(l)), false, "SA557_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "SA557_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "SA557_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "SA557_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(
      sha256(readRel(s)),
      sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })),
      "SA557_7: sealed script drifted " + s,
    );
  }
  console.log("SA557_7 PASS: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
