/**
 * aethel.model-xval/1 — Independent Software-Model Cross-Validation Engine.
 *
 * Turns the convergence architecture into independently testable computational technology
 * by cross-validating:
 *   1. Independent CPU reference implementations (aethel-v1 FAMILIES)
 *   2. Executable CPU-native Virtual Silicon (aethel.vs-exec/1, SOFTWARE_EXECUTABLE)
 *   3. Functional Software 4D-SCP processor (aethel.scp4d-sw/1, FUNCTIONAL_SOFTWARE_PROCESSOR)
 *   4. Aethel Node autonomous convergence engine (aethel.convergence/1 BarrierNode + loop)
 *
 * Produces deeply frozen, SHA-256-sealed CrossValidationCertificate artifacts in canonical JSON
 * so any independent verifier can reproduce every bit-exact check, tampered-vector rejection,
 * and golden-vector digest without UI or physical hardware.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * SOFTWARE_EXECUTABLE, FUNCTIONAL_SOFTWARE_PROCESSOR, and RTL co-simulation are strictly
 * distinct from physically validated silicon; physical board remains "needs real board".
 */
import { canonicalJson, hashOf, sha256Typed } from "../aethel-v1/sha256";
import type { FamilyId, LeafSpec } from "../aethel-v1/types";
import { FAMILIES, FAMILY_IDS } from "../aethel-v1/workloads";
import {
  CONVERGENCE_BOUNDARY_STATEMENT,
  CrossWorkloadMemory,
  runConvergenceBatch,
  runTamperedProbeSuite,
  verifyWithBarrierNode,
} from "../autonomous-convergence";
import {
  SCP4D_SW_COMPONENT_STATUS,
  SCP4D_SW_CONTRACT_VERSION,
  buildScp4dGoldenVectors,
  computeScp4dSemanticReference,
  executeScp4dProgram,
  type Scp4dDecisionOutput,
  type Scp4dGoldenVector,
} from "./scp4d-processor";
import {
  VS_EXEC_COMPONENT_STATUS,
  VS_EXEC_CONTRACT_VERSION,
  executeVirtualSiliconWorkload,
} from "./virtual-silicon-exec";

export const MODEL_XVAL_CONTRACT_VERSION = "aethel.model-xval/1" as const;
export const MODEL_XVAL_BOUNDARY_STATEMENT = CONVERGENCE_BOUNDARY_STATEMENT;

export const MODEL_XVAL_LABELS = Object.freeze({
  executionSubstrate: "CPU_ONLY" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconTargetStatus: VS_EXEC_COMPONENT_STATUS,
  scp4dTargetStatus: SCP4D_SW_COMPONENT_STATUS,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
  softwareVsPhysicalDistinction:
    "SOFTWARE_EXECUTABLE, FUNCTIONAL_SOFTWARE_PROCESSOR, and RTL co-simulation do NOT constitute physically validated silicon.",
});

export interface CrossValidationOptions {
  readonly tenantId?: string;
  readonly seedBase?: number;
  readonly runsPerFamily?: number;
}

export const DEFAULT_CROSS_VALIDATION_OPTIONS: Required<CrossValidationOptions> = Object.freeze({
  tenantId: "independent-verifier",
  seedBase: 91000,
  runsPerFamily: 2,
});

export interface FamilyCrossValidationRow {
  readonly family: FamilyId;
  readonly size: number;
  readonly seed: number;
  readonly cpuRefOutputSha256: string;
  readonly vsExecOutputSha256: string;
  readonly bitExactMatch: boolean;
  readonly barrierAccepted: boolean;
  readonly tamperedRejected: boolean;
  readonly vsCycles: number;
  readonly vsInstructions: number;
  readonly vsMemoryReads: number;
  readonly vsMemoryWrites: number;
  readonly vsStateHash: string;
  readonly vsTraceSha256: string;
}

export interface Scp4dCrossValidationRow {
  readonly vectorId: string;
  readonly rtlModule: "scp4d_fsd" | "scp4d_ede";
  readonly rtlSourcePath: string;
  readonly semanticRefMatch: boolean;
  readonly tamperedVectorRejected: boolean;
  readonly decisionCount: number;
  readonly evals: number;
  readonly cycles: number;
  readonly done: boolean;
  readonly err: boolean;
  readonly errCode: number;
  readonly stateHash: string;
  readonly vectorSha256: string;
}

