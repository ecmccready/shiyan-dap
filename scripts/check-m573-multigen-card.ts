/**
 * M573 - Multi-Generation Convergence Card check.
 * Pass 3, PR 1 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 *   MG573_1: card and check exist; card is a server-safe component
 *   MG573_2: equations, full construction-cost accounting, N=1 vs break-even N* honesty
 *   MG573_3: deterministic CPU_LIVE proof, oracle-exact outputs, disjoint unseen inputs
 *   MG573_4: Gen-3 cold vs Gen-1-guided vs Gen-2-guided; fail-closed single-run; OOD non-win preserved
 *   MG573_5: Profile A/B/C honesty footer
 *   MG573_6: zero banned terms, escape types, overclaims
 *   MG573_7: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  MULTIGEN_ADVANTAGE_EQUATION,
  buildMultiGenConvergenceProof,
  buildMultiGenConvergenceProofUncached,
} from "../src/components/multigen-successor/MultiGenConvergenceCard";

const ROOT = path.resolve(__dirname, "..");

export const MG_PASS3_FILES: readonly string[] = [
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

export function bannedTermPatterns(): RegExp[] {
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
  const cardFile = "src/components/multigen-successor/MultiGenConvergenceCard.tsx";
  const card = readRel(cardFile);

  // MG573_1
  readRel("scripts/check-m573-multigen-card.ts");
  assert.equal(card.includes('"use client"'), false, "MG573_1: card must be server-safe");
  assert.equal(card.includes("export function MultiGenConvergenceCard"), true, "MG573_1: component export missing");
  assert.equal(card.includes("data-multigen-convergence-card={M573_MILESTONE}"), true, "MG573_1: card marker missing");
  console.log("MG573_1 PASS: MultiGenConvergenceCard exists and is server-safe");

  const proof = buildMultiGenConvergenceProof();

  // MG573_2
  assert.equal(MULTIGEN_ADVANTAGE_EQUATION, "Successor Advantage = (V(M_next) - V(M_prev)) / V(M_prev)");
  assert.equal(card.includes("{MULTIGEN_ADVANTAGE_EQUATION}"), true, "MG573_2: equation not rendered");
  assert.equal(card.includes("{MULTIGEN_FULL_COST_EQUATION}"), true, "MG573_2: full-cost equation not rendered");
  assert.equal(card.includes("{MULTIGEN_CONSTRUCTION_EQUATION}"), true, "MG573_2: construction equation not rendered");
  for (const s of [proof.gen1, proof.gen2Cold, proof.gen2Guided, proof.gen3Cold, proof.gen3Gen1Guided, proof.gen3Gen2Guided, proof.oodCold, proof.oodGuided]) {
    const sum = s.families.reduce((a, f) => a + f.synthesisCost + f.explorationCost + f.oracleCheckCost + f.lookupCost, 0);
    assert.equal(sum, s.cConstruct, "MG573_2: construction cost not fully charged for " + s.generation + "/" + s.arm);
    for (const f of s.families) assert.equal(f.cConstruct, f.synthesisCost + f.explorationCost + f.oracleCheckCost + f.lookupCost);
  }
  console.log("MG573_2 PASS: equations rendered; C_construct = synthesis + exploration + oracle checks + sealed-prior lookup");

  // MG573_3
  const again = buildMultiGenConvergenceProofUncached();
  assert.equal(again.proofSha256, proof.proofSha256, "MG573_3: proof not deterministic");
  assert.equal(proof.substrate, "CPU_LIVE");
  assert.equal(proof.disjointness.allInputsDisjoint, true, "MG573_3: unseen inputs overlap");
  for (const s of [proof.gen1, proof.gen2Cold, proof.gen2Guided, proof.gen3Cold, proof.gen3Gen1Guided, proof.gen3Gen2Guided, proof.oodCold, proof.oodGuided]) {
    assert.equal(s.allOracleExact, true, "MG573_3: oracle mismatch in " + s.generation + "/" + s.arm);
  }
  console.log(
    "MG573_3 PASS: deterministic proof " + proof.proofSha256.slice(0, 12) + "; " + String(proof.disjointness.distinctInputCount) +
      "/" + String(proof.disjointness.familyCount) + " inputs disjoint; all outputs SHA-256 oracle-exact on CPU_LIVE",
  );

  // MG573_4
  const arms = [proof.gen3Cold, proof.gen3Gen1Guided, proof.gen3Gen2Guided];
  assert.equal(new Set(arms.map((s) => s.families.map((f) => f.inputSha256).join(","))).size, 1, "MG573_4: Gen-3 arms differ in inputs");
  assert.equal(proof.gen3Gen2Guided.cConstruct < proof.gen3Gen1Guided.cConstruct, true, "MG573_4: Gen-2 guidance did not reduce Gen-3 construction");
  assert.equal(proof.gen3Gen1Guided.cConstruct < proof.gen3Cold.cConstruct, true, "MG573_4: Gen-1 guidance did not reduce Gen-3 construction");
  for (const s of arms) {
    const v1 = s.singleRunFullCostSuccessorAdvantage;
    assert.equal(s.singleRunVerdict, v1 > 0 ? "PROMOTED" : "NOT_PROMOTED", "MG573_4: single-run verdict inconsistent");
    if (s.breakEvenRunsNStar !== null) {
      const n = s.breakEvenRunsNStar;
      const full = (k: number): number => (k * s.usefulSuccessor) / (s.cConstruct + k * s.cExecSuccessor);
      assert.equal(full(n) > s.vBaseline, true, "MG573_4: N* does not break even");
      if (n > 1) assert.equal(full(n - 1) > s.vBaseline, false, "MG573_4: N* not minimal");
    }
  }
  assert.equal(proof.oodNonWinPreserved, true, "MG573_4: OOD non-win not preserved");
  assert.equal(proof.oodGuided.singleRunVerdict, "NOT_PROMOTED");
  assert.equal(card.includes("data-multigen-ood-control"), true, "MG573_4: OOD control not rendered");
  console.log(
    "MG573_4 PASS: Gen-3 C_construct cold " + String(proof.gen3Cold.cConstruct) + " -> Gen-1 guided " + String(proof.gen3Gen1Guided.cConstruct) +
      " -> Gen-2 guided " + String(proof.gen3Gen2Guided.cConstruct) + "; N* " + String(proof.gen3BreakEvenCompression.coldNStar) + " -> " +
      String(proof.gen3BreakEvenCompression.gen2GuidedNStar) + "; N=1 " + (proof.gen3Gen2Guided.singleRunFullCostSuccessorAdvantage * 100).toFixed(2) +
      "% " + proof.gen3Gen2Guided.singleRunVerdict + "; OOD " + proof.oodGuided.singleRunVerdict + " preserved",
  );

  // MG573_5
  for (const marker of [
    "Profile A CPU_LIVE",
    "Profile B SIMULATION_ONLY (canOverrideCpuGate: false)",
    "Profile C NOT_ESTABLISHED",
    "GPU/TPU NOT_AVAILABLE",
    "Physical chip NOT_ESTABLISHED",
    'Physical board remains "needs real board".',
  ]) {
    assert.equal(card.includes(marker), true, "MG573_5: honesty marker missing " + marker);
  }
  console.log("MG573_5 PASS: Profile A/B/C honesty footer present");

  // MG573_6
  const files = [cardFile, "scripts/check-m573-multigen-card.ts"];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of bannedTermPatterns()) assert.equal(re.test(content), false, "MG573_6: banned term " + String(re) + " in " + rel);
  }
  const overclaims = [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
  ];
  for (const re of overclaims) assert.equal(re.test(card), false, "MG573_6: overclaim " + String(re));
  console.log("MG573_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // MG573_7
  const importLines = card.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.some((l) => /m56[2-9]-|m57[0-2]-|multigen-successor\/m5/i.test(l)), false, "MG573_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "MG573_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MG573_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !MG_PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MG573_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MG573_7: sealed script drifted " + s);
  }
  console.log("MG573_7 PASS: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
