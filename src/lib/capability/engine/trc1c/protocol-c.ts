/**
 * TRC-1 + ACVR-2 Amendment C — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 that targets #114's
 * (Amendment B's) measured shortfalls: overall cost above the strongest baseline, A3 (no break-even within 88), A4-A6,
 * A9 (stopping-depth regret 11.7%) and the learning charge. TRC-1 (#112), #113 and #114 stay permanent NOT MET history;
 * their files are imported read-only and pinned byte-identical. A1-A10 are re-computed with IDENTICAL definitions by
 * #113's own evaluator (evaluateACVR2, through #114's evaluateB, both imported unchanged); Amendment B's N1-N2 are carried through
 * #114's evaluator; NC1-NC5 and the enterprise track's EW1-EW3 are extra. The 5% margin, the depth-regret bound, the
 * noise rule and the bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_C } from "./taken-c";

export const C_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment C: measurement-fair, stable-learning amendment (no forced collection between arms, bootstrap-averaged stopping selection)";
export const C_SHORT = "TRC-1 + ACVR-2 Amendment C";
const FX = "fixtures/capability/trc1-acvr2c";
export const C_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_C = "/workspace/trc1-acvr2c-run-data";
export const BASE_COMMIT_C = "894b3ec0c848e98c21defa9bbd14e815806571e9";
export const PRIOR_PREREG_HASH_113_C = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";
export const PRIOR_PREREG_HASH_114 = "f7258dbfcf2e35c39f8f5f18669e9e7276e6ea0d9e1fff24046eb220b61cf6c3";

const TAKEN = new Set(TAKEN_NUMBERS_C);
export function seedSequenceC(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfC(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceC(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}

/** Development (P1, Environment A): six single-instance L5 streams, three seen families, parameters new to the repository. */
export const DEV_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "dev-c-subst-k9-L5", family: "subst", L: 5, k: 9, count: 1, unseen: false },
  { id: "dev-c-subst-k12-L5", family: "subst", L: 5, k: 12, count: 1, unseen: false },
  { id: "dev-c-mutsubst-k8-mu012-L5", family: "mutsubst", L: 5, k: 8, mu: 0.012, count: 1, unseen: false },
  { id: "dev-c-mutsubst-k11-mu006-L5", family: "mutsubst", L: 5, k: 11, mu: 0.006, count: 1, unseen: false },
  { id: "dev-c-iid-k12-L5", family: "iid", L: 5, k: 12, count: 1, unseen: false },
  { id: "dev-c-iid-k7-L5", family: "iid", L: 5, k: 7, count: 1, unseen: false },
];
/** S1 held-out (30 workloads): #113's eight held-out shapes (family, L, count), every parameter moved to an adjacent value never used before. */
export const S1_HELD_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "held-c-subst-k7-L8", family: "subst", L: 8, k: 7, count: 4, unseen: false },
  { id: "held-c-subst-k12-L7", family: "subst", L: 7, k: 12, count: 4, unseen: false },
  { id: "held-c-mutsubst-k11-mu013-L7", family: "mutsubst", L: 7, k: 11, mu: 0.013, count: 4, unseen: false },
  { id: "held-c-mutsubst-k9-mu006-L8", family: "mutsubst", L: 8, k: 9, mu: 0.006, count: 3, unseen: false },
  { id: "held-c-mutsubst-k5-mu040-L7", family: "mutsubst", L: 7, k: 5, mu: 0.04, count: 4, unseen: false },
  { id: "held-c-iid-k20-L7", family: "iid", L: 7, k: 20, count: 4, unseen: false },
  { id: "held-c-iid-k7-L7", family: "iid", L: 7, k: 7, count: 4, unseen: false },
  { id: "held-c-iid-k6-L8", family: "iid", L: 8, k: 6, count: 3, unseen: false },
];
/** S1 unseen families (14 workloads): #113's four unseen shapes with adjacent fresh parameters. */
export const S1_UNSEEN_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "unseen-c-periodic-p53-k14-L7", family: "periodic", L: 7, k: 14, period: 53, count: 4, unseen: true },
  { id: "unseen-c-periodic-p977-k19-L8", family: "periodic", L: 8, k: 19, period: 977, count: 3, unseen: true },
  { id: "unseen-c-markov-s930-k13-L7", family: "markov", L: 7, k: 13, stay: 0.93, count: 4, unseen: true },
  { id: "unseen-c-markov-s860-k15-L7", family: "markov", L: 7, k: 15, stay: 0.86, count: 3, unseen: true },
];
/** S2 held-out (16 workloads): S1's eight held-out shapes as NEW independent streams (fresh ruleSeeds), two instances each. */
export const S2_HELD_STREAMS_C: readonly StreamDeclTRC1[] = S1_HELD_STREAMS_C.map((s) => ({ ...s, id: `${s.id}-s2`, count: 2 }));
/**
 * S2 unseen families (28 workloads) — POWER, declared before the seal (not a mechanism): S1's four unseen shapes as new
 * streams (4 instances each) plus three further unseen streams (4 each), so the unseen sample is 42 of the same N = 88
 * (A2 requires N = 88) instead of #113's 28 (disclosed alongside).
 */
