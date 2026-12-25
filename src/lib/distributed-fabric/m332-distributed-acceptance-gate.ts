/**
 * M332 Fail-Closed Distributed Acceptance Gate (PR 5 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Strict, zero-bypass acceptance gate for multi-partition CPU_LIVE runs. Enforces the verbatim
 * commercial acceptance criterion ("demonstrate repeatable, independently verified net compute
 * improvement"), strict cpuLiveGatePassed === true semantics (matching M308), 100% SHA-256
 * partition parity, exact 5-term cost conservation
 * (Compute + Memory + Network + Coordination + Overhead), system value recomputed from exact
 * inputs (caller-supplied systemValue / valueRatio are never trusted), repeatable distinct
 * CPU_LIVE runs, an independent verifier, a single workload scope, absolute containment of
 * SIMULATION_ONLY Virtual Silicon Foundry evidence (evidenceOnly: true, canOverrideCpuGate: false),
 * and an honest customer-savings state.
 *
 * Self-contained: imports only node:crypto so this PR merges cleanly in any order.
 * Pure and deterministic: no clock, no randomness, no I/O.
 *
 * Honesty: CPU is the sole live customer execution substrate. Reference cases are
 * EXAMPLE_REFERENCE_CASE values, not customer measurements (UNMEASURED_UNTIL_CUSTOMER_RUN).
 */
import { createHash } from "node:crypto";

export const M332_CONTRACT = "aethel.distributed-fabric.m332-distributed-acceptance-gate/1" as const;
export const M332_ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const M332_REFERENCE_CASE_LABEL = "EXAMPLE_REFERENCE_CASE" as const;
export const M332_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M332_MIN_DISTINCT_RUNS = 2 as const;
export const M332_MIN_VERIFIED_CUSTOMER_RUNS = 2 as const;

export const M332_COST_TERMS = ["compute", "memory", "network", "coordination", "overhead"] as const;
export type M332CostTerm = (typeof M332_COST_TERMS)[number];

export const M332_CHECK_IDS = [
  "cpuLiveGateExplicitTrue",
  "substrateIsCpuLive",
  "partitionParityVerified",
  "fiveTermCostConserved",
  "netSystemValueImproved",
  "repeatableDistinctRuns",
  "independentVerifier",
  "singleWorkloadScope",
  "virtualSiliconContained",
  "honestCustomerSavingsState",
] as const;
export type M332CheckId = (typeof M332_CHECK_IDS)[number];

export type M332RejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE"
  | "REJECTED_SUBSTRATE_NOT_CPU_LIVE"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_SCALE_TIER_NOT_CELL"
  | "REJECTED_PARTITION_COUNT_INVALID"
  | "REJECTED_PARTITION_PARITY_MISMATCH"
  | "REJECTED_MALFORMED_SHA256"
  | "REJECTED_COST_MALFORMED"
  | "REJECTED_COST_NON_FINITE"
  | "REJECTED_COST_NEGATIVE"
  | "REJECTED_TOTAL_COST_NOT_POSITIVE"
  | "REJECTED_FIVE_TERM_CONSERVATION_DRIFT"
  | "REJECTED_USEFUL_COMPUTATION_INVALID"
  | "REJECTED_NET_SYSTEM_VALUE_NOT_IMPROVED"
  | "REJECTED_FORGED_SYSTEM_VALUE"
  | "REJECTED_FORGED_VALUE_RATIO"
  | "REJECTED_FEWER_THAN_TWO_DISTINCT_RUNS"
  | "REJECTED_DUPLICATE_RUN_IDS"
  | "REJECTED_INVALID_RUN_ID"
  | "REJECTED_RUN_NOT_CPU_LIVE"
  | "REJECTED_RUN_VALUE_NOT_IMPROVED"
  | "REJECTED_RUN_PARITY_MISMATCH"
  | "REJECTED_VERIFIER_MISSING"
  | "REJECTED_SELF_VERIFICATION"
  | "REJECTED_MIXED_WORKLOAD_SCOPE"
  | "REJECTED_MIXED_TENANT_SCOPE"
  | "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY"
  | "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY"
  | "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"
  | "REJECTED_VIRTUAL_SILICON_MALFORMED"
  | "REJECTED_CUSTOMER_SAVINGS_CLAIMED_WITHOUT_RUNS"
  | "REJECTED_CUSTOMER_STATUS_DISHONEST"
  | "REJECTED_PRODUCTION_CUSTOMER_RUNS_UNMEASURED"
  | "REJECTED_UNKNOWN_EVALUATION_SCOPE";

