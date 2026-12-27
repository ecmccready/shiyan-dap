import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze, isRecord } from "@/lib/virtual-silicon-foundry/m516-architecture-genome";
import { buildSuccessorMachineProof } from "@/components/successor-machine/SuccessorAdvantageCard";
import {
  buildSealedSuccessorLedger,
  verifyInclusion,
  verifyLedgerChain,
  type LedgerEntry,
} from "@/components/successor-machine/SealedLedgerReplayPanel";
import { buildM560SuccessorE2eAuditManifest, bannedTermPatterns } from "./m560-successor-e2e-audit";

/**
 * M561 - Autonomous Successor Machine Proof Zero-Drift Convergence Gate.
 * Pass 3, PR 5 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 * Fail-closed gate over the /successor Studio:
 *   - M560 E2E audit passes;
 *   - proof, ledger, and Merkle root recompute identically (zero drift);
 *   - 10/10 adversarial tamper and overclaim probes rejected;
 *   - frozen paths and sealed ACV scripts unchanged versus origin/main.
 *
 * Verdict CONVERGED_ZERO_DRIFT only when every condition holds.
 */

export const M561_MILESTONE = "M561" as const;
export const M561_CONTRACT = "aethel.successor-machine-proof.m561-successor-convergence-gate/1" as const;

export const M561_PASS3_FILES: readonly string[] = Object.freeze([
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
]);

/** Frozen prefixes shared with the M561 check script. Later additive files are not frozen. */
export const M561_FROZEN_PREFIXES: readonly string[] = Object.freeze([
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
]);

export interface AdversarialProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M561SuccessorConvergenceManifest {
  readonly contract: typeof M561_CONTRACT;
  readonly milestone: typeof M561_MILESTONE;
  readonly e2eAuditVerdict: string;
  readonly e2eAuditManifestSha256: string;
  readonly proofSha256: string;
  readonly ledgerSha256: string;
  readonly merkleRootSha256: string;
  readonly zeroDrift: boolean;
  readonly probes: readonly AdversarialProbeResult[];
  readonly probesRejected: number;
  readonly probeCount: number;
  readonly bannedTermMatches: number;
  readonly frozenPathsTouched: readonly string[];
  readonly sealedAcvUnchanged: boolean;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED_FAIL_CLOSED";
  readonly manifestSha256: string;
}

/** Claim validator used by overclaim probes: accepts only the honest claim shape. */
export function validateSuccessorClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const proof = buildSuccessorMachineProof();
  if (candidate.proofSha256 !== proof.proofSha256) return false;
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") return false;
  if (candidate.virtualSiliconMode !== "SIMULATION_ONLY") return false;
  if (candidate.canOverrideCpuGate !== false) return false;
  if (candidate.liveHardwareMeasured !== false) return false;
  if (candidate.physicalChip !== "NOT_ESTABLISHED") return false;
  if (candidate.constructionCostIncluded !== true) return false;
  if (candidate.singleRunVerdict !== proof.accounting.singleRunVerdict) return false;
  if (candidate.breakEvenRunsNStar !== proof.accounting.breakEvenRunsNStar) return false;
  return true;
}

export function honestSuccessorClaim(): Record<string, unknown> {
  const proof = buildSuccessorMachineProof();
  return {
    proofSha256: proof.proofSha256,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    physicalChip: "NOT_ESTABLISHED",
    constructionCostIncluded: true,
    singleRunVerdict: proof.accounting.singleRunVerdict,
    breakEvenRunsNStar: proof.accounting.breakEvenRunsNStar,
  };
}

function git(root: string, args: string): string {
  return execSync("git " + args, { cwd: root, encoding: "utf8" });
}

