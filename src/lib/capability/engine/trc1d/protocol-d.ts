/**
 * TRC-1 + ACVR-2 Amendment D — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 that targets #115's
 * (Amendment C's) two measured shortfalls: A4 (the amortized-cost CI vs the dev-selected baseline B touched zero) and NC2
 * (the refined prediction was not better than frozen). TRC-1 (#112), #113, #114 and #115 stay permanent NOT MET history;
 * their files are imported read-only and pinned byte-identical. A1-A10 are re-computed with IDENTICAL definitions by
 * #113's own evaluator (evaluateACVR2, through #114's evaluateB and #115's evaluateC, all imported unchanged); N1-N2,
 * NC1-NC5 and EW1-EW3 are carried through #115's evaluateC with identical definitions; DP1 is an extra, reported gate.
 * The 5% margin, the 10% regret bound, the noise rule and the 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_D } from "./taken-d";

export const D_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment D: variance-reduced measurement, pre-registered power extension and structure-class prediction refinement";
export const D_SHORT = "TRC-1 + ACVR-2 Amendment D";
const FX = "fixtures/capability/trc1-acvr2d";
export const D_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_D = "/workspace/trc1-acvr2d-run-data";
export const BASE_COMMIT_D = "e82f1e23ab077165260e98f2c09373f496d8a864";
export const PRIOR_PREREG_HASH_113_D = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";
export const PRIOR_PREREG_HASH_114_D = "f7258dbfcf2e35c39f8f5f18669e9e7276e6ea0d9e1fff24046eb220b61cf6c3";
export const PRIOR_PREREG_HASH_115 = "0984c2b70a5b8e10ee4c8865b5ff363ed6cad98c7b46224ec0558193214fdc1f";

const TAKEN = new Set(TAKEN_NUMBERS_D);
export function seedSequenceD(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfD(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceD(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}
/** D3's structure class of a workload: its stream with the instance suffix and the sequence suffix (-s2, -s3, -s3b) removed. */
export function structureClassD(workload: string): string {
  return workload.replace(/-w\d+$/, "").replace(/-s\d+b?$/, "");
}

/** Development (P1, Environment A): six single-instance L5 streams, three seen families, parameters new to the repository. */
export const DEV_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "dev-d-subst-k15-L5", family: "subst", L: 5, k: 15, count: 1, unseen: false },
  { id: "dev-d-subst-k6-L5", family: "subst", L: 5, k: 6, count: 1, unseen: false },
  { id: "dev-d-mutsubst-k12-mu010-L5", family: "mutsubst", L: 5, k: 12, mu: 0.01, count: 1, unseen: false },
  { id: "dev-d-mutsubst-k6-mu014-L5", family: "mutsubst", L: 5, k: 6, mu: 0.014, count: 1, unseen: false },
  { id: "dev-d-iid-k11-L5", family: "iid", L: 5, k: 11, count: 1, unseen: false },
  { id: "dev-d-iid-k8-L5", family: "iid", L: 5, k: 8, count: 1, unseen: false },
];
/** S1 held-out (30 workloads): #115's eight held-out shapes (family, L, count), every parameter moved to an adjacent value never used before. */
export const S1_HELD_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "held-d-subst-k6-L8", family: "subst", L: 8, k: 6, count: 4, unseen: false },
  { id: "held-d-subst-k13-L7", family: "subst", L: 7, k: 13, count: 4, unseen: false },
  { id: "held-d-mutsubst-k12-mu014-L7", family: "mutsubst", L: 7, k: 12, mu: 0.014, count: 4, unseen: false },
  { id: "held-d-mutsubst-k10-mu007-L8", family: "mutsubst", L: 8, k: 10, mu: 0.007, count: 3, unseen: false },
  { id: "held-d-mutsubst-k4-mu035-L7", family: "mutsubst", L: 7, k: 4, mu: 0.035, count: 4, unseen: false },
  { id: "held-d-iid-k19-L7", family: "iid", L: 7, k: 19, count: 4, unseen: false },
  { id: "held-d-iid-k8-L7", family: "iid", L: 7, k: 8, count: 4, unseen: false },
  { id: "held-d-iid-k7-L8", family: "iid", L: 8, k: 7, count: 3, unseen: false },
];
/** S1 unseen families (14 workloads): #115's four unseen shapes with adjacent fresh parameters. */
export const S1_UNSEEN_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "unseen-d-periodic-p61-k13-L7", family: "periodic", L: 7, k: 13, period: 61, count: 4, unseen: true },
  { id: "unseen-d-periodic-p967-k17-L8", family: "periodic", L: 8, k: 17, period: 967, count: 3, unseen: true },
  { id: "unseen-d-markov-s940-k12-L7", family: "markov", L: 7, k: 12, stay: 0.94, count: 4, unseen: true },
  { id: "unseen-d-markov-s870-k14-L7", family: "markov", L: 7, k: 14, stay: 0.87, count: 3, unseen: true },
];
/** S2 held-out (16 workloads): S1's eight held-out shapes as NEW independent streams (fresh ruleSeeds), two instances each. */
export const S2_HELD_STREAMS_D: readonly StreamDeclTRC1[] = S1_HELD_STREAMS_D.map((s) => ({ ...s, id: `${s.id}-s2`, count: 2 }));
/** S2 unseen families (28 workloads): S1's four unseen shapes as new streams (4 each) plus three further unseen streams (4 each); 42 unseen of N = 88, as in #115. */
export const S2_UNSEEN_STREAMS_D: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_D.map((s) => ({ ...s, id: `${s.id}-s2`, count: 4 })),
  { id: "unseen-d-periodic-p67-k15-L7-s2", family: "periodic", L: 7, k: 15, period: 67, count: 4, unseen: true },
  { id: "unseen-d-markov-s900-k10-L7-s2", family: "markov", L: 7, k: 10, stay: 0.9, count: 4, unseen: true },
  { id: "unseen-d-periodic-p953-k16-L8-s2", family: "periodic", L: 8, k: 16, period: 953, count: 4, unseen: true },
];
/**
 * S3 — POWER extension (not a mechanism; declared before the seal): 88 further fresh workloads with the same shape mix as
 * S1 + S2 (46 held-out, 42 unseen), as NEW independent streams with fresh seeds, served in P5 after a third restart. The
 * carried gates stay on the 88-workload sequence S1 + S2 (A2 requires N = 88); S3 feeds only the extra gate DP1.
 */
