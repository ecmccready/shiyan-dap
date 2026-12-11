/**
 * TRC-1 + ACVR-2 (TRC-1 Amendment A, expanded by the owner's steer before any seal) — protocol. Builds on the M1 / M2
 * work in src/lib/capability/engine/trc1a/ (kept) and adds the learning-cost architecture (W1), the ACVR-2 decision
 * engine (W2), persistent policy memory (W3), new amendment gates A1-A10 (W4) and the Workspace / Workbench separation
 * (W5). TRC-1's NOT MET and its G1-G9 stay permanent history; G1-G9 are additionally re-evaluated on the amendment's
 * sequence S1 under their original definitions by TRC-1's unchanged evaluateTRC1. The 5% margin is not lowered.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import {
  HELD_STREAMS_TRC1A, UNSEEN_STREAMS_TRC1A, SMOKE_HELD_STREAMS_TRC1A, SMOKE_UNSEEN_STREAMS_TRC1A, SMOKE_SEED_BASE_TRC1A, TAKEN_NUMBERS_TRC1A_CHECK, heldOrderTRC1A, seedSequenceTRC1A, specsOf, suiteTRC1A,
} from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_TRC1A } from "@/lib/capability/engine/trc1a/taken-trc1a";

export const ACVR2_NAME = "Aethel Node — TRC-1 + ACVR-2 (TRC-1 Amendment A): learning-cost architecture, ACVR-2 decision engine and persistent policy memory for Tetrahedral Recursive Composition";
export const ACVR2_SHORT = "TRC-1 + ACVR-2";
const FX = "fixtures/capability/trc1-acvr2";
export const ACVR2_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_ACVR2 = "/workspace/trc1-acvr2-run-data";

/** Sequence S2: TRC-1 Amendment A's twelve held-out / unseen stream shapes again, as NEW independent streams (fresh ruleSeeds and seeds). */
const s2 = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: `${s.id}-s2` }));
export const HELD_S2_STREAMS_ACVR2: readonly StreamDeclTRC1[] = s2(HELD_STREAMS_TRC1A);
export const UNSEEN_S2_STREAMS_ACVR2: readonly StreamDeclTRC1[] = s2(UNSEEN_STREAMS_TRC1A);
export const HELD_S2_SEED_BASE_ACVR2 = 32475001;
export const UNSEEN_S2_SEED_BASE_ACVR2 = 32485001;
export const CALIBRATION_SEED_BASE_ACVR2 = 32490601;
export const AMENDMENT_BOOTSTRAP_OFFSET_ACVR2 = 10;

export type SuiteACVR2 = ReturnType<typeof suiteTRC1A> & { readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly calibrationSeed: number };
export function suiteACVR2(name: "run" | "smoke"): SuiteACVR2 {
  const base = suiteTRC1A(name);
  if (name === "run") {
    const s2w = [...specsOf(HELD_S2_STREAMS_ACVR2, HELD_S2_SEED_BASE_ACVR2), ...specsOf(UNSEEN_S2_STREAMS_ACVR2, UNSEEN_S2_SEED_BASE_ACVR2)];
    return { ...base, s1: heldOrderTRC1A(base.held), s2: heldOrderTRC1A(s2w), calibrationSeed: seedSequenceTRC1A(CALIBRATION_SEED_BASE_ACVR2, 1)[0]! };
  }
  const s2w = [...specsOf(s2(SMOKE_HELD_STREAMS_TRC1A).slice(0, 2), SMOKE_SEED_BASE_TRC1A + 300), ...specsOf(s2(SMOKE_UNSEEN_STREAMS_TRC1A), SMOKE_SEED_BASE_TRC1A + 400)];
  return { ...base, s1: heldOrderTRC1A(base.held), s2: heldOrderTRC1A(s2w), calibrationSeed: seedSequenceTRC1A(SMOKE_SEED_BASE_TRC1A + 950, 1)[0]! };
}

export function TAKEN_NUMBERS_ACVR2_CHECK(): void {
  TAKEN_NUMBERS_TRC1A_CHECK();
  const taken = new Set(TAKEN_NUMBERS_TRC1A);
  const s = suiteACVR2("run");
  const all = [...s.s2.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.calibrationSeed];
  for (const x of all) if (taken.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^32(47|48|49)/.test(String(x)))) throw new Error("an S2 / calibration seed is outside its declared block");
  const s1 = new Set(s.s1.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]));
  if (all.some((x) => s1.has(x))) throw new Error("an S2 seed repeats an S1 seed");
}

