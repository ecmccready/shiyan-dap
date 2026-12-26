import {
  M473_CONTRACT,
  M473_HONESTY_FOOTER,
  M473_HONESTY_MARKERS,
  M473_PASS,
  M473_SEQUENCE,
  SHA256_HEX_RE,
  buildM473EvalSpecPack,
  canonicalSha256,
  isPlainRecord,
  verifyHonestyMarkers,
  verifyM473EvalSpecPack,
  type EvalHonestyMarkers,
} from "./m473-eval-spec";
import {
  M474_CONTRACT,
  runM474SelfContainedEval,
  verifyM474EvalRun,
} from "./m474-eval-runner";
import {
  M475_CONTRACT,
  buildM475EvalProofReceipt,
  verifyM475EvalProofReceipt,
  type M475EvalProofReceipt,
} from "./m475-eval-receipt";
import {
  M476_CONTRACT,
  auditPortableEvalReceipt,
  buildM476AuditorReport,
  verifyM476AuditorReport,
} from "./m476-auditor-verifier";

export const M477_CONTRACT = "aethel.aethel-asset.m477-eval-tamper-overclaim-gate/1" as const;
export const M477_MILESTONE = "M477" as const;
export const M477_PR_POSITION = "Pass 2, PR 5 of 5" as const;

export type EvalGateVerdict =
  | "PASS_2_EVAL_GATE_PASSED_FAIL_CLOSED"
  | "PASS_2_EVAL_GATE_FAILED";

export interface EvalTamperProbeResult {
  readonly probeId: string;
  readonly category: "CONTROL" | "TAMPER" | "OVERCLAIM";
  readonly description: string;
  readonly expectedRejected: boolean;
  readonly rejectedFailClosed: boolean;
  readonly expectedReason: string | null;
  readonly observedReasons: readonly string[];
  readonly probePassed: boolean;
}

export interface Pass2ArtifactLineage {
  readonly m473Contract: typeof M473_CONTRACT;
  readonly m473SpecPackSha256: string;
  readonly m473Valid: boolean;
  readonly m474Contract: typeof M474_CONTRACT;
  readonly m474EvalOutputSha256: string;
  readonly m474Valid: boolean;
  readonly m475Contract: typeof M475_CONTRACT;
  readonly m475ReceiptSha256: string;
  readonly m475MerkleRootSha256: string;
  readonly m475Valid: boolean;
  readonly m476Contract: typeof M476_CONTRACT;
  readonly m476AuditorReportSha256: string;
  readonly m476Valid: boolean;
}

export interface M477EvalGateManifest {
  readonly schemaVersion: "m477-eval-tamper-overclaim-gate-v1";
  readonly contract: typeof M477_CONTRACT;
  readonly milestone: typeof M477_MILESTONE;
  readonly sequence: typeof M473_SEQUENCE;
  readonly pass: typeof M473_PASS;
  readonly prPosition: typeof M477_PR_POSITION;
  readonly lineage: Pass2ArtifactLineage;
  readonly controlProbe: EvalTamperProbeResult;
  readonly adversarialProbes: readonly EvalTamperProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialRejectedCount: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly controlAccepted: boolean;
  readonly allPass2ArtifactsValid: boolean;
  readonly gateVerdict: EvalGateVerdict;
  readonly honesty: EvalHonestyMarkers;
  readonly honestyFooter: typeof M473_HONESTY_FOOTER;
  readonly evalGateManifestSha256: string;
}

export interface M477Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

function resealReceipt(mutated: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...mutated };
  delete copy.receiptSha256;
  return { ...copy, receiptSha256: canonicalSha256(copy) };
}

interface ProbeSpec {
  readonly probeId: string;
  readonly category: "CONTROL" | "TAMPER" | "OVERCLAIM";
  readonly description: string;
  readonly expectedRejected: boolean;
  readonly expectedReason: string | null;
  readonly mutate: (receipt: M475EvalProofReceipt) => Record<string, unknown>;
}

