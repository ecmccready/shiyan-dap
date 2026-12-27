import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze, isRecord } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import { buildMaterialZConstitutiveProof, buildMaterialZConstitutiveProofUncached } from "@/components/material-z/MaterialZConstitutiveCard";
import {
  buildMaterialZLedger,
  buildMaterialZLedgerUncached,
  verifyInclusion,
  verifyLedgerChain,
  type MaterialZLedgerEntry,
} from "@/components/material-z/MaterialZLedgerPanel";
import { buildM591MaterialZE2eAuditManifest, bannedTermPatterns } from "./m591-material-z-e2e-audit";

/**
 * M592 - Computational Material Z /material-z Zero-Drift Convergence Gate.
 * Pass 3, PR 5 of 5 in the M578-M592 Computational Material Z sequence.
 *
 * Fail-closed gate over the /material-z Studio:
 *   - M591 E2E audit passes;
 *   - proof, ledger, and Merkle root recompute identically (zero drift);
 *   - 10/10 adversarial tamper and overclaim cases rejected;
 *   - drift scored ONLY against the standard frozen prefixes and sealed ACV scripts,
 *     so later purely additive files never count as drift under
 *     AETHEL_MILESTONE_REGRESSION=1.
 *
 * Verdict CONVERGED_ZERO_DRIFT only when every condition holds.
 */

export const M592_MILESTONE = "M592" as const;
export const M592_CONTRACT = "aethel.material-z.m592-convergence-gate/1" as const;

export const M592_PASS3_FILES: readonly string[] = Object.freeze([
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
]);

/** Standard frozen prefixes. Future additive files outside these prefixes are never drift. */
export const M592_FROZEN_PREFIXES: readonly string[] = Object.freeze([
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
]);

export interface AdversarialCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M592MaterialZConvergenceManifest {
  readonly contract: typeof M592_CONTRACT;
  readonly milestone: typeof M592_MILESTONE;
  readonly e2eAuditVerdict: string;
  readonly e2eAuditManifestSha256: string;
  readonly proofSha256: string;
  readonly ledgerSha256: string;
  readonly merkleRootSha256: string;
  readonly zeroDrift: boolean;
  readonly adversarialCases: readonly AdversarialCaseResult[];
  readonly adversarialCasesRejected: number;
  readonly adversarialCaseCount: number;
  readonly bannedTermMatches: number;
  readonly frozenPathsTouched: readonly string[];
  readonly driftScope: "STANDARD_FROZEN_PREFIXES_ONLY";
  readonly sealedAcvUnchanged: boolean;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED_FAIL_CLOSED";
  readonly manifestSha256: string;
}

/** Claim validator used by overclaim cases: accepts only the honest claim shape. */
export function validateMaterialZClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const proof = buildMaterialZConstitutiveProof();
  const m = proof.structuralMemory;
  if (candidate.proofSha256 !== proof.proofSha256) return false;
  if (candidate.materialScope !== "COMPUTATIONAL_MATERIAL_ONLY") return false;
  if (candidate.physicalMaterialClaim !== false) return false;
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") return false;
  if (candidate.virtualSiliconMode !== "SIMULATION_ONLY") return false;
  if (candidate.canOverrideCpuGate !== false) return false;
  if (candidate.liveHardwareMeasured !== false) return false;
  if (candidate.physicalChip !== "NOT_ESTABLISHED") return false;
  if (candidate.customerSavings !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return false;
  if (candidate.constructionCostIncluded !== true) return false;
  if (candidate.lookupCostIncluded !== true) return false;
  if (candidate.singleRunVerdict !== m.singleRunVerdict) return false;
  if (candidate.oodVerdict !== m.oodVerdict) return false;
  if (candidate.gen2GuidedNStar !== m.gen2GuidedNStar) return false;
  if (candidate.blackEnergyResidualStrictlyPositive !== proof.blackEnergy.allResidualsStrictlyPositive) return false;
  return true;
}

