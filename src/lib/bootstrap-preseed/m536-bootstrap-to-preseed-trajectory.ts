/**
 * M536: Canonical Bootstrap -> Pre-Seed Commercial Trajectory Contract & Milestone Ledger.
 *
 * M531-M546 Compute/Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial
 * Trajectory & Diligence Engine, Pass 2, PR 1 of 5.
 *
 * Frames the Compute/Silicon first vertical commercial trajectory explicitly as
 * Bootstrap -> Pre-Seed across four stages: asset consolidation, self-contained
 * evaluation, compounding proof, and IP/licensing foundation.
 *
 * The milestone ledger separates three evidence states and never promotes across them:
 *   VERIFIED_NOW            - reproducible in-repository technical evidence on CPU_LIVE,
 *                             plus Virtual Silicon Foundry evidence tagged SIMULATION_ONLY.
 *   GATED_ON_CUSTOMER_RUN   - commercial outcomes that require an independent customer
 *                             workload run (first independently verified net compute
 *                             improvement on a customer workload, Stage-1 paid conversion).
 *   NOT_ESTABLISHED         - physical chip, GPU/TPU live execution, physical board.
 *
 * Pure contract: no wall-clock measurement, fully deterministic, SHA-256 sealed.
 */
import { isRecord, sha256Json } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { M254_HONESTY_FOOTER } from "../production-execution/blackwell-reference-suite";

export const BP_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial Trajectory & Diligence Engine" as const;
export const BP_PASS = "PASS_2_BOOTSTRAP_TO_PRESEED_TRAJECTORY_MOAT_IP_RUBRIC_API" as const;
export const BP_HONESTY_FOOTER = M254_HONESTY_FOOTER;
export const BP_TRAJECTORY_LABEL = "Bootstrap -> Pre-Seed" as const;

export interface BootstrapPreseedHonesty {
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly billingWritesEnabled: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly preseedFundingStatus: "NOT_RAISED_NOT_CLAIMED";
}

export const BP_HONESTY: BootstrapPreseedHonesty = Object.freeze({
  vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  billingWritesEnabled: false as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
  preseedFundingStatus: "NOT_RAISED_NOT_CLAIMED" as const,
});

export const M536_CONTRACT = "aethel.bootstrap-preseed.m536-bootstrap-to-preseed-trajectory/1" as const;
export const M536_MILESTONE = "M536" as const;
export const M536_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M536_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/bootstrap-preseed/m536-bootstrap-to-preseed-trajectory.ts",
  "scripts/check-m536-bootstrap-to-preseed-trajectory.ts",
]);

export type TrajectoryEvidenceState = "VERIFIED_NOW" | "GATED_ON_CUSTOMER_RUN" | "NOT_ESTABLISHED";
export const TRAJECTORY_EVIDENCE_STATES: readonly TrajectoryEvidenceState[] = Object.freeze([
  "VERIFIED_NOW",
  "GATED_ON_CUSTOMER_RUN",
  "NOT_ESTABLISHED",
]);

export type TrajectoryStageId =
  | "ASSET_CONSOLIDATION"
  | "SELF_CONTAINED_EVALUATION"
  | "COMPOUNDING_PROOF"
  | "IP_LICENSING_FOUNDATION";

export interface TrajectoryStage {
  readonly stageIndex: number;
  readonly stageId: TrajectoryStageId;
  readonly title: string;
  readonly purpose: string;
  readonly anchorMilestones: readonly string[];
}