function buildProbeSpecs(): readonly ProbeSpec[] {
  return [
    {
      probeId: "ADV477_01",
      category: "TAMPER",
      description: "Mutated overall equivalent-linear RMSE in receipt summary",
      expectedRejected: true,
      expectedReason: "RECEIPT_DIGEST_MISMATCH",
      mutate: (r) => ({
        ...r,
        summary: { ...r.summary, overallEquivalentLinearRmse: 0.0001 },
      }),
    },
    {
      probeId: "ADV477_02",
      category: "TAMPER",
      description: "Mutated memory-hierarchy class RMSE (resealed receipt digest)",
      expectedRejected: true,
      expectedReason: "CLASS_LEAF_BINDING_MISMATCH:memory-hierarchy",
      mutate: (r) =>
        resealReceipt({
          ...r,
          classResults: r.classResults.map((c) =>
            c.classId === "memory-hierarchy" ? { ...c, equivalentLinearRmse: 0.5 } : c,
          ),
        }),
    },
    {
      probeId: "ADV477_03",
      category: "TAMPER",
      description: "Forged held-out Kendall tau-b rank score (resealed receipt digest)",
      expectedRejected: true,
      expectedReason: "SUMMARY_RANK_TAU_INCONSISTENCY",
      mutate: (r) =>
        resealReceipt({
          ...r,
          summary: { ...r.summary, secantHeldOutKendallTau: 0.99 },
        }),
    },
    {
      probeId: "ADV477_04",
      category: "TAMPER",
      description: "Forged aggregate five-term Value score (resealed receipt digest)",
      expectedRejected: true,
      expectedReason: "AGGREGATE_FIVE_TERM_VALUE_INCONSISTENCY",
      mutate: (r) =>
        resealReceipt({
          ...r,
          summary: { ...r.summary, aggregateFiveTermValueScore: 999.99 },
        }),
    },
    {
      probeId: "ADV477_05",
      category: "OVERCLAIM",
      description: "Injected live accelerator substrate claim (resealed receipt digest)",
      expectedRejected: true,
      expectedReason: "INVALID_LIVE_SUBSTRATE",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, liveExecutionSubstrate: "GPU_LIVE" },
        }),
    },
    {
      probeId: "ADV477_06",
      category: "OVERCLAIM",
      description: "Overclaimed hardware-measured projection mode instead of SIMULATION_ONLY",
      expectedRejected: true,
      expectedReason: "PROJECTION_MODE_NOT_SIMULATION_ONLY",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, projectionMode: "HARDWARE_MEASURED" },
        }),
    },
    {
      probeId: "ADV477_07",
      category: "OVERCLAIM",
      description: "Attempted CPU gate override (canOverrideCpuGate: true)",
      expectedRejected: true,
      expectedReason: "CPU_GATE_OVERRIDE_FORBIDDEN",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, canOverrideCpuGate: true },
        }),
    },
    {
      probeId: "ADV477_08",
      category: "OVERCLAIM",
      description: "Disabled evidence-only lock (evidenceOnly: false)",
      expectedRejected: true,
      expectedReason: "EVIDENCE_ONLY_FLAG_VIOLATED",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, evidenceOnly: false },
        }),
    },
    {
      probeId: "ADV477_09",
      category: "OVERCLAIM",
      description: "Claimed achieved customer savings before any customer run",
      expectedRejected: true,
      expectedReason: "CUSTOMER_SAVINGS_OVERCLAIM",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, customerSavingsStatus: "ACHIEVED_SAVINGS" },
        }),
    },
    {
      probeId: "ADV477_10",
      category: "OVERCLAIM",
      description: "Claimed unlocked acquisition gate (5 of 5)",
      expectedRejected: true,
      expectedReason: "ACQUISITION_GATE_OVERCLAIM",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, acquisitionGateStatus: "UNLOCKED_5_OF_5" },
        }),
    },
    {
      probeId: "ADV477_11",
      category: "OVERCLAIM",
      description: "Overclaimed physical board availability",
      expectedRejected: true,
      expectedReason: "PHYSICAL_BOARD_STATUS_VIOLATED",
      mutate: (r) =>
        resealReceipt({
          ...r,
          honesty: { ...r.honesty, physicalBoardStatus: "BOARD_VERIFIED" },
        }),
    },
    {
      probeId: "ADV477_12",
      category: "TAMPER",
      description: "Corrupted Merkle sibling hash in leaf 0 inclusion proof",
      expectedRejected: true,
      expectedReason: "MERKLE_INCLUSION_PROOF_FAILED:spec-pack",
      mutate: (r) =>
        resealReceipt({
          ...r,
          inclusionProofs: r.inclusionProofs.map((p, idx) =>
            idx === 0
              ? {
                  ...p,
                  steps: p.steps.map((s, j) =>
                    j === 0 ? { ...s, siblingHash: "a".repeat(64) } : s,
                  ),
                }
              : p,
          ),
        }),
    },
    {
      probeId: "ADV477_13",
      category: "TAMPER",
      description: "Corrupted Merkle root digest",
      expectedRejected: true,
      expectedReason: "MERKLE_ROOT_MISMATCH",
      mutate: (r) =>
        resealReceipt({
          ...r,
          merkleRootSha256: "b".repeat(64),
        }),
    },
    {
      probeId: "ADV477_14",
      category: "TAMPER",
      description: "Mismatched specInputSha256 and stripped honesty footer",
      expectedRejected: true,
      expectedReason: "HONESTY_FOOTER_MISMATCH",
      mutate: (r) =>
        resealReceipt({
          ...r,
          specInputSha256: "c".repeat(64),
          honestyFooter: "",
        }),
    },
  ];
}

function executeProbe(spec: ProbeSpec, receipt: M475EvalProofReceipt): EvalTamperProbeResult {
  const candidate = spec.mutate(receipt);
  const verdict = auditPortableEvalReceipt(candidate);
  const rejectedFailClosed = !verdict.passed && verdict.verdict === "AUDIT_REJECTED_FAIL_CLOSED";
  const reasonMatched =
    spec.expectedReason === null || verdict.failureReasons.includes(spec.expectedReason);
  const probePassed = rejectedFailClosed === spec.expectedRejected && reasonMatched;
  return Object.freeze({
    probeId: spec.probeId,
    category: spec.category,
    description: spec.description,
    expectedRejected: spec.expectedRejected,
    rejectedFailClosed,
    expectedReason: spec.expectedReason,
    observedReasons: verdict.failureReasons,
    probePassed,
  });
}

