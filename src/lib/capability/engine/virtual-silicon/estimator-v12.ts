/**
 * Virtual Silicon V1.2 information reference: a learned, verification-gated table of measured costs and the
 * expected-cost estimator that each level consults before acting.
 * Decision rule (proposed, not a performance theorem): A* = argmin over a of E[C(a) | X, E], where X is the
 * workload signature and E is prior verified experience only. C counts communication, memory, computation,
 * verification and recovery, all of which the V1.1 driver already books into its per-level ledgers.
 * Software operation counts only. No new geometry and no new level.
 */
import type { ArmId } from "./driver-v11";
import type { ResidueProfile } from "./suite-v08";
import type { SignatureV12 } from "./suite-v12";

export type ActionId = "L0-execute" | "L0-recompute" | "delegate-L1-L2" | "reuse-L1" | "reuse-L1-L2" | "allocate-resources";

export type ActionSpec = {
  readonly id: ActionId;
  readonly arm: ArmId | null;
  readonly level: string;
  readonly meaning: string;
  readonly available: boolean;
};

/** Fixed action order. It is also the tie-break order. */
export const ACTIONS: readonly ActionSpec[] = [
  { id: "L0-execute", arm: "flat-closed-form", level: "L0", meaning: "Execute locally at Level 0 with the V1.0 closed-form formulas.", available: true },
  { id: "L0-recompute", arm: "flat", level: "L0", meaning: "Recompute every cell at Level 0 with the full update, no formulas and no memory.", available: true },
  { id: "delegate-L1-L2", arm: "hierarchical-no-memory", level: "L1+L2", meaning: "Delegate to Level 1 clusters composed at Level 2, without memory.", available: true },
  { id: "reuse-L1", arm: "no-recursion", level: "L1", meaning: "Reuse verified Level 1 experience (persistent child records with the cheap check), no Level 2 composites.", available: true },
  { id: "reuse-L1-L2", arm: "hierarchical-v1.0", level: "L1+L2", meaning: "Reuse verified Level 1 and Level 2 experience (V1.0 recursive verified memory).", available: true },
  { id: "allocate-resources", arm: null, level: "none", meaning: "Allocate more resources. The existing engine has no path for this without new geometry or a new level, so it is declared unavailable, is never estimated, and is never chosen.", available: false },
];

export const AVAILABLE_ACTIONS: readonly ActionSpec[] = ACTIONS.filter((item) => item.available);

export const DECISION_RULE =
  "A* = argmin over available actions a of E[C(a) | X, E]. X is the declared workload signature (residue profile, runs, epochs, tasks per epoch, hot and cold widths, cold replay). E is prior verified experience only: entries of the learned table that pass every gate. Proposed, not a performance theorem. Ties break by the fixed action order.";

export const ESTIMATOR_RULE =
  "For action a and profile p, the learned entry holds four epoch proxy numerators B00, B01, B10, B11 measured on the learning instance (2 runs of 2 epochs of the same four tasks): B00 = four first-sight tasks, B01 = four within-run repeats plus the one-time memory probe harness, B10 = four repeats first met in a later run, B11 = four clean within-run repeats. From X: n_first = hot + cold * K * (R if cold is fresh, else 1); n_cross = (hot + (cold * K if cold is replayed, else 0)) * (R - 1); n_within = R * K * T - n_first - n_cross. Then 4 * E[C(a) | X, E] = n_first * B00 + n_cross * B10 + n_within * B11 + 4 * (B01 - B11). Integer arithmetic throughout; the estimate is that value divided by 4.";

/** Pre-declared policy charges, booked to the adaptive arm. Software ops unless marked memory. */
export const DECISION_OPS_V12 = 52; // 8 signature ops + 8 per action * 5 actions + 4 comparisons
export const CONSULT_READ_MEMORY_OPS = 14; // words read per learned entry
export const CONSULT_GATE_OPS = 10; // gate checks per learned entry
export const FREEZE_MEMORY_OPS = 1; // the chosen action is written once per held-out workload before it runs
export const WRITE_BACK_MEMORY_OPS = 6; // five result words and one tag per held-out workload, after it runs
export const LEARN_WRITE_MEMORY_OPS = 15; // fourteen words and one tag per learned entry
export const ENTRY_GENERATION = 1;

export type LearnedEntry = {
  readonly profile: ResidueProfile;
  readonly action: ActionId;
  readonly generation: number;
  readonly epochNumerators: readonly [number, number, number, number];
  readonly totalNumerator: number;
  readonly verifiedOutcomes: number;
  readonly tasks: number;
  readonly bitExactCells: number;
  readonly cells: number;
  readonly probesRejected: number;
  readonly probesAdversarial: number;
};