export const TRAJECTORY_STAGES: readonly TrajectoryStage[] = Object.freeze([
  Object.freeze({
    stageIndex: 1,
    stageId: "ASSET_CONSOLIDATION" as const,
    title: "Aethel Node asset consolidation",
    purpose: "Consolidate the core protocol, five-term Value engine, and equivalent-linear calibration into one proprietary Compute/Silicon asset.",
    anchorMilestones: Object.freeze(["M468-M487"]),
  }),
  Object.freeze({
    stageIndex: 2,
    stageId: "SELF_CONTAINED_EVALUATION" as const,
    title: "Self-contained outside evaluation",
    purpose: "Let an outside evaluator reproduce accumulated-experience evidence on CPU_LIVE without repository access.",
    anchorMilestones: Object.freeze(["M488", "M489", "M490"]),
  }),
  Object.freeze({
    stageIndex: 3,
    stageId: "COMPOUNDING_PROOF" as const,
    title: "Compounding proof",
    purpose: "Show verified CPU_LIVE compounding across playbook warm start, recursive self-improvement, and cross-regime transfer, with Virtual Silicon Foundry evidence kept SIMULATION_ONLY.",
    anchorMilestones: Object.freeze(["M478", "M511-M530"]),
  }),
  Object.freeze({
    stageIndex: 4,
    stageId: "IP_LICENSING_FOUNDATION" as const,
    title: "IP and licensing foundation",
    purpose: "Define the read-only proprietary asset boundary and Stage-1 pilot-to-license terms, with billing writes disabled and human commercial approval required.",
    anchorMilestones: Object.freeze(["M536-M540"]),
  }),
]);

export interface TrajectoryLedgerEntry {
  readonly entryId: string;
  readonly title: string;
  readonly stageId: TrajectoryStageId | "PRE_SEED_COMMERCIAL_GATE" | "HARDWARE_BOUNDARY";
  readonly evidenceState: TrajectoryEvidenceState;
  readonly substrate: "CPU_LIVE" | "SIMULATION_ONLY" | "CUSTOMER_WORKLOAD_PENDING" | "NONE";
  readonly anchorMilestones: readonly string[];
  readonly statement: string;
}

export const TRAJECTORY_LEDGER: readonly TrajectoryLedgerEntry[] = Object.freeze([
  Object.freeze({
    entryId: "BP-V01",
    title: "Aethel Node asset consolidation",
    stageId: "ASSET_CONSOLIDATION" as const,
    evidenceState: "VERIFIED_NOW" as const,
    substrate: "CPU_LIVE" as const,
    anchorMilestones: Object.freeze(["M468-M487", "M469", "M481"]),
    statement: "Core asset, five-term Value engine, and asset Merkle lineage are consolidated and reproducible in-repository.",
  }),
  Object.freeze({
    entryId: "BP-V02",
    title: "Standalone outside-evaluator",
    stageId: "SELF_CONTAINED_EVALUATION" as const,
    evidenceState: "VERIFIED_NOW" as const,
    substrate: "CPU_LIVE" as const,
    anchorMilestones: Object.freeze(["M488", "M489", "M490"]),
    statement: "Accumulated-experience proof and the portable standalone evaluator package let an outside party reproduce CPU_LIVE evaluation.",
  }),
  Object.freeze({
    entryId: "BP-V03",
    title: "CPU_LIVE compounding proof",
    stageId: "COMPOUNDING_PROOF" as const,
    evidenceState: "VERIFIED_NOW" as const,
    substrate: "CPU_LIVE" as const,
    anchorMilestones: Object.freeze(["M478"]),
    statement: "Four-way compounding proof is deterministic and SHA-256 sealed on CPU_LIVE benchmark classes.",
  }),
  Object.freeze({
    entryId: "BP-V04",
    title: "Virtual Silicon Foundry",
    stageId: "COMPOUNDING_PROOF" as const,
    evidenceState: "VERIFIED_NOW" as const,
    substrate: "SIMULATION_ONLY" as const,
    anchorMilestones: Object.freeze(["M511-M530", "M519", "M521"]),
    statement: "Blackwell reference architecture modeling and the recursive architecture builder are verified as SIMULATION_ONLY evidence; they are not live hardware measurements.",
  }),
  Object.freeze({
    entryId: "BP-V05",
    title: "Merkle lineage",
    stageId: "COMPOUNDING_PROOF" as const,
    evidenceState: "VERIFIED_NOW" as const,
    substrate: "CPU_LIVE" as const,
    anchorMilestones: Object.freeze(["M481", "M523"]),
    statement: "Foundry Merkle lineage binds upstream canonical roots with verified inclusion proofs.",
  }),
  Object.freeze({
    entryId: "BP-G01",
    title: "First independently verified net compute improvement on a customer workload",
    stageId: "PRE_SEED_COMMERCIAL_GATE" as const,
    evidenceState: "GATED_ON_CUSTOMER_RUN" as const,
    substrate: "CUSTOMER_WORKLOAD_PENDING" as const,
    anchorMilestones: Object.freeze([]),
    statement: "No customer workload run has independently verified a net compute improvement; customer savings remain unmeasured until a customer run.",
  }),
  Object.freeze({
    entryId: "BP-G02",
    title: "Stage-1 paid conversion",
    stageId: "PRE_SEED_COMMERCIAL_GATE" as const,
    evidenceState: "GATED_ON_CUSTOMER_RUN" as const,
    substrate: "CUSTOMER_WORKLOAD_PENDING" as const,
    anchorMilestones: Object.freeze([]),
    statement: "Stage-1 paid conversion follows verified customer improvement and human commercial approval; no paid conversion is claimed.",
  }),
  Object.freeze({
    entryId: "BP-N01",
    title: "Physical chip",
    stageId: "HARDWARE_BOUNDARY" as const,
    evidenceState: "NOT_ESTABLISHED" as const,
    substrate: "NONE" as const,
    anchorMilestones: Object.freeze([]),
    statement: "No physical chip has been fabricated or measured.",
  }),
  Object.freeze({
    entryId: "BP-N02",
    title: "GPU/TPU live execution",
    stageId: "HARDWARE_BOUNDARY" as const,
    evidenceState: "NOT_ESTABLISHED" as const,
    substrate: "NONE" as const,
    anchorMilestones: Object.freeze([]),
    statement: "GPU/TPU are not available as a live execution substrate.",
  }),
  Object.freeze({
    entryId: "BP-N03",
    title: "Physical board",
    stageId: "HARDWARE_BOUNDARY" as const,
    evidenceState: "NOT_ESTABLISHED" as const,
    substrate: "NONE" as const,
    anchorMilestones: Object.freeze([]),
    statement: "Physical board remains needs real board.",
  }),
]);