export const W1_RULE_ACVR2 =
  "W1 learning-cost architecture. The stopping policy (learned tau, induced-sweep digest, frozen cost model) is learned ONCE in P1 (Environment A) and charged IN FULL in the ledger as CREATE entries: every development key pass, every induced sweep run E″@d, the cost-model calibration, the selection time and E″'s development retention pass. The policy is then persisted (policy memory) and REUSED, never relearned unless invalidated, across two process restarts over N = |S1| + |S2| = 88 measured independent held-out workloads in Environment B: S1 (TRC-1 Amendment A's 44 held-out / unseen workloads: P2a positions 1-2, restart, P2b positions 3+) and S2 (44 workloads of 12 NEW independent streams with the same shapes, fresh ruleSeeds and seeds, after a second restart: P4). Every LOAD (policy memory + unit journal load and verification at each process start), every per-workload COORDINATION cost (policy serving, oversight, predicted-vs-actual bookkeeping; charged inside the primary arm's measured time), and any REFRESH or INVALIDATE is charged in the ledger to the primary arm at the workload where it occurred. Reported: cumulative cost and cumulative cost per correct result of the primary vs the baseline after each served workload (the curve), and the MEASURED break-even volume = the smallest n <= N at which cumulative primary cost (learning included) < cumulative baseline cost, with a bootstrap 95% interval over resampled measured workloads; if it is not reached within N it is reported as 'not reached within 88' and never extrapolated. Secondary, disclosed: the original-style accounting (all learning charged to S1 alone) is TRC-1's evaluateTRC1 on S1, unchanged.";
export const W2_RULE_ACVR2 =
  "W2 ACVR-2 decision engine (primary arm E″, recorded as arm E). For each unique unit: feasible candidates are REUSE (same environment) or TRANSFER (other environment) only when admission A1-A5 passes, and COMPUTE (leaf) or PROMOTE (tetrahedral unit) always; the engine selects the lowest predicted C(a) = C_execution + C_verification + C_storage (+ coordination / transfer / learning share as applicable) under the policy's frozen, measured cost model; a computed unit is retained only after its independent check passes (correctness) and reuse requires provenance equality (provenance). Per level, the policy's learned stopping threshold decides PROMOTE vs CLOSE. A workload failing the contract is ABSTAINed: no execution, outcome unmet, never a success. Every decision's predicted cost is recorded; per workload the predicted cost of the decision-governed phases (compose, fold, reconstruct, memory) is compared with the measured cost (accuracy reported as median |actual/predicted - 1| and the share within a factor of 2). D (TRC-1's compressed arm with the same tau), A, B and C are TRC-1's functions; E″@d is the engine at fixed depth d on a snapshot view (sweep).";
export const W3_RULE_ACVR2 =
  "W3 persistent memory. Policies are content-addressed records (id = sha256 of the canonical body) in an append-only, hash-chained policy journal with a Merkle root over its events (CREATE, APPROVE, SERVE, REFRESH, INVALIDATE); units stay in M2's lean journal. Every process start re-verifies both journals (restart and recovery) and refuses them whole on any mismatch. Versioning: REFRESH creates a superseding version; INVALIDATE retires one; only an approved, not invalidated policy for the workload's contract id and tau grid is served. Learning from previous execution costs: the session refines a copy of the cost model from each workload's measured phases and carries it across restarts in its raw output (predictions only; decisions use the frozen model so outputs stay reproducible). Relearn avoidance: before each workload the Workspace asks the memory for the established decision; a relearn happens only if none is valid; the count of avoided relearns and of relearns is reported, and a probe proves a second request for the same contract returns the stored policy without running any learning sweep, while an invalidated or tampered policy is refused.";
export const W5_RULE_ACVR2 =
  "W5 Workspace / Workbench. Workspace (src/workspace: oversight, economics, orchestration, audit) decides and supervises: allocates phases to environments, approves / serves / invalidates policies, tracks predicted vs actual cost, keeps the learning-cost ledger, computes the amortization and the gates, and keeps a hash-chained audit trail. Workbench (src/workbench: execution, workloads, results) executes: runs arms, builds recursive structures through the engine (src/engine), stores and retrieves verified units, measures execution and verification cost and returns evidence records. The page shows this as a section of the existing /workbench/workspace route, after TRC-1's section, linking back into the pipeline; nothing is removed.";

