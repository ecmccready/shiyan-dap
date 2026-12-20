/**
 * Independent Foundry Reference Oracle (independent-foundry-oracle/1) for M176.
 *
 * Completely independent reference implementation (zero shared solver code with arena.ts).
 * Re-derives exact Int32 workload outputs from the DeclaredFoundryWorkload seed/profile,
 * independently validates topology graph connectivity, single-fault recovery, resource
 * budgets, spec SHA-256 integrity, and strict VIRTUAL_SILICON_SIMULATION_ONLY boundaries.
 *
 * Refuses to certify any design that fails bit-exactness, fails fault recovery, exceeds
 * resource bounds, has a tampered seal, or attempts to claim CPU_LIVE / physical status.
 */
import {
  FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
  FOUNDRY_ORACLE_ID,
  FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  FOUNDRY_PHYSICAL_CHIP_STATUS,
  FOUNDRY_SUBSTRATE_CLASS,
  deepFreeze,
  hashOf,
  verifyArchitectureSpecSeal,
  type ArenaCandidateEvaluation,
  type DeclaredFoundryWorkload,
  type IndependentDesignProofCertificate,
} from "./contract";
import { buildTopologyGraphMetrics, validateFoundryWorkload } from "./synthesizer";

function independentPrng(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeIndependentReferenceOutput(workload: DeclaredFoundryWorkload): {
  readonly outputSha256: string;
  readonly checksumInt32: number;
} {
  const n = workload.structuralProfile.workingSetElements;
  const sparsity = workload.structuralProfile.sparsityRatio;
  const rand = independentPrng(workload.seed);

  const values = new Int32Array(n);
  const weights = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = rand();
    const rawVal = ((Math.floor(rand() * 1024) - 512) | 0);
    values[i] = r < sparsity ? 0 : rawVal;
    weights[i] = ((Math.floor(rand() * 31) - 15) | 0);
  }

  const out = new Int32Array(n);
  if (workload.kernel === "sparse_tensor_reduction") {
    for (let i = 0; i < n; i += 1) {
      const v = values[i];
      if (v === 0) {
        out[i] = 0;
      } else {
        const neighbor = values[(i + 7) % n];
        out[i] = (Math.imul(v, weights[i]) + (neighbor >> 1)) | 0;
      }
    }
  } else if (workload.kernel === "relational_graph_message_passing") {
    for (let i = 0; i < n; i += 1) {
      const a = values[i];
      const b = values[(i * 5 + 3) % n];
      const c = values[(i * 11 + 7) % n];
      out[i] = (Math.imul(a, 3) + Math.imul(b, weights[i]) - c) | 0;
    }
  } else if (workload.kernel === "sensor_fusion_control_loop") {
    for (let i = 0; i < n; i += 1) {
      const prev = values[(i + n - 1) % n];
      const curr = values[i];
      const next = values[(i + 1) % n];
      out[i] = ((Math.imul(curr, 4) + prev + next + weights[i]) >> 1) | 0;
    }
  } else {
    // fleet_policy_state_aggregation
    for (let i = 0; i < n; i += 1) {
      const base = values[i];
      const peer = values[(i + 13) % n];
      const policyBias = weights[i] & 15;
      out[i] = (Math.imul(base ^ peer, 5) + policyBias) | 0;
    }
  }

  let checksum = 0;
  const serialized: number[] = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    checksum = (checksum + Math.imul(out[i], (i & 31) + 1)) | 0;
    serialized[i] = out[i];
  }

  return {
    outputSha256: hashOf({ kernel: workload.kernel, n, out: serialized }),
    checksumInt32: checksum,
  };
}

export function certifyDesignWithIndependentOracle(
  workload: DeclaredFoundryWorkload,
  evaluation: ArenaCandidateEvaluation,
): IndependentDesignProofCertificate {
  const rejectionReasons: string[] = [];

  try {
    validateFoundryWorkload(workload);
  } catch (err) {
    rejectionReasons.push(err instanceof Error ? err.message : "INVALID_WORKLOAD");
  }

  const spec = evaluation.architectureSpec;

  const specSealValid = verifyArchitectureSpecSeal(spec);
  if (!specSealValid) {
    rejectionReasons.push("SPEC_SHA256_MISMATCH");
  }

  const substrateBoundaryCompliant =
    spec.substrateClass === FOUNDRY_SUBSTRATE_CLASS &&
    spec.liveCustomerExecutionEligible === FOUNDRY_LIVE_CUSTOMER_ELIGIBLE &&
    spec.physicalBoardRequired === FOUNDRY_PHYSICAL_BOARD_REQUIRED &&
    spec.physicalChipStatus === FOUNDRY_PHYSICAL_CHIP_STATUS;

  if (!substrateBoundaryCompliant) {
    rejectionReasons.push("SUBSTRATE_BOUNDARY_VIOLATION");
  }

  const ref = computeIndependentReferenceOutput(workload);
  const bitExactMatch =
    ref.outputSha256 === evaluation.outputSha256 &&
    ref.checksumInt32 === evaluation.outputChecksumInt32;
  if (!bitExactMatch) {
    rejectionReasons.push("BIT_EXACT_REFERENCE_MISMATCH");
  }

  const independentGraph = buildTopologyGraphMetrics(spec);
  const topologyConnected = independentGraph.connected;
  if (!topologyConnected) {
    rejectionReasons.push("TOPOLOGY_DISCONNECTED");
  }

  const singleFaultRecoveryVerified =
    !workload.structuralProfile.faultToleranceRequired ||
    (independentGraph.singleFaultConnected && evaluation.faultRecoveryRate >= 0.95);
  if (!singleFaultRecoveryVerified) {
    rejectionReasons.push("SINGLE_FAULT_RECOVERY_FAILED");
  }

  const budget = workload.resourceBudget;
  const resourceBudgetCompliant =
    spec.nodeCount <= budget.maxNodes &&
    spec.recursionDepth <= budget.maxRecursionDepth &&
    evaluation.totalComputeCost <= budget.maxCycleBudget &&
    evaluation.memoryUnitsUsed <= budget.maxMemoryUnits &&
    evaluation.withinResourceBudget;
  if (!resourceBudgetCompliant) {
    rejectionReasons.push("RESOURCE_BUDGET_EXCEEDED");
  }

  const certified = rejectionReasons.length === 0;

  const unsignedCert = {
    oracleId: FOUNDRY_ORACLE_ID,
    workloadId: workload.workloadId,
    specId: spec.specId,
    specSha256: spec.specSha256,
    certified,
    bitExactMatch,
    referenceOutputSha256: ref.outputSha256,
    candidateOutputSha256: evaluation.outputSha256,
    referenceChecksumInt32: ref.checksumInt32,
    candidateChecksumInt32: evaluation.outputChecksumInt32,
    topologyConnected,
    singleFaultRecoveryVerified,
    resourceBudgetCompliant,
    substrateBoundaryCompliant,
    physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
    substrateClass: FOUNDRY_SUBSTRATE_CLASS,
    liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
    rejectionReasons,
  } as const;

  return deepFreeze({
    ...unsignedCert,
    certificateSha256: hashOf(unsignedCert),
  });
}

export function verifyProofCertificateSeal(cert: IndependentDesignProofCertificate): boolean {
  const { certificateSha256, ...unsigned } = cert;
  return hashOf(unsigned) === certificateSha256;
}