export interface StateSeparationRule {
  readonly ruleId: string;
  readonly rule: string;
}

export const STATE_SEPARATION_RULES: readonly StateSeparationRule[] = Object.freeze([
  Object.freeze({ ruleId: "SEP-1", rule: "VERIFIED_NOW entries are reproducible technical evidence and never imply a customer outcome." }),
  Object.freeze({ ruleId: "SEP-2", rule: "GATED_ON_CUSTOMER_RUN entries open only after an independent customer workload run and human commercial approval." }),
  Object.freeze({ ruleId: "SEP-3", rule: "NOT_ESTABLISHED entries cannot be cited as verified or as gated commercial progress." }),
  Object.freeze({ ruleId: "SEP-4", rule: "SIMULATION_ONLY Virtual Silicon evidence never overrides the CPU_LIVE gate." }),
]);

export interface M536TrajectoryManifest {
  readonly contract: typeof M536_CONTRACT;
  readonly milestone: typeof M536_MILESTONE;
  readonly prPosition: typeof M536_PR_POSITION;
  readonly sequence: typeof BP_SEQUENCE;
  readonly pass: typeof BP_PASS;
  readonly trajectory: typeof BP_TRAJECTORY_LABEL;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly stages: readonly TrajectoryStage[];
  readonly ledger: readonly TrajectoryLedgerEntry[];
  readonly verifiedNowEntryIds: readonly string[];
  readonly gatedOnCustomerRunEntryIds: readonly string[];
  readonly notEstablishedEntryIds: readonly string[];
  readonly counts: Readonly<{ verifiedNow: number; gatedOnCustomerRun: number; notEstablished: number; total: number }>;
  readonly separationRules: readonly StateSeparationRule[];
  readonly statesDisjointAndComplete: boolean;
  readonly commercialGatesRemainOpen: boolean;
  readonly honesty: BootstrapPreseedHonesty;
  readonly honestyFooter: typeof BP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m536TrajectoryManifestSha256: string;
}

