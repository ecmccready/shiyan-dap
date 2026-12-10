/**
 * TRC-1 + ACVR-1 Amendment A — protocol. A preregistered amendment against TRC-1's measured shortfall (NOT MET: E cost
 * more per correct outcome than the development-selected baseline B). Every threshold, gate definition, arm definition,
 * baseline rule, bootstrap, margin, noise rule and the evaluation function are TRC-1's own, imported unchanged; only the
 * mechanisms (learning procedure M1, lean .self() store M2), the development streams and fresh held-out / unseen seeds
 * and parameters differ, all declared here before any amendment run.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "../trc1/protocol-trc1";
import {
  ARMS_TRC1, BASELINE_CANDIDATES_TRC1, BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, GATES_RULE_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1, NOISE_RULE_TRC1,
  OPERATOR_INTERPRETATION_TRC1, P2A_POSITIONS_TRC1, PRIMARY_ARM_TRC1, TAU_GRID_TRC1, VERDICT_RULE_TRC1, WARMUP_WORKLOADS_TRC1, WORKLOAD_RULE_TRC1, heldOrderTRC1,
} from "../trc1/protocol-trc1";
import { TAKEN_NUMBERS_TRC1A } from "./taken-trc1a";

export const TRC1A_NAME = "Aethel Node — TRC-1 + ACVR-1 Amendment A: cost-targeted amendment of Tetrahedral Recursive Composition with Cost-Aware Verified Reuse";
export const TRC1A_SHORT = "TRC-1 Amendment A";
export const TRC1A_PREREG_PATH = "fixtures/capability/trc1a-cost-amendment-prereg.json";
export const TRC1A_P1_PATH = "fixtures/capability/trc1a-cost-amendment-p1.json";
export const TRC1A_FIXTURE_PATH = "fixtures/capability/trc1a-cost-amendment.json";
export const TRC1A_JOURNAL_P1_PATH = "fixtures/capability/trc1a-cost-amendment-journal-p1.jsonl";
export const TRC1A_JOURNAL_FINAL_PATH = "fixtures/capability/trc1a-cost-amendment-journal-final.jsonl";
export const RUN_DIR_TRC1A = "/workspace/trc1a-run-data";

/** Unchanged from TRC-1 (imported, not restated): these are the thresholds the amendment is judged by. */
export const UNCHANGED_FROM_TRC1 = {
  arms: ARMS_TRC1, primaryArm: PRIMARY_ARM_TRC1, baselineCandidates: BASELINE_CANDIDATES_TRC1, tauGrid: TAU_GRID_TRC1, minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1,
  bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, p2aPositions: P2A_POSITIONS_TRC1,
  warmupWorkloads: WARMUP_WORKLOADS_TRC1, gates: GATES_RULE_TRC1, verdictRule: VERDICT_RULE_TRC1, noiseRule: NOISE_RULE_TRC1, operatorInterpretation: OPERATOR_INTERPRETATION_TRC1, workloadRule: WORKLOAD_RULE_TRC1,
} as const;

const TAKEN = new Set(TAKEN_NUMBERS_TRC1A);
export function seedSequenceTRC1A(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}

/** Development streams (Environment A, P1): six single-instance streams at L5 (M1: smaller and fewer than TRC-1's nine L5-L6 workloads), three seen families, parameters new to the repository. */
export const DEV_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "dev-subst-k7-L5", family: "subst", L: 5, k: 7, count: 1, unseen: false },
  { id: "dev-subst-k9-L5", family: "subst", L: 5, k: 9, count: 1, unseen: false },
  { id: "dev-mutsubst-k8-mu020-L5", family: "mutsubst", L: 5, k: 8, mu: 0.02, count: 1, unseen: false },
  { id: "dev-mutsubst-k9-mu005-L5", family: "mutsubst", L: 5, k: 9, mu: 0.005, count: 1, unseen: false },
  { id: "dev-iid-k14-L5", family: "iid", L: 5, k: 14, count: 1, unseen: false },
  { id: "dev-iid-k5-L5", family: "iid", L: 5, k: 5, count: 1, unseen: false },
];
/**
 * Held-out streams (Environment B, P2): TRC-1's eight held-out streams with the same family, size L and count each, every
 * parameter moved to an adjacent value never used by TRC-1 (declared before any amendment run; overall no more recurrent).
 */