export const S3_HELD_STREAMS_D: readonly StreamDeclTRC1[] = [
  ...S1_HELD_STREAMS_D.map((s) => ({ ...s, id: `${s.id}-s3` })),
  ...S1_HELD_STREAMS_D.map((s) => ({ ...s, id: `${s.id}-s3b`, count: 2 })),
];
export const S3_UNSEEN_STREAMS_D: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_D.map((s) => ({ ...s, id: `${s.id}-s3` })),
  ...S2_UNSEEN_STREAMS_D.map((s) => ({ ...s, id: `${s.id.replace(/-s2$/, "")}-s3b` })),
];
/** Pre-seal smoke streams (3273 seeds; never evidence). */
export const SMOKE_DEV_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "smoke-d-dev-subst-k7-L4", family: "subst", L: 4, k: 7, count: 1, unseen: false },
  { id: "smoke-d-dev-mutsubst-k7-mu025-L4", family: "mutsubst", L: 4, k: 7, mu: 0.025, count: 1, unseen: false },
  { id: "smoke-d-dev-iid-k11-L4", family: "iid", L: 4, k: 11, count: 1, unseen: false },
];
export const SMOKE_S1_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "smoke-d-held-subst-k6-L6", family: "subst", L: 6, k: 6, count: 3, unseen: false },
  { id: "smoke-d-held-iid-k10-L6", family: "iid", L: 6, k: 10, count: 3, unseen: false },
  { id: "smoke-d-unseen-markov-s890-k9-L6", family: "markov", L: 6, k: 9, stay: 0.89, count: 3, unseen: true },
];
export const SMOKE_S2_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "smoke-d-held-subst-k6-L6-s2", family: "subst", L: 6, k: 6, count: 2, unseen: false },
  { id: "smoke-d-unseen-periodic-p31-k11-L6-s2", family: "periodic", L: 6, k: 11, period: 31, count: 3, unseen: true },
];
export const SMOKE_S3_STREAMS_D: readonly StreamDeclTRC1[] = [
  { id: "smoke-d-held-iid-k10-L6-s3", family: "iid", L: 6, k: 10, count: 2, unseen: false },
  { id: "smoke-d-unseen-markov-s890-k9-L6-s3", family: "markov", L: 6, k: 9, stay: 0.89, count: 2, unseen: true },
];