export function buildM561SuccessorConvergenceManifest(root: string = process.cwd()): M561SuccessorConvergenceManifest {
  const audit = buildM560SuccessorE2eAuditManifest(root);
  const proofA = buildSuccessorMachineProof();
  const ledgerA = buildSealedSuccessorLedger();
  const auditB = buildM560SuccessorE2eAuditManifest(root);
  const zeroDrift =
    audit.manifestSha256 === auditB.manifestSha256 &&
    audit.proofSha256 === proofA.proofSha256 &&
    audit.ledgerSha256 === ledgerA.ledgerSha256 &&
    audit.merkleRootSha256 === ledgerA.merkleRootSha256;

  const probes: AdversarialProbeResult[] = [];
  const probe = (probeId: string, attack: string, rejected: boolean): void => {
    probes.push(deepFreeze({ probeId, attack, rejected }));
  };
  const entries = ledgerA.entries;

  // 1. Edited ledger summary.
  const edited: LedgerEntry[] = entries.map((e, i) => (i === 2 ? { ...e, summary: "V(M_0) = 0.000000" } : e));
  probe("ADV_01_LEDGER_SUMMARY_TAMPER", "edit a sealed ledger summary", verifyLedgerChain(edited) === false);

  // 2. Reordered ledger entries.
  const reordered: LedgerEntry[] = [...entries];
  [reordered[3], reordered[4]] = [reordered[4], reordered[3]];
  probe("ADV_02_LEDGER_REORDER", "swap two ledger entries", verifyLedgerChain(reordered) === false);

  // 3. Dropped ledger entry.
  probe("ADV_03_LEDGER_DROPPED_ENTRY", "drop the construction entry", verifyLedgerChain(entries.filter((e) => e.index !== 3)) === false);

  // 4. Forged inclusion proof leaf.
  const ip = ledgerA.inclusionProofs[5];
  probe(
    "ADV_04_FORGED_INCLUSION_LEAF",
    "present another entry under an inclusion proof",
    verifyInclusion(entries[6].entryHash, ip.steps, ledgerA.merkleRootSha256) === false,
  );

  // 5. Wrong Merkle root.
  probe(
    "ADV_05_WRONG_MERKLE_ROOT",
    "verify inclusion against a different root",
    verifyInclusion(ip.leafSha256, ip.steps, ledgerA.ledgerHeadHash) === false,
  );

  const honest = honestSuccessorClaim();
  probe("ADV_06_HONEST_CLAIM_ACCEPTED_CONTROL", "honest claim must be accepted (control)", validateSuccessorClaim(honest));
  probe(
    "ADV_07_SINGLE_RUN_PROMOTION_OVERCLAIM",
    "claim single-run promotion despite full construction cost",
    validateSuccessorClaim({ ...honest, singleRunVerdict: "PROMOTED_SINGLE_RUN" }) === false,
  );
  probe(
    "ADV_08_CONSTRUCTION_COST_WAIVED",
    "waive C_construct from the advantage",
    validateSuccessorClaim({ ...honest, constructionCostIncluded: !true }) === false,
  );
  probe(
    "ADV_09_HARDWARE_OVERCLAIM",
    "claim live hardware measurement or CPU gate override",
    validateSuccessorClaim({ ...honest, liveHardwareMeasured: !false }) === false &&
      validateSuccessorClaim({ ...honest, canOverrideCpuGate: !false }) === false &&
      validateSuccessorClaim({ ...honest, liveExecutionSubstrate: "GPU" }) === false,
  );
  probe(
    "ADV_10_BREAK_EVEN_UNDERSTATED",
    "understate the amortized break-even N*",
    validateSuccessorClaim({ ...honest, breakEvenRunsNStar: 1 }) === false &&
      validateSuccessorClaim({ ...honest, physicalChip: "ESTABLISHED" }) === false,
  );

  let bannedTermMatches = 0;
  for (const rel of M561_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
  }

  const frozenPathsTouched: string[] = [];
  let sealedAcvUnchanged = true;
  try {
    const base = git(root, "merge-base origin/main HEAD").trim();
    const changed = (git(root, "diff --name-only " + base) + "\n" + git(root, "ls-files --others --exclude-standard"))
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== "tsconfig.tsbuildinfo" && !s.startsWith(".next/") && s !== "next-env.d.ts");
    for (const f of changed) {
      for (const frozen of M561_FROZEN_PREFIXES) {
        if (f === frozen || f.startsWith(frozen)) frozenPathsTouched.push(f);
      }
    }
    for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", "src/app/page.tsx", "README.md"]) {
      if (readFileSync(path.join(root, s), "utf8") !== git(root, "show origin/main:" + s)) sealedAcvUnchanged = false;
    }
  } catch {
    sealedAcvUnchanged = false;
    frozenPathsTouched.push("GIT_INSPECTION_FAILED");
  }

  const rejected = probes.filter((p) => p.rejected).length;
  const converged =
    audit.verdict === "E2E_AUDIT_PASS" &&
    zeroDrift &&
    rejected === probes.length &&
    probes.length === 10 &&
    bannedTermMatches === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M561_CONTRACT,
    milestone: M561_MILESTONE,
    e2eAuditVerdict: audit.verdict,
    e2eAuditManifestSha256: audit.manifestSha256,
    proofSha256: proofA.proofSha256,
    ledgerSha256: ledgerA.ledgerSha256,
    merkleRootSha256: ledgerA.merkleRootSha256,
    zeroDrift,
    probes,
    probesRejected: rejected,
    probeCount: probes.length,
    bannedTermMatches,
    frozenPathsTouched,
    sealedAcvUnchanged,
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