export const HELD_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "held-subst-k8-L8", family: "subst", L: 8, k: 8, count: 4, unseen: false },
  { id: "held-subst-k11-L7", family: "subst", L: 7, k: 11, count: 4, unseen: false },
  { id: "held-mutsubst-k9-mu012-L7", family: "mutsubst", L: 7, k: 9, mu: 0.012, count: 4, unseen: false },
  { id: "held-mutsubst-k8-mu003-L8", family: "mutsubst", L: 8, k: 8, mu: 0.003, count: 3, unseen: false },
  { id: "held-mutsubst-k7-mu050-L7", family: "mutsubst", L: 7, k: 7, mu: 0.05, count: 4, unseen: false },
  { id: "held-iid-k22-L7", family: "iid", L: 7, k: 22, count: 4, unseen: false },
  { id: "held-iid-k5-L7", family: "iid", L: 7, k: 5, count: 4, unseen: false },
  { id: "held-iid-k4-L8", family: "iid", L: 8, k: 4, count: 3, unseen: false },
];
/** Unseen-family streams (Environment B, P2): never in development; TRC-1's four unseen streams with adjacent fresh parameters. */
export const UNSEEN_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "unseen-periodic-p41-k16-L7", family: "periodic", L: 7, k: 16, period: 41, count: 4, unseen: true },
  { id: "unseen-periodic-p997-k22-L8", family: "periodic", L: 8, k: 22, period: 997, count: 3, unseen: true },
  { id: "unseen-markov-s960-k16-L7", family: "markov", L: 7, k: 16, stay: 0.96, count: 4, unseen: true },
  { id: "unseen-markov-s820-k13-L7", family: "markov", L: 7, k: 13, stay: 0.82, count: 3, unseen: true },
];
/** Pre-seal smoke streams (3250 seeds; never measured as evidence). */
export const SMOKE_DEV_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "smoke-dev-subst-k6-L4", family: "subst", L: 4, k: 6, count: 1, unseen: false },
  { id: "smoke-dev-mutsubst-k6-mu030-L4", family: "mutsubst", L: 4, k: 6, mu: 0.03, count: 1, unseen: false },
  { id: "smoke-dev-iid-k10-L4", family: "iid", L: 4, k: 10, count: 1, unseen: false },
];
export const SMOKE_HELD_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "smoke-held-subst-k5-L6", family: "subst", L: 6, k: 5, count: 3, unseen: false },
  { id: "smoke-held-iid-k9-L6", family: "iid", L: 6, k: 9, count: 3, unseen: false },
  { id: "smoke-held-mutsubst-k7-mu030-L6", family: "mutsubst", L: 6, k: 7, mu: 0.03, count: 2, unseen: false },
];
export const SMOKE_UNSEEN_STREAMS_TRC1A: readonly StreamDeclTRC1[] = [
  { id: "smoke-unseen-markov-s900-k8-L6", family: "markov", L: 6, k: 8, stay: 0.9, count: 2, unseen: true },
];

export const DEV_SEED_BASE_TRC1A = 32460001;
export const HELD_SEED_BASE_TRC1A = 32470001;
export const UNSEEN_SEED_BASE_TRC1A = 32480001;
export const ORDER_SEED_BASE_TRC1A = 32490101;
export const BOOTSTRAP_SEED_BASE_TRC1A = 32490201;
export const VERIFY_SEED_BASE_TRC1A = 32490301;
export const PROBE_SEED_BASE_TRC1A = 32490401;
export const WARMUP_SEED_BASE_TRC1A = 32490501;
export const TDD_SEED_BASE_TRC1A = 32490902;
export const SMOKE_SEED_BASE_TRC1A = 32500001;

export function specsOf(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const need = streams.reduce((s, x) => s + 1 + x.count, 0);
  const seq = seedSequenceTRC1A(base, need);
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) {
      const seed = seq[i]!; i += 1;
      out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } });
    }
  }
  return out;
}

export type SuiteTRC1A = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly held: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[] };
export function suiteTRC1A(name: "run" | "smoke"): SuiteTRC1A {
  if (name === "run") {
    return {
      name, dev: specsOf(DEV_STREAMS_TRC1A, DEV_SEED_BASE_TRC1A), held: [...specsOf(HELD_STREAMS_TRC1A, HELD_SEED_BASE_TRC1A), ...specsOf(UNSEEN_STREAMS_TRC1A, UNSEEN_SEED_BASE_TRC1A)],
      orderSeed: seedSequenceTRC1A(ORDER_SEED_BASE_TRC1A, 1)[0]!, verifySeed: seedSequenceTRC1A(VERIFY_SEED_BASE_TRC1A, 1)[0]!, warmupSeed: seedSequenceTRC1A(WARMUP_SEED_BASE_TRC1A, 1)[0]!,
      bootstrapSeed: seedSequenceTRC1A(BOOTSTRAP_SEED_BASE_TRC1A, 1)[0]!, probeSeeds: seedSequenceTRC1A(PROBE_SEED_BASE_TRC1A, 8),
    };
  }
  const seq = seedSequenceTRC1A(SMOKE_SEED_BASE_TRC1A + 900, 13);
  return {
    name, dev: specsOf(SMOKE_DEV_STREAMS_TRC1A, SMOKE_SEED_BASE_TRC1A), held: [...specsOf(SMOKE_HELD_STREAMS_TRC1A, SMOKE_SEED_BASE_TRC1A + 100), ...specsOf(SMOKE_UNSEEN_STREAMS_TRC1A, SMOKE_SEED_BASE_TRC1A + 200)],
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12),
  };
}
export const heldOrderTRC1A = heldOrderTRC1;