export const S2_UNSEEN_STREAMS_C: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_C.map((s) => ({ ...s, id: `${s.id}-s2`, count: 4 })),
  { id: "unseen-c-periodic-p59-k16-L7-s2", family: "periodic", L: 7, k: 16, period: 59, count: 4, unseen: true },
  { id: "unseen-c-markov-s910-k11-L7-s2", family: "markov", L: 7, k: 11, stay: 0.91, count: 4, unseen: true },
  { id: "unseen-c-periodic-p971-k18-L8-s2", family: "periodic", L: 8, k: 18, period: 971, count: 4, unseen: true },
];
/** Pre-seal smoke streams (3266 seeds; never evidence). */
export const SMOKE_DEV_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "smoke-c-dev-subst-k6-L4", family: "subst", L: 4, k: 6, count: 1, unseen: false },
  { id: "smoke-c-dev-mutsubst-k6-mu030-L4", family: "mutsubst", L: 4, k: 6, mu: 0.03, count: 1, unseen: false },
  { id: "smoke-c-dev-iid-k10-L4", family: "iid", L: 4, k: 10, count: 1, unseen: false },
];
export const SMOKE_S1_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "smoke-c-held-subst-k5-L6", family: "subst", L: 6, k: 5, count: 3, unseen: false },
  { id: "smoke-c-held-iid-k9-L6", family: "iid", L: 6, k: 9, count: 3, unseen: false },
  { id: "smoke-c-unseen-markov-s900-k8-L6", family: "markov", L: 6, k: 8, stay: 0.9, count: 3, unseen: true },
];
export const SMOKE_S2_STREAMS_C: readonly StreamDeclTRC1[] = [
  { id: "smoke-c-held-subst-k5-L6-s2", family: "subst", L: 6, k: 5, count: 2, unseen: false },
  { id: "smoke-c-unseen-periodic-p29-k10-L6-s2", family: "periodic", L: 6, k: 10, period: 29, count: 3, unseen: true },
];

export const DEV_SEED_BASE_C = 32600001;
export const S1_HELD_SEED_BASE_C = 32610001;
export const S1_UNSEEN_SEED_BASE_C = 32620001;
export const S2_HELD_SEED_BASE_C = 32630001;
export const S2_UNSEEN_SEED_BASE_C = 32640001;
export const ORDER_SEED_BASE_C = 32650101;
export const BOOTSTRAP_SEED_BASE_C = 32650201;
export const VERIFY_SEED_BASE_C = 32650301;
export const PROBE_SEED_BASE_C = 32650401;
export const WARMUP_SEED_BASE_C = 32650501;
export const CALIBRATION_SEED_BASE_C = 32650601;
export const BAGGING_SEED_BASE_C = 32650701;
export const ENTERPRISE_SEED_BASE_C = 32650801;
export const TDD_SEED_BASE_C = 32650901;
export const SMOKE_SEED_BASE_C = 32660001;
export const MICROBENCH_SEED_BASE_C = 32669001;

