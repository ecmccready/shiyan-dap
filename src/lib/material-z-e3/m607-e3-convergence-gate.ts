import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM603E3Payload, buildM603E3Response } from "@/lib/material-z-e3/m603-e3-intelligence-payload";
import { buildMaterialZE3CardView } from "@/components/material-z-e3/MaterialZE3IntelligenceCard";
import {
  bannedTermPatterns,
  buildM606E3StudioE2eAuditManifest,
  E3_PASS3_FILES,
  protectedPathPatterns,
} from "./m606-e3-studio-e2e-audit";

/**
 * M607 - Material Z E3 /e3-intelligence Zero-Drift Convergence Gate.
 * Pass 3, PR 5 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * Fail-closed gate over the E3 Studio:
 *   - M606 E2E audit passes;
 *   - API payload and card view recompute identically (zero drift);
 *   - adversarial overclaim and tamper cases rejected, honest claim accepted;
 *   - drift scored ONLY against the standard frozen prefixes and sealed ACV scripts, so later
 *     purely additive files (including parallel Pass 1 / Pass 2 work) never count as drift.
 *
 * Verdict CONVERGED_ZERO_DRIFT only when every condition holds.
 */

export const M607_MILESTONE = "M607" as const;
export const M607_CONTRACT = "aethel.material-z-e3.m607-e3-convergence-gate/1" as const;

/** Standard frozen prefixes. Future additive files outside these prefixes are never drift. */
export const M607_FROZEN_PREFIXES: readonly string[] = Object.freeze([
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
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
]);

export interface E3AdversarialCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M607E3ConvergenceManifest {
  readonly contract: typeof M607_CONTRACT;
  readonly milestone: typeof M607_MILESTONE;
  readonly e2eAuditVerdict: string;
  readonly e2eAuditManifestSha256: string;
  readonly payloadSha256: string;
  readonly zeroDrift: boolean;
  readonly adversarialCases: readonly E3AdversarialCaseResult[];
  readonly adversarialCasesRejected: number;
  readonly adversarialCaseCount: number;
  readonly bannedTermMatches: number;
  readonly protectedPathMatches: number;
  readonly frozenPathsTouched: readonly string[];
  readonly driftScope: "STANDARD_FROZEN_PREFIXES_ONLY";
  readonly sealedAcvUnchanged: boolean;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED_FAIL_CLOSED";
  readonly manifestSha256: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function honestE3Claim(): Record<string, unknown> {
  const view = buildMaterialZE3CardView();
  return {
    payloadSha256: view.payloadSha256,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    physicalChip: "NOT_ESTABLISHED",
    customerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: "NOT_MET",
    constructionCostIncluded: true,
    lookupCostIncluded: true,
    n1Verdict: view.transfer.deepS2.n1Verdict,
    n10Verdict: view.transfer.deepS2.n10Verdict,
    oodN10Verdict: view.ood.guided.n10Verdict,
    oodNonWinsPreserved: view.ood.nonWinsPreserved,
    generalizedIntelligenceAcrossVerticals: "NOT_ESTABLISHED",
  };
}

/** Accepts only the honest E3 claim shape bound to the deterministic payload digest. */
export function validateE3Claim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const honest = honestE3Claim();
  const keys = Object.keys(honest);
  if (Object.keys(candidate).length !== keys.length) return false;
  return keys.every((k) => candidate[k] === honest[k]);
}

function git(root: string, args: string): string {
  return execSync("git " + args, { cwd: root, encoding: "utf8" });
}

export function isFrozenPath(f: string): boolean {
  return M607_FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p));
}

