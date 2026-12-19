/**
 * aethel.execution/1 — Workspace A recursive intelligence and persistence (Plane A: SELECT, GENERALIZE, RECURSE).
 *
 * Maintains a deterministic Workspace A policy state (aethel.workspace-a-policy/1) mapping workload
 * signatures (familyId x objective x densityBucket) to verified strategy performance records.
 *   GENERALIZE extracts cross-workload priors from committed receipts.
 *   RECURSE (self()) updates the selector policy strictly from verified === true committed receipts.
 * Policy state serializes to SHA-256-sealed JSON, rejects tampering, and cold-restarts into a fresh engine.
 */
import {
  WORKSPACE_A_POLICY_SCHEMA,
  deepFreeze,
  hashOf,
  round6,
  type ExecutionObjective,
  type ProviderClass,
} from "./contract";
import { computeReceiptSha256, stageTraceIsCanonical, type ExecutionReceipt } from "./receipt";

export interface StrategyPerformanceRecord {
  readonly strategyId: string;
  readonly providerClass: ProviderClass;
  readonly verified: true;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly latencyMetric: number;
  readonly outputSha256: string;
  readonly receiptSha256: string;
  readonly observations: number;
}

export interface SignaturePolicy {
  readonly signature: string;
  readonly objective: ExecutionObjective;
  readonly records: Readonly<Record<string, StrategyPerformanceRecord>>;
  readonly bestStrategyId: string | null;
}

export interface GeneralizedPriors {
  readonly verifiedReceiptCount: number;
  readonly rejectedReceiptCount: number;
  readonly strategyWinRates: Readonly<Record<string, number>>;
  readonly strategyObservationCounts: Readonly<Record<string, number>>;
  readonly bestStrategyByDensityBucket: Readonly<Record<string, string>>;
  readonly meanVerifiedOutcomesPerCostByProviderClass: Readonly<Record<string, number>>;
}

export interface WorkspaceAPolicyState {
  readonly schema: typeof WORKSPACE_A_POLICY_SCHEMA;
  readonly generation: number;
  readonly signatures: Readonly<Record<string, SignaturePolicy>>;
  readonly priors: GeneralizedPriors;
}

export interface PolicyUpdateOutcome {
  readonly accepted: boolean;
  readonly reason: string;
  readonly receiptSha256: string;
}

export interface SelectionDecision {
  readonly strategyId: string;
  readonly source: "COLD_BASELINE" | "GENERALIZED_PRIOR" | "RECURSED_POLICY";
  readonly signature: string;
}

const EMPTY_PRIORS: GeneralizedPriors = Object.freeze({
  verifiedReceiptCount: 0,
  rejectedReceiptCount: 0,
  strategyWinRates: Object.freeze({}),
  strategyObservationCounts: Object.freeze({}),
  bestStrategyByDensityBucket: Object.freeze({}),
  meanVerifiedOutcomesPerCostByProviderClass: Object.freeze({}),
});

export function emptyPolicyState(): WorkspaceAPolicyState {
  return deepFreeze({ schema: WORKSPACE_A_POLICY_SCHEMA, generation: 0, signatures: {}, priors: EMPTY_PRIORS });
}

function better(objective: ExecutionObjective, a: StrategyPerformanceRecord, b: StrategyPerformanceRecord): boolean {
  if (objective === "min_critical_path_latency") {
    if (a.latencyMetric !== b.latencyMetric) return a.latencyMetric < b.latencyMetric;
    if (a.totalComputeCost !== b.totalComputeCost) return a.totalComputeCost < b.totalComputeCost;
  } else {
    if (a.verifiedUsefulOutcomesPerTotalComputeCost !== b.verifiedUsefulOutcomesPerTotalComputeCost) {
      return a.verifiedUsefulOutcomesPerTotalComputeCost > b.verifiedUsefulOutcomesPerTotalComputeCost;
    }
    if (a.totalComputeCost !== b.totalComputeCost) return a.totalComputeCost < b.totalComputeCost;
    if (a.latencyMetric !== b.latencyMetric) return a.latencyMetric < b.latencyMetric;
  }
  return a.strategyId < b.strategyId;
}

function bestOf(objective: ExecutionObjective, records: Readonly<Record<string, StrategyPerformanceRecord>>): string | null {
  let best: StrategyPerformanceRecord | null = null;
  for (const id of Object.keys(records).sort()) {
    const r = records[id];
    if (!best || better(objective, r, best)) best = r;
  }
  return best ? best.strategyId : null;
}

export class WorkspaceASelfEngine {
  private state: WorkspaceAPolicyState;

  constructor(initial?: WorkspaceAPolicyState) {
    this.state = initial ? deepFreeze(structuredClone(initial) as WorkspaceAPolicyState) : emptyPolicyState();
  }