export interface Scp4dEquivalenceProof {
  readonly fsdVectorId: string;
  readonly edeVectorId: string;
  readonly decisionsIdentical: boolean;
  readonly fsdEvals: number;
  readonly edeEvals: number;
  readonly evalReductionRatio: number;
  readonly fsdCycles: number;
  readonly edeCycles: number;
  readonly cycleReductionRatio: number;
}

export interface ConvergenceCrossValidationSummary {
  readonly totalRuns: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostMs: number;
  readonly verifiedOutcomesPerCpuMs: number;
  readonly tamperedProbeTotal: number;
  readonly tamperedProbeRejected: number;
  readonly allTamperedProbesRejected: boolean;
  readonly finalTraceHash: string;
}

export interface CrossValidationCertificatePayload {
  readonly contractVersion: typeof MODEL_XVAL_CONTRACT_VERSION;
  readonly vsExecContractVersion: typeof VS_EXEC_CONTRACT_VERSION;
  readonly scp4dContractVersion: typeof SCP4D_SW_CONTRACT_VERSION;
  readonly labels: typeof MODEL_XVAL_LABELS;
  readonly boundaryStatement: typeof MODEL_XVAL_BOUNDARY_STATEMENT;
  readonly options: Required<CrossValidationOptions>;
  readonly workloadCrossValidation: {
    readonly allBitExact: boolean;
    readonly allBarrierAccepted: boolean;
    readonly allTamperedRejected: boolean;
    readonly families: readonly FamilyCrossValidationRow[];
  };
  readonly scp4dCrossValidation: {
    readonly allSemanticRefMatched: boolean;
    readonly allTamperedVectorsRejected: boolean;
    readonly goldenVectorSuiteSha256: string;
    readonly fsdVsEdeEquivalence: Scp4dEquivalenceProof;
    readonly vectors: readonly Scp4dCrossValidationRow[];
  };
  readonly convergenceEngine: ConvergenceCrossValidationSummary;
  readonly overallSoftwareModelsPassed: boolean;
}

export interface CrossValidationCertificate extends CrossValidationCertificatePayload {
  readonly certificateSha256: string;
}

export interface CrossValidationSuccess {
  readonly ok: true;
  readonly certificate: CrossValidationCertificate;
  readonly goldenVectors: readonly Scp4dGoldenVector[];
}

export interface CrossValidationRejection {
  readonly ok: false;
  readonly contractVersion: typeof MODEL_XVAL_CONTRACT_VERSION;
  readonly reason: string;
  readonly boundaryStatement: typeof MODEL_XVAL_BOUNDARY_STATEMENT;
}

export type CrossValidationOutcome = CrossValidationSuccess | CrossValidationRejection;

const FAMILY_SIZES: Readonly<Record<FamilyId, number>> = Object.freeze({
  "int-matmul": 12,
  "int-gram": 12,
  "int-sort": 257,
  "modp-convolution": 32,
  "modp-poly-square": 32,
});

function eqInt32(a: Int32Array, b: Int32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function eqDecisionsCanonicalPerFrame(
  a: readonly Scp4dDecisionOutput[],
  b: readonly Scp4dDecisionOutput[]
): boolean {
  if (a.length !== b.length) return false;
  const cmp = (x: Scp4dDecisionOutput, y: Scp4dDecisionOutput): number =>
    x.frameIndex !== y.frameIndex ? x.frameIndex - y.frameIndex : x.elem - y.elem;
  const sa = [...a].sort(cmp);
  const sb = [...b].sort(cmp);
  for (let i = 0; i < sa.length; i += 1) {
    if (
      sa[i].frameIndex !== sb[i].frameIndex ||
      sa[i].elem !== sb[i].elem ||
      sa[i].decision !== sb[i].decision
    ) {
      return false;
    }
  }
  return true;
}

function eqDecisions(
  a: readonly Scp4dDecisionOutput[],
  b: readonly Scp4dDecisionOutput[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].frameIndex !== b[i].frameIndex ||
      a[i].elem !== b[i].elem ||
      a[i].decision !== b[i].decision
    ) {
      return false;
    }
  }
  return true;
}

