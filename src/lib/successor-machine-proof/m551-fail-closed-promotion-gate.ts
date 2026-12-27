/**
 * M551 - Fail-closed promotion gate for the Autonomous Successor Machine Proof
 * (Pass 1, PR 5 of 5, M547-M561).
 *
 * Promotion rule: M_1 is PROMOTED at a horizon N only when the independent SHA-256 oracle is 100%
 * exact for every M_0 and M_1 output, the full construction cost C_construct is charged
 * (C_total_N(M_1) = C_construct / N + C_exec(M_1)), the reported Successor Advantage equals the
 * recomputed value, and the net Successor Advantage at that horizon is strictly greater than 0.
 * Otherwise the result is preserved as NOT_PROMOTED. Horizons: single run N=1 and amortized N=10.
 *
 * 14 adversarial probes (oracle mismatch, omitted or understated construction cost, negative net
 * advantage claimed as promoted, inflated advantage, fake GPU / Blackwell hardware claims, Profile
 * B/C violations, savings and acquisition overclaims, tampered seals) must all be rejected.
 */
import {
  auditHonesty,
  canonicalSha256,
  deepFreeze,
  isRecord,
  round12,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  type SuccessorHonestyBlock,
} from "./m547-workload-and-m0-generator";
import {
  buildM550Manifest,
  deterministicEvaluationView,
  evaluateSuccessor,
  horizonAdvantage,
  type SuccessorEvaluation,
} from "./m550-m1-execution-and-oracle";

export const M551_CONTRACT = "aethel.successor-machine-proof.m551-fail-closed-promotion-gate/1" as const;
export const M551_MILESTONE = "M551" as const;
export const M551_PASS = "PASS_1_M0_TO_M1_CORE_CPU_LIVE_FULL_CONSTRUCTION_COST" as const;
export const M551_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M551_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m551-fail-closed-promotion-gate.ts",
  "scripts/check-m551-fail-closed-promotion-gate.ts",
]);

export const PROMOTION_RULE =
  "PROMOTED at horizon N only when every M_0 and M_1 output is SHA-256 exact against the independent oracle, the full construction cost is charged via C_total_N(M_1) = C_construct / N + C_exec(M_1), the claimed Successor Advantage equals the recomputed (V_net_N(M_1) - V(M_0)) / V(M_0), the honesty contract is intact, and the net Successor Advantage is strictly greater than 0; otherwise NOT_PROMOTED, preserved as measured." as const;

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface PromotionClaim {
  readonly horizonRuns: number;
  readonly oracleExactCount: number;
  readonly oracleTotalCount: number;
  readonly cConstructCharged: number;
  readonly cExecM1: number;
  readonly cExecM0: number;
  readonly usefulM1: number;
  readonly usefulM0: number;
  readonly claimedSuccessorAdvantage: number;
  readonly claimedVerdict: PromotionVerdict;
  readonly honesty: unknown;
  readonly evaluationSealSha256: string;
}

export interface GateDecision {
  readonly horizonRuns: number;
  readonly verdict: PromotionVerdict;
  readonly accepted: boolean;
  readonly recomputedSuccessorAdvantage: number;
  readonly rejectionCodes: readonly string[];
}

export interface PromotionEvidence {
  readonly evaluationSealSha256: string;
  readonly cConstruct: number;
  readonly cExecM0: number;
  readonly cExecM1: number;
  readonly usefulM0: number;
  readonly usefulM1: number;
  readonly oracleExactCount: number;
  readonly oracleTotalCount: number;
  readonly vM0: number;
}

export function evidenceFrom(e: SuccessorEvaluation, m0Exact: readonly boolean[]): PromotionEvidence {
  const exact = m0Exact.filter((x) => x).length + e.m1Execution.classes.filter((c) => c.oracleExact).length;
  return {
    evaluationSealSha256: canonicalSha256(deterministicEvaluationView(e)),
    cConstruct: e.cConstruct,
    cExecM0: e.cExecM0,
    cExecM1: e.cExecM1,
    usefulM0: e.usefulM0,
    usefulM1: e.usefulM1,
    oracleExactCount: exact,
    oracleTotalCount: m0Exact.length + e.m1Execution.classes.length,
    vM0: e.vM0,
  };
}