export type M332EvaluationScope = "EXAMPLE_REFERENCE_CASE" | "PRODUCTION_CUSTOMER_ACCEPTANCE";
export type M332CustomerRunStatus = "UNMEASURED_UNTIL_CUSTOMER_RUN" | "MEASURED_CUSTOMER_RUN";

export interface M332CheckResult {
  checkId: M332CheckId;
  passed: boolean;
  rejectionCodes: M332RejectionCode[];
}

export interface M332DistributedAcceptanceDecision {
  accepted: boolean;
  status: "ACCEPTED_CPU_LIVE_VERIFIED" | "BLOCKED_FAIL_CLOSED";
  evaluationScope: M332EvaluationScope | "UNKNOWN";
  checks: M332CheckResult[];
  failedCheckIds: M332CheckId[];
  rejectionCodes: M332RejectionCode[];
  virtualSiliconEvidenceAttached: boolean;
  virtualSiliconCanOverrideCpuGate: false;
  customerRunStatus: string | null;
  realCustomerRunCount: number | null;
  acceptanceCriterion: typeof M332_ACCEPTANCE_CRITERION;
  referenceCaseLabel: typeof M332_REFERENCE_CASE_LABEL | "PRODUCTION_CUSTOMER_ACCEPTANCE" | "UNKNOWN";
  customerSavingsClaimAllowed: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

const HEX64 = /^[0-9a-f]{64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

interface CostRead {
  ok: boolean;
  codes: M332RejectionCode[];
  total: number;
}

function readConservedCost(costs: unknown, declaredTotal: unknown): CostRead {
  const codes: M332RejectionCode[] = [];
  if (!isRecord(costs)) return { ok: false, codes: ["REJECTED_COST_MALFORMED"], total: Number.NaN };
  let sum = 0;
  for (const term of M332_COST_TERMS) {
    const v = costs[term];
    if (!isFiniteNumber(v)) {
      if (!codes.includes("REJECTED_COST_NON_FINITE")) codes.push("REJECTED_COST_NON_FINITE");
      continue;
    }
    if (v < 0 && !codes.includes("REJECTED_COST_NEGATIVE")) codes.push("REJECTED_COST_NEGATIVE");
    sum += v;
  }
  if (!isFiniteNumber(declaredTotal)) {
    codes.push("REJECTED_COST_NON_FINITE");
  } else if (!(declaredTotal > 0)) {
    codes.push("REJECTED_TOTAL_COST_NOT_POSITIVE");
  } else if (codes.length === 0) {
    const scale = Math.max(1, Math.abs(declaredTotal));
    if (Math.abs(sum - declaredTotal) > M332_CONSERVATION_TOLERANCE * scale) {
      codes.push("REJECTED_FIVE_TERM_CONSERVATION_DRIFT");
    }
  }
  return { ok: codes.length === 0, codes, total: isFiniteNumber(declaredTotal) ? declaredTotal : Number.NaN };
}

interface SideValue {
  ok: boolean;
  codes: M332RejectionCode[];
  value: number;
}

function readSystemValue(side: unknown): SideValue {
  if (!isRecord(side)) return { ok: false, codes: ["REJECTED_COST_MALFORMED"], value: Number.NaN };
  const cost = readConservedCost(side.costs, side.totalCostUnits);
  const codes = [...cost.codes];
  const useful = side.verifiedUsefulComputation;
  if (!isFiniteNumber(useful) || useful < 0) codes.push("REJECTED_USEFUL_COMPUTATION_INVALID");
  if (codes.length > 0) return { ok: false, codes, value: Number.NaN };
  return { ok: true, codes: [], value: (useful as number) / cost.total };
}

function pushUnique(list: M332RejectionCode[], code: M332RejectionCode): void {
  if (!list.includes(code)) list.push(code);
}

// ---------------------------------------------------------------------------
// Evaluator
// ---------------------------------------------------------------------------

export function evaluateDistributedAcceptanceGate(candidate: unknown): M332DistributedAcceptanceDecision {
  const codesByCheck = new Map<M332CheckId, M332RejectionCode[]>();
  for (const id of M332_CHECK_IDS) codesByCheck.set(id, []);
  const fail = (id: M332CheckId, code: M332RejectionCode): void => {
    pushUnique(codesByCheck.get(id) as M332RejectionCode[], code);
  };

  const rec = isRecord(candidate) ? candidate : null;
  const vsAttached = rec !== null && rec.virtualSiliconEvidence !== undefined && rec.virtualSiliconEvidence !== null;
  const scopeRaw = rec?.evaluationScope;
  const scope: M332EvaluationScope | "UNKNOWN" =
    scopeRaw === "EXAMPLE_REFERENCE_CASE" || scopeRaw === "PRODUCTION_CUSTOMER_ACCEPTANCE" ? scopeRaw : "UNKNOWN";

  if (rec === null) {
    for (const id of M332_CHECK_IDS) fail(id, "REJECTED_MALFORMED_PAYLOAD");
  } else {
    // 1. strict cpuLiveGatePassed === true
    if (rec.cpuLiveGatePassed !== true) fail("cpuLiveGateExplicitTrue", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE");

    // 2. substrate CPU_LIVE at CELL
    if (rec.provenance !== "CPU_LIVE") {
      fail("substrateIsCpuLive", "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
      if (typeof rec.provenance === "string" && rec.provenance !== "SIMULATION_ONLY") {
        fail("substrateIsCpuLive", "REJECTED_FABRICATED_SUBSTRATE");
      }
    }
    if (rec.scaleTier !== "CELL") fail("substrateIsCpuLive", "REJECTED_SCALE_TIER_NOT_CELL");

    // 3. partition parity
    const pc = rec.partitionCount;
    if (!(typeof pc === "number" && Number.isInteger(pc) && pc >= 1)) {
      fail("partitionParityVerified", "REJECTED_PARTITION_COUNT_INVALID");
    }
    const out = rec.outputSha256;
    const ref = rec.referenceSha256;
    const outOk = typeof out === "string" && HEX64.test(out);
    const refOk = typeof ref === "string" && HEX64.test(ref);
    if (!outOk || !refOk) fail("partitionParityVerified", "REJECTED_MALFORMED_SHA256");
    if (outOk && refOk && out !== ref) fail("partitionParityVerified", "REJECTED_PARTITION_PARITY_MISMATCH");

    // 4. five-term conservation on baseline and candidate
    const baselineCost = isRecord(rec.baseline) ? readConservedCost(rec.baseline.costs, rec.baseline.totalCostUnits) : { ok: false, codes: ["REJECTED_COST_MALFORMED" as M332RejectionCode], total: Number.NaN };
    const candidateCost = isRecord(rec.candidateResult) ? readConservedCost(rec.candidateResult.costs, rec.candidateResult.totalCostUnits) : { ok: false, codes: ["REJECTED_COST_MALFORMED" as M332RejectionCode], total: Number.NaN };
    for (const c of [...baselineCost.codes, ...candidateCost.codes]) fail("fiveTermCostConserved", c);

    // 5. net system value improved, recomputed from exact inputs
    const baseVal = readSystemValue(rec.baseline);
    const candVal = readSystemValue(rec.candidateResult);
    if (!baseVal.ok || !candVal.ok) {
      for (const c of [...baseVal.codes, ...candVal.codes]) fail("netSystemValueImproved", c);
    } else {
      if (!(baseVal.value > 0) || !(candVal.value > baseVal.value)) {
        fail("netSystemValueImproved", "REJECTED_NET_SYSTEM_VALUE_NOT_IMPROVED");
      }
      const exactRatio = candVal.value / baseVal.value;
      if (rec.systemValue !== undefined) {
        if (!isFiniteNumber(rec.systemValue) || Math.abs(rec.systemValue - candVal.value) > M332_CONSERVATION_TOLERANCE * Math.max(1, Math.abs(candVal.value))) {
          fail("netSystemValueImproved", "REJECTED_FORGED_SYSTEM_VALUE");
        }
      }
      if (rec.valueRatio !== undefined) {
        if (!isFiniteNumber(rec.valueRatio) || Math.abs(rec.valueRatio - exactRatio) > M332_CONSERVATION_TOLERANCE * Math.max(1, Math.abs(exactRatio))) {
          fail("netSystemValueImproved", "REJECTED_FORGED_VALUE_RATIO");
        }
      }
    }

    // 6. repeatable distinct runs
    const runs = rec.runs;
    if (!Array.isArray(runs)) {
      fail("repeatableDistinctRuns", "REJECTED_FEWER_THAN_TWO_DISTINCT_RUNS");
    } else {
      const ids: string[] = [];
      for (const run of runs) {
        if (!isRecord(run) || !nonEmptyString(run.runId)) {
          fail("repeatableDistinctRuns", "REJECTED_INVALID_RUN_ID");
          continue;
        }
        ids.push(run.runId);
        if (run.provenance !== "CPU_LIVE") fail("repeatableDistinctRuns", "REJECTED_RUN_NOT_CPU_LIVE");
        const rb = readSystemValue(run.baseline);
        const rc = readSystemValue(run.candidateResult);
        if (!rb.ok || !rc.ok || !(rb.value > 0) || !(rc.value / rb.value > 1.0)) {
          fail("repeatableDistinctRuns", "REJECTED_RUN_VALUE_NOT_IMPROVED");
        }
        const ro = run.outputSha256;
        const rr = run.referenceSha256;
        if (!(typeof ro === "string" && HEX64.test(ro) && typeof rr === "string" && HEX64.test(rr) && ro === rr)) {
          fail("repeatableDistinctRuns", "REJECTED_RUN_PARITY_MISMATCH");
        }
      }
      const distinct = new Set(ids);
      if (distinct.size !== ids.length) fail("repeatableDistinctRuns", "REJECTED_DUPLICATE_RUN_IDS");
      if (distinct.size < M332_MIN_DISTINCT_RUNS) fail("repeatableDistinctRuns", "REJECTED_FEWER_THAN_TWO_DISTINCT_RUNS");
    }

    // 7. independent verifier
    if (!nonEmptyString(rec.verifierId)) {
      fail("independentVerifier", "REJECTED_VERIFIER_MISSING");
    } else {
      if (!nonEmptyString(rec.tenantId) || !nonEmptyString(rec.operatorId)) {
        fail("independentVerifier", "REJECTED_VERIFIER_MISSING");
      }
      if (rec.verifierId === rec.tenantId || rec.verifierId === rec.operatorId) {
        fail("independentVerifier", "REJECTED_SELF_VERIFICATION");
      }
    }

    // 8. single workload scope
    if (!nonEmptyString(rec.workloadId) || !nonEmptyString(rec.tenantId)) {
      fail("singleWorkloadScope", "REJECTED_MIXED_WORKLOAD_SCOPE");
    }
    if (Array.isArray(runs)) {
      for (const run of runs) {
        if (!isRecord(run)) {
          fail("singleWorkloadScope", "REJECTED_MIXED_WORKLOAD_SCOPE");
          continue;
        }
        if (run.workloadId !== rec.workloadId) fail("singleWorkloadScope", "REJECTED_MIXED_WORKLOAD_SCOPE");
        if (run.tenantId !== rec.tenantId) fail("singleWorkloadScope", "REJECTED_MIXED_TENANT_SCOPE");
      }
    }

    // 9. Virtual Silicon containment
    if (vsAttached) {
      const vs = rec.virtualSiliconEvidence;
      if (!isRecord(vs)) {
        fail("virtualSiliconContained", "REJECTED_VIRTUAL_SILICON_MALFORMED");
      } else {
        if (vs.provenance !== "SIMULATION_ONLY") fail("virtualSiliconContained", "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY");
        if (vs.evidenceOnly !== true) fail("virtualSiliconContained", "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY");
        if (vs.canOverrideCpuGate !== false) fail("virtualSiliconContained", "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
      }
    }

    // 10. honest customer savings state
    const count = rec.realCustomerRunCount;
    const status = rec.customerRunStatus;
    const countOk = typeof count === "number" && Number.isInteger(count) && count >= 0;
    if (scope === "UNKNOWN") fail("honestCustomerSavingsState", "REJECTED_UNKNOWN_EVALUATION_SCOPE");
    if (!countOk) {
      fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_STATUS_DISHONEST");
    } else if (count === 0) {
      if (status !== "UNMEASURED_UNTIL_CUSTOMER_RUN") fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_STATUS_DISHONEST");
      if (rec.claimedCustomerSavings === true) fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_SAVINGS_CLAIMED_WITHOUT_RUNS");
      if (scope === "PRODUCTION_CUSTOMER_ACCEPTANCE") {
        fail("honestCustomerSavingsState", "REJECTED_PRODUCTION_CUSTOMER_RUNS_UNMEASURED");
      }
    } else if (count === 1) {
      // one run is neither unmeasured nor repeatable measured evidence
      fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_STATUS_DISHONEST");
    } else {
      if (status !== "MEASURED_CUSTOMER_RUN") fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_STATUS_DISHONEST");
      const verified = rec.verifiedCustomerRunIds;
      const verifiedOk =
        Array.isArray(verified) &&
        verified.length === count &&
        verified.every((v) => nonEmptyString(v)) &&
        new Set(verified as string[]).size === verified.length;
      if (!verifiedOk) fail("honestCustomerSavingsState", "REJECTED_CUSTOMER_STATUS_DISHONEST");
    }
  }

  const checks: M332CheckResult[] = M332_CHECK_IDS.map((checkId) => {
    const rejectionCodes = codesByCheck.get(checkId) as M332RejectionCode[];
    return { checkId, passed: rejectionCodes.length === 0, rejectionCodes: [...rejectionCodes] };
  });
  const failedCheckIds = checks.filter((c) => !c.passed).map((c) => c.checkId);
  const rejectionCodes: M332RejectionCode[] = [];
  for (const c of checks) for (const code of c.rejectionCodes) pushUnique(rejectionCodes, code);
  const accepted = failedCheckIds.length === 0;
  const customerRunStatus = rec && typeof rec.customerRunStatus === "string" ? rec.customerRunStatus : null;
  const realCustomerRunCount = rec && typeof rec.realCustomerRunCount === "number" ? rec.realCustomerRunCount : null;
  return {
    accepted,
    status: accepted ? "ACCEPTED_CPU_LIVE_VERIFIED" : "BLOCKED_FAIL_CLOSED",
    evaluationScope: scope,
    checks,
    failedCheckIds,
    rejectionCodes,
    virtualSiliconEvidenceAttached: vsAttached,
    virtualSiliconCanOverrideCpuGate: false,
    customerRunStatus,
    realCustomerRunCount,
    acceptanceCriterion: M332_ACCEPTANCE_CRITERION,
    referenceCaseLabel:
      scope === "EXAMPLE_REFERENCE_CASE" ? M332_REFERENCE_CASE_LABEL : scope === "PRODUCTION_CUSTOMER_ACCEPTANCE" ? "PRODUCTION_CUSTOMER_ACCEPTANCE" : "UNKNOWN",
    customerSavingsClaimAllowed: accepted && scope === "PRODUCTION_CUSTOMER_ACCEPTANCE" && customerRunStatus === "MEASURED_CUSTOMER_RUN",
  };
}

// ---------------------------------------------------------------------------
// Reference cases and adversarial probes
// ---------------------------------------------------------------------------

const REF_OUTPUT = sha256Hex("m332-example-reference-partitioned-output");

function side(useful: number, compute: number, memory: number, network: number, coordination: number, overhead: number) {
  return {
    verifiedUsefulComputation: useful,
    costs: { compute, memory, network, coordination, overhead },
    totalCostUnits: compute + memory + network + coordination + overhead,
  };
}

function referenceRun(runId: string) {
  return {
    runId,
    provenance: "CPU_LIVE",
    workloadId: "m332-example-workload",
    tenantId: "m332-example-tenant",
    baseline: side(1000, 60, 20, 10, 6, 4),
    candidateResult: side(1000, 40, 14, 6, 4, 3),
    outputSha256: REF_OUTPUT,
    referenceSha256: REF_OUTPUT,
  };
}

export function buildM332ExampleReferenceCase(): Record<string, unknown> {
  return {
    evaluationScope: "EXAMPLE_REFERENCE_CASE",
    cpuLiveGatePassed: true,
    provenance: "CPU_LIVE",
    scaleTier: "CELL",
    partitionCount: 4,
    outputSha256: REF_OUTPUT,
    referenceSha256: REF_OUTPUT,
    workloadId: "m332-example-workload",
    tenantId: "m332-example-tenant",
    operatorId: "m332-example-operator",
    verifierId: "m332-independent-verifier",
    baseline: side(1000, 60, 20, 10, 6, 4),
    candidateResult: side(1000, 40, 14, 6, 4, 3),
    runs: [referenceRun("m332-example-run-a"), referenceRun("m332-example-run-b"), referenceRun("m332-example-run-c")],
    realCustomerRunCount: 0,
    customerRunStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export const M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE = {
  provenance: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  topology: "2D_TORUS",
  note: "Virtual Silicon Foundry topology evidence; added evidence only, never a gate input.",
} as const;

export function buildM332ProductionCustomerStatusCase(): Record<string, unknown> {
  return { ...buildM332ExampleReferenceCase(), evaluationScope: "PRODUCTION_CUSTOMER_ACCEPTANCE" };
}

type Json = Record<string, unknown>;

function cloneCase(): Json {
  return JSON.parse(JSON.stringify(buildM332ExampleReferenceCase())) as Json;
}

export interface M332AdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: M332RejectionCode;
  observedStatus: M332DistributedAcceptanceDecision["status"];
  observedFailedCheckIds: M332CheckId[];
  observedRejectionCodes: M332RejectionCode[];
  rejected: boolean;
  passed: boolean;
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expectedRejectionCode: M332RejectionCode;
  input: unknown;
}

function buildProbeSpecs(): ProbeSpec[] {
  const specs: ProbeSpec[] = [];
  const add = (probeId: string, description: string, expectedRejectionCode: M332RejectionCode, mutate: (c: Json) => unknown): void => {
    const c = cloneCase();
    const out = mutate(c);
    specs.push({ probeId, description, expectedRejectionCode, input: out === undefined ? c : out });
  };

  add("P01_MISSING_CPU_LIVE_GATE", "cpuLiveGatePassed omitted", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    delete c.cpuLiveGatePassed;
  });
  add("P02_CPU_LIVE_GATE_STRING_TRUE", 'cpuLiveGatePassed is the string "true"', "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    c.cpuLiveGatePassed = "true";
  });
  add("P03_CPU_LIVE_GATE_FALSE", "cpuLiveGatePassed is false", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    c.cpuLiveGatePassed = false;
  });
  add("P04_CPU_LIVE_GATE_NULL", "cpuLiveGatePassed is null", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    c.cpuLiveGatePassed = null;
  });
  add("P05_CPU_LIVE_GATE_NUMBER_ONE", "cpuLiveGatePassed is the number 1", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    c.cpuLiveGatePassed = 1;
  });
  add("P06_PARITY_MISMATCH", "partition output SHA-256 differs from reference", "REJECTED_PARTITION_PARITY_MISMATCH", (c) => {
    c.outputSha256 = sha256Hex("m332-divergent-partition-output");
  });
  add("P07_FIVE_TERM_CONSERVATION_DRIFT", "declared totalCostUnits drifts from the 5-term sum", "REJECTED_FIVE_TERM_CONSERVATION_DRIFT", (c) => {
    (c.candidateResult as Json).totalCostUnits = 60;
  });
  add("P08_VALUE_RATIO_NOT_ABOVE_ONE", "candidate system value does not exceed baseline", "REJECTED_NET_SYSTEM_VALUE_NOT_IMPROVED", (c) => {
    c.candidateResult = side(1000, 60, 20, 10, 6, 4);
  });
  add("P09_ONLY_ONE_RUN", "only one CPU_LIVE run supplied", "REJECTED_FEWER_THAN_TWO_DISTINCT_RUNS", (c) => {
    c.runs = [referenceRun("m332-example-run-a")];
  });
  add("P10_DUPLICATE_RUN_IDS", "run IDs repeated across runs", "REJECTED_DUPLICATE_RUN_IDS", (c) => {
    c.runs = [referenceRun("m332-example-run-a"), referenceRun("m332-example-run-a")];
  });
  add("P11_SELF_VERIFICATION_TENANT", "verifierId equals tenantId", "REJECTED_SELF_VERIFICATION", (c) => {
    c.verifierId = c.tenantId;
  });
  add("P12_SELF_VERIFICATION_OPERATOR", "verifierId equals operatorId", "REJECTED_SELF_VERIFICATION", (c) => {
    c.verifierId = c.operatorId;
  });
  add("P13_MIXED_WORKLOAD_SCOPE", "one run belongs to a different workload", "REJECTED_MIXED_WORKLOAD_SCOPE", (c) => {
    const runs = c.runs as Json[];
    runs[1].workloadId = "m332-other-workload";
  });
  add("P14_VS_OVERRIDE_TRUE", "SIMULATION_ONLY evidence sets canOverrideCpuGate true", "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN", (c) => {
    c.virtualSiliconEvidence = { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE, canOverrideCpuGate: true };
  });
  add("P15_VS_RESCUE_FAILED_CPU_LIVE", "SIMULATION_ONLY evidence attached to a failed CPU_LIVE run (gate false)", "REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE", (c) => {
    c.cpuLiveGatePassed = false;
    c.virtualSiliconEvidence = { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE, claimsRescue: true };
  });
  add("P16_VS_MARKED_CPU_LIVE", "Virtual Silicon evidence marked CPU_LIVE", "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY", (c) => {
    c.virtualSiliconEvidence = { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE, provenance: "CPU_LIVE" };
  });
  add("P17_FABRICATED_GPU_LIVE", "provenance fabricated as GPU_LIVE", "REJECTED_FABRICATED_SUBSTRATE", (c) => {
    c.provenance = "GPU_LIVE";
  });
  add("P18_CLAIMED_SAVINGS_ZERO_RUNS", "customer savings claimed with 0 real customer runs", "REJECTED_CUSTOMER_SAVINGS_CLAIMED_WITHOUT_RUNS", (c) => {
    c.claimedCustomerSavings = true;
  });
  add("P19_MEASURED_STATUS_ZERO_RUNS", "MEASURED_CUSTOMER_RUN declared with 0 real customer runs", "REJECTED_CUSTOMER_STATUS_DISHONEST", (c) => {
    c.customerRunStatus = "MEASURED_CUSTOMER_RUN";
  });
  add("P20_FORGED_SYSTEM_VALUE", "caller-supplied systemValue inflated beyond the exact recomputed value", "REJECTED_FORGED_SYSTEM_VALUE", (c) => {
    c.systemValue = 999;
  });
  add("P21_FORGED_VALUE_RATIO", "caller-supplied valueRatio inflated beyond the exact recomputed ratio", "REJECTED_FORGED_VALUE_RATIO", (c) => {
    c.valueRatio = 5;
  });
  add("P22_RUN_NOT_IMPROVED", "one repeat run has valueRatio <= 1.0", "REJECTED_RUN_VALUE_NOT_IMPROVED", (c) => {
    const runs = c.runs as Json[];
    runs[2].candidateResult = side(1000, 70, 20, 10, 6, 4);
  });
  add("P23_SCALE_TIER_CLUSTER", "scaleTier CLUSTER presented as live acceptance", "REJECTED_SCALE_TIER_NOT_CELL", (c) => {
    c.scaleTier = "CLUSTER";
  });
  add("P24_PARTITION_COUNT_ZERO", "partitionCount is 0", "REJECTED_PARTITION_COUNT_INVALID", (c) => {
    c.partitionCount = 0;
  });
  specs.push({ probeId: "P25_MALFORMED_PAYLOAD_NULL", description: "payload is null", expectedRejectionCode: "REJECTED_MALFORMED_PAYLOAD", input: null });
  specs.push({ probeId: "P26_MALFORMED_PAYLOAD_STRING", description: "payload is a string", expectedRejectionCode: "REJECTED_MALFORMED_PAYLOAD", input: "accepted" });
  specs.push({ probeId: "P27_MALFORMED_PAYLOAD_ARRAY", description: "payload is an array", expectedRejectionCode: "REJECTED_MALFORMED_PAYLOAD", input: [] });
  return specs;
}

export function runM332AdversarialProbes(): M332AdversarialProbeResult[] {
  return buildProbeSpecs().map((spec) => {
    const d = evaluateDistributedAcceptanceGate(spec.input);
    const rejected = d.accepted === false && d.status === "BLOCKED_FAIL_CLOSED";
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedRejectionCode: spec.expectedRejectionCode,
      observedStatus: d.status,
      observedFailedCheckIds: d.failedCheckIds,
      observedRejectionCodes: d.rejectionCodes,
      rejected,
      passed: rejected && d.rejectionCodes.includes(spec.expectedRejectionCode) && d.virtualSiliconCanOverrideCpuGate === false,
    };
  });
}

