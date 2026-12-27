/**
 * M554: Exact break-even run-count N* amortization audit for the successor machine.
 *
 * M547-M561 Autonomous Successor Machine Proof, Pass 2, PR 3 of 5.
 *
 * Compares the single-run horizon (N=1, full C_construct charged upfront) with repeated-workload
 * horizons N=5, 10 and 50 on CPU_LIVE.
 *
 *   C_total_N(M_1) = C_construct / N + C_exec(M_1)
 *   V_net_N(M_1)   = VerifiedUsefulComputation(M_1) / C_total_N(M_1)
 *   Successor Advantage_N = (V_net_N(M_1) - V(M_0)) / V(M_0)
 *
 * N* is the smallest integer N >= 1 at which the net Successor Advantage is strictly greater than 0,
 * with every output oracle-exact and the full construction cost included. A horizon below N* stays
 * NOT_PROMOTED. Non-wins are preserved as measured.
 */
import {
  auditHonesty,
  buildM552SealedSuccessorLedgerManifest,
  isRecord,
  round12,
  sha256Json,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  type ClassSuccessorRecord,
  type PromotionVerdict,
  type SmpClassId,
  type SuccessorHonestyBlock,
} from "./m552-sealed-successor-ledger";

export const M554_CONTRACT = "aethel.successor-machine-proof.m554-amortization-horizon-audit/1" as const;
export const M554_MILESTONE = "M554" as const;
export const M554_PASS = "PASS_2_SEALED_LEDGER_REPLAY_AMORTIZATION_ANTI_OVERCLAIM_API" as const;
export const M554_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const AMORTIZATION_HORIZONS = Object.freeze([1, 5, 10, 50] as const);

export interface HorizonAuditRow {
  readonly horizonRuns: number;
  readonly netCost: number;
  readonly valueNetM1: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
  readonly constructionCostIncluded: true;
}

export interface ClassAmortizationAudit {
  readonly classId: SmpClassId;
  readonly m0ExecutionCost: number;
  readonly m1ExecutionCost: number;
  readonly constructionCost: number;
  readonly perRunSavings: number;
  readonly breakEvenRunCount: number | null;
  readonly breakEvenStatus: "FINITE" | "NEVER_BREAKS_EVEN";
  readonly horizons: readonly HorizonAuditRow[];
  readonly singleRunVerdict: PromotionVerdict;
  readonly promotedHorizons: readonly number[];
  readonly notPromotedHorizons: readonly number[];
}

export interface AggregateAmortizationAudit {
  readonly m0ExecutionCost: number;
  readonly m1ExecutionCost: number;
  readonly constructionCost: number;
  readonly perRunSavings: number;
  readonly breakEvenRunCount: number | null;
  readonly breakEvenStatus: "FINITE" | "NEVER_BREAKS_EVEN";
  readonly horizons: readonly HorizonAuditRow[];
  readonly singleRunVerdict: PromotionVerdict;
  readonly promotedHorizons: readonly number[];
  readonly notPromotedHorizons: readonly number[];
}

export interface M554AmortizationHorizonAuditManifest {
  readonly contract: typeof M554_CONTRACT;
  readonly milestone: typeof M554_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M554_PASS;
  readonly prPosition: typeof M554_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly horizons: typeof AMORTIZATION_HORIZONS;
  readonly netCostRule: "C_total_N(M_1) = C_construct / N + C_exec(M_1)";
  readonly classes: readonly ClassAmortizationAudit[];
  readonly aggregate: AggregateAmortizationAudit;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m554AmortizationHorizonAuditManifestSha256: string;
}

function advantageAt(useful1: number, useful0: number, exec0: number, exec1: number, construct: number, n: number): { netCost: number; valueNet: number; advantage: number } {
  const netCost = construct / n + exec1;
  const value0 = useful0 / exec0;
  const valueNet = useful1 / netCost;
  const advantage = value0 === 0 ? 0 : (valueNet - value0) / value0;
  return { netCost: round12(netCost), valueNet: round12(valueNet), advantage: round12(advantage) };
}

function breakEven(useful1: number, useful0: number, exec0: number, exec1: number, construct: number, exact: boolean): number | null {
  if (!exact || useful0 <= 0 || useful1 <= 0) return null;
  for (let n = 1; n <= 100000; n++) {
    const a = advantageAt(useful1, useful0, exec0, exec1, construct, n);
    if (a.advantage > 0) return n;
  }
  return null;
}