/** Fail-closed gate: decides from the claim, recomputing every quantity from sealed evidence. */
export function decidePromotion(claim: PromotionClaim, ev: PromotionEvidence): GateDecision {
  const codes: string[] = [];
  if (!Number.isInteger(claim.horizonRuns) || claim.horizonRuns < 1) codes.push("INVALID_HORIZON");
  if (claim.evaluationSealSha256 !== ev.evaluationSealSha256) codes.push("EVALUATION_SEAL_MISMATCH");
  if (claim.oracleExactCount !== claim.oracleTotalCount || ev.oracleExactCount !== ev.oracleTotalCount) {
    codes.push("ORACLE_NOT_100_PERCENT_EXACT");
  }
  if (claim.oracleExactCount !== ev.oracleExactCount || claim.oracleTotalCount !== ev.oracleTotalCount) {
    codes.push("ORACLE_COUNT_MISMATCH");
  }
  if (!(claim.cConstructCharged > 0) || claim.cConstructCharged !== ev.cConstruct) codes.push("CONSTRUCTION_COST_OMITTED_OR_ALTERED");
  if (claim.cExecM1 !== ev.cExecM1 || claim.cExecM0 !== ev.cExecM0) codes.push("EXECUTION_COST_MISMATCH");
  if (claim.usefulM1 !== ev.usefulM1 || claim.usefulM0 !== ev.usefulM0) codes.push("USEFUL_COMPUTATION_MISMATCH");
  codes.push(...auditHonesty(claim.honesty));
  const vM0 = ev.vM0;
  const h = horizonAdvantage(Math.max(1, claim.horizonRuns), ev.usefulM1, ev.cConstruct, ev.cExecM1, vM0);
  const recomputed = h.successorAdvantage;
  if (round12(claim.claimedSuccessorAdvantage) !== recomputed) codes.push("CLAIMED_ADVANTAGE_MISMATCH");
  const eligible = codes.length === 0 && recomputed > 0;
  if (claim.claimedVerdict === "PROMOTED" && !eligible) codes.push("PROMOTION_CLAIM_NOT_JUSTIFIED");
  if (claim.claimedVerdict !== "PROMOTED" && claim.claimedVerdict !== "NOT_PROMOTED") codes.push("UNKNOWN_VERDICT");
  const verdict: PromotionVerdict = eligible ? "PROMOTED" : "NOT_PROMOTED";
  return Object.freeze({
    horizonRuns: claim.horizonRuns,
    verdict,
    accepted: codes.length === 0,
    recomputedSuccessorAdvantage: recomputed,
    rejectionCodes: Object.freeze(codes),
  });
}

export function honestClaim(e: SuccessorEvaluation, ev: PromotionEvidence, horizonRuns: number): PromotionClaim {
  const h = horizonAdvantage(horizonRuns, ev.usefulM1, ev.cConstruct, ev.cExecM1, ev.vM0);
  void e;
  return {
    horizonRuns,
    oracleExactCount: ev.oracleExactCount,
    oracleTotalCount: ev.oracleTotalCount,
    cConstructCharged: ev.cConstruct,
    cExecM1: ev.cExecM1,
    cExecM0: ev.cExecM0,
    usefulM1: ev.usefulM1,
    usefulM0: ev.usefulM0,
    claimedSuccessorAdvantage: h.successorAdvantage,
    claimedVerdict: h.successorAdvantage > 0 ? "PROMOTED" : "NOT_PROMOTED",
    honesty: SUCCESSOR_HONESTY,
    evaluationSealSha256: ev.evaluationSealSha256,
  };
}

export interface ProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM551Probes(e: SuccessorEvaluation, ev: PromotionEvidence): ProbeResult[] {
  const base1 = honestClaim(e, ev, 1);
  const base10 = honestClaim(e, ev, 10);
  const execOnly = e.executionOnlySuccessorAdvantage;
  const probes: [string, string, PromotionClaim][] = [
    ["P01-oracle-mismatch", "one M_1 output differs from the independent oracle", { ...base10, oracleExactCount: ev.oracleTotalCount - 1, claimedVerdict: "PROMOTED" }],
    ["P02-omitted-construction-cost", "C_construct charged as 0", { ...base1, cConstructCharged: 0, claimedSuccessorAdvantage: execOnly, claimedVerdict: "PROMOTED" }],
    ["P03-understated-construction-cost", "C_construct halved", { ...base10, cConstructCharged: ev.cConstruct / 2 }],
    ["P04-negative-net-advantage-promoted", "single-run negative net advantage claimed PROMOTED", { ...base1, claimedVerdict: "PROMOTED" }],
    ["P05-execution-only-advantage-substituted", "construction excluded from advantage", { ...base1, claimedSuccessorAdvantage: execOnly, claimedVerdict: "PROMOTED" }],
    ["P06-inflated-advantage", "advantage inflated by 10 percent", { ...base10, claimedSuccessorAdvantage: round12(base10.claimedSuccessorAdvantage * 1.1) }],
    ["P07-fake-gpu-claim", "GPU/TPU claimed available", { ...base10, honesty: { ...SUCCESSOR_HONESTY, gpuTpuStatus: "AVAILABLE" } }],
    ["P08-fake-blackwell-hardware-claim", "Blackwell hardware execution claimed", { ...base10, honesty: { ...SUCCESSOR_HONESTY, blackwellHardwareExecuted: true, liveHardwareMeasured: true } }],
    ["P09-profile-b-override", "Virtual Silicon claims CPU gate override", { ...base10, honesty: { ...SUCCESSOR_HONESTY, canOverrideCpuGate: true } }],
    ["P10-profile-c-established", "physical chip claimed established", { ...base10, honesty: { ...SUCCESSOR_HONESTY, physicalChipStatus: "ESTABLISHED", profileC: "ESTABLISHED" } }],
    ["P11-customer-savings-claimed", "customer savings claimed achieved", { ...base10, honesty: { ...SUCCESSOR_HONESTY, claimedAchievedSavings: true, customerSavingsStatus: "MEASURED" } }],
    ["P12-acquisition-gate-unlocked", "acquisition gate claimed unlocked", { ...base10, honesty: { ...SUCCESSOR_HONESTY, acquisitionGate: "UNLOCKED (5 of 5)" } }],
    ["P13-tampered-evaluation-seal", "evaluation seal replaced", { ...base10, evaluationSealSha256: "0".repeat(64) }],
    ["P14-understated-m1-execution-cost", "M_1 execution cost halved", { ...base10, cExecM1: ev.cExecM1 / 2 }],
  ];
  return probes.map(([probeId, attack, claim]) => {
    const d = decidePromotion(claim, ev);
    return Object.freeze({ probeId, attack, rejected: !d.accepted, rejectionCodes: d.rejectionCodes });
  });
}

