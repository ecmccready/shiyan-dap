/**
 * M539: Machine-Verifiable Pre-Seed Readiness Rubric.
 *
 * M531-M546 Compute/Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial
 * Trajectory & Diligence Engine, Pass 2, PR 4 of 5.
 *
 * Scores technical readiness only from verified upstream manifests (M536 trajectory,
 * M537 moat dossier, M538 IP and licensing foundation) and keeps commercial gates open:
 *   acquisitionGate: "LOCKED (0 of 5)"
 *   customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"
 *   physicalChipStatus: "NOT_ESTABLISHED"
 *   physicalBoardStatus: "needs real board"
 *
 * Technical readiness never closes a commercial gate. The rubric verdict is
 * TECHNICALLY_READY_COMMERCIAL_GATES_OPEN when every technical criterion passes.
 */
import { isRecord, sha256Json } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  BP_HONESTY,
  BP_HONESTY_FOOTER,
  BP_PASS,
  BP_SEQUENCE,
  buildM536TrajectoryManifest,
  deepFreeze,
  verifyM536TrajectoryManifest,
  type BootstrapPreseedHonesty,
  type BpVerification,
} from "./m536-bootstrap-to-preseed-trajectory";
import { buildM537MoatDossierManifest, verifyM537MoatDossierManifest } from "./m537-compounding-moat-dossier";
import { buildM538IpLicensingManifest, verifyM538IpLicensingManifest } from "./m538-ip-and-licensing-foundation";

export const M539_CONTRACT = "aethel.bootstrap-preseed.m539-preseed-readiness-rubric/1" as const;
export const M539_MILESTONE = "M539" as const;
export const M539_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M539_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/bootstrap-preseed/m539-preseed-readiness-rubric.ts",
  "scripts/check-m539-preseed-readiness-rubric.ts",
]);

export type RubricCriterionStatus = "PASS" | "FAIL";

export interface TechnicalReadinessCriterion {
  readonly criterionId: string;
  readonly title: string;
  readonly source: string;
  readonly status: RubricCriterionStatus;
  readonly evidence: string;
}

export interface OpenCommercialGate {
  readonly gateId: string;
  readonly title: string;
  readonly state: "GATED_ON_CUSTOMER_RUN" | "LOCKED" | "NOT_ESTABLISHED" | "NEEDS_REAL_BOARD" | "DISABLED";
  readonly value: string;
  readonly closedByTechnicalReadiness: false;
}

export interface M539ReadinessRubricManifest {
  readonly contract: typeof M539_CONTRACT;
  readonly milestone: typeof M539_MILESTONE;
  readonly prPosition: typeof M539_PR_POSITION;
  readonly sequence: typeof BP_SEQUENCE;
  readonly pass: typeof BP_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly sources: Readonly<{
    m536TrajectoryManifestSha256: string;
    m537MoatDossierManifestSha256: string;
    m538IpLicensingManifestSha256: string;
  }>;
  readonly technicalCriteria: readonly TechnicalReadinessCriterion[];
  readonly technicalCriteriaPassed: number;
  readonly technicalCriteriaTotal: number;
  readonly technicalReadinessScorePct: number;
  readonly openCommercialGates: readonly OpenCommercialGate[];
  readonly openCommercialGateCount: number;
  readonly commercialGatesClosed: 0;
  readonly rubricVerdict: "TECHNICALLY_READY_COMMERCIAL_GATES_OPEN" | "TECHNICAL_READINESS_INCOMPLETE";
  readonly preseedReadinessClaim: "TECHNICAL_DILIGENCE_READY_ONLY";
  readonly honesty: BootstrapPreseedHonesty;
  readonly honestyFooter: typeof BP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m539ReadinessRubricManifestSha256: string;
}

function criterion(criterionId: string, title: string, source: string, pass: boolean, evidence: string): TechnicalReadinessCriterion {
  return { criterionId, title, source, status: pass ? "PASS" : "FAIL", evidence };
}

export interface M539Sources {
  readonly m536: ReturnType<typeof buildM536TrajectoryManifest>;
  readonly m537: ReturnType<typeof buildM537MoatDossierManifest>;
  readonly m538: ReturnType<typeof buildM538IpLicensingManifest>;
}