export type SuiteC = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number };
export function suiteC(name: "run" | "smoke"): SuiteC {
  if (name === "run") {
    return {
      name, dev: specsOfC(DEV_STREAMS_C, DEV_SEED_BASE_C),
      s1: heldOrderTRC1A([...specsOfC(S1_HELD_STREAMS_C, S1_HELD_SEED_BASE_C), ...specsOfC(S1_UNSEEN_STREAMS_C, S1_UNSEEN_SEED_BASE_C)]),
      s2: heldOrderTRC1A([...specsOfC(S2_HELD_STREAMS_C, S2_HELD_SEED_BASE_C), ...specsOfC(S2_UNSEEN_STREAMS_C, S2_UNSEEN_SEED_BASE_C)]),
      orderSeed: seedSequenceC(ORDER_SEED_BASE_C, 1)[0]!, verifySeed: seedSequenceC(VERIFY_SEED_BASE_C, 1)[0]!, warmupSeed: seedSequenceC(WARMUP_SEED_BASE_C, 1)[0]!,
      bootstrapSeed: seedSequenceC(BOOTSTRAP_SEED_BASE_C, 1)[0]!, probeSeeds: seedSequenceC(PROBE_SEED_BASE_C, 8), calibrationSeed: seedSequenceC(CALIBRATION_SEED_BASE_C, 1)[0]!, baggingSeed: seedSequenceC(BAGGING_SEED_BASE_C, 1)[0]!, enterpriseSeed: seedSequenceC(ENTERPRISE_SEED_BASE_C, 1)[0]!,
    };
  }
  const seq = seedSequenceC(SMOKE_SEED_BASE_C + 900, 15);
  return {
    name, dev: specsOfC(SMOKE_DEV_STREAMS_C, SMOKE_SEED_BASE_C), s1: heldOrderTRC1A(specsOfC(SMOKE_S1_STREAMS_C, SMOKE_SEED_BASE_C + 100)), s2: heldOrderTRC1A(specsOfC(SMOKE_S2_STREAMS_C, SMOKE_SEED_BASE_C + 300)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_C_CHECK(): void {
  const s = suiteC("run");
  const ws = [...s.dev, ...s.s1, ...s.s2];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_C + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^326[0-5]/.test(String(x)))) throw new Error("a seed is outside the declared 3260-3265 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}


export const PRIOR_RESULTS_C =
  "Prior results, permanent history (unchanged): TRC-1 (#112) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A, preregistration b0a4cdba…f46f) NOT MET: A3 (break-even first crossed at n = 23 but not sustained) and A6 (unseen CI crossed zero). Amendment B (#114, preregistration f7258dbf…f6c3, sealed 2026-12-10 18:36:11 PST) NOT MET: E″b 0.026745 vs B 0.024567, ΔC -0.002178 (-8.9%), CI [-0.004585, 0.000228] vs the strongest baseline, 5% margin not met; A3 no crossing within 88; A4, A5, A6 NOT MET (unseen ΔC -0.001608, -6.9%, CI [-0.005149, 0.002171]); A9 regret 11.7% (limit 10%) at tau 0.15; learning CREATE 0.116245 (induced sweep 0.08016).";
export const SHORTFALL_ANALYSIS_C =
  "Analysis of #114's recorded data (with #113's for comparison), no new held-out run; the design is informed by #114's held-out data, which is why Amendment C is tested on fresh held-out seeds sealed before the first run. " +
  "(1) Every #114 arm cost more than #113's, but not equally: re-measured in one process, #114's held-out shapes cost B about 1.5x #113's (workload mix: k and family parameters), so absolute costs across amendments are not comparable. " +
  "(2) Within #114, E″b's allocation-heavy phases inflated: key pass 0.54 to 5.72 ms and reconstruction 0.27 to 3.67 ms on the subst-L8 shape, while B's arithmetic-dominated fold changed far less. A microbenchmark on fresh non-held-out inputs (seed block 3266) traced this to Amendment B's M3, the forced full collection before every arm: with it, E″b at a fixed depth cost about 3x more on a subst input (1.7-2.2 ms to 6.0-6.4 ms) and about 1.1-1.3x on a markov input, but B only about 1.1-1.3x; after a full collection the first allocations of each arm pay heap regrowth, and E″b allocates far more than B. " +
  "(3) The same inflation raised every induced sweep point about 2.4x (26 points, as in #113), hence the 0.080 sweep. tau 0.15 was the dev argmin in 66% of 2000 dev bootstrap resamples and 5 of 6 leave-one-out samples; the six L5 development sweeps are single, non-monotone measurements. " +
  "(4) Per family, E″b won on subst and periodic and lost on markov, low-k iid and high-mu mutsubst; on markov no fixed depth beat B (best E″b@1 0.0216-0.0226 vs B 0.0168-0.0190), the gap being key pass, reconstruction, provenance and journal work (about 4-5 ms per workload). A unit-level low-reuse fallback was evaluated and rejected: on markov 60% of store lookups were cross-workload REUSE hits, which the within-workload duplicate ratio does not predict. " +
  "(5) A9 requires E's depth to equal D's on every workload, so a per-workload switch to B's algorithm would fail A9 by definition; depth must stay the learned tau's depth. " +
  "(6) LOAD 0.068476 (unit journal P2b 0.021883, P4 0.041463) and COORDINATION 0.031215.";
export const MECHANISM_RULE_C =
  "Mechanisms (declared before the seal; no change to a gate, threshold, margin, ordering, restart, learning charge or amortization rule): " +
  "C1 measurement without forced collection, for every arm alike (targets causes 2 and 3): Amendment B's per-arm forced full collection is removed; arms run in the same seeded random order with process.hrtime timing, as in #113's protocol. Amendment B's engine (E″b with M1 deferred-verification restart and M2 lean verification) and store are reused unchanged (imported read-only); the primary is recorded as arm E and called E″c. " +
  "C2 bootstrap-averaged stopping selection (targets A9 and learning stability, zero extra measurement): from the same single induced sweep on the development workloads, tau is the grid value with the least mean, over 1000 seeded bootstrap resamples of the development workloads, of the summed measured cost relative to each resample's minimum; exact ties go to the larger tau. TRC-1's learnTauTRC1 argmin is recorded alongside. The induced sweep, its depths and its full charge are unchanged. " +
  "C3 robust prediction refinement (C3_RULE). " +
  "Power: same shapes and counts as #114 (N = 88; S1 30 held + 14 unseen; S2 16 held + 28 unseen; 42 unseen), every parameter moved to an adjacent value never used before. " +
  "Not changed: arms A-D, the served order, both restarts, the learning charge (once, in full), amortization over measured workloads only, the 5% margin, the 10% regret bound, the noise rule, the bootstrap.";
export const FRAME_C =
  "Frame: Amendment C is a measured-shortfall closure amendment. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, verifies, records, reuses learned capabilities). C tests whether accumulated knowledge makes later execution cheaper than the baseline, with every learning, loading, coordination, verification and execution cost charged.";
export const C3_RULE =
  "C3 robust prediction refinement (targets the refinement shortfall; prediction only, never a decision input): the Workspace's refined model is the frozen policy cost model with every coefficient multiplied by k, the median of actual / frozen-predicted cost over the last 16 completed primary workloads of the sequence (k = 1 before the first; the window is carried across both restarts in the phase record). Chosen on #113's and #114's recorded predictions (disclosed): #114's per-phase refinement was worse than frozen (median |actual/predicted - 1| 0.331 vs 0.207; on |log(actual/predicted)| paired mean difference CI [-0.356, -0.143]) because #114's frozen model was already calibrated; the W16 median-ratio correction was neutral there (CI [-0.033, 0.015]) and better on #113 (CI [0.199, 0.390]). Decisions still use the frozen model, as in #113 and #114.";
export const SHORTFALL_TABLE_C = [
  { row: 1, shortfall: "#114 amortized cost 8.9% worse than the strongest baseline (ΔC -0.002178, CI [-0.004585, 0.000228])", hypothesis: "Without the forced per-arm collection that inflated E's allocation-heavy phases, and with a stable stopping depth, the learned primary costs less per correct outcome than the baseline including learning, loads and coordination.", change: "C1, C2 (learning charged once, in full)", metric: "C per correct outcome, ΔC vs the dev-selected and strongest baselines, relative %, 10,000-resample paired CI", gate: "A4 and A5 (carried, identical definitions, 5% margin), NC1, NC4" },
  { row: 2, shortfall: "#114 no break-even within 88", hypothesis: "Learning cost is recovered within the 88-workload sequence and the cumulative cost stays below the baseline afterwards.", change: "C1, C2", metric: "first crossing n, sustained flag, bootstrap CI of n", gate: "A3 (carried)" },
  { row: 3, shortfall: "#114 depth regret 11.7% (tau 0.15)", hypothesis: "Bootstrap-averaged selection on the same dev sweep picks a depth with regret at most 10% on the held-out sequence, correctness and verification intact.", change: "C2", metric: "depth regret vs the best fixed held-out depth, D/E depth agreement", gate: "A9 and A7 (carried)" },
  { row: 4, shortfall: "#114 refined prediction worse than frozen (median |ratio - 1| 0.331 vs 0.207)", hypothesis: "Robust median-ratio refinement outperforms the frozen model.", change: "C3", metric: "median |log(actual/predicted)| and 10,000-resample paired CI of the per-workload difference |log err frozen| - |log err refined| over the 88 primary workloads", gate: "NC2" },
  { row: 5, shortfall: "#114 unseen families negative (ΔC -6.9%, CI [-0.005149, 0.002171])", hypothesis: "With fair measurement the learned policy transfers to unseen families with a positive saving, correctness preserved.", change: "C1, C2", metric: "unseen ΔC and paired CI (n = 42)", gate: "A6 and A7 (carried)" },
] as const;
export const ENTERPRISE_RULE_C =
  "Enterprise track (a repo Workbench task, NOT a customer or production workload; no revenue or customer claim): acceptance re-verification of committed hash-chained evidence journals, the check the Workbench runs when it re-admits a journal (verifyJournalTRC1A, imported unchanged: parse every batch, re-link the chain, recompute every batch hash and record checksum). Inputs: the committed, non-PHI, non-clinical journals of #113 and #114 (run: unit-journal-final.jsonl of each, 94 batches; smoke: unit-journal-p1.jsonl of each, never evidence). Repeat execution: per journal 12 acceptance packets over growing batch prefixes (11 distinct prefix lengths drawn from 8-93 with the enterprise seed, plus the full journal), the two journals interleaved by the same seed; the growth schedule is simulated over committed files and disclosed as such. Arms per packet, in seeded random order, timed with process.hrtime: PLAIN = the full verification of the packet; REUSE = the Workspace looks up the longest stored verified prefix of the same journal, confirms it byte-identical by SHA-256 over the packet's first bytes, and the Workbench verifies only the remaining batches from the stored chain state (same per-batch work as PLAIN); a mismatch falls back to full verification; the stored state is updated after every packet. REUSE pays its hashing, lookup, store update and its cold first packet per journal. Output per packet: verdict, batch count, record count and chain head.";
export const NEW_GATES_C = [
  "N1-N2 carried from Amendment B (evaluated by #114's evaluator, unchanged definitions).",
  "NC1 learning charge: the CREATE charge is below #114's 0.116245 priced seconds.",
  "NC2 refinement outperforms frozen: over the 88 primary workloads, median |log(actual/refined)| is below median |log(actual/frozen)| AND the 10,000-resample paired bootstrap 95% CI of the mean per-workload difference (|log err frozen| - |log err refined|) lies entirely above zero.",
  "NC3 correctness never traded for cost: every measured run of every arm in P1, P2a, P2b, P4 and P3 is correct, every self-check and probe passes (carried A7 MET), and every enterprise packet output is identical across arms (EW1 MET).",
  "NC4 full-cost accounting: the learning ledger and audit chains verify; the ledger carries at least 4 CREATE items, a unit-journal LOAD item in both restart phases and COORDINATION items; every primary run's priced cost is its full measured lifecycle (keys, compose, provenance, verify, reconstruct, memory, fold); the enterprise REUSE arm's priced cost includes hashing, lookup, store update and verification.",
  "NC5 protocol frozen before measurement: the preregistration is committed before the first drive phase starts (seal commit time earlier than P1's start), every phase record carries the sealed preregistration hash, and the launcher refused to start unless the preregistration re-hashed and matched the code.",
  "EW1 enterprise correctness: on every packet REUSE's output equals PLAIN's, and all tamper probes (one byte changed inside a stored prefix, a truncated batch, a broken link) are refused by both arms with REUSE falling back to full verification.",
  "EW2 enterprise cost: mean per-packet PLAIN - REUSE priced cost is above zero with the 10,000-resample paired bootstrap 95% CI entirely above zero and at least the 5% relative margin, cold packets and store upkeep included.",
  "EW3 enterprise reproduction: the P3 fresh process re-runs every packet in both arms and reproduces every output.",
] as const;
export const DISTINCTIONS_C = [
  "Correctness is never traded for cost: gate NC3 (and A7, EW1); an incorrect outcome earns no credit and its cost stays charged.",
  "Independent reproduction: P3 fresh-process reproduction (A8 carried, EW3).",
  "Unseen-family validation: A6 carried (42 unseen workloads from families and parameters absent from development).",
  "Full-cost accounting: gate NC4; learning charged once in full in this run, no credit for earlier amendments' learning, no reordering, no dropped restarts, no costs moved out of the ledger, no hypothetical volume.",
  "Protocol frozen before measurement: gate NC5; no tuning after results; post-run changes disclosed.",
] as const;
export const VERDICT_RULE_C =
  "Amendment C verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator), Amendment B's N1-N2, the new gates NC1-NC5 and the enterprise gates EW1-EW3 are MET (the enterprise gates ARE required, decided before the seal); NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. TRC-1's G1-G9 are re-evaluated on S1 as a secondary, original-style report. Each shortfall-closure table row is CLOSED only if every gate listed for it is MET.";
export const SEED_RULE_C =
  "Seeds (declared): development 3260xxxx from 32600001; S1 held-out 3261xxxx from 32610001, S1 unseen 3262xxxx from 32620001; S2 held-out 3263xxxx from 32630001, S2 unseen 3264xxxx from 32640001; order 32650101, bootstrap 32650201, verification 32650301, probes 32650401, warm-up 32650501, calibration 32650601, tau bagging 32650701, enterprise schedule 32650801, TDD 32650901 (3265xxxx); smoke 32660001 and microbenchmarks 32669001 (3266xxxx, never evidence). Every declared seed skips the numbers already present in the repository's history in these blocks (TAKEN_NUMBERS_C).";
export const SPLIT_RULE_C =
  "Same phase plan as #113 and #114: P1 (Environment A, fresh process): calibration, development A / B, key passes and the induced sweep, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; P3 fresh-process reproduction of every Environment-B workload.";
export const DIRECTORY_MAPPING_C =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments; #114's walks src/lib/capability/engine/trc1b, src/workbench/execution-b and scripts/trc1b. Both read every new file there as a changed sealed file, so Amendment C's files live in src/lib/capability/engine/trc1c, src/workbench/execution-c and scripts/trc1c (sealed) and scripts/trc1c-post (post-run).";
export const EVIDENCE_BOUNDARY_C =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const THRESHOLDS_C = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, unseenN: 42, unseenN114: 42, tauBaggingResamples: 1000, refineWindow: 16, enterprisePacketsPerJournal: 12, enterpriseMinPrefix: 8 } as const;
/** #114's measured CREATE charge (NC1's reference, from #114's sealed result). */
export const CREATE_114 = 0.11624474699999998;
/** The enterprise track's committed input journals (non-PHI repository fixtures). */
export const ENTERPRISE_JOURNALS_C = {
  run: [{ id: "j113-final", path: "fixtures/capability/trc1-acvr2/unit-journal-final.jsonl" }, { id: "j114-final", path: "fixtures/capability/trc1-acvr2b/unit-journal-final.jsonl" }],
  smoke: [{ id: "j113-p1", path: "fixtures/capability/trc1-acvr2/unit-journal-p1.jsonl" }, { id: "j114-p1", path: "fixtures/capability/trc1-acvr2b/unit-journal-p1.jsonl" }],
} as const;