export const AMENDMENT_GATES_ACVR2 = [
  "A1 full accounting of initial learning: the ledger chain verifies; its CREATE entries itemize every P1 learning cost (key passes, induced sweep runs, calibration, selection, development retention pass) and their sum equals the learning charge used everywhere; it is charged once, in full, to the primary.",
  "A2 actual measured amortization: one policy version served every one of the N = 88 measured workloads across >= 2 process restarts (policy journal SERVE count = 88, LOAD verified in P2a, P2b and P4), relearns = 0 unless an invalidation occurred (then charged), and the relearn-avoidance, invalidation and tamper probes pass.",
  "A3 measured break-even volume: the cumulative primary cost (learning, loads and coordination included) falls below the cumulative baseline cost at some measured n <= 88 and stays below through n = 88. Otherwise NOT MET ('not reached within 88').",
  "A4 strongest-baseline comparison (amortized over the 88 measured workloads, learning charged once): C_primary < C_baseline against BOTH the development-selected baseline and the ex-post strongest of A and B on the 88, each with a paired bootstrap (10,000 resamples) 95% CI of Delta C entirely above zero AND relative improvement >= 5%.",
  "A5 held-out performance after learning: on the 88 held-out workloads, the primary's per-workload cost (coordination and loads included, learning excluded) is below the development-selected baseline's, bootstrap 95% CI of Delta C entirely above zero.",
  "A6 unseen-family generalization: on the 28 unseen-family workloads of S1 + S2, Delta C vs the development-selected baseline with the learning and load charges apportioned by workload count (28/88) has a bootstrap 95% CI entirely above zero.",
  "A7 equivalent correctness: every outcome of every arm (A, B, C, D, E″, E″@d) on S1 + S2 and in P1 equals the oracle; equal correct counts across arms; no E″ unit check failed; no ABSTAIN counted as a success.",
  "A8 independent reproducibility (P3): a fresh process with no restart reproduces every deterministic output of S1 + S2 (values, depths, actions, decisions, operation counts, Merkle roots, ratios, checks) and the final unit-journal and policy-journal heads.",
  "A9 discovered stopping depth: over the 88 measured sweeps the primary's depth comes from the persisted learned tau (D and E″ agree), is below max on >= 1 and above zero on >= 1 workload, the learned depths cost less than always-max, and regret vs the per-workload best measured depth is <= 10%.",
  "A10 decision accounting: every unit decision of the primary is tallied with its predicted cost by action (COMPUTE, REUSE, PROMOTE, CLOSE, TRANSFER, ABSTAIN), every workload has a predicted-vs-actual record, and the predicted-vs-actual accuracy is reported (no accuracy threshold is claimed).",
  "Noise rule (TRC-1's, unchanged): mean foreign load <= 1.0 core and max <= 2.0 over every measured round of P1, P2a, P2b and P4; a failure makes A3-A6 INSUFFICIENT_EVIDENCE.",
] as const;
export const AMENDMENT_VERDICT_RULE_ACVR2 = "Amendment verdict MET iff A1-A10 are all MET (no INSUFFICIENT_EVIDENCE). The original-style re-evaluation of G1-G9 on S1 (TRC-1's evaluateTRC1, learning charged to S1 alone) is reported beside it as a secondary, disclosed comparison and does not change the amendment verdict; TRC-1's original NOT MET is unchanged history.";
export const THRESHOLDS_ACVR2 = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, sequenceN: 88, unseenN: 28 } as const;
export const DIRECTORY_MAPPING_ACVR2 =
  "Directory mapping (owner proposal -> adopted): src/engine/{trc1,acvr2,composition,verification,provenance,memory,policy}, src/workspace/{oversight,economics,orchestration,audit}, scripts/{acvr2,experiments,validation} and fixtures/capability/trc1-acvr2 are new and collide with nothing; src/workbench/ already exists (src/workbench/safety, an earlier milestone) so src/workbench/{execution,workloads,results} are added beside it, nothing in safety is touched; src/app/workbench/workspace (the page route) is untouched apart from the one additive section render; fixtures/capability/trc1-acvr1 is NOT created because TRC-1's evidence lives in flat files fixtures/capability/trc1-acvr1*.json[l] that must stay byte-identical (src/engine/trc1 re-exports TRC-1 read-only instead of copying it). The M1 / M2 files stay where they were committed, under src/lib/capability/engine/trc1a/.";
export const EVIDENCE_BOUNDARY_ACVR2 =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB stays a stub; power needs a real board; the acquisition gate stays LOCKED (0 of 5). P7 is a repeatable customer-workload descriptor and run recipe only: no pricing, revenue or customer claim. No clinical content.";