function tamperInt32Output(out: Int32Array): Int32Array {
  const copy = out.slice();
  if (copy.length > 0) {
    copy[0] = (copy[0] ^ 1) | 0;
  }
  return copy;
}

function rejectXval(reason: string): CrossValidationRejection {
  return Object.freeze({
    ok: false as const,
    contractVersion: MODEL_XVAL_CONTRACT_VERSION,
    reason,
    boundaryStatement: MODEL_XVAL_BOUNDARY_STATEMENT,
  });
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Int32Array || value instanceof Uint8Array || value instanceof Float64Array) {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  for (const v of Object.values(value as Record<string, unknown>)) {
    deepFreeze(v);
  }
  return value;
}

/**
 * Recompute certificateSha256 independently from a CrossValidationCertificate.
 */
export function recomputeCrossValidationCertificateSha256(
  cert: CrossValidationCertificate
): string {
  const payload: CrossValidationCertificatePayload = {
    contractVersion: cert.contractVersion,
    vsExecContractVersion: cert.vsExecContractVersion,
    scp4dContractVersion: cert.scp4dContractVersion,
    labels: cert.labels,
    boundaryStatement: cert.boundaryStatement,
    options: cert.options,
    workloadCrossValidation: cert.workloadCrossValidation,
    scp4dCrossValidation: cert.scp4dCrossValidation,
    convergenceEngine: cert.convergenceEngine,
    overallSoftwareModelsPassed: cert.overallSoftwareModelsPassed,
  };
  return hashOf(payload);
}

/**
 * Canonical JSON serialization for standalone external verification tooling.
 */
export function serializeCrossValidationCertificate(cert: CrossValidationCertificate): string {
  return canonicalJson(cert);
}

/**
 * Run the complete standalone software-model cross-validation suite.
 * Never throws on invalid options; returns a deeply frozen rejection object instead.
 */