/** Refuse if any declared seed is a taken number or outside its block (run at the seal and by the check). */
export function TAKEN_NUMBERS_TRC1A_CHECK(): void {
  const s = suiteTRC1A("run");
  const all = [...s.dev.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), ...s.held.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_TRC1A + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^32(46|47|48|49)/.test(String(x)))) throw new Error("a seed is outside its declared block");
}

export const ORIGINAL_RESULT_TRC1A =
  "TRC-1 + ACVR-1 (PR #112, prereg e401f48cb4ad9f8c224f1f617531cd51b5341e7d79774ee1b9e1064d40523096, sealed 2026-12-10 14:41 PST) is NOT MET and stays permanent history, unchanged: " +
  "primary arm E (recursive + verified .self(), learning 0.3603 charged in full) C = 0.019600 per correct outcome vs the development-selected baseline B (nonrecursive tetrahedral) 0.012077; " +
  "Delta C = -0.007522, paired bootstrap 95% CI [-0.011181, -0.004344], entirely below zero; unseen families (periodic, markov) Delta C = -0.014340, CI [-0.023746, -0.007551]; G7 and G8 NOT MET; G1-G6 and G9 MET (learned tau 0.8, depth regret 4.1%).";

export const SHORTFALL_ANALYSIS_TRC1A =
  "Shortfall analysis (from TRC-1's recorded P1 and held-out data; this amendment is therefore INFORMED BY TRC-1's held-out results, which is why fresh held-out and unseen workloads with fresh seeds and fresh parameters are the independent test): " +
  "(1) Learning dominated: E's held-out numerator was 0.8624 priced s, of which 0.3603 (42%) was the learning charge; without it E was 0.5021 vs B 0.5314. The development sweep E@d (0.3423) ran every depth 0..L of nine L5-L6 workloads cold; by phase it was composition with verification and retention ~58%, journal persistence ~22%, fold ~12%, keys/provenance/reconstruction ~8%; the two iid k16 L6 development workloads alone cost ~0.24, because every depth >= 1 verifies, retains and persists up to ~1,400 never-recurring units. " +
  "Most of those sweep points can never be selected: tau only ever induces the depths at which a workload's duplicate-ratio sequence first falls below a grid value (for an iid workload: 0 and L only). " +
  "(2) .self() overhead per unit: E's retention built a number array per record, hashed a comma-joined text of 16 numbers per record, serialized every batch twice (once for the hash, once for the line), and re-hashed a record's checksum text on EVERY admission (~2.5 us); a level-1 cell costs ~2.6 us to compute, so a REUSE of a cell cost about as much as recomputing it, and E paid ~3.6 us of overhead per computed unit on top of ~2.2 us of compute. " +
  "(3) Per family (E vs B, held-out priced s without learning): subst 0.0077 vs 0.0922 and mutsubst 0.0688 vs 0.0998 (recursion pays), iid 0.1939 vs 0.1937 (tie), unseen periodic 0.1390 vs 0.0891 and unseen markov 0.0927 vs 0.0565 (E dearer). " +
  "The unseen losses were not a wrong depth (the learned depth matched the ex-post best depth on 12 of 14 unseen workloads) and not wasted compression (D, the same compression without the store, beat B on both unseen families: 0.0807 vs 0.0891 and 0.0498 vs 0.0565): they were .self() overhead on many low-recurrence units (periodic p1001: ~1,000 unique cells per workload; markov s800: ~780) plus one 43 ms pause inside E's fold on unseen-periodic-p1001-w2 (E 0.0765 vs the identical-depth sweep run E@1 0.0212; median E minus E@chosen was 0.12 ms). " +
  "(4) Across all held-out workloads, the learned policy on the measured sweep (E@chosen depth) cost 0.4234 vs B 0.5314: the recursive structure itself was already cheaper than B; the learning charge and the store overhead were the shortfall.";