export const DEV_SEED_BASE_D = 32670001;
export const S1_HELD_SEED_BASE_D = 32680001;
export const S1_UNSEEN_SEED_BASE_D = 32690001;
export const S2_HELD_SEED_BASE_D = 32700001;
export const S2_UNSEEN_SEED_BASE_D = 32710001;
export const S3_HELD_SEED_BASE_D = 32705001;
export const S3_UNSEEN_SEED_BASE_D = 32715001;
export const ORDER_SEED_BASE_D = 32720101;
export const BOOTSTRAP_SEED_BASE_D = 32720201;
export const VERIFY_SEED_BASE_D = 32720301;
export const PROBE_SEED_BASE_D = 32720401;
export const WARMUP_SEED_BASE_D = 32720501;
export const CALIBRATION_SEED_BASE_D = 32720601;
export const BAGGING_SEED_BASE_D = 32720701;
export const ENTERPRISE_SEED_BASE_D = 32720801;
export const TDD_SEED_BASE_D = 32720901;
export const SMOKE_SEED_BASE_D = 32730001;
export const MICROBENCH_SEED_BASE_D = 32739001;

export type SuiteD = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number };
export function suiteD(name: "run" | "smoke"): SuiteD {
  if (name === "run") {
    return {
      name, dev: specsOfD(DEV_STREAMS_D, DEV_SEED_BASE_D),
      s1: heldOrderTRC1A([...specsOfD(S1_HELD_STREAMS_D, S1_HELD_SEED_BASE_D), ...specsOfD(S1_UNSEEN_STREAMS_D, S1_UNSEEN_SEED_BASE_D)]),
      s2: heldOrderTRC1A([...specsOfD(S2_HELD_STREAMS_D, S2_HELD_SEED_BASE_D), ...specsOfD(S2_UNSEEN_STREAMS_D, S2_UNSEEN_SEED_BASE_D)]),
      s3: heldOrderTRC1A([...specsOfD(S3_HELD_STREAMS_D, S3_HELD_SEED_BASE_D), ...specsOfD(S3_UNSEEN_STREAMS_D, S3_UNSEEN_SEED_BASE_D)]),
      orderSeed: seedSequenceD(ORDER_SEED_BASE_D, 1)[0]!, verifySeed: seedSequenceD(VERIFY_SEED_BASE_D, 1)[0]!, warmupSeed: seedSequenceD(WARMUP_SEED_BASE_D, 1)[0]!,
      bootstrapSeed: seedSequenceD(BOOTSTRAP_SEED_BASE_D, 1)[0]!, probeSeeds: seedSequenceD(PROBE_SEED_BASE_D, 8), calibrationSeed: seedSequenceD(CALIBRATION_SEED_BASE_D, 1)[0]!, baggingSeed: seedSequenceD(BAGGING_SEED_BASE_D, 1)[0]!, enterpriseSeed: seedSequenceD(ENTERPRISE_SEED_BASE_D, 1)[0]!,
    };
  }
  const seq = seedSequenceD(SMOKE_SEED_BASE_D + 900, 15);
  return {
    name, dev: specsOfD(SMOKE_DEV_STREAMS_D, SMOKE_SEED_BASE_D), s1: heldOrderTRC1A(specsOfD(SMOKE_S1_STREAMS_D, SMOKE_SEED_BASE_D + 100)), s2: heldOrderTRC1A(specsOfD(SMOKE_S2_STREAMS_D, SMOKE_SEED_BASE_D + 300)), s3: heldOrderTRC1A(specsOfD(SMOKE_S3_STREAMS_D, SMOKE_SEED_BASE_D + 500)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_D_CHECK(): void {
  const s = suiteD("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_D + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^(326[7-9]|327[0-2])/.test(String(x)))) throw new Error("a seed is outside the declared 3267-3272 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_D =
  "Prior results, permanent history (unchanged): TRC-1 (#112) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A, preregistration b0a4cdba…f46f) NOT MET: A3 (break-even first crossed at n = 23 but not sustained) and A6 (unseen CI crossed zero). Amendment B (#114, preregistration f7258dbf…f6c3) NOT MET: ΔC -0.002178 (-8.9%) vs the strongest baseline, A3, A4, A5, A6 and A9 (regret 11.7%) NOT MET. " +
  "Amendment C (#115, preregistration 0984c2b7…dc1f, sealed 2026-12-10 19:15:12 PST) NOT MET on two gates: A4 — ΔC +0.002743 (+13.6%, margin met) with the CI vs the dev-selected baseline B [-0.0000174, 0.005459] touching zero while the same arm scored as the strongest baseline gave [0.0000175, 0.005508] (two bootstrap streams of #113's unchanged evaluator); NC2 — refined median |log error| 0.230 vs frozen 0.192, paired CI [-0.035, 0.008]. #115's other gates were MET (break-even 13 sustained, unseen +18.7% CI above zero, regret 5.5% at tau 0.4, enterprise 34.5%); original-style G7 and G8 NOT MET.";
export const SHORTFALL_ANALYSIS_D =
  "Analysis of #115's recorded data (with #113's and #114's recorded predictions for the refinement), no new held-out run; the design is informed by recorded held-out data, which is why Amendment D is tested on fresh held-out seeds sealed before the first run. " +
  "(1) A4 is a power problem at the boundary: per-workload d = B - E - oneOff over N = 88 has mean 0.003705 and sd 0.013195 (SE 0.001407); with learning 0.084632 charged up front the CI lower bound sits at about zero. The top 10 workloads carry 53% of the sum of squares; L8 shapes (iid-k6-L8: E loses on every instance; subst-k7-L8 and periodic-p977/p971 L8: large wins, large spread) and iid-k20-L7 drive it. Restart loads land on single workloads but removing them barely moves the sd (0.013267). " +
  "(2) About 48% of the sum of squares is within-stream spread between independent instances of one shape; within-stream CV of B's own cost is 0.257 and of E's 0.39, and the primary run early in the arm order cost 1.23x its own sweep point at the same depth (late 1.02x): garbage left by the previous arm is collected inside whichever arm runs next. " +
  "(3) Power on recorded data (resampling the 88 d values, learning fixed): P(CI lower bound > 0) about 0.49 at N = 88, 0.81 at 132, 0.89 at 176, 0.975 at 220; halving within-stream spread alone gives about 0.67 at N = 88. A2's identical definition requires the measured sequence to be exactly 88, so a larger carried sequence would fail A2 by definition. " +
  "(4) A microbenchmark on fresh non-held-out inputs (seed block 3273) compared no collection (#115), an untimed young-generation (minor) collection before every arm, and a full collection (#114): the minor collection cut B's within-shape CV (iid-L8 0.37/0.25 to 0.04/0.03; iid-L7-k20 0.32/0.12 to 0.06/0.10) and left E's medians within noise, while the full collection again inflated E (subst-L8 2 to 10-12 ms, periodic-L8 14 to 23 ms). " +
  "(5) NC2: #115's frozen model was nearly calibrated (mean log(actual/frozen) +0.058; within-stream sd 0.26, between-stream sd of means 0.21; same pattern in #114). C3's single global rolling-median factor follows whichever families were served last (lag and family mixing) and only adds estimation noise; there is no instance-index or restart regime structure. A per-structure-class log-space mean of earlier workloads' log(actual/frozen), shrunk toward frozen, is the only candidate that never lost on #113, #114 or #115 (paired mean difference +0.147, +0.010, +0.010), but its CI was entirely above zero only on #113 (#114 [-0.010, 0.029], #115 [-0.004, 0.024]): NC2 may stay NOT MET.";
export const D3_RULE =
  "D3 structure-class prediction refinement (targets NC2; prediction only, never a decision input): for each primary workload the Workspace hands the engine a refined model equal to the frozen policy cost model with every coefficient multiplied by k = exp(S / (n + 4)), where S is the sum and n the count of log(actual / frozen-predicted) over EARLIER completed primary workloads of the same structure class (the stream with its instance suffix and its -s2 / -s3 / -s3b sequence suffix removed), carried across every restart in the phase record; k = 1 for the first workload of a class. The shrinkage weight 4 pulls toward the frozen model. The current workload's actual cost is never used for its own prediction. Chosen on #113's, #114's and #115's recorded predictions (disclosed in the analysis). The frozen model is built exactly as in #115 (calibrateCostModelACVR2 with CALIBRATION_REPS_B); decisions keep the frozen model.";
export const MECHANISM_RULE_D =
  "Mechanisms (declared before the seal; no change to a gate, threshold, margin, ordering, restart, learning charge or amortization rule): " +
  "D1 variance-reduced measurement, for every arm alike (targets analysis points 1, 2 and 4): an untimed young-generation (minor) garbage collection runs immediately before every arm, outside the arm's timed region, in learning (P1) and in every measured phase; arms keep the seeded random order and process.hrtime timing. #115's engine (E″b with M1 and M2, imported read-only), C2's bootstrap-averaged stopping selection and the induced sweep are reused unchanged; the primary is recorded as arm E and called E″d. " +
  "D3 structure-class prediction refinement (D3_RULE). " +
  "POWER (labelled as power, not a mechanism): S3, 88 further fresh workloads with S1 + S2's shape mix, served in P5 after a third restart with the same store and policy journals; the extra gate DP1 applies A4's IDENTICAL computation (#113's evaluateACVR2, dev-selected and strongest baselines, 10,000 resamples, the same bootstrap seed, the 5% margin) to the 176-workload sequence S1 + S2 + S3. #115's A4 used N = 88; the carried A4 in this run also uses N = 88. " +
  "Not changed: arms A-D, the served order rule, the restarts of #115, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, the 5% margin, the 10% regret bound, the noise rule, the bootstrap and its seed derivation (the seed is the first free number of the fresh 3272 block from 32720201, fixed at the seal).";
export const FRAME_D =
  "Frame: Amendment D is a measured-shortfall closure amendment. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, verifies, records, reuses learned capabilities). D tests whether accumulated knowledge makes later execution cheaper than the baseline, with every learning, loading, coordination, verification and execution cost charged, and whether the Workspace's refined prediction beats its frozen model.";
export const SHORTFALL_TABLE_D = [
  { row: 1, shortfall: "#114 amortized cost 8.9% worse than the strongest baseline (ΔC -0.002178, CI [-0.004585, 0.000228])", hypothesis: "The learned primary costs less per correct outcome than the baseline including learning, loads and coordination.", change: "C1, C2, D1 (learning charged once, in full)", metric: "C per correct outcome, ΔC vs the dev-selected and strongest baselines, relative %, 10,000-resample paired CI", gate: "A4 and A5 (carried, identical definitions, 5% margin), NC1, NC4" },
  { row: 2, shortfall: "#114 no break-even within 88", hypothesis: "Learning cost is recovered within the 88-workload sequence and the cumulative cost stays below the baseline afterwards.", change: "C1, C2, D1", metric: "first crossing n, sustained flag, bootstrap CI of n", gate: "A3 (carried)" },
  { row: 3, shortfall: "#114 depth regret 11.7% (tau 0.15)", hypothesis: "Bootstrap-averaged selection on the dev sweep picks a depth with regret at most 10% on the held-out sequence, correctness and verification intact.", change: "C2", metric: "depth regret vs the best fixed held-out depth, D/E depth agreement", gate: "A9 and A7 (carried)" },
  { row: 4, shortfall: "#114 refined prediction worse than frozen (median |ratio - 1| 0.331 vs 0.207)", hypothesis: "Refinement outperforms the frozen model.", change: "D3 (replaces C3)", metric: "median |log(actual/predicted)| and 10,000-resample paired CI over the 88 primary workloads", gate: "NC2" },
  { row: 5, shortfall: "#114 unseen families negative (ΔC -6.9%, CI [-0.005149, 0.002171])", hypothesis: "The learned policy transfers to unseen families with a positive saving, correctness preserved.", change: "C1, C2, D1", metric: "unseen ΔC and paired CI (n = 42)", gate: "A6 and A7 (carried)" },
  { row: 6, shortfall: "#115 A4: CI vs the dev-selected baseline B [-0.0000174, 0.005459] touched zero (ΔC +0.002743, +13.6%; N = 88)", hypothesis: "With an untimed minor collection before every arm, per-workload cost spread falls and the CI vs both baselines lies entirely above zero with the 5% margin.", change: "D1 (mechanism); POWER S3 reported separately as DP1", metric: "A4's identical computation (dC, both CIs, margin) at N = 88; DP1 the same at N = 176", gate: "A4 (carried; DP1 reported alongside)" },
  { row: 7, shortfall: "#115 NC2: refined median |log error| 0.230 vs frozen 0.192, paired CI [-0.035, 0.008]", hypothesis: "Structure-class shrinkage refinement beats the frozen model with the paired CI entirely above zero.", change: "D3 (and D1's lower timing noise)", metric: "NC2's identical metric and CI", gate: "NC2 (carried, identical definition)" },
] as const;
export const ENTERPRISE_RULE_D =
  "Enterprise track: #115's track carried unchanged (a repo Workbench task, NOT a customer or production workload; no revenue or customer claim): acceptance re-verification of the committed, non-PHI, non-clinical journals of #113 and #114 with #115's enterprise code (imported read-only), PLAIN vs REUSE, 12 packets per journal, the enterprise schedule drawn from Amendment D's fresh enterprise seed. EW1-EW3 carried with identical definitions.";
export const NEW_GATES_D = [
  "N1-N2 carried from Amendment B and NC1-NC5, EW1-EW3 carried from Amendment C, all evaluated by #115's evaluateC (imported unchanged; identical definitions, NC1's reference stays #114's 0.116245).",
  "DP1 power extension (extra, REPORTED, not part of the verdict): A4's identical computation (#113's evaluateACVR2: dC > 0, the 10,000-resample CI vs the dev-selected and the strongest baselines entirely above zero, the 5% margin, equal correctness, the noise rule over every round including P5's) over the 176-workload sequence S1 + S2 + S3 with the same bootstrap seed. P5's restart loads are attributed to P5's first workload. MET or NOT MET is reported next to A4; it does not change A4.",
] as const;
export const DISTINCTIONS_D = [
  "Correctness is never traded for cost: NC3 (and A7, EW1); an incorrect outcome earns no credit and its cost stays charged.",
  "Independent reproduction: P3 fresh-process reproduction of S1 + S2 (A8 carried, EW3).",
  "Unseen-family validation: A6 carried (42 unseen workloads from families and parameters absent from development).",
  "Full-cost accounting: NC4; learning charged once in full in this run, no credit for earlier amendments' learning, no reordering, no dropped restarts, no costs moved out of the ledger, no hypothetical volume.",
  "Protocol frozen before measurement: NC5; no tuning after results; post-run changes disclosed.",
] as const;
export const VERDICT_RULE_D =
  "Amendment D verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator), N1-N2, NC1-NC5 and EW1-EW3 is MET; NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. DP1 is reported and does not enter the verdict. TRC-1's G1-G9 are re-evaluated on S1 as a secondary, original-style report. Each closure-table row is CLOSED only if every gate listed for it is MET (row 6: A4; row 7: NC2).";
export const SEED_RULE_D =
  "Seeds (declared): development 3267xxxx from 32670001; S1 held-out 3268xxxx from 32680001, S1 unseen 3269xxxx from 32690001; S2 held-out 3270xxxx from 32700001, S2 unseen 3271xxxx from 32710001; S3 held-out from 32705001 (3270xxxx), S3 unseen from 32715001 (3271xxxx); order 32720101, bootstrap 32720201, verification 32720301, probes 32720401, warm-up 32720501, calibration 32720601, tau bagging 32720701, enterprise schedule 32720801, TDD 32720901 (3272xxxx); smoke 32730001 and microbenchmarks 32739001 (3273xxxx, never evidence). Every declared seed skips the numbers already present in the repository's history in these blocks (TAKEN_NUMBERS_D). #115 used 3260-3266; earlier amendments used 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3259 and the 32475001 / 32485001 blocks.";
export const SPLIT_RULE_D =
  "Phase plan: #115's P1 (Environment A, fresh process): calibration, development A / B, key passes and the induced sweep, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; then (new, POWER) restart; P5 S3 on the same journals; PE enterprise; P3 fresh-process reproduction of S1 + S2 (as #115); PE3 enterprise reproduction.";
export const DIRECTORY_MAPPING_D =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments; #114's walks src/lib/capability/engine/trc1b, src/workbench/execution-b and scripts/trc1b; #115's walks src/lib/capability/engine/trc1c, src/workbench/execution-c and scripts/trc1c. Amendment D's files therefore live in src/lib/capability/engine/trc1d, src/workbench/execution-d and scripts/trc1d (sealed) and scripts/trc1d-post (post-run).";
export const EVIDENCE_BOUNDARY_D =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const THRESHOLDS_D = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, unseenN: 42, carriedN: 88, powerN: 176, tauBaggingResamples: 1000, refineShrinkage: 4, enterprisePacketsPerJournal: 12, enterpriseMinPrefix: 8 } as const;