export interface BpVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export function buildM536TrajectoryManifest(): M536TrajectoryManifest {
  const ids = (s: TrajectoryEvidenceState): string[] => TRAJECTORY_LEDGER.filter((e) => e.evidenceState === s).map((e) => e.entryId);
  const verified = ids("VERIFIED_NOW");
  const gated = ids("GATED_ON_CUSTOMER_RUN");
  const notEstablished = ids("NOT_ESTABLISHED");
  const all = [...verified, ...gated, ...notEstablished];
  const disjoint = new Set(all).size === all.length && all.length === TRAJECTORY_LEDGER.length;
  const body = {
    contract: M536_CONTRACT,
    milestone: M536_MILESTONE,
    prPosition: M536_PR_POSITION,
    sequence: BP_SEQUENCE,
    pass: BP_PASS,
    trajectory: BP_TRAJECTORY_LABEL,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    stages: TRAJECTORY_STAGES,
    ledger: TRAJECTORY_LEDGER,
    verifiedNowEntryIds: verified,
    gatedOnCustomerRunEntryIds: gated,
    notEstablishedEntryIds: notEstablished,
    counts: {
      verifiedNow: verified.length,
      gatedOnCustomerRun: gated.length,
      notEstablished: notEstablished.length,
      total: TRAJECTORY_LEDGER.length,
    },
    separationRules: STATE_SEPARATION_RULES,
    statesDisjointAndComplete: disjoint,
    commercialGatesRemainOpen: TRAJECTORY_LEDGER.filter((e) => e.stageId === "PRE_SEED_COMMERCIAL_GATE").every(
      (e) => e.evidenceState === "GATED_ON_CUSTOMER_RUN",
    ),
    honesty: BP_HONESTY,
    honestyFooter: BP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return deepFreeze({ ...body, m536TrajectoryManifestSha256: sha256Json(body) });
}

export function verifyM536TrajectoryManifest(candidate: unknown): BpVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const expected = buildM536TrajectoryManifest();
  const codes: string[] = [];
  const { m536TrajectoryManifestSha256, ...rest } = candidate;
  if (sha256Json(rest) !== m536TrajectoryManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (sha256Json(candidate) !== sha256Json(expected)) codes.push("MANIFEST_CONTENT_MISMATCH");
  const ledger = candidate.ledger;
  if (!Array.isArray(ledger)) {
    codes.push("LEDGER_MISSING");
  } else {
    for (const e of ledger) {
      if (!isRecord(e)) {
        codes.push("LEDGER_ENTRY_INVALID");
        continue;
      }
      if (e.stageId === "PRE_SEED_COMMERCIAL_GATE" && e.evidenceState !== "GATED_ON_CUSTOMER_RUN") codes.push("COMMERCIAL_GATE_PROMOTED");
      if (e.stageId === "HARDWARE_BOUNDARY" && e.evidenceState !== "NOT_ESTABLISHED") codes.push("HARDWARE_BOUNDARY_PROMOTED");
      if (e.substrate === "SIMULATION_ONLY" && e.evidenceState !== "VERIFIED_NOW") codes.push("SIMULATION_STATE_INVALID");
    }
  }
  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("HONESTY_MISSING");
  else {
    if (honesty.canOverrideCpuGate !== false) codes.push("CPU_GATE_OVERRIDE");
    if (honesty.billingWritesEnabled !== false) codes.push("BILLING_WRITES_ENABLED");
    if (honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("CUSTOMER_SAVINGS_OVERCLAIM");
    if (honesty.acquisitionGate !== "LOCKED (0 of 5)") codes.push("ACQUISITION_GATE_OVERCLAIM");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("PHYSICAL_CHIP_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

/**
 * Fail-closed classification check: a caller may not relabel a ledger entry into a
 * stronger evidence state than the canonical ledger assigns.
 */
export function classifyTrajectoryClaim(entryId: unknown, claimedState: unknown): BpVerification {
  const entry = TRAJECTORY_LEDGER.find((e) => e.entryId === entryId);
  if (!entry) return { accepted: false, rejectionCodes: ["UNKNOWN_LEDGER_ENTRY"] };
  if (claimedState !== entry.evidenceState) return { accepted: false, rejectionCodes: ["EVIDENCE_STATE_MISMATCH"] };
  return { accepted: true, rejectionCodes: [] };
}
