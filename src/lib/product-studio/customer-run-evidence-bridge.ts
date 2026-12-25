/**
 * M312: Live Customer-Run CPU_LIVE Evidence Ingestion & Independent Verification Bridge.
 * PR 5 of 20 in the M308-M327 sequential additive rollout (completing Pass 1).
 *
 * Strictly fail-closed and deterministic. Validates customer CPU_LIVE run bundles,
 * verifies canonical SHA-256 bundle digests, enforces exact output parity and
 * multi-run repeatability (>= 2 distinct CPU_LIVE runs), and keeps the platform
 * default UNMEASURED_UNTIL_CUSTOMER_RUN separate from any scoped customer-run verdict.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY (evidence only, never overrides the CPU gate).
 * 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5).
 * Physical board: needs real board.
 */
import { createHash } from "node:crypto";

export const M312_CONTRACT = "aethel.product-studio.customer-run-evidence-bridge/1" as const;
export const M312_MILESTONE = "M312" as const;
export const M312_ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const M312_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M312_MIN_DISTINCT_VERIFIED_RUNS = 2 as const;
export const M312_SELF_TEST_LABEL = "CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA" as const;

export type M312RejectionReason =
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_OUTPUT_PARITY_FAILED"
  | "REJECTED_DIGEST_MISMATCH"
  | "REJECTED_MISSING_INDEPENDENT_VERIFIER"
  | "REJECTED_INVALID_METRICS"
  | "REJECTED_VS_BOUNDARY_VIOLATION"
  | "REJECTED_SCOPE_MISMATCH";

export type M312AcceptanceVerdict =
  | "UNMEASURED_UNTIL_CUSTOMER_RUN"
  | "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT"
  | "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN"
  | "REJECTED_NET_COMPUTE_REGRESSION"
  | M312RejectionReason;

export interface CustomerRunVirtualSiliconEvidence {
  readonly substrate: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly digestSha256: string;
}

/**
 * Input shape. Fields are intentionally permissive (unknown-tolerant) so that
 * malformed or adversarial bundles can be ingested and rejected fail-closed
 * rather than trusted by the type system.
 */
export interface CustomerCpuLiveRunBundle {
  readonly tenantId: string;
  readonly workloadId: string;
  readonly runId: string;
  readonly substrate: string;
  readonly baselineTotalComputeCost: number;
  readonly candidateTotalComputeCost: number;
  readonly baselineVerifiedUsefulOutcomes: number;
  readonly candidateVerifiedUsefulOutcomes: number;
  readonly outputParityVerified: boolean;
  readonly independentVerifierId: string;
  readonly canonicalInputSha256: string;
  readonly canonicalOutputSha256: string;
  readonly bundleDigestSha256: string;
  readonly optionalVirtualSiliconEvidence?: CustomerRunVirtualSiliconEvidence;
}

export interface M312HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M312_HONESTY: M312HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
});

export interface M312BundleEvaluation {
  readonly index: number;
  readonly runId: string | null;
  readonly accepted: boolean;
  readonly rejectionReason: M312RejectionReason | null;
  readonly recomputedBundleDigestSha256: string;
  readonly baselineVc: number | null;
  readonly candidateVc: number | null;
  readonly vcImprovementRatio: number | null;
  readonly virtualSiliconEvidenceAttached: boolean;
}

export interface M312IngestionResult {
  readonly contract: typeof M312_CONTRACT;
  readonly acceptanceCriterion: typeof M312_ACCEPTANCE_CRITERION;
  readonly vcDefinition: typeof M312_VC_DEFINITION;
  readonly submittedBundleCount: number;
  readonly verifiedRunCount: number;
  readonly distinctVerifiedRunCount: number;
  readonly rejectedBundleCount: number;
  readonly scopeTenantId: string | null;
  readonly scopeWorkloadId: string | null;
  readonly scopeNote: string;
  readonly customerSavingsStatus: M312AcceptanceVerdict;
  readonly acceptanceVerdict: M312AcceptanceVerdict;
  readonly acceptanceCriterionMet: boolean;
  readonly minVcImprovementRatio: number | null;
  readonly netComputeImprovementPct: number | null;
  readonly defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly evaluations: readonly M312BundleEvaluation[];
  readonly honesty: M312HonestyBlock;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** Canonical SHA-256 over every bundle field except bundleDigestSha256. */
export function computeBundleDigestSha256(bundle: CustomerCpuLiveRunBundle): string {
  const src = bundle as unknown as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(src)) {
    if (k === "bundleDigestSha256") continue;
    body[k] = src[k];
  }
  return sha256Hex(M312_CONTRACT + "\n" + canonicalJson(body));
}