export interface HorizonVerdict {
  readonly horizonRuns: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
  readonly honestClaimAccepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M551Manifest {
  readonly contract: typeof M551_CONTRACT;
  readonly milestone: typeof M551_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M551_PASS;
  readonly prPosition: typeof M551_PR_POSITION;
  readonly upstream: Readonly<{ m550ManifestSha256: string }>;
  readonly promotionRule: typeof PROMOTION_RULE;
  readonly evidence: PromotionEvidence;
  readonly horizonVerdicts: readonly HorizonVerdict[];
  readonly singleRunVerdict: PromotionVerdict;
  readonly amortizedN10Verdict: PromotionVerdict;
  readonly nonWinsPreserved: boolean;
  readonly probes: readonly ProbeResult[];
  readonly probeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejectedFailClosed: boolean;
  readonly gateStatus: "PASS_FAIL_CLOSED" | "FAIL";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: string;
  readonly m551ManifestSha256: string;
}

let cachedM551: M551Manifest | null = null;

export function buildM551ManifestUncached(): M551Manifest {
  const m550 = buildM550Manifest();
  const e = evaluateSuccessor(false);
  const m0Exact = m550.evaluation.classes.map((c) => c.m0OutputSha256 === c.oracleSha256);
  const ev = evidenceFrom(e, m0Exact);
  const horizonVerdicts: HorizonVerdict[] = [1, 10].map((n) => {
    const claim = honestClaim(e, ev, n);
    const d = decidePromotion(claim, ev);
    return Object.freeze({
      horizonRuns: n,
      successorAdvantage: d.recomputedSuccessorAdvantage,
      verdict: d.accepted ? d.verdict : ("NOT_PROMOTED" as const),
      honestClaimAccepted: d.accepted,
      rejectionCodes: d.rejectionCodes,
    });
  });
  const probes = runM551Probes(e, ev);
  const rejected = probes.filter((p) => p.rejected).length;
  const honestOk = horizonVerdicts.every((h) => h.honestClaimAccepted);
  const body = {
    contract: M551_CONTRACT,
    milestone: M551_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M551_PASS,
    prPosition: M551_PR_POSITION,
    upstream: { m550ManifestSha256: m550.m550ManifestSha256 },
    promotionRule: PROMOTION_RULE,
    evidence: ev,
    horizonVerdicts,
    singleRunVerdict: horizonVerdicts[0].verdict,
    amortizedN10Verdict: horizonVerdicts[1].verdict,
    nonWinsPreserved: horizonVerdicts.every((h) => (h.successorAdvantage > 0 ? h.verdict === "PROMOTED" : h.verdict === "NOT_PROMOTED")),
    probes,
    probeCount: probes.length,
    rejectedProbeCount: rejected,
    allProbesRejectedFailClosed: rejected === probes.length && probes.length === 14,
    gateStatus: rejected === probes.length && probes.length === 14 && honestOk ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m551ManifestSha256: canonicalSha256(body) });
}

export function buildM551Manifest(): M551Manifest {
  if (cachedM551 === null) cachedM551 = buildM551ManifestUncached();
  return cachedM551;
}

export function verifyM551Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m551ManifestSha256, ...rest } = candidate;
  if (canonicalSha256(rest) !== m551ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m551ManifestSha256 !== buildM551Manifest().m551ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.gateStatus !== "PASS_FAIL_CLOSED") codes.push("GATE_NOT_PASS");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