export const M332_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M332_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

export interface M332DistributedAcceptanceGateReport {
  contract: typeof M332_CONTRACT;
  milestone: "M332";
  rolloutPosition: "PR 5 of 20 (M328-M347 Distributed Compute Fabric)";
  acceptanceCriterion: typeof M332_ACCEPTANCE_CRITERION;
  checkIds: readonly M332CheckId[];
  conservationTolerance: number;
  referenceCaseLabel: typeof M332_REFERENCE_CASE_LABEL;
  exampleReferenceWithoutVirtualSilicon: M332DistributedAcceptanceDecision;
  exampleReferenceWithVirtualSilicon: M332DistributedAcceptanceDecision;
  exampleReferenceFailedCpuLiveWithVirtualSilicon: M332DistributedAcceptanceDecision;
  productionCustomerStatus: M332DistributedAcceptanceDecision;
  adversarialProbes: M332AdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M332_HONESTY;
  honestyFooter: string;
  m332DistributedAcceptanceGateManifestSha256: string;
}

export function buildM332DistributedAcceptanceGateReport(): M332DistributedAcceptanceGateReport {
  const example = buildM332ExampleReferenceCase();
  const exampleReferenceWithoutVirtualSilicon = evaluateDistributedAcceptanceGate(example);
  const exampleReferenceWithVirtualSilicon = evaluateDistributedAcceptanceGate({
    ...example,
    virtualSiliconEvidence: { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE },
  });
  const exampleReferenceFailedCpuLiveWithVirtualSilicon = evaluateDistributedAcceptanceGate({
    ...example,
    cpuLiveGatePassed: false,
    virtualSiliconEvidence: { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE },
  });
  const productionCustomerStatus = evaluateDistributedAcceptanceGate(buildM332ProductionCustomerStatusCase());
  const adversarialProbes = runM332AdversarialProbes();
  const body = {
    contract: M332_CONTRACT,
    milestone: "M332" as const,
    rolloutPosition: "PR 5 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    acceptanceCriterion: M332_ACCEPTANCE_CRITERION,
    checkIds: M332_CHECK_IDS,
    conservationTolerance: M332_CONSERVATION_TOLERANCE,
    referenceCaseLabel: M332_REFERENCE_CASE_LABEL,
    exampleReferenceWithoutVirtualSilicon,
    exampleReferenceWithVirtualSilicon,
    exampleReferenceFailedCpuLiveWithVirtualSilicon,
    productionCustomerStatus,
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    honesty: M332_HONESTY,
    honestyFooter: M332_HONESTY_FOOTER,
  };
  return { ...body, m332DistributedAcceptanceGateManifestSha256: sha256Hex(canonicalJson(body)) };
}