/** Returns a copy of the bundle with a correctly computed bundleDigestSha256. */
export function sealCustomerRunBundle(
  bundle: Omit<CustomerCpuLiveRunBundle, "bundleDigestSha256">,
): CustomerCpuLiveRunBundle {
  const unsealed = { ...bundle, bundleDigestSha256: "" } as CustomerCpuLiveRunBundle;
  return { ...bundle, bundleDigestSha256: computeBundleDigestSha256(unsealed) };
}

function evaluateBundle(bundle: CustomerCpuLiveRunBundle, index: number): M312BundleEvaluation {
  const b = (bundle ?? {}) as unknown as Record<string, unknown>;
  const recomputed = computeBundleDigestSha256(bundle);
  const vs = b.optionalVirtualSiliconEvidence as Record<string, unknown> | undefined;
  const vsAttached = vs !== undefined && vs !== null;
  const base = {
    index,
    runId: typeof b.runId === "string" ? b.runId : null,
    recomputedBundleDigestSha256: recomputed,
    virtualSiliconEvidenceAttached: vsAttached,
  };
  const reject = (reason: M312RejectionReason): M312BundleEvaluation => ({
    ...base,
    accepted: false,
    rejectionReason: reason,
    baselineVc: null,
    candidateVc: null,
    vcImprovementRatio: null,
  });

  // 1. Substrate must be exactly CPU_LIVE.
  if (b.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE");

  // 2. Virtual Silicon boundary: evidence only, never able to override the CPU gate.
  if (vsAttached) {
    if (typeof vs !== "object") return reject("REJECTED_VS_BOUNDARY_VIOLATION");
    if (vs.substrate !== "SIMULATION_ONLY") return reject("REJECTED_VS_BOUNDARY_VIOLATION");
    if (vs.evidenceOnly !== true) return reject("REJECTED_VS_BOUNDARY_VIOLATION");
    if (vs.canOverrideCpuGate !== false) return reject("REJECTED_VS_BOUNDARY_VIOLATION");
    if (typeof vs.digestSha256 !== "string" || !SHA256_HEX.test(vs.digestSha256)) {
      return reject("REJECTED_VS_BOUNDARY_VIOLATION");
    }
  }

  // 3. Exact output parity must be explicitly true.
  if (b.outputParityVerified !== true) return reject("REJECTED_OUTPUT_PARITY_FAILED");

  // 4. Independent verifier must be present and distinct from the tenant.
  if (!isNonEmptyString(b.independentVerifierId)) return reject("REJECTED_MISSING_INDEPENDENT_VERIFIER");
  if (isNonEmptyString(b.tenantId) && b.independentVerifierId.trim() === b.tenantId.trim()) {
    return reject("REJECTED_MISSING_INDEPENDENT_VERIFIER");
  }

  // 5. Identity fields and strictly positive finite metrics.
  if (!isNonEmptyString(b.tenantId) || !isNonEmptyString(b.workloadId) || !isNonEmptyString(b.runId)) {
    return reject("REJECTED_INVALID_METRICS");
  }
  if (
    !isPositiveFinite(b.baselineTotalComputeCost) ||
    !isPositiveFinite(b.candidateTotalComputeCost) ||
    !isPositiveFinite(b.baselineVerifiedUsefulOutcomes) ||
    !isPositiveFinite(b.candidateVerifiedUsefulOutcomes)
  ) {
    return reject("REJECTED_INVALID_METRICS");
  }

  // 6. Canonical digests must be well-formed and the bundle digest must match.
  if (typeof b.canonicalInputSha256 !== "string" || !SHA256_HEX.test(b.canonicalInputSha256)) {
    return reject("REJECTED_DIGEST_MISMATCH");
  }
  if (typeof b.canonicalOutputSha256 !== "string" || !SHA256_HEX.test(b.canonicalOutputSha256)) {
    return reject("REJECTED_DIGEST_MISMATCH");
  }
  if (typeof b.bundleDigestSha256 !== "string" || !SHA256_HEX.test(b.bundleDigestSha256)) {
    return reject("REJECTED_DIGEST_MISMATCH");
  }
  if (b.bundleDigestSha256 !== recomputed) return reject("REJECTED_DIGEST_MISMATCH");

  const baselineVc = b.baselineVerifiedUsefulOutcomes / b.baselineTotalComputeCost;
  const candidateVc = b.candidateVerifiedUsefulOutcomes / b.candidateTotalComputeCost;
  return {
    ...base,
    accepted: true,
    rejectionReason: null,
    baselineVc,
    candidateVc,
    vcImprovementRatio: candidateVc / baselineVc,
  };
}

/**
 * Fail-closed ingestion of customer CPU_LIVE run bundles.
 * Zero bundles is the platform default: UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
export function ingestCustomerRunBundles(bundles: readonly CustomerCpuLiveRunBundle[]): M312IngestionResult {
  const list = Array.isArray(bundles) ? bundles : [];
  const evaluations = list.map((b, i) => evaluateBundle(b, i));
  const accepted = evaluations.filter((e) => e.accepted);
  const rejected = evaluations.filter((e) => !e.accepted);

  const acceptedBundles = accepted.map((e) => list[e.index]);
  const tenants = new Set(acceptedBundles.map((b) => b.tenantId));
  const workloads = new Set(acceptedBundles.map((b) => b.workloadId));
  const scopeMismatch = tenants.size > 1 || workloads.size > 1;
  const distinctRunIds = new Set(accepted.map((e) => e.runId as string));
  const ratios = accepted.map((e) => e.vcImprovementRatio as number);
  const minRatio = ratios.length > 0 ? Math.min(...ratios) : null;

  let verdict: M312AcceptanceVerdict;
  if (list.length === 0) {
    verdict = "UNMEASURED_UNTIL_CUSTOMER_RUN";
  } else if (rejected.length > 0) {
    verdict = rejected[0].rejectionReason as M312RejectionReason;
  } else if (scopeMismatch) {
    verdict = "REJECTED_SCOPE_MISMATCH";
  } else if (minRatio !== null && !(minRatio > 1.0)) {
    verdict = "REJECTED_NET_COMPUTE_REGRESSION";
  } else if (distinctRunIds.size < M312_MIN_DISTINCT_VERIFIED_RUNS) {
    verdict = "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN";
  } else {
    verdict = "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT";
  }

  const passed = verdict === "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT";
  const scoped = accepted.length > 0 && !scopeMismatch && rejected.length === 0;
  return {
    contract: M312_CONTRACT,
    acceptanceCriterion: M312_ACCEPTANCE_CRITERION,
    vcDefinition: M312_VC_DEFINITION,
    submittedBundleCount: list.length,
    verifiedRunCount: rejected.length === 0 && !scopeMismatch ? accepted.length : 0,
    distinctVerifiedRunCount: rejected.length === 0 && !scopeMismatch ? distinctRunIds.size : 0,
    rejectedBundleCount: rejected.length,
    scopeTenantId: scoped ? acceptedBundles[0].tenantId : null,
    scopeWorkloadId: scoped ? acceptedBundles[0].workloadId : null,
    scopeNote:
      "Any CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT verdict is scoped strictly to the ingested tenant/workload and never changes the platform default UNMEASURED_UNTIL_CUSTOMER_RUN.",
    customerSavingsStatus: verdict,
    acceptanceVerdict: verdict,
    acceptanceCriterionMet: passed,
    minVcImprovementRatio: rejected.length === 0 && !scopeMismatch ? minRatio : null,
    netComputeImprovementPct: passed && minRatio !== null ? (minRatio - 1) * 100 : null,
    defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    evaluations,
    honesty: M312_HONESTY,
  };
}

export interface M312SelfTestCase {
  readonly caseId: string;
  readonly label: typeof M312_SELF_TEST_LABEL;
  readonly expectation: string;
  readonly verdict: M312AcceptanceVerdict;
  readonly passed: boolean;
  readonly verifiedRunCount: number;
  readonly distinctVerifiedRunCount: number;
  readonly minVcImprovementRatio: number | null;
  readonly netComputeImprovementPct: number | null;
}

export interface M312Report {
  readonly contract: typeof M312_CONTRACT;
  readonly milestone: typeof M312_MILESTONE;
  readonly acceptanceCriterion: typeof M312_ACCEPTANCE_CRITERION;
  readonly vcDefinition: typeof M312_VC_DEFINITION;
  readonly platformDefault: M312IngestionResult;
  readonly platformDefaultCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly selfTestLabel: typeof M312_SELF_TEST_LABEL;
  readonly selfTestCases: readonly M312SelfTestCase[];
  readonly selfTestAllPassed: boolean;
  readonly realCustomerRunCount: 0;
  readonly honesty: M312HonestyBlock;
  readonly m312CustomerEvidenceBridgeManifestSha256: string;
}

function fixtureDigest(seed: string): string {
  return sha256Hex("m312-self-test:" + seed);
}

function fixtureBundle(
  runId: string,
  overrides: Partial<Record<keyof CustomerCpuLiveRunBundle, unknown>> = {},
  candidateCost = 80,
): CustomerCpuLiveRunBundle {
  const base = {
    tenantId: "self-test-tenant",
    workloadId: "self-test-workload",
    runId,
    substrate: "CPU_LIVE",
    baselineTotalComputeCost: 100,
    candidateTotalComputeCost: candidateCost,
    baselineVerifiedUsefulOutcomes: 50,
    candidateVerifiedUsefulOutcomes: 50,
    outputParityVerified: true,
    independentVerifierId: "self-test-independent-verifier",
    canonicalInputSha256: fixtureDigest("input:" + runId),
    canonicalOutputSha256: fixtureDigest("output:" + runId),
    ...overrides,
  };
  const sealed = sealCustomerRunBundle(base as unknown as Omit<CustomerCpuLiveRunBundle, "bundleDigestSha256">);
  return sealed;
}

function validVs(): CustomerRunVirtualSiliconEvidence {
  return {
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    digestSha256: fixtureDigest("vs"),
  };
}

export function buildM312SelfTestFixtures(): Readonly<Record<string, readonly CustomerCpuLiveRunBundle[]>> {
  const runA = fixtureBundle("self-test-run-a", {}, 80);
  const runB = fixtureBundle("self-test-run-b", { optionalVirtualSiliconEvidence: validVs() }, 75);
  const runBRegression = fixtureBundle("self-test-run-b", {}, 125);
  const runBEqual = fixtureBundle("self-test-run-b", {}, 100);
  const tampered = { ...runB, candidateTotalComputeCost: 10 };
  return {
    zero: [],
    twoRunPass: [runA, runB],
    singleRun: [runA],
    duplicateRunId: [runA, { ...runA }],
    simulationOnly: [runA, fixtureBundle("self-test-run-sim", { substrate: "SIMULATION_ONLY" })],
    gpu: [runA, fixtureBundle("self-test-run-gpu", { substrate: "GPU" })],
    asic: [runA, fixtureBundle("self-test-run-asic", { substrate: "ASIC" })],
    tamperedDigest: [runA, tampered],
    malformedDigest: [runA, { ...runB, bundleDigestSha256: "not-a-sha256" }],
    parityFailed: [runA, fixtureBundle("self-test-run-b", { outputParityVerified: false })],
    parityMissing: [runA, fixtureBundle("self-test-run-b", { outputParityVerified: undefined })],
    vsOverride: [
      runA,
      fixtureBundle("self-test-run-b", {
        optionalVirtualSiliconEvidence: { ...validVs(), canOverrideCpuGate: true },
      }),
    ],
    vsNotEvidenceOnly: [
      runA,
      fixtureBundle("self-test-run-b", {
        optionalVirtualSiliconEvidence: { ...validVs(), evidenceOnly: false },
      }),
    ],
    missingVerifier: [runA, fixtureBundle("self-test-run-b", { independentVerifierId: "" })],
    selfVerified: [runA, fixtureBundle("self-test-run-b", { independentVerifierId: "self-test-tenant" })],
    invalidMetrics: [runA, fixtureBundle("self-test-run-b", { candidateTotalComputeCost: 0 })],
    negativeOutcomes: [runA, fixtureBundle("self-test-run-b", { baselineVerifiedUsefulOutcomes: -5 })],
    regression: [runA, runBRegression],
    noImprovement: [runA, runBEqual],
    scopeMismatch: [runA, fixtureBundle("self-test-run-b", { tenantId: "other-self-test-tenant" })],
  };
}

export function buildM312CustomerRunEvidenceBridgeReport(): M312Report {
  const fx = buildM312SelfTestFixtures();
  const platformDefault = ingestCustomerRunBundles([]);
  const specs: ReadonlyArray<{ id: keyof typeof fx; expected: M312AcceptanceVerdict }> = [
    { id: "zero", expected: "UNMEASURED_UNTIL_CUSTOMER_RUN" },
    { id: "twoRunPass", expected: "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT" },
    { id: "singleRun", expected: "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN" },
    { id: "duplicateRunId", expected: "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN" },
    { id: "simulationOnly", expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "asic", expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "tamperedDigest", expected: "REJECTED_DIGEST_MISMATCH" },
    { id: "malformedDigest", expected: "REJECTED_DIGEST_MISMATCH" },
    { id: "parityFailed", expected: "REJECTED_OUTPUT_PARITY_FAILED" },
    { id: "parityMissing", expected: "REJECTED_OUTPUT_PARITY_FAILED" },
    { id: "vsOverride", expected: "REJECTED_VS_BOUNDARY_VIOLATION" },
    { id: "vsNotEvidenceOnly", expected: "REJECTED_VS_BOUNDARY_VIOLATION" },
    { id: "missingVerifier", expected: "REJECTED_MISSING_INDEPENDENT_VERIFIER" },
    { id: "selfVerified", expected: "REJECTED_MISSING_INDEPENDENT_VERIFIER" },
    { id: "invalidMetrics", expected: "REJECTED_INVALID_METRICS" },
    { id: "negativeOutcomes", expected: "REJECTED_INVALID_METRICS" },
    { id: "regression", expected: "REJECTED_NET_COMPUTE_REGRESSION" },
    { id: "noImprovement", expected: "REJECTED_NET_COMPUTE_REGRESSION" },
    { id: "scopeMismatch", expected: "REJECTED_SCOPE_MISMATCH" },
  ];
  const selfTestCases: M312SelfTestCase[] = specs.map((s) => {
    const r = ingestCustomerRunBundles(fx[s.id]);
    return {
      caseId: String(s.id),
      label: M312_SELF_TEST_LABEL,
      expectation: s.expected,
      verdict: r.acceptanceVerdict,
      passed: r.acceptanceVerdict === s.expected,
      verifiedRunCount: r.verifiedRunCount,
      distinctVerifiedRunCount: r.distinctVerifiedRunCount,
      minVcImprovementRatio: r.minVcImprovementRatio,
      netComputeImprovementPct: r.netComputeImprovementPct,
    };
  });
  const body = {
    contract: M312_CONTRACT,
    milestone: M312_MILESTONE,
    acceptanceCriterion: M312_ACCEPTANCE_CRITERION,
    vcDefinition: M312_VC_DEFINITION,
    platformDefault,
    platformDefaultCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    selfTestLabel: M312_SELF_TEST_LABEL,
    selfTestCases,
    selfTestAllPassed: selfTestCases.every((c) => c.passed),
    realCustomerRunCount: 0 as const,
    honesty: M312_HONESTY,
  };
  return { ...body, m312CustomerEvidenceBridgeManifestSha256: sha256Hex(canonicalJson(body)) };
}