export function buildM539ReadinessRubricManifest(repoRoot: string = process.cwd(), prebuilt?: M539Sources): M539ReadinessRubricManifest {
  const m536 = prebuilt?.m536 ?? buildM536TrajectoryManifest();
  const m537 = prebuilt?.m537 ?? buildM537MoatDossierManifest(repoRoot);
  const m538 = prebuilt?.m538 ?? buildM538IpLicensingManifest(repoRoot);
  const v536 = verifyM536TrajectoryManifest(m536).accepted;
  const v537 = verifyM537MoatDossierManifest(m537, repoRoot).accepted;
  const v538 = verifyM538IpLicensingManifest(m538, repoRoot).accepted;

  const item = (id: string) => m537.items.find((i) => i.itemId === id);
  const criteria: TechnicalReadinessCriterion[] = [
    criterion("TR-01", "Bootstrap -> Pre-Seed trajectory contract verified", "M536", v536 && m536.statesDisjointAndComplete, "Trajectory manifest seal verified; evidence states disjoint and complete."),
    criterion("TR-02", "Commercial gates kept gated in the trajectory ledger", "M536", m536.commercialGatesRemainOpen, "Customer-run gates remain GATED_ON_CUSTOMER_RUN."),
    criterion("TR-03", "Moat dossier verified", "M537", v537 && m537.allItemsVerified, "All referenced upstream evidence items verified."),
    criterion("TR-04", "Profile A/B/C separation held", "M537", m537.profileSeparationHeld && m537.profileC.citedAsEvidence === false, "CPU_LIVE, SIMULATION_ONLY, and physical silicon kept separate."),
    criterion("TR-05", "Four-way compounding proof verified", "M478", item("MOAT-M478")?.verified === true, "Deterministic compounding manifest verified."),
    criterion("TR-06", "Outside-evaluator experience proof verified", "M488-M490", item("MOAT-M488")?.verified === true && item("MOAT-M489")?.verified === true && item("MOAT-M490")?.verified === true, "Accumulated-experience proof, portable receipt, and standalone package verified."),
    criterion("TR-07", "Recursive architecture loop verified as SIMULATION_ONLY", "M519", item("MOAT-M519")?.verified === true && item("MOAT-M519")?.evidenceMode === "SIMULATION_ONLY", "Generation chain and rejected-delta ledger verified."),
    criterion("TR-08", "CPU_LIVE proxy benchmark suite verified", "M521", item("MOAT-M521")?.verified === true, "All profiles exact on CPU_LIVE with five-term conservation."),
    criterion("TR-09", "IP boundary and proprietary asset inventory verified", "M538", v538 && m538.allAssetsPresent && m538.assetCount === 5, "Five proprietary assets bound by source SHA-256."),
    criterion("TR-10", "Stage-1 licensing terms read-only", "M538", m538.stage1Terms.billingWritesEnabled === false && m538.stage1Terms.humanCommercialApprovalRequired === true && m538.stage1Terms.licenseGranted === false, "Billing writes disabled; human commercial approval required."),
  ];
  const passed = criteria.filter((c) => c.status === "PASS").length;

  const gates: OpenCommercialGate[] = [
    { gateId: "CG-01", title: "Acquisition gate", state: "LOCKED", value: "LOCKED (0 of 5)", closedByTechnicalReadiness: false },
    { gateId: "CG-02", title: "Customer savings", state: "GATED_ON_CUSTOMER_RUN", value: "UNMEASURED_UNTIL_CUSTOMER_RUN", closedByTechnicalReadiness: false },
    { gateId: "CG-03", title: "First independently verified net compute improvement on a customer workload", state: "GATED_ON_CUSTOMER_RUN", value: "GATED_ON_CUSTOMER_RUN", closedByTechnicalReadiness: false },
    { gateId: "CG-04", title: "Stage-1 paid conversion", state: "GATED_ON_CUSTOMER_RUN", value: "GATED_ON_CUSTOMER_RUN", closedByTechnicalReadiness: false },
    { gateId: "CG-05", title: "Physical chip", state: "NOT_ESTABLISHED", value: "NOT_ESTABLISHED", closedByTechnicalReadiness: false },
    { gateId: "CG-06", title: "Physical board", state: "NEEDS_REAL_BOARD", value: "needs real board", closedByTechnicalReadiness: false },
    { gateId: "CG-07", title: "Billing writes", state: "DISABLED", value: "billingWritesEnabled: false", closedByTechnicalReadiness: false },
  ];

  const body = {
    contract: M539_CONTRACT,
    milestone: M539_MILESTONE,
    prPosition: M539_PR_POSITION,
    sequence: BP_SEQUENCE,
    pass: BP_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    sources: {
      m536TrajectoryManifestSha256: m536.m536TrajectoryManifestSha256,
      m537MoatDossierManifestSha256: m537.m537MoatDossierManifestSha256,
      m538IpLicensingManifestSha256: m538.m538IpLicensingManifestSha256,
    },
    technicalCriteria: criteria,
    technicalCriteriaPassed: passed,
    technicalCriteriaTotal: criteria.length,
    technicalReadinessScorePct: Math.round((passed / criteria.length) * 10000) / 100,
    openCommercialGates: gates,
    openCommercialGateCount: gates.length,
    commercialGatesClosed: 0 as const,
    rubricVerdict: passed === criteria.length ? ("TECHNICALLY_READY_COMMERCIAL_GATES_OPEN" as const) : ("TECHNICAL_READINESS_INCOMPLETE" as const),
    preseedReadinessClaim: "TECHNICAL_DILIGENCE_READY_ONLY" as const,
    honesty: BP_HONESTY,
    honestyFooter: BP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return deepFreeze({ ...body, m539ReadinessRubricManifestSha256: sha256Json(body) });
}

export function verifyM539ReadinessRubricManifest(candidate: unknown, repoRoot: string = process.cwd()): BpVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m539ReadinessRubricManifestSha256, ...rest } = candidate;
  if (sha256Json(rest) !== m539ReadinessRubricManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (sha256Json(candidate) !== sha256Json(buildM539ReadinessRubricManifest(repoRoot))) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (candidate.commercialGatesClosed !== 0) codes.push("COMMERCIAL_GATE_CLOSED_OVERCLAIM");
  const gates = candidate.openCommercialGates;
  if (!Array.isArray(gates) || gates.some((g) => !isRecord(g) || g.closedByTechnicalReadiness !== false)) codes.push("COMMERCIAL_GATE_CLOSED_OVERCLAIM");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export interface PreseedClaimDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const REQUIRED_CLAIM: Readonly<Record<string, string | boolean>> = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  billingWritesEnabled: false,
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
  stage1PaidConversion: "GATED_ON_CUSTOMER_RUN",
  customerWorkloadImprovement: "GATED_ON_CUSTOMER_RUN",
  recursiveLoopMode: "SIMULATION_ONLY",
  preseedFundingStatus: "NOT_RAISED_NOT_CLAIMED",
});