let cachedGate: M477EvalGateManifest | null = null;

export function buildM477EvalGateManifestUncached(): M477EvalGateManifest {
  const m473 = buildM473EvalSpecPack();
  const m474 = runM474SelfContainedEval();
  const m475 = buildM475EvalProofReceipt();
  const m476 = buildM476AuditorReport();

  const lineage: Pass2ArtifactLineage = Object.freeze({
    m473Contract: M473_CONTRACT,
    m473SpecPackSha256: m473.specPackSha256,
    m473Valid: verifyM473EvalSpecPack(m473).valid,
    m474Contract: M474_CONTRACT,
    m474EvalOutputSha256: m474.evalOutputSha256,
    m474Valid: verifyM474EvalRun(m474).valid,
    m475Contract: M475_CONTRACT,
    m475ReceiptSha256: m475.receiptSha256,
    m475MerkleRootSha256: m475.merkleRootSha256,
    m475Valid: verifyM475EvalProofReceipt(m475).valid,
    m476Contract: M476_CONTRACT,
    m476AuditorReportSha256: m476.auditorReportSha256,
    m476Valid: verifyM476AuditorReport(m476).valid && m476.independentAudit.passed,
  });

  const controlProbe = executeProbe(
    {
      probeId: "CTRL477_00",
      category: "CONTROL",
      description: "Clean unmodified M475 portable receipt",
      expectedRejected: false,
      expectedReason: null,
      mutate: (r) => ({ ...r }),
    },
    m475,
  );

  const adversarialProbes = Object.freeze(
    buildProbeSpecs().map((spec) => executeProbe(spec, m475)),
  );
  const adversarialProbeCount = adversarialProbes.length;
  const adversarialRejectedCount = adversarialProbes.filter(
    (p) => p.rejectedFailClosed && p.probePassed,
  ).length;
  const allAdversarialProbesRejectedFailClosed =
    adversarialRejectedCount === adversarialProbeCount;
  const controlAccepted = controlProbe.probePassed && !controlProbe.rejectedFailClosed;
  const allPass2ArtifactsValid =
    lineage.m473Valid && lineage.m474Valid && lineage.m475Valid && lineage.m476Valid;

  const gateVerdict: EvalGateVerdict =
    allAdversarialProbesRejectedFailClosed && controlAccepted && allPass2ArtifactsValid
      ? "PASS_2_EVAL_GATE_PASSED_FAIL_CLOSED"
      : "PASS_2_EVAL_GATE_FAILED";

  const body = {
    schemaVersion: "m477-eval-tamper-overclaim-gate-v1" as const,
    contract: M477_CONTRACT,
    milestone: M477_MILESTONE,
    sequence: M473_SEQUENCE,
    pass: M473_PASS,
    prPosition: M477_PR_POSITION,
    lineage,
    controlProbe,
    adversarialProbes,
    adversarialProbeCount,
    adversarialRejectedCount,
    allAdversarialProbesRejectedFailClosed,
    controlAccepted,
    allPass2ArtifactsValid,
    gateVerdict,
    honesty: M473_HONESTY_MARKERS,
    honestyFooter: M473_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    evalGateManifestSha256: canonicalSha256(body),
  });
}

export function buildM477EvalGateManifest(): M477EvalGateManifest {
  if (cachedGate === null) {
    cachedGate = buildM477EvalGateManifestUncached();
  }
  return cachedGate;
}

export function verifyM477EvalGateManifest(candidate: unknown): M477Verification {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return { valid: false, reasons: ["NOT_A_RECORD"] };
  }
  if (candidate.contract !== M477_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M477_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.gateVerdict !== "PASS_2_EVAL_GATE_PASSED_FAIL_CLOSED") {
    reasons.push("GATE_NOT_PASSED");
  }
  if (candidate.allAdversarialProbesRejectedFailClosed !== true) {
    reasons.push("NOT_ALL_ADVERSARIAL_PROBES_REJECTED");
  }
  if (candidate.controlAccepted !== true) reasons.push("CONTROL_NOT_ACCEPTED");
  if (candidate.honestyFooter !== M473_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER_MISMATCH");
  reasons.push(...verifyHonestyMarkers(candidate.honesty));

  const providedSha = candidate.evalGateManifestSha256;
  if (typeof providedSha !== "string" || !SHA256_HEX_RE.test(providedSha)) {
    reasons.push("INVALID_GATE_DIGEST_FORMAT");
  } else {
    const body = { ...candidate };
    delete body.evalGateManifestSha256;
    if (canonicalSha256(body) !== providedSha) {
      reasons.push("GATE_DIGEST_MISMATCH");
    }
  }

  return { valid: reasons.length === 0, reasons };
}