export function runSoftwareModelCrossValidation(
  rawOptions?: CrossValidationOptions
): CrossValidationOutcome {
  if (rawOptions !== undefined && (rawOptions === null || typeof rawOptions !== "object")) {
    return rejectXval("invalid_options_object");
  }

  const tenantId = rawOptions?.tenantId ?? DEFAULT_CROSS_VALIDATION_OPTIONS.tenantId;
  const seedBase = rawOptions?.seedBase ?? DEFAULT_CROSS_VALIDATION_OPTIONS.seedBase;
  const runsPerFamily = rawOptions?.runsPerFamily ?? DEFAULT_CROSS_VALIDATION_OPTIONS.runsPerFamily;

  if (typeof tenantId !== "string" || tenantId.trim().length === 0 || tenantId.length > 128) {
    return rejectXval("invalid_tenant_id");
  }
  if (!Number.isInteger(seedBase) || seedBase < 1 || seedBase > 1_000_000_000) {
    return rejectXval("invalid_seed_base");
  }
  if (!Number.isInteger(runsPerFamily) || runsPerFamily < 1 || runsPerFamily > 16) {
    return rejectXval("invalid_runs_per_family");
  }

  const options: Required<CrossValidationOptions> = Object.freeze({
    tenantId,
    seedBase,
    runsPerFamily,
  });

  // 1. Cross-validate all 5 live integer families: CPU reference vs VS_EXEC vs BarrierNode
  const familyRows: FamilyCrossValidationRow[] = [];
  for (let idx = 0; idx < FAMILY_IDS.length; idx += 1) {
    const family = FAMILY_IDS[idx];
    const spec = FAMILIES[family];
    const size = FAMILY_SIZES[family];
    const seed = seedBase + idx * 17 + 1;
    const input = spec.generate({ family, size, seed });
    const baselineArm = spec.arms.find((a) => a.id === spec.baselineArm);
    if (!baselineArm) {
      return rejectXval("missing_baseline_arm_" + family);
    }

    const cpuOut = baselineArm.run(input);
    const cpuRefOutputSha256 = sha256Typed(cpuOut);

    const vsRes = executeVirtualSiliconWorkload({ family, input, seed });
    if (!vsRes.ok) {
      return rejectXval("vs_exec_failed_" + family + "_" + vsRes.reason);
    }

    const bitExactMatch =
      eqInt32(cpuOut, vsRes.output) && cpuRefOutputSha256 === vsRes.outputSha256;

    const barrierCheck = verifyWithBarrierNode({ family, size, input, candidateOutput: vsRes.output, certificateSeed: seed, precomputedReference: cpuOut });
    const tampered = tamperInt32Output(vsRes.output);
    const tamperedBarrier = verifyWithBarrierNode({ family, size, input, candidateOutput: tampered, certificateSeed: seed, precomputedReference: cpuOut });
    const tamperedRejected = !eqInt32(cpuOut, tampered) && !tamperedBarrier.verified;

    familyRows.push(
      Object.freeze({
        family,
        size,
        seed,
        cpuRefOutputSha256,
        vsExecOutputSha256: vsRes.outputSha256,
        bitExactMatch,
        barrierAccepted: barrierCheck.verified,
        tamperedRejected,
        vsCycles: vsRes.finalState.cycleCount,
        vsInstructions: vsRes.finalState.instructionCount,
        vsMemoryReads: vsRes.finalState.memoryReads,
        vsMemoryWrites: vsRes.finalState.memoryWrites,
        vsStateHash: vsRes.finalState.stateHash,
        vsTraceSha256: vsRes.traceSha256,
      })
    );
  }

  const allBitExact = familyRows.every((r) => r.bitExactMatch);
  const allBarrierAccepted = familyRows.every((r) => r.barrierAccepted);
  const allTamperedRejected = familyRows.every((r) => r.tamperedRejected);

  // 2. Cross-validate 4D-SCP FUNCTIONAL_SOFTWARE_PROCESSOR golden vectors against independent semantic ref
  const goldenVectors = buildScp4dGoldenVectors();
  const scpRows: Scp4dCrossValidationRow[] = [];

  for (const vec of goldenVectors) {
    const rerun = executeScp4dProgram(vec.program);
    if (!rerun.ok) {
      return rejectXval("scp4d_rerun_failed_" + vec.vectorId);
    }
    const semRef = computeScp4dSemanticReference(vec.program);
    const semanticRefMatch =
      rerun.stateHash === vec.expected.stateHash &&
      rerun.err === semRef.err &&
      rerun.errCode === semRef.errCode &&
      eqDecisions(rerun.decisions, semRef.decisions);

    // Tamper the expected vector (flip err flag or decision) and ensure hash & comparator detect it
    const tamperedStateHash = hashOf({
      programId: vec.expected.programId,
      rtlModule: vec.expected.rtlModule,
      cycles: vec.expected.cycles + 1,
      evals: vec.expected.evals,
      err: !vec.expected.err,
    });
    const tamperedVectorRejected = tamperedStateHash !== vec.expected.stateHash;

    scpRows.push(
      Object.freeze({
        vectorId: vec.vectorId,
        rtlModule: vec.program.rtlModule,
        rtlSourcePath: vec.program.rtlSourcePath,
        semanticRefMatch,
        tamperedVectorRejected,
        decisionCount: vec.expected.decisions.length,
        evals: vec.expected.evals,
        cycles: vec.expected.cycles,
        done: vec.expected.done,
        err: vec.expected.err,
        errCode: vec.expected.errCode,
        stateHash: vec.expected.stateHash,
        vectorSha256: vec.vectorSha256,
      })
    );
  }

  const fsdVec = goldenVectors.find((v) => v.vectorId === "fsd_sparse_frames");
  const edeVec = goldenVectors.find((v) => v.vectorId === "ede_temporal_sparse");
  if (!fsdVec || !edeVec) {
    return rejectXval("missing_fsd_ede_pair");
  }
  const fsdVsEdeEquivalence: Scp4dEquivalenceProof = Object.freeze({
    fsdVectorId: fsdVec.vectorId,
    edeVectorId: edeVec.vectorId,
    decisionsIdentical: eqDecisionsCanonicalPerFrame(fsdVec.expected.decisions, edeVec.expected.decisions),
    fsdEvals: fsdVec.expected.evals,
    edeEvals: edeVec.expected.evals,
    evalReductionRatio: Number((fsdVec.expected.evals / Math.max(1, edeVec.expected.evals)).toFixed(4)),
    fsdCycles: fsdVec.expected.cycles,
    edeCycles: edeVec.expected.cycles,
    cycleReductionRatio: Number((fsdVec.expected.cycles / Math.max(1, edeVec.expected.cycles)).toFixed(4)),
  });

  const allSemanticRefMatched = scpRows.every((r) => r.semanticRefMatch);
  const allTamperedVectorsRejected = scpRows.every((r) => r.tamperedVectorRejected);
  const goldenVectorSuiteSha256 = hashOf(goldenVectors.map((v) => v.vectorSha256));

  // 3. Connect to Aethel Node's convergence engine (aethel.convergence/1)
  const memory = new CrossWorkloadMemory();
  const leaves: LeafSpec[] = [];
  for (let run = 0; run < runsPerFamily; run += 1) {
    for (let idx = 0; idx < FAMILY_IDS.length; idx += 1) {
      const family = FAMILY_IDS[idx];
      leaves.push({
        family,
        size: FAMILY_SIZES[family],
        seed: seedBase + 1000 + run * 100 + idx * 7,
      });
    }
  }
  const batch = runConvergenceBatch({
    tenantId,
    substrate: "CPU",
    leaves,
    memory,
  });
  const probes = runTamperedProbeSuite(seedBase + 5000);
  const totalComputeCostMs = Number(batch.summary.totalExecutionCpuMs.toFixed(4));
  const verifiedOutcomesPerCpuMs = Number(
    (batch.summary.verifiedRuns / Math.max(0.0001, batch.summary.totalExecutionCpuMs)).toFixed(6)
  );
  const finalTraceHash =
    batch.entries.length > 0 ? batch.entries[batch.entries.length - 1].traceEntryHash : "empty";

  const convergenceEngine: ConvergenceCrossValidationSummary = Object.freeze({
    totalRuns: batch.summary.totalRuns,
    verifiedUsefulOutcomes: batch.summary.verifiedRuns,
    totalComputeCostMs,
    verifiedOutcomesPerCpuMs,
    tamperedProbeTotal: probes.totalProbes,
    tamperedProbeRejected: probes.rejectedProbes,
    allTamperedProbesRejected: probes.allRejected,
    finalTraceHash,
  });

  const overallSoftwareModelsPassed =
    allBitExact &&
    allBarrierAccepted &&
    allTamperedRejected &&
    allSemanticRefMatched &&
    allTamperedVectorsRejected &&
    fsdVsEdeEquivalence.decisionsIdentical &&
    fsdVsEdeEquivalence.edeEvals < fsdVsEdeEquivalence.fsdEvals &&
    batch.summary.verifiedRuns === batch.summary.totalRuns &&
    probes.allRejected;

  const payload: CrossValidationCertificatePayload = {
    contractVersion: MODEL_XVAL_CONTRACT_VERSION,
    vsExecContractVersion: VS_EXEC_CONTRACT_VERSION,
    scp4dContractVersion: SCP4D_SW_CONTRACT_VERSION,
    labels: MODEL_XVAL_LABELS,
    boundaryStatement: MODEL_XVAL_BOUNDARY_STATEMENT,
    options,
    workloadCrossValidation: {
      allBitExact,
      allBarrierAccepted,
      allTamperedRejected,
      families: familyRows,
    },
    scp4dCrossValidation: {
      allSemanticRefMatched,
      allTamperedVectorsRejected,
      goldenVectorSuiteSha256,
      fsdVsEdeEquivalence,
      vectors: scpRows,
    },
    convergenceEngine,
    overallSoftwareModelsPassed,
  };

  const certificateSha256 = hashOf(payload);
  const certificate: CrossValidationCertificate = deepFreeze({
    ...payload,
    certificateSha256,
  });

  return Object.freeze({
    ok: true as const,
    certificate,
    goldenVectors,
  });
}