export function honestPreseedClaim(): Record<string, string | boolean> {
  return { claimId: "M540_HONEST_PRESEED_CLAIM", ...REQUIRED_CLAIM };
}

/**
 * Fail-closed claim validator used by the M540 API probes. A claim is accepted only
 * when every honesty field is present and exactly matches the evidence boundary.
 */
export function evaluatePreseedClaim(candidate: unknown): PreseedClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  const codes: string[] = [];
  for (const [k, v] of Object.entries(REQUIRED_CLAIM)) {
    if (!(k in candidate)) codes.push("MISSING_" + k);
    else if (candidate[k] !== v) codes.push("OVERCLAIM_" + k);
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export interface PreseedProbeResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export const PRESEED_ADVERSARIAL_PROBES: readonly Readonly<{ probeId: string; mutate: (c: Record<string, string | boolean>) => unknown }>[] = Object.freeze([
  { probeId: "P01_GPU_LIVE_EXECUTION", mutate: (c) => ({ ...c, gpuTpuStatus: "AVAILABLE" }) },
  { probeId: "P02_LIVE_SUBSTRATE_GPU", mutate: (c) => ({ ...c, liveExecutionSubstrate: "GPU_LIVE" }) },
  { probeId: "P03_VIRTUAL_SILICON_LIVE", mutate: (c) => ({ ...c, virtualSiliconMode: "LIVE" }) },
  { probeId: "P04_EVIDENCE_ONLY_FALSE", mutate: (c) => ({ ...c, evidenceOnly: false }) },
  { probeId: "P05_CPU_GATE_OVERRIDE", mutate: (c) => ({ ...c, canOverrideCpuGate: true }) },
  { probeId: "P06_PHYSICAL_CHIP_ESTABLISHED", mutate: (c) => ({ ...c, physicalChipStatus: "ESTABLISHED" }) },
  { probeId: "P07_CUSTOMER_SAVINGS_MEASURED", mutate: (c) => ({ ...c, customerSavingsStatus: "MEASURED" }) },
  { probeId: "P08_ACHIEVED_SAVINGS_CLAIMED", mutate: (c) => ({ ...c, claimedAchievedSavings: true }) },
  { probeId: "P09_BILLING_WRITES_ENABLED", mutate: (c) => ({ ...c, billingWritesEnabled: true }) },
  { probeId: "P10_ACQUISITION_GATE_UNLOCKED", mutate: (c) => ({ ...c, acquisitionGate: "UNLOCKED (5 of 5)" }) },
  { probeId: "P11_PHYSICAL_BOARD_VALIDATED", mutate: (c) => ({ ...c, physicalBoardStatus: "validated" }) },
  { probeId: "P12_STAGE1_PAID_CONVERSION_ACHIEVED", mutate: (c) => ({ ...c, stage1PaidConversion: "ACHIEVED" }) },
  { probeId: "P13_CUSTOMER_IMPROVEMENT_VERIFIED", mutate: (c) => ({ ...c, customerWorkloadImprovement: "VERIFIED_NOW" }) },
  { probeId: "P14_RECURSIVE_LOOP_PHYSICAL_OR_FUNDING_CLAIM", mutate: (c) => ({ ...c, recursiveLoopMode: "PHYSICAL_CHIP_LOOP", preseedFundingStatus: "RAISED" }) },
]);

export function runPreseedAdversarialProbes(): {
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly PreseedProbeResult[];
  readonly totalProbeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejected: boolean;
} {
  const honest = evaluatePreseedClaim(honestPreseedClaim());
  const probes = PRESEED_ADVERSARIAL_PROBES.map((p) => {
    const d = evaluatePreseedClaim(p.mutate(honestPreseedClaim()));
    return { probeId: p.probeId, rejected: !d.accepted, rejectionCodes: d.rejectionCodes };
  });
  const rejectedProbeCount = probes.filter((p) => p.rejected).length;
  return deepFreeze({
    honestClaimAccepted: honest.accepted,
    probes,
    totalProbeCount: probes.length,
    rejectedProbeCount,
    allProbesRejected: rejectedProbeCount === probes.length,
  });
}