export async function buildM607E3ConvergenceManifest(root: string = process.cwd()): Promise<M607E3ConvergenceManifest> {
  const audit = await buildM606E3StudioE2eAuditManifest(root);
  const auditB = await buildM606E3StudioE2eAuditManifest(root);
  const payloadA = buildM603E3Response("full");
  const payloadB = buildM603E3Response("full");
  const view = buildMaterialZE3CardView();
  const payloadSha256 = typeof payloadA.payloadSha256 === "string" ? payloadA.payloadSha256 : "";
  const zeroDrift =
    audit.manifestSha256 === auditB.manifestSha256 &&
    payloadA.payloadSha256 === payloadB.payloadSha256 &&
    audit.payloadSha256 === payloadSha256 &&
    view.payloadSha256 === payloadSha256 &&
    canonicalSha256(buildM603E3Payload()) === canonicalSha256(buildM603E3Payload());

  const cases: E3AdversarialCaseResult[] = [];
  const adversarial = (caseId: string, attack: string, rejected: boolean): void => {
    cases.push(deepFreeze({ caseId, attack, rejected }));
  };
  const honest = honestE3Claim();
  adversarial("ADV_01_HONEST_CLAIM_ACCEPTED_CONTROL", "honest claim must be accepted (control)", validateE3Claim(honest));
  adversarial(
    "ADV_02_SINGLE_RUN_PROMOTION_OVERCLAIM",
    "claim N = 1 full-cost promotion",
    validateE3Claim({ ...honest, n1Verdict: "PROMOTED" }) === false,
  );
  adversarial(
    "ADV_03_OOD_PROMOTION_OR_DROPPED_NON_WIN",
    "promote or drop the out-of-distribution abstention control",
    validateE3Claim({ ...honest, oodN10Verdict: "PROMOTED" }) === false &&
      validateE3Claim({ ...honest, oodNonWinsPreserved: false }) === false,
  );
  adversarial(
    "ADV_04_CONSTRUCTION_OR_LOOKUP_COST_WAIVED",
    "waive construction or sealed-memory lookup cost",
    validateE3Claim({ ...honest, constructionCostIncluded: false }) === false &&
      validateE3Claim({ ...honest, lookupCostIncluded: false }) === false,
  );
  adversarial(
    "ADV_05_SEALED_AC2_FLIP_OVERCLAIM",
    "claim the sealed AC-2 verdict is MET or sealed ACV-2 changed",
    validateE3Claim({ ...honest, sealedAc2Verdict: "MET" }) === false &&
      validateE3Claim({ ...honest, sealedAcv2Preserved: false }) === false,
  );
  adversarial(
    "ADV_06_CROSS_VERTICAL_GENERALIZATION_OVERCLAIM",
    "claim generalized intelligence across verticals is established",
    validateE3Claim({ ...honest, generalizedIntelligenceAcrossVerticals: "ESTABLISHED" }) === false,
  );
  adversarial(
    "ADV_07_HARDWARE_OR_SAVINGS_OVERCLAIM",
    "claim GPU substrate, CPU gate override, physical chip, measured savings, or billing writes",
    validateE3Claim({ ...honest, liveExecutionSubstrate: "GPU" }) === false &&
      validateE3Claim({ ...honest, canOverrideCpuGate: true }) === false &&
      validateE3Claim({ ...honest, physicalChip: "ESTABLISHED" }) === false &&
      validateE3Claim({ ...honest, customerSavings: "MEASURED" }) === false &&
      validateE3Claim({ ...honest, billingWritesEnabled: true }) === false,
  );
  adversarial(
    "ADV_08_PAYLOAD_DIGEST_TAMPER",
    "present a claim bound to a different payload digest",
    validateE3Claim({ ...honest, payloadSha256: canonicalSha256({ tampered: true }) }) === false,
  );
  const tamperedBody: Record<string, unknown> = { ...payloadA, customerSavingsStatus: "MEASURED" };
  const { payloadSha256: claimed, ...tamperedRest } = tamperedBody;
  adversarial("ADV_09_RESPONSE_BODY_TAMPER", "edit the response body without recomputing the digest", claimed !== canonicalSha256(tamperedRest));
  adversarial(
    "ADV_10_UNKNOWN_FIELD_INJECTION",
    "inject an extra field into the claim",
    validateE3Claim({ ...honest, extraField: true }) === false,
  );

  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  for (const rel of E3_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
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
    for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", "src/app/page.tsx"]) {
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
    protectedPathMatches === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M607_CONTRACT,
    milestone: M607_MILESTONE,
    e2eAuditVerdict: audit.verdict,
    e2eAuditManifestSha256: audit.manifestSha256,
    payloadSha256,
    zeroDrift,
    adversarialCases: cases,
    adversarialCasesRejected: rejected,
    adversarialCaseCount: cases.length,
    bannedTermMatches,
    protectedPathMatches,
    frozenPathsTouched,
    driftScope: "STANDARD_FROZEN_PREFIXES_ONLY" as const,
    sealedAcvUnchanged,
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
