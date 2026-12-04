/**
 * Virtual Silicon V0.9 autonomy. The Level 2 parent evaluates measured evidence and selects the next action.
 * S_{t+1} = F(S_t, A_t, E_t). The action set, warm-up, threshold, and re-probe interval are fixed before any arm runs.
 * Software operation counts only. This module does not modify V0 through V0.8.
 */
import { ACTIONS, type Action } from "./hierarchy-v09";
import type { MemoryCounters } from "./self-memory-v09";

export const WARMUP_EPOCHS = 2;
export const THRESHOLD_NUMERATOR = 1;
export const THRESHOLD_DENOMINATOR = 4;
export const REPROBE_AFTER_EPOCHS = 2;
export const INITIAL_ACTION: Action = "REUSE_AND_RECORD";

/** Per decision: read lookups and verified hits from each of 4 child slots (2 words x 2 operations: read and range check). */
export const EVIDENCE_READ_OPS = 4 * 2 * 2;
/** Per decision: sum two counters (2), hits x 4 (1), lookups x 1 (1), compare (1), write next action (1). No early exit. */
export const DECISION_OPS = 6;
/** Per lookup: one counter increment. Per verified hit: one counter increment. Charged to the evidence ledger. */
export const EVIDENCE_COUNT_OPS = 1;

export const AUTONOMY_RULE =
  "State S_t is (action A_t, epochs spent in that action, the four bounded child records). Actions are REUSE_AND_RECORD (each child looks up its `.self()` record, reuses only a verified entry, and records fresh commits) and COMPUTE_ONLY (no lookup and no write). Evidence E_t is measured on epoch t: eligible lookups L_t and verified hits H_t summed over the four child slots. F: epochs 0 and 1 are warm-up and use REUSE_AND_RECORD. After epoch t >= 1, if A_t is REUSE_AND_RECORD and L_t > 0 and 4 * H_t < L_t (verified hit rate below 1/4), A_{t+1} is COMPUTE_ONLY; otherwise A_{t+1} stays REUSE_AND_RECORD. If A_t is COMPUTE_ONLY and it has run 2 epochs, A_{t+1} is REUSE_AND_RECORD for one re-probe epoch, then the same test applies. Each decision reads 8 evidence words (16 operations) and runs 6 decision operations. Each lookup and each verified hit adds 1 counter operation. The control word to each child costs 2 operations per task. The threshold 1/4 is fixed before the run and is not revised after it.";

export type EpochEvidence = { readonly lookups: number; readonly verifiedHits: number; readonly rejections: number };

export type DecisionRecord = {
  readonly epoch: number;
  readonly action: Action;
  readonly lookups: number;
  readonly verifiedHits: number;
  readonly rejections: number;
  readonly nextAction: Action;
  readonly reason: string;
  readonly ops: number;
};

export function evidenceFrom(before: readonly MemoryCounters[], after: readonly MemoryCounters[]): EpochEvidence {
  let lookups = 0;
  let verifiedHits = 0;
  let rejections = 0;
  for (let index = 0; index < after.length; index += 1) {
    lookups += after[index]!.lookups - before[index]!.lookups;
    verifiedHits += after[index]!.verifiedHits - before[index]!.verifiedHits;
    rejections += after[index]!.rejections - before[index]!.rejections;
  }
  return { lookups, verifiedHits, rejections };
}

export class AutonomyController {
  #action: Action = INITIAL_ACTION;
  #epochsInAction = 0;
  readonly log: DecisionRecord[] = [];

  action(): Action {
    return this.#action;
  }

  /** F(S_t, A_t, E_t). Returns the counted operations of this decision. */
  decide(epoch: number, evidence: EpochEvidence): number {
    let ops = EVIDENCE_READ_OPS;
    let decisionOps = 0;
    const lookups = evidence.lookups;
    decisionOps += 1;
    const hits = evidence.verifiedHits;
    decisionOps += 1;
    const scaledHits = hits * THRESHOLD_DENOMINATOR;
    decisionOps += 1;
    const scaledLookups = lookups * THRESHOLD_NUMERATOR;
    decisionOps += 1;
    const below = lookups > 0 && scaledHits < scaledLookups;
    decisionOps += 1;
    const current = this.#action;
    const spent = this.#epochsInAction + 1;
    let next: Action;
    let reason: string;
    if (epoch + 1 < WARMUP_EPOCHS) {
      next = "REUSE_AND_RECORD";
      reason = "warm-up";
    } else if (current === "REUSE_AND_RECORD") {
      next = below ? "COMPUTE_ONLY" : "REUSE_AND_RECORD";
      reason = below ? "verified hit rate below 1/4" : "verified hit rate at or above 1/4";
    } else if (spent >= REPROBE_AFTER_EPOCHS) {
      next = "REUSE_AND_RECORD";
      reason = "re-probe after 2 compute-only epochs";
    } else {
      next = "COMPUTE_ONLY";
      reason = "compute-only hold";
    }
    decisionOps += 1;
    if (decisionOps !== DECISION_OPS || !ACTIONS.includes(next)) throw new Error("decision ledger drifted");
    ops += decisionOps;
    this.log.push({ epoch, action: current, lookups, verifiedHits: hits, rejections: evidence.rejections, nextAction: next, reason, ops });
    this.#epochsInAction = next === current ? spent : 0;
    this.#action = next;
    return ops;
  }
}
