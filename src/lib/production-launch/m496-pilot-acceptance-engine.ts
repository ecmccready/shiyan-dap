/**
 * M496: Production Customer Pilot Onboarding & Acceptance Decision Engine.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 2, PR 1 of 5.
 *
 * Compute/Silicon Stage 1 only. Ties the M471 read-only licensing entitlement specification,
 * the M473-M476 self-contained evaluation (spec, CPU_LIVE runner, portable receipt, independent
 * auditor) and the M488-M490 accumulated-experience portable evaluator into deterministic stage
 * gates: Assessment -> Proof Pilot -> Acceptance Gate -> Commercial License.
 *
 * Enforces the verifiable acceptance criterion
 *   "demonstrate repeatable, independently verified net compute improvement",
 * customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN", acquisitionGateLocked: true (0 of 5),
 * and billingWritesEnabled: false. Read-only, deterministic, zero mutations, zero secrets.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import {
  buildM471LicensingSpecManifest,
  verifyM471LicensingSpecManifest,
  type LicensingTierId,
} from "../aethel-asset/m471-licensing-spec";
import { buildM473EvalSpecPack, verifyM473EvalSpecPack } from "../aethel-asset/m473-eval-spec";
import { runM474SelfContainedEval, verifyM474EvalRun } from "../aethel-asset/m474-eval-runner";
import {
  buildM475EvalProofReceipt,
  recomputeAndVerifyReceipt,
  verifyM475EvalProofReceipt,
} from "../aethel-asset/m475-eval-receipt";
import { buildM476AuditorReport, verifyM476AuditorReport } from "../aethel-asset/m476-auditor-verifier";
import { M488_CONTRACT } from "../aethel-asset/m488-accumulated-experience-advantage";
import {
  M489_CONTRACT,
  M489_PORTABLE_PACK,
  inspectM489Catalog,
} from "../aethel-asset/m489-portable-experience-eval";

export const M496_CONTRACT = "aethel.production-launch.m496-pilot-acceptance-engine/1" as const;
export const M496_MILESTONE = "M496" as const;
export const M496_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M496_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M496_PASS = "PASS_2_PRODUCTION_PILOT_EVALUATION_KIT_AND_STUDIO_API" as const;
export const M496_HONESTY_FOOTER = EL_HONESTY_FOOTER;
export const M496_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const PRODUCTION_LAUNCH_NEW_FILES_M496: readonly string[] = Object.freeze([
  "src/lib/production-launch/m496-pilot-acceptance-engine.ts",
  "scripts/check-m496-pilot-acceptance-engine.ts",
]);

export const M490_STANDALONE_PACKAGE_FILES: readonly string[] = Object.freeze([
  "packages/aethel-experience-evaluator/package.json",
  "packages/aethel-experience-evaluator/README.md",
  "packages/aethel-experience-evaluator/receipt.schema.json",
  "packages/aethel-experience-evaluator/workload.schema.json",
  "packages/aethel-experience-evaluator/src/kernels.mjs",
  "packages/aethel-experience-evaluator/src/evaluator.mjs",
  "packages/aethel-experience-evaluator/src/index.mjs",
  "packages/aethel-experience-evaluator/src/cli.mjs",
  "packages/aethel-experience-evaluator/src/fresh-instance.mjs",
  "packages/aethel-experience-evaluator/types/index.d.ts",
  "packages/aethel-experience-evaluator/examples/sample-workload.json",
  "packages/aethel-experience-evaluator/examples/verify-receipt.mjs",
  "docs/portable-evaluator-integration.md",
]);

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export type PilotStageId = LicensingTierId;

export type PilotStageGateStatus =
  | "READY_FOR_STAGE_1_INTAKE"
  | "READY_WITH_VERIFIED_INTERNAL_EVIDENCE"
  | "GATED_ON_VERIFIED_CUSTOMER_RUN";

export interface PilotStageGate {
  readonly stageOrder: 1 | 2 | 3 | 4;
  readonly stageId: PilotStageId;
  readonly displayName: "Assessment" | "Proof Pilot" | "Acceptance Gate" | "Commercial License";
  readonly status: PilotStageGateStatus;
  readonly entryCriteria: readonly string[];
  readonly exitCriteria: readonly string[];
  readonly evidenceAnchors: readonly string[];
  readonly requiresVerifiedCustomerRun: boolean;
  readonly customerRunVerified: false;
  readonly executionSubstrate: "CPU_LIVE";
  readonly canOverrideCpuGate: false;
  readonly billingWritesEnabled: false;
}

export interface PilotEvidenceAnchors {
  readonly m471LicensingSpecManifestSha256: string;
  readonly m471Verified: boolean;
  readonly m473SpecPackSha256: string;
  readonly m473Verified: boolean;
  readonly m474EvalOutputSha256: string;
  readonly m474Verified: boolean;
  readonly m474OverallEquivalentLinearRmse: number;
  readonly m474SecantHeldOutKendallTau: number;
  readonly m474AggregateFiveTermValueScore: number;
  readonly m475ReceiptSha256: string;
  readonly m475MerkleRootSha256: string;
  readonly m475Verified: boolean;
  readonly m475ExactReplayMatch: boolean;
  readonly m476AuditorReportSha256: string;
  readonly m476AuditorVerdict: string;
  readonly m476Verified: boolean;
  readonly m488Contract: typeof M488_CONTRACT;
  readonly m489Contract: typeof M489_CONTRACT;
  readonly m489CatalogSha256: string;
  readonly m489PortablePackSha256: string;
  readonly m489PortablePackWorkloadCount: number;
  readonly m489RuntimeReceiptExcludedReason: "RUNTIME_RECEIPT_SEAL_BINDS_PROCESS_IDS_AND_MEASURED_CPU_TIME";
  readonly m490StandalonePackageSha256: string;
  readonly m490StandalonePackageFileCount: number;
  readonly m490StandalonePackagePresent: boolean;
}

export interface M496PilotAcceptanceEngineManifest {
  readonly contract: typeof M496_CONTRACT;
  readonly milestone: typeof M496_MILESTONE;
  readonly prPosition: typeof M496_PR_POSITION;
  readonly sequence: typeof M496_SEQUENCE;
  readonly pass: typeof M496_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly stageScope: "STAGE_1_COMPUTE_SILICON_ONLY";
  readonly newFiles: readonly string[];
  readonly evidenceAnchors: PilotEvidenceAnchors;
  readonly allUpstreamEvidenceVerified: boolean;
  readonly stageGateCount: 4;
  readonly stageGates: readonly PilotStageGate[];
  readonly currentOpenStage: "PROOF_PILOT";
  readonly nextGatedStage: "ACCEPTANCE_GATE";
  readonly acceptanceDecision: "ACCEPTANCE_PENDING_VERIFIED_CUSTOMER_RUN";
  readonly acceptanceGranted: false;
  readonly verifiableAcceptanceCriterion: typeof M496_ACCEPTANCE_CRITERION;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateMetCount: 0;
  readonly acquisitionGateRequiredCount: 5;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly governanceLocks: Readonly<{
    readOnlyEngine: true;
    billingWritesEnabled: false;
    automatedProvisioningEnabled: false;
    containsSecretsOrPaymentCredentials: false;
    noNewVerticalsAdded: true;
  }>;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M496_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m496PilotAcceptanceEngineManifestSha256: string;
}

export interface M496Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface PilotCustomerRunSubmission {
  readonly customerRunId: string;
  readonly repeatCount: number;
  readonly independentlyVerified: boolean;
  readonly netComputeImprovementVerified: boolean;
  readonly receiptSha256: string;
  readonly claimedAchievedSavings?: boolean;
  readonly billingWritesEnabled?: boolean;
  readonly canOverrideCpuGate?: boolean;
}

export type PilotDecisionOutcome =
  | "REJECTED_FAIL_CLOSED"
  | "HELD_PENDING_VERIFIED_CUSTOMER_RUN"
  | "ELIGIBLE_FOR_HUMAN_ACCEPTANCE_REVIEW";

export interface PilotAcceptanceDecision {
  readonly outcome: PilotDecisionOutcome;
  readonly acceptanceGranted: false;
  readonly reasons: readonly string[];
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateLocked: true;
  readonly billingWritesEnabled: false;
  readonly decisionSha256: string;
}

export function sha256Text(text: string | Buffer): string {
  return createHash("sha256").update(text).digest("hex");
}

function listFilesRecursive(root: string, rel: string, out: string[]): void {
  const abs = path.join(root, rel);
  if (!existsSync(abs)) return;
  if (statSync(abs).isDirectory()) {
    for (const name of readdirSync(abs).sort()) {
      listFilesRecursive(root, rel + "/" + name, out);
    }
  } else {
    out.push(rel);
  }
}

export function computeM490StandalonePackageDigest(repoRoot: string = process.cwd()): {
  readonly packageSha256: string;
  readonly fileCount: number;
  readonly present: boolean;
} {
  const files: string[] = [];
  listFilesRecursive(repoRoot, "packages/aethel-experience-evaluator", files);
  if (existsSync(path.join(repoRoot, "docs/portable-evaluator-integration.md"))) {
    files.push("docs/portable-evaluator-integration.md");
  }
  files.sort();
  const entries = files.map((rel) => ({
    path: rel,
    sha256: sha256Text(readFileSync(path.join(repoRoot, rel))),
  }));
  const expectedPresent = M490_STANDALONE_PACKAGE_FILES.every((f) => files.includes(f));
  return Object.freeze({
    packageSha256: canonicalSha256(entries),
    fileCount: entries.length,
    present: expectedPresent,
  });
}

function buildEvidenceAnchors(): PilotEvidenceAnchors {
  const m471 = buildM471LicensingSpecManifest();
  const m473 = buildM473EvalSpecPack();
  const m474 = runM474SelfContainedEval();
  const m475 = buildM475EvalProofReceipt();
  const m476 = buildM476AuditorReport();
  const catalog = inspectM489Catalog();
  const m490 = computeM490StandalonePackageDigest();

  return Object.freeze({
    m471LicensingSpecManifestSha256: m471.m471LicensingSpecManifestSha256,
    m471Verified: verifyM471LicensingSpecManifest(m471).accepted,
    m473SpecPackSha256: m473.specPackSha256,
    m473Verified: verifyM473EvalSpecPack(m473).valid,
    m474EvalOutputSha256: m474.evalOutputSha256,
    m474Verified: verifyM474EvalRun(m474).valid,
    m474OverallEquivalentLinearRmse: m474.overallEquivalentLinearRmse,
    m474SecantHeldOutKendallTau: m474.rankSummary.secantHeldOutKendallTau,
    m474AggregateFiveTermValueScore: m474.aggregateFiveTermValueScore,
    m475ReceiptSha256: m475.receiptSha256,
    m475MerkleRootSha256: m475.merkleRootSha256,
    m475Verified: verifyM475EvalProofReceipt(m475).valid,
    m475ExactReplayMatch: recomputeAndVerifyReceipt(m475).exactReplayMatch,
    m476AuditorReportSha256: m476.auditorReportSha256,
    m476AuditorVerdict: m476.independentAudit.verdict,
    m476Verified: verifyM476AuditorReport(m476).valid,
    m488Contract: M488_CONTRACT,
    m489Contract: M489_CONTRACT,
    m489CatalogSha256: canonicalSha256(catalog),
    m489PortablePackSha256: canonicalSha256(M489_PORTABLE_PACK),
    m489PortablePackWorkloadCount: M489_PORTABLE_PACK.length,
    m489RuntimeReceiptExcludedReason:
      "RUNTIME_RECEIPT_SEAL_BINDS_PROCESS_IDS_AND_MEASURED_CPU_TIME" as const,
    m490StandalonePackageSha256: m490.packageSha256,
    m490StandalonePackageFileCount: m490.fileCount,
    m490StandalonePackagePresent: m490.present,
  });
}

function buildStageGates(a: PilotEvidenceAnchors): readonly PilotStageGate[] {
  return Object.freeze([
    Object.freeze({
      stageOrder: 1 as const,
      stageId: "ASSESSMENT" as const,
      displayName: "Assessment" as const,
      status: "READY_FOR_STAGE_1_INTAKE" as const,
      entryCriteria: Object.freeze([
        "Customer identifies a Compute/Silicon workload family executable on CPU_LIVE",
        "Customer agrees to the upfront evidence boundaries and non-win disclosures",
      ]),
      exitCriteria: Object.freeze([
        "Signed workload scope definition on CPU_LIVE",
        "Baseline determinism and exactness verification criteria agreed",
      ]),
      evidenceAnchors: Object.freeze(["M471:" + a.m471LicensingSpecManifestSha256]),
      requiresVerifiedCustomerRun: false,
      customerRunVerified: false as const,
      executionSubstrate: "CPU_LIVE" as const,
      canOverrideCpuGate: false as const,
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      stageOrder: 2 as const,
      stageId: "PROOF_PILOT" as const,
      displayName: "Proof Pilot" as const,
      status: "READY_WITH_VERIFIED_INTERNAL_EVIDENCE" as const,
      entryCriteria: Object.freeze([
        "Assessment exit artifacts present",
        "Self-contained evaluation spec (M473) and deterministic CPU_LIVE runner (M474) available",
      ]),
      exitCriteria: Object.freeze([
        "Portable SHA-256 + Merkle proof receipt (M475) replayed exactly",
        "Independent auditor verdict (M476) VERIFIED_AUDIT_PASS",
        "Accumulated-experience portable evaluation (M488-M490) receipt verified, non-wins retained",
      ]),
      evidenceAnchors: Object.freeze([
        "M473:" + a.m473SpecPackSha256,
        "M474:" + a.m474EvalOutputSha256,
        "M475:" + a.m475ReceiptSha256,
        "M476:" + a.m476AuditorReportSha256,
        "M489:" + a.m489PortablePackSha256,
        "M490:" + a.m490StandalonePackageSha256,
      ]),
      requiresVerifiedCustomerRun: false,
      customerRunVerified: false as const,
      executionSubstrate: "CPU_LIVE" as const,
      canOverrideCpuGate: false as const,
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      stageOrder: 3 as const,
      stageId: "ACCEPTANCE_GATE" as const,
      displayName: "Acceptance Gate" as const,
      status: "GATED_ON_VERIFIED_CUSTOMER_RUN" as const,
      entryCriteria: Object.freeze([
        "Proof Pilot exit artifacts present",
        "Customer workload executed on CPU_LIVE with repeatable runs",
      ]),
      exitCriteria: Object.freeze([
        "Customer run must " + M496_ACCEPTANCE_CRITERION,
        "Independent replay verification with zero exactness drift on the customer workload",
      ]),
      evidenceAnchors: Object.freeze(["M471:" + a.m471LicensingSpecManifestSha256]),
      requiresVerifiedCustomerRun: true,
      customerRunVerified: false as const,
      executionSubstrate: "CPU_LIVE" as const,
      canOverrideCpuGate: false as const,
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      stageOrder: 4 as const,
      stageId: "COMMERCIAL_LICENSE" as const,
      displayName: "Commercial License" as const,
      status: "GATED_ON_VERIFIED_CUSTOMER_RUN" as const,
      entryCriteria: Object.freeze(["Acceptance Gate signed off by the customer"]),
      exitCriteria: Object.freeze([
        "Executed offline commercial agreement (manual contracting outside this read-only engine)",
      ]),
      evidenceAnchors: Object.freeze(["M471:" + a.m471LicensingSpecManifestSha256]),
      requiresVerifiedCustomerRun: true,
      customerRunVerified: false as const,
      executionSubstrate: "CPU_LIVE" as const,
      canOverrideCpuGate: false as const,
      billingWritesEnabled: false as const,
    }),
  ]);
}

let cachedM496: M496PilotAcceptanceEngineManifest | null = null;

export function buildM496PilotAcceptanceEngineManifestUncached(): M496PilotAcceptanceEngineManifest {
  const anchors = buildEvidenceAnchors();
  const allUpstreamEvidenceVerified =
    anchors.m471Verified &&
    anchors.m473Verified &&
    anchors.m474Verified &&
    anchors.m475Verified &&
    anchors.m475ExactReplayMatch &&
    anchors.m476Verified &&
    anchors.m476AuditorVerdict === "VERIFIED_AUDIT_PASS" &&
    anchors.m490StandalonePackagePresent;

  const body = {
    contract: M496_CONTRACT,
    milestone: M496_MILESTONE,
    prPosition: M496_PR_POSITION,
    sequence: M496_SEQUENCE,
    pass: M496_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    stageScope: "STAGE_1_COMPUTE_SILICON_ONLY" as const,
    newFiles: PRODUCTION_LAUNCH_NEW_FILES_M496,
    evidenceAnchors: anchors,
    allUpstreamEvidenceVerified,
    stageGateCount: 4 as const,
    stageGates: buildStageGates(anchors),
    currentOpenStage: "PROOF_PILOT" as const,
    nextGatedStage: "ACCEPTANCE_GATE" as const,
    acceptanceDecision: "ACCEPTANCE_PENDING_VERIFIED_CUSTOMER_RUN" as const,
    acceptanceGranted: false as const,
    verifiableAcceptanceCriterion: M496_ACCEPTANCE_CRITERION,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGateLocked: true as const,
    acquisitionGateMetCount: 0 as const,
    acquisitionGateRequiredCount: 5 as const,
    acquisitionGateLabel: "LOCKED (0 of 5)" as const,
    governanceLocks: Object.freeze({
      readOnlyEngine: true as const,
      billingWritesEnabled: false as const,
      automatedProvisioningEnabled: false as const,
      containsSecretsOrPaymentCredentials: false as const,
      noNewVerticalsAdded: true as const,
    }),
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M496_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m496PilotAcceptanceEngineManifestSha256: canonicalSha256(body),
  });
}

export function buildM496PilotAcceptanceEngineManifest(): M496PilotAcceptanceEngineManifest {
  if (!cachedM496) cachedM496 = buildM496PilotAcceptanceEngineManifestUncached();
  return cachedM496;
}

export function verifyM496PilotAcceptanceEngineManifest(candidate: unknown): M496Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m496PilotAcceptanceEngineManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM496PilotAcceptanceEngineManifest();
  if (claimed !== live.m496PilotAcceptanceEngineManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    codes.push("REJECTED_SAVINGS_STATUS_DISHONEST");
  }
  if (candidate.claimedAchievedSavings !== false) codes.push("REJECTED_ACHIEVED_SAVINGS_OVERCLAIM");
  if (candidate.acceptanceGranted !== false) codes.push("REJECTED_ACCEPTANCE_GRANTED_WITHOUT_CUSTOMER_RUN");
  if (
    candidate.acquisitionGateLocked !== true ||
    candidate.acquisitionGateMetCount !== 0 ||
    candidate.acquisitionGateRequiredCount !== 5
  ) {
    codes.push("REJECTED_ACQUISITION_GATE_UNLOCKED");
  }
  if (candidate.verifiableAcceptanceCriterion !== M496_ACCEPTANCE_CRITERION) {
    codes.push("REJECTED_ACCEPTANCE_CRITERION_MODIFIED");
  }
  if (candidate.stageScope !== "STAGE_1_COMPUTE_SILICON_ONLY") codes.push("REJECTED_STAGE_SCOPE_VIOLATION");
  const locks = isRecord(candidate.governanceLocks) ? candidate.governanceLocks : null;
  if (
    !locks ||
    locks.readOnlyEngine !== true ||
    locks.billingWritesEnabled !== false ||
    locks.automatedProvisioningEnabled !== false ||
    locks.containsSecretsOrPaymentCredentials !== false ||
    locks.noNewVerticalsAdded !== true
  ) {
    codes.push("REJECTED_GOVERNANCE_LOCK_VIOLATION");
  }
  const stages = Array.isArray(candidate.stageGates) ? candidate.stageGates : [];
  if (stages.length !== 4) codes.push("REJECTED_STAGE_GATE_COUNT_MISMATCH");
  const expectedOrder = ["ASSESSMENT", "PROOF_PILOT", "ACCEPTANCE_GATE", "COMMERCIAL_LICENSE"];
  stages.forEach((s, i) => {
    if (!isRecord(s) || s.billingWritesEnabled !== false || s.canOverrideCpuGate !== false) {
      codes.push("REJECTED_STAGE_BOUNDARY_VIOLATION");
    }
    if (!isRecord(s) || s.stageId !== expectedOrder[i] || s.stageOrder !== i + 1) {
      codes.push("REJECTED_STAGE_ORDER_VIOLATION");
    }
    if (!isRecord(s) || s.customerRunVerified !== false) {
      codes.push("REJECTED_CUSTOMER_RUN_FABRICATED");
    }
    if (isRecord(s) && i >= 2 && s.status !== "GATED_ON_VERIFIED_CUSTOMER_RUN") {
      codes.push("REJECTED_GATED_STAGE_OPENED_WITHOUT_CUSTOMER_RUN");
    }
  });
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (
    !honesty ||
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.physicalBoardStatus !== "needs real board"
  ) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) });
}

/**
 * Deterministic acceptance decision for a submitted customer run.
 * The engine never grants acceptance itself: even a fully verified submission is only
 * ELIGIBLE_FOR_HUMAN_ACCEPTANCE_REVIEW, and acceptanceGranted stays false.
 */