export const MECHANISM_RULE_TRC1A =
  "Mechanism changes (targeted at the analysis; every cost stays charged in full): " +
  "M1 — cheaper honest learning: P1 runs a measured key-only pass per development workload (per-level duplicate ratios up to L) and then runs E′@d ONLY at the depths some tau in the unchanged grid induces on that workload; tau is chosen by TRC-1's unchanged learnTauTRC1 over those measured costs, which is exactly the tau a full sweep would choose (the argmin only ever reads induced depths); the development set is six L5 workloads instead of nine L5-L6. Learning charge = every key pass + every induced sweep run + E′'s development retention pass + the selection time, all priced at Environment A's price and added in full to D′ and E′ on held-out (G8 apportions it by workload count, as TRC-1). " +
  "M2 — lean .self() store with the same guarantees: deeply immutable records (value as a hex string of its 128 bytes, frozen record object), one sha256 per record over a short header plus that hex, one serialization per journal batch with the batch hash over the batch header and the ordered record checksums, and admission that recomputes a record's checksum the first time the process sees that record object and remembers the verdict (records cannot change; any forged or altered record is a different object and is re-checked; a restart re-verifies every record and chain link at load). Every unit E′ computes is still verified with TRC-1's independent one-level check before it is retained; A1-A5 are unchanged; every outcome of every arm is still compared with the oracle. " +
  "Considered and NOT adopted before the seal: an ACVR no-spend route that skips verification and retention of cells when the stopping depth is <= 1 (design microbenchmarks were inconclusive, and with cheap admission a retained cell is repaid by its reuse in later workloads of the same stream); amortizing learning over workloads; dropping any family. " +
  "Unchanged: arms A, B, C are TRC-1's functions; D′ is TRC-1's runCompressedTRC1 with the amendment's learned tau; E′ uses TRC-1's front end, operators, interning, Merkle digests, leaf kernel, verification check and admission rules; baseline = the cheaper of A and B on development data; F = cheapest E′@d in hindsight (reference only); every threshold and gate; TRC-1's evaluateTRC1 computes the verdict.";

export const COST_RULE_TRC1A =
  "Primary cost metric (TRC-1's, unchanged): measured wall-clock of everything an arm does on a workload, priced at the environment backend's single-thread price (AIR-2A backends: Environment A 1 + 1/8, Environment B 1 + 1/4 per second); C = sum of priced cost / number of correct outcomes, pooled over held-out workloads. LEARNING IS CHARGED IN FULL to D′ and E′: every development key pass, every induced sweep run E′@d, E′'s development retention pass and the selection time. Counted primitive operations are secondary. Energy: none measured; power needs a real board.";
export const SPLIT_RULE_TRC1A =
  "P1 (Environment A, whole 8-CPU machine, fresh process): development A/B runs (baseline selection), the key passes and the induced sweep E′@d, tau learning, then E′'s development retention pass (records carry Environment A's key); policy and journal frozen and committed. P2a (Environment B, taskset -c 0-3, fresh process): loads the committed policy and journal (every checksum and link verified), runs held-out positions 1-2 of every stream. P2b (Environment B, a NEW process: the restart): reloads the journal P2a extended, runs positions >= 3, then the probes. P3 (Environment B, fresh process, no restart): reproduces every deterministic output from the P1 journal alone. Arms A-E and E′@d (d = 0..L) run on every held-out workload in a seeded random order, once each; E′@d runs on a copy-on-write snapshot view of the store taken before any arm of the workload runs.";
export const SEED_RULE_TRC1A =
  "Seeds (declared): development 3246xxxx from 32460001, held-out 3247xxxx from 32470001, unseen 3248xxxx from 32480001 (one ruleSeed per stream, one seed per workload), order / bootstrap / verification / probes / warm-up / TDD 3249xxxx, pre-seal smoke 3250xxxx, design-time microbenchmarks 3251xxxx (not evidence), 3252 reserved and unused. Every 3246-3252 number found as an 8-digit window in any diff of any revision (all refs) up to TRC-1's head cc31ddc9 or in its tree (1458 numbers) is skipped. Prefixes 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109 and 3204-3245 are never used. No stream repeats a (family, L, k, parameter) tuple used by TRC-1's development, held-out, unseen or smoke streams.";
export const EVIDENCE_BOUNDARY_TRC1A =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB stays a stub; power needs a real board; any energy figure would be a labelled proxy; the acquisition gate stays LOCKED (0 of 5). No clinical content.";
export const SMOKE_DISCLOSURE_TRC1A_PENDING = "PENDING";