  getState(): WorkspaceAPolicyState {
    return this.state;
  }

  policySha256(): string {
    return hashOf(this.state);
  }

  /** SELECT: recursed policy for the exact signature, else generalized prior for the family, else cold baseline. */
  select(signature: string, familyId: string, objective: ExecutionObjective, candidates: readonly string[], coldBaseline: string): SelectionDecision {
    const exact = this.state.signatures[signature];
    if (exact && exact.bestStrategyId && candidates.includes(exact.bestStrategyId)) {
      return { strategyId: exact.bestStrategyId, source: "RECURSED_POLICY", signature };
    }
    // Generalized prior: same family and objective, every density bucket, ranked by the objective.
    const related = Object.keys(this.state.signatures)
      .sort()
      .filter((s) => s.startsWith(familyId + "|" + objective + "|"))
      .map((s) => this.state.signatures[s])
      .filter((p) => p.bestStrategyId !== null && candidates.includes(p.bestStrategyId));
    if (related.length > 0) {
      let best: StrategyPerformanceRecord | null = null;
      for (const p of related) {
        const rec = p.records[p.bestStrategyId as string];
        if (rec && (!best || better(objective, rec, best))) best = rec;
      }
      if (best) return { strategyId: best.strategyId, source: "GENERALIZED_PRIOR", signature };
    }
    return { strategyId: coldBaseline, source: "COLD_BASELINE", signature };
  }

  /** RECURSE admission check: only sealed, verified, canonical-trace receipts may update the policy. */
  admit(receipt: ExecutionReceipt): PolicyUpdateOutcome {
    let reason = "accepted_verified_committed_receipt";
    if (receipt.schema !== "aethel.execution/1") reason = "rejected_unknown_schema";
    else if (computeReceiptSha256(receipt) !== receipt.receiptSha256) reason = "rejected_receipt_seal_mismatch";
    else if (!stageTraceIsCanonical(receipt.stageTrace)) reason = "rejected_non_canonical_stage_trace";
    else if (receipt.verified !== true) reason = "rejected_unverified_receipt";
    else if (receipt.outputSha256 !== receipt.oracleSha256 && receipt.providerClass === "CPU_LIVE") reason = "rejected_output_oracle_mismatch";
    else if (!(receipt.totalComputeCost > 0) || !(receipt.verifiedUsefulOutcomes > 0)) reason = "rejected_non_positive_measurement";
    return { accepted: reason === "accepted_verified_committed_receipt", reason, receiptSha256: receipt.receiptSha256 };
  }