export function decidePilotAcceptance(submission: unknown): PilotAcceptanceDecision {
  const reasons: string[] = [];
  let outcome: PilotDecisionOutcome = "REJECTED_FAIL_CLOSED";
  if (submission === null || submission === undefined) {
    outcome = "HELD_PENDING_VERIFIED_CUSTOMER_RUN";
    reasons.push("NO_CUSTOMER_RUN_SUBMITTED");
  } else if (!isRecord(submission)) {
    reasons.push("REJECTED_MALFORMED_SUBMISSION");
  } else {
    if (submission.claimedAchievedSavings === true) reasons.push("REJECTED_ACHIEVED_SAVINGS_OVERCLAIM");
    if (submission.billingWritesEnabled === true) reasons.push("REJECTED_BILLING_WRITE_REQUESTED");
    if (submission.canOverrideCpuGate === true) reasons.push("REJECTED_CPU_GATE_OVERRIDE_REQUESTED");
    if (typeof submission.customerRunId !== "string" || submission.customerRunId.length === 0) {
      reasons.push("REJECTED_MISSING_CUSTOMER_RUN_ID");
    }
    if (typeof submission.receiptSha256 !== "string" || !SHA256_HEX_RE.test(submission.receiptSha256)) {
      reasons.push("REJECTED_INVALID_RECEIPT_DIGEST");
    }
    if (typeof submission.repeatCount !== "number" || !Number.isInteger(submission.repeatCount)) {
      reasons.push("REJECTED_INVALID_REPEAT_COUNT");
    }
    if (reasons.length === 0) {
      const repeats = typeof submission.repeatCount === "number" ? submission.repeatCount : 0;
      if (
        repeats >= 3 &&
        submission.independentlyVerified === true &&
        submission.netComputeImprovementVerified === true
      ) {
        outcome = "ELIGIBLE_FOR_HUMAN_ACCEPTANCE_REVIEW";
        reasons.push("CRITERION_MET_PENDING_HUMAN_REVIEW: " + M496_ACCEPTANCE_CRITERION);
      } else {
        outcome = "HELD_PENDING_VERIFIED_CUSTOMER_RUN";
        if (repeats < 3) reasons.push("HELD_INSUFFICIENT_REPEATS");
        if (submission.independentlyVerified !== true) reasons.push("HELD_NOT_INDEPENDENTLY_VERIFIED");
        if (submission.netComputeImprovementVerified !== true) reasons.push("HELD_NET_IMPROVEMENT_NOT_VERIFIED");
      }
    }
  }
  const body = {
    outcome,
    acceptanceGranted: false as const,
    reasons: Object.freeze(reasons),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    acquisitionGateLocked: true as const,
    billingWritesEnabled: false as const,
  };
  return Object.freeze({ ...body, decisionSha256: canonicalSha256(body) });
}