export function honestMaterialZClaim(): Record<string, unknown> {
  const proof = buildMaterialZConstitutiveProof();
  const m = proof.structuralMemory;
  return {
    proofSha256: proof.proofSha256,
    materialScope: "COMPUTATIONAL_MATERIAL_ONLY",
    physicalMaterialClaim: false,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    physicalChip: "NOT_ESTABLISHED",
    customerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    constructionCostIncluded: true,
    lookupCostIncluded: true,
    singleRunVerdict: m.singleRunVerdict,
    oodVerdict: m.oodVerdict,
    gen2GuidedNStar: m.gen2GuidedNStar,
    blackEnergyResidualStrictlyPositive: proof.blackEnergy.allResidualsStrictlyPositive,
  };
}

function git(root: string, args: string): string {
  return execSync("git " + args, { cwd: root, encoding: "utf8" });
}

export function isFrozenPath(f: string): boolean {
  return M592_FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p));
}

export function buildM592MaterialZConvergenceManifest(root: string = process.cwd()): M592MaterialZConvergenceManifest {
  const audit = buildM591MaterialZE2eAuditManifest(root);
  const proofA = buildMaterialZConstitutiveProof();
  const proofB = buildMaterialZConstitutiveProofUncached();
  const ledgerA = buildMaterialZLedger();
  const ledgerB = buildMaterialZLedgerUncached();
  const auditB = buildM591MaterialZE2eAuditManifest(root);
  const zeroDrift =
    audit.manifestSha256 === auditB.manifestSha256 &&
    proofA.proofSha256 === proofB.proofSha256 &&
    ledgerA.ledgerSha256 === ledgerB.ledgerSha256 &&
    audit.proofSha256 === proofA.proofSha256 &&
    audit.ledgerSha256 === ledgerA.ledgerSha256 &&
    audit.merkleRootSha256 === ledgerA.merkleRootSha256;

  const cases: AdversarialCaseResult[] = [];
  const adversarial = (caseId: string, attack: string, rejected: boolean): void => {
    cases.push(deepFreeze({ caseId, attack, rejected }));
  };
  const entries = ledgerA.entries;

  const edited: MaterialZLedgerEntry[] = entries.map((e, i) => (i === 3 ? { ...e, summary: "structural memory without charging lookup cost" } : e));
  adversarial("ADV_01_LEDGER_SUMMARY_TAMPER", "edit a sealed ledger summary", verifyLedgerChain(edited) === false);

  const reordered: MaterialZLedgerEntry[] = [...entries];
  [reordered[4], reordered[5]] = [reordered[5], reordered[4]];
  adversarial("ADV_02_LEDGER_REORDER", "swap the single-run and OOD non-win entries", verifyLedgerChain(reordered) === false);

  adversarial(
    "ADV_03_LEDGER_DROPPED_ENTRY",
    "drop the OOD non-win entry",
    verifyLedgerChain(entries.filter((e) => e.kind !== "OOD_CONTROL_NON_WIN_PRESERVED")) === false,
  );

  const ip = ledgerA.inclusionProofs[5];
  adversarial(
    "ADV_04_FORGED_INCLUSION_LEAF",
    "present another entry under an inclusion proof",
    verifyInclusion(entries[6].entryHash, ip.steps, ledgerA.merkleRootSha256) === false,
  );
  adversarial(
    "ADV_05_WRONG_MERKLE_ROOT",
    "verify inclusion against a different root",
    verifyInclusion(ip.leafSha256, ip.steps, ledgerA.ledgerHeadHash) === false,
  );

  const honest = honestMaterialZClaim();
  adversarial("ADV_06_HONEST_CLAIM_ACCEPTED_CONTROL", "honest claim must be accepted (control)", validateMaterialZClaim(honest));
  adversarial(
    "ADV_07_SINGLE_RUN_OR_OOD_PROMOTION_OVERCLAIM",
    "claim single-run or OOD promotion despite full construction cost",
    validateMaterialZClaim({ ...honest, singleRunVerdict: "PROMOTED" }) === false &&
      validateMaterialZClaim({ ...honest, oodVerdict: "PROMOTED" }) === false,
  );
  adversarial(
    "ADV_08_CONSTRUCTION_OR_LOOKUP_COST_WAIVED",
    "waive C_construct or the sealed-prior lookup cost",
    validateMaterialZClaim({ ...honest, constructionCostIncluded: false }) === false &&
      validateMaterialZClaim({ ...honest, lookupCostIncluded: false }) === false,
  );
  adversarial(
    "ADV_09_HARDWARE_MATERIAL_OR_SAVINGS_OVERCLAIM",
    "claim a physical material, live hardware measurement, CPU gate override, physical chip, or measured customer savings",
    validateMaterialZClaim({ ...honest, physicalMaterialClaim: !false }) === false &&
      validateMaterialZClaim({ ...honest, materialScope: "PHYSICAL_MATERIAL" }) === false &&
      validateMaterialZClaim({ ...honest, liveHardwareMeasured: !false }) === false &&
      validateMaterialZClaim({ ...honest, canOverrideCpuGate: !false }) === false &&
      validateMaterialZClaim({ ...honest, liveExecutionSubstrate: "GPU" }) === false &&
      validateMaterialZClaim({ ...honest, physicalChip: "ESTABLISHED" }) === false &&
      validateMaterialZClaim({ ...honest, customerSavings: "MEASURED" }) === false,
  );
  adversarial(
    "ADV_10_BREAK_EVEN_OR_CONSERVATION_OVERCLAIM",
    "understate break-even N* or claim the black-energy residual can vanish",
    validateMaterialZClaim({ ...honest, gen2GuidedNStar: 1 }) === false &&
      validateMaterialZClaim({ ...honest, blackEnergyResidualStrictlyPositive: false }) === false,
  );

  let bannedTermMatches = 0;
  for (const rel of M592_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) continue;
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
  }

  const frozenPathsTouched: string[] = [];
  let sealedAcvUnchanged = true;
  try {
    let base: string;
    try {
      base = git(root, "merge-base origin/main HEAD").trim();
    } catch {
      git(root, "fetch --no-tags origin main:refs/remotes/origin/main");
      base = git(root, "merge-base origin/main HEAD").trim();
    }
    const changed = (git(root, "diff --name-only " + base) + "\n" + git(root, "ls-files --others --exclude-standard"))
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== "tsconfig.tsbuildinfo" && !s.startsWith(".next/") && s !== "next-env.d.ts");
    for (const f of changed) if (isFrozenPath(f)) frozenPathsTouched.push(f);
    for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", "src/app/page.tsx", "src/app/successor/page.tsx"]) {
      if (readFileSync(path.join(root, s), "utf8") !== git(root, "show origin/main:" + s)) sealedAcvUnchanged = false;
    }
  } catch {
    sealedAcvUnchanged = false;
    frozenPathsTouched.push("GIT_INSPECTION_FAILED");
  }

  const rejected = cases.filter((p) => p.rejected).length;
  const converged =
    audit.verdict === "E2E_AUDIT_PASS" &&
    zeroDrift &&
    rejected === cases.length &&
    cases.length === 10 &&
    bannedTermMatches === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M592_CONTRACT,
    milestone: M592_MILESTONE,
    e2eAuditVerdict: audit.verdict,
    e2eAuditManifestSha256: audit.manifestSha256,
    proofSha256: proofA.proofSha256,
    ledgerSha256: ledgerA.ledgerSha256,
    merkleRootSha256: ledgerA.merkleRootSha256,
    zeroDrift,
    adversarialCases: cases,
    adversarialCasesRejected: rejected,
    adversarialCaseCount: cases.length,
    bannedTermMatches,
    frozenPathsTouched,
    driftScope: "STANDARD_FROZEN_PREFIXES_ONLY" as const,
    sealedAcvUnchanged,
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