export type ConsultResult = { readonly entry: LearnedEntry | null; readonly reasons: readonly string[]; readonly ops: number; readonly memoryOps: number };

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

const keyOf = (profile: string, action: string) => `${profile}|${action}`;

/** The learned table. Only entries written by `admit` carry the admission tag; consult re-verifies every gate. */
export class LearnedTable {
  private readonly entries = new Map<string, LearnedEntry>();
  private readonly tagged = new WeakSet<LearnedEntry>();

  admit(entry: LearnedEntry): number {
    const frozen = deepFreeze({ ...entry, epochNumerators: [...entry.epochNumerators] as unknown as LearnedEntry["epochNumerators"] });
    this.entries.set(keyOf(entry.profile, entry.action), frozen);
    this.tagged.add(frozen);
    return LEARN_WRITE_MEMORY_OPS;
  }

  /** Probe harness only: place a record without the admission path, optionally with the tag. */
  plantForProbe(profile: string, action: string, entry: LearnedEntry, tagged: boolean): number {
    const frozen = deepFreeze({ ...entry, epochNumerators: [...entry.epochNumerators] as unknown as LearnedEntry["epochNumerators"] });
    this.entries.set(keyOf(profile, action), frozen);
    if (tagged) this.tagged.add(frozen);
    return LEARN_WRITE_MEMORY_OPS;
  }

  tryMutate(profile: string, action: string): boolean {
    const entry = this.entries.get(keyOf(profile, action));
    if (!entry) return false;
    try {
      (entry as { totalNumerator: number }).totalNumerator += 1;
    } catch {
      return true;
    }
    return Object.isFrozen(entry);
  }

  consult(profile: ResidueProfile, action: ActionId): ConsultResult {
    const entry = this.entries.get(keyOf(profile, action)) ?? null;
    if (entry === null) return { entry: null, reasons: ["missing"], ops: 1, memoryOps: 1 };
    const reasons: string[] = [];
    if (!this.tagged.has(entry)) reasons.push("admission");
    if (entry.generation !== ENTRY_GENERATION) reasons.push("generation");
    if (entry.profile !== profile || entry.action !== action) reasons.push("identity");
    if (entry.verifiedOutcomes !== entry.tasks) reasons.push("verification:outcomes");
    if (entry.bitExactCells !== entry.cells) reasons.push("verification:bit-exact");
    if (entry.probesRejected !== entry.probesAdversarial) reasons.push("verification:probes");
    if (entry.epochNumerators.reduce((sum, item) => sum + item, 0) !== entry.totalNumerator) reasons.push("verification:total");
    return { entry: reasons.length === 0 ? entry : null, reasons, ops: CONSULT_GATE_OPS, memoryOps: CONSULT_READ_MEMORY_OPS };
  }
}

export type Counts = { readonly first: number; readonly cross: number; readonly within: number };

export function countsFor(x: SignatureV12): Counts {
  const coldIdentities = x.coldPerEpoch * x.epochsPerRun * (x.coldAcrossRuns === "fresh" ? x.runs : 1);
  const first = x.hotPerEpoch + coldIdentities;
  const cross = (x.hotPerEpoch + (x.coldAcrossRuns === "replay" ? x.coldPerEpoch * x.epochsPerRun : 0)) * (x.runs - 1);
  const within = x.runs * x.epochsPerRun * x.tasksPerEpoch - first - cross;
  if (within < 0) throw new Error("signature counts are inconsistent");
  return { first, cross, within };
}

/** Returns 4 * E[C(a) | X, E] as an exact integer. */
export function estimateTimes4(entry: LearnedEntry, counts: Counts): number {
  const [b00, b01, b10, b11] = entry.epochNumerators;
  return counts.first * b00 + counts.cross * b10 + counts.within * b11 + 4 * (b01 - b11);
}

/** Argmin over eligible actions, tie-broken by the fixed action order. */
export function chooseAction(estimates: readonly { readonly action: ActionId; readonly times4: number | null }[]): ActionId | null {
  let best: { action: ActionId; times4: number } | null = null;
  for (const spec of AVAILABLE_ACTIONS) {
    const found = estimates.find((item) => item.action === spec.id);
    if (!found || found.times4 === null) continue;
    if (best === null || found.times4 < best.times4) best = { action: spec.id, times4: found.times4 };
  }
  return best ? best.action : null;
}