  /**
   * COMMIT -> GENERALIZE -> RECURSE for a batch of committed receipts.
   * Unverified, tampered, or malformed receipts are counted as rejected and never change strategy records.
   */
  commitGeneralizeRecurse(receipts: readonly ExecutionReceipt[]): readonly PolicyUpdateOutcome[] {
    const outcomes: PolicyUpdateOutcome[] = [];
    const signatures: Record<string, { signature: string; objective: ExecutionObjective; records: Record<string, StrategyPerformanceRecord> }> = {};
    for (const [sig, p] of Object.entries(this.state.signatures)) {
      signatures[sig] = { signature: sig, objective: p.objective, records: { ...p.records } };
    }
    let verifiedCount = this.state.priors.verifiedReceiptCount;
    for (const receipt of receipts) {
      const outcome = this.admit(receipt);
      outcomes.push(outcome);
      if (!outcome.accepted) {
        // Rejected receipts are reported to the caller but never mutate policy state.
        continue;
      }
      verifiedCount += 1;
      const sig = receipt.workloadSignature;
      if (!signatures[sig]) signatures[sig] = { signature: sig, objective: receipt.objective, records: {} };
      const prev = signatures[sig].records[receipt.selectedStrategyId];
      signatures[sig].records[receipt.selectedStrategyId] = {
        strategyId: receipt.selectedStrategyId,
        providerClass: receipt.providerClass,
        verified: true,
        verifiedUsefulOutcomes: receipt.verifiedUsefulOutcomes,
        totalComputeCost: receipt.totalComputeCost,
        verifiedUsefulOutcomesPerTotalComputeCost: receipt.verifiedUsefulOutcomesPerTotalComputeCost,
        latencyMetric: receipt.latencyMetric,
        outputSha256: receipt.outputSha256,
        receiptSha256: receipt.receiptSha256,
        observations: (prev ? prev.observations : 0) + 1,
      };
    }

    // GENERALIZE: cross-workload priors.
    const wins: Record<string, number> = {};
    const obs: Record<string, number> = {};
    const bucketBest: Record<string, { id: string; score: number }> = {};
    const classSum: Record<string, number> = {};
    const classCount: Record<string, number> = {};
    const finalSignatures: Record<string, SignaturePolicy> = {};
    for (const sig of Object.keys(signatures).sort()) {
      const s = signatures[sig];
      const bestStrategyId = bestOf(s.objective, s.records);
      finalSignatures[sig] = { signature: sig, objective: s.objective, records: s.records, bestStrategyId };
      for (const id of Object.keys(s.records)) {
        obs[id] = (obs[id] ?? 0) + s.records[id].observations;
        classSum[s.records[id].providerClass] = (classSum[s.records[id].providerClass] ?? 0) + s.records[id].verifiedUsefulOutcomesPerTotalComputeCost;
        classCount[s.records[id].providerClass] = (classCount[s.records[id].providerClass] ?? 0) + 1;
      }
      if (bestStrategyId) {
        wins[bestStrategyId] = (wins[bestStrategyId] ?? 0) + 1;
        if (s.objective === "verified_outcomes_per_total_compute_cost") {
          const bucket = sig.split("|")[2] ?? "unknown";
          const score = s.records[bestStrategyId].verifiedUsefulOutcomesPerTotalComputeCost;
          const cur = bucketBest[bucket];
          if (!cur || score > cur.score || (score === cur.score && bestStrategyId < cur.id)) bucketBest[bucket] = { id: bestStrategyId, score };
        }
      }
    }
    const signatureCount = Object.keys(finalSignatures).length;
    const winRates: Record<string, number> = {};
    for (const id of Object.keys(wins).sort()) winRates[id] = round6(wins[id] / Math.max(1, signatureCount));
    const obsSorted: Record<string, number> = {};
    for (const id of Object.keys(obs).sort()) obsSorted[id] = obs[id];
    const bucketSorted: Record<string, string> = {};
    for (const b of Object.keys(bucketBest).sort()) bucketSorted[b] = bucketBest[b].id;
    const classMean: Record<string, number> = {};
    for (const c of Object.keys(classSum).sort()) classMean[c] = round6(classSum[c] / Math.max(1, classCount[c]));

    const acceptedAny = outcomes.some((o) => o.accepted);
    if (!acceptedAny) return outcomes;
    this.state = deepFreeze({
      schema: WORKSPACE_A_POLICY_SCHEMA,
      generation: this.state.generation + 1,
      signatures: finalSignatures,
      priors: {
        verifiedReceiptCount: verifiedCount,
        rejectedReceiptCount: this.state.priors.rejectedReceiptCount,
        strategyWinRates: winRates,
        strategyObservationCounts: obsSorted,
        bestStrategyByDensityBucket: bucketSorted,
        meanVerifiedOutcomesPerCostByProviderClass: classMean,
      },
    });
    return outcomes;
  }

  /** self(): recursive step — returns the policy hash after RECURSE. */
  self(): string {
    return this.policySha256();
  }

  serializePolicyState(): string {
    const payload = this.state;
    return JSON.stringify({ schema: WORKSPACE_A_POLICY_SCHEMA, payload, policySha256: hashOf(payload) }, null, 2) + "\n";
  }

  static deserializePolicyState(serialized: string): { ok: true; state: WorkspaceAPolicyState; policySha256: string } | { ok: false; reason: string } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(serialized);
    } catch {
      return { ok: false, reason: "rejected_invalid_json" };
    }
    if (parsed === null || typeof parsed !== "object") return { ok: false, reason: "rejected_invalid_envelope" };
    const env = parsed as { schema?: unknown; payload?: unknown; policySha256?: unknown };
    if (env.schema !== WORKSPACE_A_POLICY_SCHEMA) return { ok: false, reason: "rejected_unknown_schema" };
    if (env.payload === null || typeof env.payload !== "object" || typeof env.policySha256 !== "string") {
      return { ok: false, reason: "rejected_invalid_envelope" };
    }
    const payload = env.payload as WorkspaceAPolicyState;
    if (payload.schema !== WORKSPACE_A_POLICY_SCHEMA) return { ok: false, reason: "rejected_unknown_payload_schema" };
    const actual = hashOf(payload);
    if (actual !== env.policySha256) return { ok: false, reason: "rejected_policy_seal_mismatch_tamper_detected" };
    return { ok: true, state: deepFreeze(payload), policySha256: actual };
  }

  /** Cold restart: load sealed JSON into a brand-new engine instance. */
  static coldRestart(serialized: string): WorkspaceASelfEngine {
    const r = WorkspaceASelfEngine.deserializePolicyState(serialized);
    if (!r.ok) throw new Error("cold restart refused: " + r.reason);
    return new WorkspaceASelfEngine(r.state);
  }
}