function horizonRows(
  useful1: number,
  useful0: number,
  exec0: number,
  exec1: number,
  construct: number,
  exact: boolean,
): readonly HorizonAuditRow[] {
  return Object.freeze(
    AMORTIZATION_HORIZONS.map((n) => {
      const a = advantageAt(useful1, useful0, exec0, exec1, construct, n);
      const verdict: PromotionVerdict = exact && a.advantage > 0 ? "PROMOTED" : "NOT_PROMOTED";
      return Object.freeze({
        horizonRuns: n,
        netCost: a.netCost,
        valueNetM1: a.valueNet,
        successorAdvantage: a.advantage,
        verdict,
        constructionCostIncluded: true as const,
      });
    }),
  );
}

function auditClass(c: ClassSuccessorRecord): ClassAmortizationAudit {
  const exact = c.m0OracleExact && c.m1OracleExact;
  const horizons = horizonRows(
    c.verifiedUsefulComputationM1,
    c.verifiedUsefulComputationM0,
    c.m0ExecutionCost.total,
    c.m1ExecutionCost.total,
    c.constructionCost.total,
    exact,
  );
  const nStar = breakEven(
    c.verifiedUsefulComputationM1,
    c.verifiedUsefulComputationM0,
    c.m0ExecutionCost.total,
    c.m1ExecutionCost.total,
    c.constructionCost.total,
    exact,
  );
  return Object.freeze({
    classId: c.classId,
    m0ExecutionCost: c.m0ExecutionCost.total,
    m1ExecutionCost: c.m1ExecutionCost.total,
    constructionCost: c.constructionCost.total,
    perRunSavings: c.m0ExecutionCost.total - c.m1ExecutionCost.total,
    breakEvenRunCount: nStar,
    breakEvenStatus: nStar === null ? ("NEVER_BREAKS_EVEN" as const) : ("FINITE" as const),
    horizons,
    singleRunVerdict: horizons[0].verdict,
    promotedHorizons: Object.freeze(horizons.filter((h) => h.verdict === "PROMOTED").map((h) => h.horizonRuns)),
    notPromotedHorizons: Object.freeze(horizons.filter((h) => h.verdict === "NOT_PROMOTED").map((h) => h.horizonRuns)),
  });
}

let cached: M554AmortizationHorizonAuditManifest | null = null;

export function buildM554AmortizationHorizonAuditManifest(): M554AmortizationHorizonAuditManifest {
  if (cached !== null) return cached;
  const source = buildM552SealedSuccessorLedgerManifest();
  const classes = Object.freeze(source.classes.map((c) => auditClass(c)));
  const agg = source.aggregate;
  const exact = agg.allOutputsOracleExact;
  const horizons = horizonRows(
    agg.verifiedUsefulComputationM1,
    agg.verifiedUsefulComputationM0,
    agg.m0ExecutionCost.total,
    agg.m1ExecutionCost.total,
    agg.constructionCost.total,
    exact,
  );
  const nStar = breakEven(
    agg.verifiedUsefulComputationM1,
    agg.verifiedUsefulComputationM0,
    agg.m0ExecutionCost.total,
    agg.m1ExecutionCost.total,
    agg.constructionCost.total,
    exact,
  );
  const aggregate: AggregateAmortizationAudit = Object.freeze({
    m0ExecutionCost: agg.m0ExecutionCost.total,
    m1ExecutionCost: agg.m1ExecutionCost.total,
    constructionCost: agg.constructionCost.total,
    perRunSavings: agg.m0ExecutionCost.total - agg.m1ExecutionCost.total,
    breakEvenRunCount: nStar,
    breakEvenStatus: nStar === null ? ("NEVER_BREAKS_EVEN" as const) : ("FINITE" as const),
    horizons,
    singleRunVerdict: horizons[0].verdict,
    promotedHorizons: Object.freeze(horizons.filter((h) => h.verdict === "PROMOTED").map((h) => h.horizonRuns)),
    notPromotedHorizons: Object.freeze(horizons.filter((h) => h.verdict === "NOT_PROMOTED").map((h) => h.horizonRuns)),
  });
  const body = {
    contract: M554_CONTRACT,
    milestone: M554_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M554_PASS,
    prPosition: M554_PR_POSITION,
    sourceManifestSha256: source.m552SealedSuccessorLedgerManifestSha256,
    ledgerHeadSha256: source.ledger.headSha256,
    horizons: AMORTIZATION_HORIZONS,
    netCostRule: "C_total_N(M_1) = C_construct / N + C_exec(M_1)" as const,
    classes,
    aggregate,
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = Object.freeze({ ...body, m554AmortizationHorizonAuditManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM554AmortizationHorizonAuditManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m554AmortizationHorizonAuditManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM554AmortizationHorizonAuditManifest();
  if (claimed !== live.m554AmortizationHorizonAuditManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
