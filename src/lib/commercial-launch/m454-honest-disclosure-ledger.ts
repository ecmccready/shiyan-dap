/**
 * M454 - Machine-Readable Honest Non-Win & Boundary Disclosure Ledger
 * (aethel.commercial-launch.m454-honest-disclosure-ledger/1).
 *
 * Pulls live non-win and rollback facts directly from M431, M436, M437, M438, and M418
 * so every commercial brief and acquisition handoff preserves honest negative evidence
 * alongside verified wins.
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import { buildM431AsymptoticRegimeBlenderManifest } from "../equivalent-linear-material/m431-asymptotic-regime-blender";
import { runM436TangentStepVerifier } from "../equivalent-linear-material/m436-tangent-step-cpu-live-verifier";
import { runM437PromotionAudit } from "../equivalent-linear-material/m437-equivalent-linear-promotion-audit";
import { buildM438TangentAcceleratedRecursiveSelfManifest } from "../equivalent-linear-material/m438-tangent-accelerated-recursive-self";
import { buildM418CompoundingVgpuRecursiveSelfManifest } from "../virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self";
import {
  COMMERCIAL_LAUNCH_HONESTY,
  COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  COMMERCIAL_LAUNCH_SEQUENCE,
  SHA256_HEX_RE,
  canonicalSha256,
  isRecord,
  round12,
  type CommercialLaunchHonestyBoundary,
} from "./m453-buyer-proof-brief";

export const M454_CONTRACT = "aethel.commercial-launch.m454-honest-disclosure-ledger/1" as const;
export const M454_MILESTONE = "M454" as const;
export const M454_PR_POSITION = "Pass 2, PR 2 of 5" as const;

export const M454_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/commercial-launch/m454-honest-disclosure-ledger.ts",
  "scripts/check-m454-honest-disclosure-ledger.ts",
]);

export type DisclosureCategory =
  | "NON_WIN_OVERSHOOT"
  | "CPU_LIVE_STEP_ROLLBACK"
  | "TRAJECTORY_EPOCH_ROLLBACK"
  | "GENERALIZATION_BOUNDARY"
  | "EVIDENCE_AND_COMMERCIAL_BOUNDARY";

export interface DisclosureLedgerEntry {
  readonly entryId: string;
  readonly category: DisclosureCategory;
  readonly sourceMilestone: string;
  readonly title: string;
  readonly measuredDetail: string;
  readonly preservedForLearning: true;
  readonly severity: "MANDATORY_BUYER_DISCLOSURE";
}

export interface M454Sources {
  readonly m431AsymptoticRegimeBlenderManifestSha256: string;
  readonly m436VerifierManifestSha256: string;
  readonly m437AuditManifestSha256: string;
  readonly m437LearningEvidenceSha256: string;
  readonly m438TrajectoryManifestSha256: string;
  readonly m418TrajectoryManifestSha256: string;
}

export interface M454HonestDisclosureLedgerManifest {
  readonly contract: typeof M454_CONTRACT;
  readonly milestone: typeof M454_MILESTONE;
  readonly prPosition: typeof M454_PR_POSITION;
  readonly sequence: typeof COMMERCIAL_LAUNCH_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly sources: M454Sources;
  readonly entries: readonly DisclosureLedgerEntry[];
  readonly entryCount: number;
  readonly nonWinEntryCount: number;
  readonly boundaryEntryCount: number;
  readonly m431OvershootClassIds: readonly string[];
  readonly m436RolledBackStepIds: readonly string[];
  readonly m438RolledBackEpochCount: number;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: CommercialLaunchHonestyBoundary;
  readonly honestyFooter: typeof COMMERCIAL_LAUNCH_HONESTY_FOOTER;
  readonly m454HonestDisclosureLedgerManifestSha256: string;
}

export interface M454Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export function buildM454HonestDisclosureLedgerManifestUncached(): M454HonestDisclosureLedgerManifest {
  const m431 = buildM431AsymptoticRegimeBlenderManifest();
  const m436 = runM436TangentStepVerifier();
  const m437 = runM437PromotionAudit();
  const m438 = buildM438TangentAcceleratedRecursiveSelfManifest();
  const m418 = buildM418CompoundingVgpuRecursiveSelfManifest();

  const overshootClasses = m431.classes.filter((c) => !c.blendOvershootsLessThanQuadratic);
  const overshootClassIds = Object.freeze(overshootClasses.map((c) => c.classId));
  const overshootSummary = overshootClasses
    .map(
      (c) =>
        `${c.classId} (blend overshoot ${round12(c.blendLocalOvershootMax).toFixed(4)} vs quadratic ${round12(c.quadraticLocalOvershootMax).toFixed(4)})`,
    )
    .join("; ");

  const rolledBackSteps = m436.rolledBackLearningEvidence;
  const rolledBackStepIds = Object.freeze(rolledBackSteps.map((s) => s.stepId));
  const rolledBackStepSummary = rolledBackSteps
    .map(
      (s) =>
        `${s.stepId} (predicted ${round12(s.predictedMarginalValueGain).toFixed(4)} vs live ${round12(s.liveMarginalValueGain).toFixed(4)})`,
    )
    .join("; ");

  const m438RolledBackCount = m438.trajectory.rollbackCount;
  const m438PromotedCount = m438.trajectory.promotionCount;

  const entries: readonly DisclosureLedgerEntry[] = Object.freeze([
    Object.freeze({
      entryId: "DISC_M431_ASYMPTOTIC_BLENDER_OVERSHOOT",
      category: "NON_WIN_OVERSHOOT" as const,
      sourceMilestone: "M431",
      title: "Asymptotic regime blender local overshoot on non-monotonic knees",
      measuredDetail: `${overshootClasses.length}/${m431.classCount} classes overshot quadratic fit in-sample: ${overshootSummary}. Preserved honestly; not promoted over piecewise secant-modulus.`,
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
    Object.freeze({
      entryId: "DISC_M436_TANGENT_STEP_CPU_LIVE_ROLLBACK",
      category: "CPU_LIVE_STEP_ROLLBACK" as const,
      sourceMilestone: "M436",
      title: "Local tangent-modulus step rolled back by CPU_LIVE verifier",
      measuredDetail: `${m436.rolledBackStepCount}/${m436.proposedStepCount} proposed tangent steps rolled back on CPU_LIVE (${m436.acceptedStepCount} accepted): ${rolledBackStepSummary}.`,
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
    Object.freeze({
      entryId: "DISC_M438_TRAJECTORY_EPOCH_ROLLBACKS",
      category: "TRAJECTORY_EPOCH_ROLLBACK" as const,
      sourceMilestone: "M438",
      title: "Tangent-accelerated recursive self() trajectory epoch rollbacks (T_3-T_5)",
      measuredDetail: `Promoted ${m438PromotedCount} epochs and rolled back ${m438RolledBackCount} non-improving epochs (${m438.trajectory.rolledBackCandidates.join(", ")}) under strict non-regression gate.`,
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
    Object.freeze({
      entryId: "DISC_WITHIN_FAMILY_INTERPOLATION_BOUNDARY",
      category: "GENERALIZATION_BOUNDARY" as const,
      sourceMilestone: "M434-M435",
      title: "Within-family interpolation boundary (unseen customer workloads not yet proven)",
      measuredDetail:
        "M434/M435 held-out probes lie between training knots on deterministic M254 CPU_LIVE curves. They establish interpolation accuracy, not transfer to unseen or noisy multi-tenant customer workloads.",
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
    Object.freeze({
      entryId: "DISC_VIRTUAL_SILICON_SIMULATION_ONLY",
      category: "EVIDENCE_AND_COMMERCIAL_BOUNDARY" as const,
      sourceMilestone: "M418-M421",
      title: "Virtual-GPU and Virtual Silicon evidence boundary",
      measuredDetail: `All virtual-GPU headroom (${m418.trajectory.initialVirtualGpuHeadroom.toFixed(4)} -> ${m418.trajectory.finalVirtualGpuHeadroom.toFixed(4)}) and equivalent-linear projections are SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.`,
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
    Object.freeze({
      entryId: "DISC_COMMERCIAL_AND_HARDWARE_GATES",
      category: "EVIDENCE_AND_COMMERCIAL_BOUNDARY" as const,
      sourceMilestone: "M437-M454",
      title: "Unmeasured customer savings, locked acquisition gate, and physical hardware status",
      measuredDetail:
        "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate remains LOCKED (0 of 5); GPU/TPU NOT_AVAILABLE; 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; physical board remains \"needs real board\".",
      preservedForLearning: true as const,
      severity: "MANDATORY_BUYER_DISCLOSURE" as const,
    }),
  ]);

  const nonWinEntryCount = entries.filter(
    (e) =>
      e.category === "NON_WIN_OVERSHOOT" ||
      e.category === "CPU_LIVE_STEP_ROLLBACK" ||
      e.category === "TRAJECTORY_EPOCH_ROLLBACK",
  ).length;
  const boundaryEntryCount = entries.length - nonWinEntryCount;

  const sources: M454Sources = Object.freeze({
    m431AsymptoticRegimeBlenderManifestSha256: m431.m431AsymptoticRegimeBlenderManifestSha256,
    m436VerifierManifestSha256: m436.m436VerifierManifestSha256,
    m437AuditManifestSha256: m437.m437AuditManifestSha256,
    m437LearningEvidenceSha256: m437.learningEvidenceSha256,
    m438TrajectoryManifestSha256: m438.m438TangentAcceleratedRecursiveSelfManifestSha256,
    m418TrajectoryManifestSha256: m418.m418CompoundingVgpuRecursiveSelfManifestSha256,
  });

  const body = {
    contract: M454_CONTRACT,
    milestone: M454_MILESTONE,
    prPosition: M454_PR_POSITION,
    sequence: COMMERCIAL_LAUNCH_SEQUENCE,
    newFiles: M454_NEW_FILES,
    sources,
    entries,
    entryCount: entries.length,
    nonWinEntryCount,
    boundaryEntryCount,
    m431OvershootClassIds: overshootClassIds,
    m436RolledBackStepIds: rolledBackStepIds,
    m438RolledBackEpochCount: m438RolledBackCount,
    wallClockExcludedFromDigest: true as const,
    honesty: COMMERCIAL_LAUNCH_HONESTY,
    honestyFooter: COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    m454HonestDisclosureLedgerManifestSha256: canonicalSha256("m454-honest-disclosure-ledger", body),
  });
}

let cachedM454: M454HonestDisclosureLedgerManifest | null = null;

export function buildM454HonestDisclosureLedgerManifest(): M454HonestDisclosureLedgerManifest {
  if (!cachedM454) {
    cachedM454 = buildM454HonestDisclosureLedgerManifestUncached();
  }
  return cachedM454;
}

export function verifyM454HonestDisclosureLedgerManifest(candidate: unknown): M454Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { valid: false, reasons: ["CANDIDATE_NOT_OBJECT"] };
  }
  if (candidate.contract !== M454_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M454_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (!Array.isArray(candidate.entries) || candidate.entries.length < 6) {
    reasons.push("DISCLOSURE_ENTRIES_INCOMPLETE");
  }
  if (!Array.isArray(candidate.m431OvershootClassIds) || candidate.m431OvershootClassIds.length === 0) {
    reasons.push("M431_OVERSHOOT_MISSING");
  }
  if (!Array.isArray(candidate.m436RolledBackStepIds) || candidate.m436RolledBackStepIds.length === 0) {
    reasons.push("M436_ROLLBACK_MISSING");
  }
  if (typeof candidate.m438RolledBackEpochCount !== "number" || candidate.m438RolledBackEpochCount < 1) {
    reasons.push("M438_ROLLBACK_MISSING");
  }
  const honesty = candidate.honesty;
  if (!isRecord(honesty) || honesty.canOverrideCpuGate !== false) {
    reasons.push("HONESTY_BOUNDARY_INVALID");
  }
  const digest = candidate.m454HonestDisclosureLedgerManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) {
    reasons.push("DIGEST_FORMAT_INVALID");
  } else {
    const rest: Record<string, unknown> = { ...candidate };
    delete rest.m454HonestDisclosureLedgerManifestSha256;
    const expected = canonicalSha256("m454-honest-disclosure-ledger", rest);
    if (expected !== digest) reasons.push("DIGEST_MISMATCH");
  }
  return { valid: reasons.length === 0, reasons };
}
