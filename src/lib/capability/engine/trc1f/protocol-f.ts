/**
 * TRC-1 + ACVR-2 Amendment F — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 that targets #117's
 * (Amendment E's) three measured shortfalls: A3 (break-even reached at n = 33 but not sustained), A4 (the CI against the
 * development-selected baseline crossed zero) and A6 (the unseen-family CI missed zero by 0.00002), and the flip pattern of
 * A3 / A4 / A6 / A9 / NC2 across #115-#117. TRC-1 (#112), #113, #114, #115, #116 and #117 stay permanent NOT MET history;
 * their files are imported read-only and pinned byte-identical. A1-A10 are re-computed with IDENTICAL definitions by
 * #113's own evaluator (through #114's evaluateB, #115's evaluateC, #116's evaluateD and #117's evaluateE, all imported
 * unchanged); N1-N2, NC1-NC5, EW1-EW3 and the reported DP1, EP1 and EP2 are carried with identical definitions. The new
 * REPLICATION block (R3, R4, R6, R9, RNC2) is extra statistical power, reported next to the carried 88-workload verdict
 * and never substituted into it. The 5% margin, the 10% regret bound, the noise rule and the 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { S1_HELD_STREAMS_E, S1_UNSEEN_STREAMS_E, S2_UNSEEN_STREAMS_E, DEV_STREAMS_E } from "@/lib/capability/engine/trc1e/protocol-e";
import { TAKEN_NUMBERS_F } from "./taken-f";

export const F_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment F: adaptive charged re-measurement of the depth sweep, E3 frozen, and a pre-registered replication block for statistical power";
export const F_SHORT = "TRC-1 + ACVR-2 Amendment F";
const FX = "fixtures/capability/trc1-acvr2f";
export const F_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_F = "/workspace/trc1-acvr2f-run-data";
/** #117's merge commit on main (the base of Amendment F). */
export const BASE_COMMIT_F = "e1fb034973e2346ac9f1cf08bec35d14587e221e";
export const PRIOR_PREREG_HASH_113_F = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";
export const PRIOR_PREREG_HASH_114_F = "f7258dbfcf2e35c39f8f5f18669e9e7276e6ea0d9e1fff24046eb220b61cf6c3";
export const PRIOR_PREREG_HASH_115_F = "0984c2b70a5b8e10ee4c8865b5ff363ed6cad98c7b46224ec0558193214fdc1f";
export const PRIOR_PREREG_HASH_116_F = "062fe9a64d660afd19ab1eb6845a0af1e11dfa4fd5545bd575887914445dc119";
export const PRIOR_PREREG_HASH_117 = "33d5303a6bbc626f9daa579ca1b663e3cf602f145c95a8de3b21b70a51ef0cfb";

const TAKEN = new Set(TAKEN_NUMBERS_F);
export function seedSequenceF(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfF(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceF(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}
const renamed = (xs: readonly StreamDeclTRC1[], suffix = "") => xs.map((s) => ({ ...s, id: `${s.id.replace(/-e-/, "-f-")}${suffix}` }));

/** Development (P1, Environment A): #117's six single-instance L5 development shapes, unchanged parameters, fresh seeds (new workloads). */
export const DEV_STREAMS_F: readonly StreamDeclTRC1[] = renamed(DEV_STREAMS_E);
/** S1 held-out (30) and S1 unseen (14): #117's shapes, fresh seeds. */
export const S1_HELD_STREAMS_F: readonly StreamDeclTRC1[] = renamed(S1_HELD_STREAMS_E);
export const S1_UNSEEN_STREAMS_F: readonly StreamDeclTRC1[] = renamed(S1_UNSEEN_STREAMS_E);
/** S2 held-out (16) and S2 unseen (28): #117's shapes as new independent streams, fresh seeds; 42 unseen of N = 88, identical to #115-#117. */
export const S2_HELD_STREAMS_F: readonly StreamDeclTRC1[] = S1_HELD_STREAMS_F.map((s) => ({ ...s, id: `${s.id}-s2`, count: 2 }));
export const S2_UNSEEN_STREAMS_F: readonly StreamDeclTRC1[] = renamed(S2_UNSEEN_STREAMS_E);
/** One 88-workload block with S1 + S2's shape mix (46 held-out, 42 unseen) as NEW independent streams with the given suffix. */
const blockHeld = (sfx: string): StreamDeclTRC1[] => [...S1_HELD_STREAMS_F.map((s) => ({ ...s, id: `${s.id}-${sfx}` })), ...S1_HELD_STREAMS_F.map((s) => ({ ...s, id: `${s.id}-${sfx}b`, count: 2 }))];
const blockUnseen = (sfx: string): StreamDeclTRC1[] => [...S1_UNSEEN_STREAMS_F.map((s) => ({ ...s, id: `${s.id}-${sfx}` })), ...S2_UNSEEN_STREAMS_F.map((s) => ({ ...s, id: `${s.id.replace(/-s2$/, "")}-${sfx}b` }))];
/** S3 — POWER (as #116 and #117): 88 further fresh workloads served in P5 after a third restart; feeds DP1, EP1, EP2 and the replication block. */
export const S3_HELD_STREAMS_F: readonly StreamDeclTRC1[] = blockHeld("s3");
export const S3_UNSEEN_STREAMS_F: readonly StreamDeclTRC1[] = blockUnseen("s3");
/** R1-R3 — REPLICATION (extra statistical power, declared before the seal): three further 88-workload blocks with the same shape mix as NEW independent streams, served consecutively in ONE phase P6 after a fourth restart. */
export const REPLICATION_BLOCKS_F = ["r1", "r2", "r3"] as const;
export const R_HELD_STREAMS_F: readonly StreamDeclTRC1[] = REPLICATION_BLOCKS_F.flatMap((b) => blockHeld(b));
export const R_UNSEEN_STREAMS_F: readonly StreamDeclTRC1[] = REPLICATION_BLOCKS_F.flatMap((b) => blockUnseen(b));
/** Pre-seal smoke streams (3289 seeds; never evidence). */
export const SMOKE_DEV_STREAMS_F: readonly StreamDeclTRC1[] = [
  { id: "smoke-f-dev-subst-k8-L4", family: "subst", L: 4, k: 8, count: 1, unseen: false },
  { id: "smoke-f-dev-mutsubst-k8-mu022-L4", family: "mutsubst", L: 4, k: 8, mu: 0.022, count: 1, unseen: false },
  { id: "smoke-f-dev-iid-k13-L4", family: "iid", L: 4, k: 13, count: 1, unseen: false },
];
export const SMOKE_S1_STREAMS_F: readonly StreamDeclTRC1[] = [
  { id: "smoke-f-held-subst-k4-L6", family: "subst", L: 6, k: 4, count: 3, unseen: false },
  { id: "smoke-f-held-iid-k11-L6", family: "iid", L: 6, k: 11, count: 3, unseen: false },
  { id: "smoke-f-unseen-markov-s880-k8-L6", family: "markov", L: 6, k: 8, stay: 0.88, count: 3, unseen: true },
];
export const SMOKE_S2_STREAMS_F: readonly StreamDeclTRC1[] = [
  { id: "smoke-f-held-subst-k4-L6-s2", family: "subst", L: 6, k: 4, count: 2, unseen: false },
  { id: "smoke-f-unseen-periodic-p37-k10-L6-s2", family: "periodic", L: 6, k: 10, period: 37, count: 3, unseen: true },
];
export const SMOKE_S3_STREAMS_F: readonly StreamDeclTRC1[] = [
  { id: "smoke-f-held-iid-k11-L6-s3", family: "iid", L: 6, k: 11, count: 2, unseen: false },
  { id: "smoke-f-unseen-markov-s880-k8-L6-s3", family: "markov", L: 6, k: 8, stay: 0.88, count: 2, unseen: true },
];
export const SMOKE_R_STREAMS_F: readonly StreamDeclTRC1[] = [
  { id: "smoke-f-held-subst-k4-L6-r1", family: "subst", L: 6, k: 4, count: 2, unseen: false },
  { id: "smoke-f-unseen-periodic-p37-k10-L6-r1", family: "periodic", L: 6, k: 10, period: 37, count: 2, unseen: true },
];

export const DEV_SEED_BASE_F = 32810101;
export const S1_HELD_SEED_BASE_F = 32820001;
export const S1_UNSEEN_SEED_BASE_F = 32830001;
export const S2_HELD_SEED_BASE_F = 32840001;
export const S2_UNSEEN_SEED_BASE_F = 32850001;
export const S3_HELD_SEED_BASE_F = 32825001;
export const S3_UNSEEN_SEED_BASE_F = 32835001;
export const R_HELD_SEED_BASE_F = 32860001;
export const R_UNSEEN_SEED_BASE_F = 32870001;
export const ORDER_SEED_BASE_F = 32880101;
export const BOOTSTRAP_SEED_BASE_F = 32880201;
export const VERIFY_SEED_BASE_F = 32880301;
export const PROBE_SEED_BASE_F = 32880401;
export const WARMUP_SEED_BASE_F = 32880501;
export const CALIBRATION_SEED_BASE_F = 32880601;
export const BAGGING_SEED_BASE_F = 32880701;
export const ENTERPRISE_SEED_BASE_F = 32880801;
export const TDD_SEED_BASE_F = 32880901;
export const SMOKE_SEED_BASE_F = 32890001;
export const MICROBENCH_SEED_BASE_F = 32899001;

export type SuiteF = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly r: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number };
/** R1-R3 in served order: block by block (r1, then r2, then r3), each block in #113's held-out order. */
function replicationOrder(specs: WorkloadSpecTRC1[], blocks: readonly string[]): WorkloadSpecTRC1[] {
  return blocks.flatMap((b) => heldOrderTRC1A(specs.filter((s) => new RegExp(`-${b}b?$`).test(s.stream))));
}
export function suiteF(name: "run" | "smoke"): SuiteF {
  if (name === "run") {
    return {
      name, dev: specsOfF(DEV_STREAMS_F, DEV_SEED_BASE_F),
      s1: heldOrderTRC1A([...specsOfF(S1_HELD_STREAMS_F, S1_HELD_SEED_BASE_F), ...specsOfF(S1_UNSEEN_STREAMS_F, S1_UNSEEN_SEED_BASE_F)]),
      s2: heldOrderTRC1A([...specsOfF(S2_HELD_STREAMS_F, S2_HELD_SEED_BASE_F), ...specsOfF(S2_UNSEEN_STREAMS_F, S2_UNSEEN_SEED_BASE_F)]),
      s3: heldOrderTRC1A([...specsOfF(S3_HELD_STREAMS_F, S3_HELD_SEED_BASE_F), ...specsOfF(S3_UNSEEN_STREAMS_F, S3_UNSEEN_SEED_BASE_F)]),
      r: replicationOrder([...specsOfF(R_HELD_STREAMS_F, R_HELD_SEED_BASE_F), ...specsOfF(R_UNSEEN_STREAMS_F, R_UNSEEN_SEED_BASE_F)], REPLICATION_BLOCKS_F),
      orderSeed: seedSequenceF(ORDER_SEED_BASE_F, 1)[0]!, verifySeed: seedSequenceF(VERIFY_SEED_BASE_F, 1)[0]!, warmupSeed: seedSequenceF(WARMUP_SEED_BASE_F, 1)[0]!,
      bootstrapSeed: seedSequenceF(BOOTSTRAP_SEED_BASE_F, 1)[0]!, probeSeeds: seedSequenceF(PROBE_SEED_BASE_F, 8), calibrationSeed: seedSequenceF(CALIBRATION_SEED_BASE_F, 1)[0]!, baggingSeed: seedSequenceF(BAGGING_SEED_BASE_F, 1)[0]!, enterpriseSeed: seedSequenceF(ENTERPRISE_SEED_BASE_F, 1)[0]!,
    };
  }
  const seq = seedSequenceF(SMOKE_SEED_BASE_F + 900, 15);
  return {
    name, dev: specsOfF(SMOKE_DEV_STREAMS_F, SMOKE_SEED_BASE_F), s1: heldOrderTRC1A(specsOfF(SMOKE_S1_STREAMS_F, SMOKE_SEED_BASE_F + 100)), s2: heldOrderTRC1A(specsOfF(SMOKE_S2_STREAMS_F, SMOKE_SEED_BASE_F + 300)), s3: heldOrderTRC1A(specsOfF(SMOKE_S3_STREAMS_F, SMOKE_SEED_BASE_F + 500)), r: heldOrderTRC1A(specsOfF(SMOKE_R_STREAMS_F, SMOKE_SEED_BASE_F + 700)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_F_CHECK(): void {
  const s = suiteF("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3, ...s.r];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_F + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^328[1-8]/.test(String(x)))) throw new Error("a seed is outside the declared 3281-3288 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_F =
  "Prior results, permanent history (unchanged): TRC-1 (#112) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A) NOT MET: A3 and A6. Amendment B (#114) NOT MET: ΔC -0.002178 (-8.9%) vs the strongest baseline; A3, A4, A5, A6 and A9 (regret 11.7%). " +
  "Amendment C (#115) NOT MET: A4 (CI vs the dev-selected baseline [-0.0000174, 0.005459]) and NC2 (refined 0.230 vs frozen 0.192). Amendment D (#116) NOT MET: NC2 (0.1917 vs 0.1803, CI [-0.0115, 0.0247]), A6 (+15.5%, CI [-0.000418, 0.006350]) and A9 (regret 13.2% at tau 0.7). " +
  "Amendment E (#117, preregistration 33d5303a…0cfb, sealed 2026-12-10 22:12:56 PST) NOT MET on three gates: A3 — break-even reached at n = 33 but not sustained (CI 9 to more than 88, censored); A4 — ΔC +0.002287 (+9.9%, margin met), CI vs the development-selected baseline B [-0.000683, 0.005052] and vs the strongest (also B) [-0.000700, 0.005146], neither entirely above zero; A6 — unseen families n = 42, +17.1%, CI [-0.0000217, 0.006806]. " +
  "#117 closed NC2 (refined 0.1476 vs frozen 0.1545, CI [0.00121, 0.02623]) and A9 (regret 5.99% at tau 0.6); after learning +15.4% with CI [0.000532, 0.006364]; DP1, EP1 and EP2 MET (reported); enterprise 28.5%; original-style G7 and G8 NOT MET. CREATE 0.111291 (induced sweep 0.090323 vs 0.053388 in #116, because E2 measured every development sweep point twice). " +
  "The flip pattern: A4, A6, A9, NC2 and A3 have flipped between MET and NOT MET across #115, #116 and #117; all sit near their thresholds.";
export const SHORTFALL_ANALYSIS_F =
  "Analysis of #117's recorded data (#115's and #116's for comparison), no new held-out run; written up before the Amendment F code (trc1f-notes/analysis/FINDINGS.md). " +
  "(1) E2's extra charge: the second development sweep runs cost 0.045645 priced s (CREATE 0.111291; with run 1 only 0.065646). Recomputed with #113's evaluator on #117's records with run 1 only charged (analysis only; #117 is not re-scored): A3 MET (22, sustained), A6 MET (CI [0.000497, 0.007324]), A4 still NOT MET (+12.1%, CI [-0.000164, 0.005570]). The whole A3 and A6 loss was E2's extra charge. " +
  "(2) E2's value was the tau decision: with either single run, and with the mean of the two, #117's development data selects tau 0.3; the min of two selects 0.6 (300 random single-run mixes: 0.3 in 185, 0.6 in 115). Unbiased held-out cross-fit regret (best depth picked on one run, costs read on the other; 176 workloads): tau 0.3 +2.5%, 0.4 +1.2%, 0.5 +0.6%, 0.6 -0.2%, 0.7 +4.6%. Reference-sweep regret at tau 0.6 (N = 88): run 1 8.5%, run 2 8.3%, mean 6.9%, min 6.0%; at tau 0.3: 10.3%, 11.6%, 9.4%, 9.1%. Min-of-two on reference sweeps is not optimistic relative to the cross-fit truth (it removes part of the upward noise bias of a minimum over noisy depths); min is the right estimator for one-sided timing spikes. E1 alone cut spikes from 18 to 9 but does not reliably hold A9: single-run selection picks tau 0.3 in 62% of mixes. " +
  "(3) Per-run pass probabilities at N = 88 (replicate sequences resampled from each run): #117 A3 0.43, A4 0.31, A6 0.48, A9 0.90, NC2 0.54, joint 0.055; #116 A4 0.71, A6 0.40, A9 0.39; #115 A4 0.50, A6 0.64, A9 0.98. Every one sits between about 0.3 and 0.9: the flip pattern is power, not a change in the engine. Pooled per-workload saving B - E (descriptive, not evidence): 0.0043-0.0049 priced s (about 19-20% of B) in every run. " +
  "(4) A6: the markov unseen family loses in every one of five sequences (pooled n = 95, mean -0.00192, CI [-0.00288, -0.00100]); periodic gains (n = 115, +0.01111). This is a real engine property: on sticky-markov streams the reuse path costs more than the B baseline. No family is dropped or reweighted and no family-specific change is made. " +
  "(5) Power (identical computations on pooled sequences, #117's 176 workloads as plug-in): A4 needs about 352-440, A6 about 264, A9 176 given a good tau; NC2 saturates near 0.7 (E3 improves the mean, the medians are close: 0.1597 vs 0.1623); A3 cannot reach 0.9 at a larger N (a first-passage statistic: the first crossing happens at a margin of about one workload's saving, drift / sd about 0.30, and re-crosses with probability about 0.5-0.6 whatever the length). Restart loads grow with journal size (microbenchmark: about +0.05 priced s per further 88-workload block), so one restart for the replication blocks rather than one per block.";
export const E3_FROZEN_RULE_F =
  "E3 FROZEN: #117's E3 causal global-bias refinement is imported read-only from #117's sealed oversight-e.ts and used unchanged (same form refined = frozen x exp(g + b), g = median of earlier log(actual / frozen) x n / (n + 8), b = ridge slope on length with ridge 20, applied from n = 3, earlier workloads only, history carried across every restart). No re-selection among candidates. E3 was originally chosen from 14 causal candidates on #114-#116's recorded predictions (disclosed in #117); freezing it now makes Amendment F an independent test of it on fresh workloads with NC2 identical.";
export const F2_RULE =
  "F2 adaptive charged re-measurement of the development depth sweep (replaces E2's blanket double measurement of the development sweep): (a) every induced sweep point E@d of every development workload is measured once (E1 + D1 collections, as every arm); (b) a point is re-measured once more, in a second seeded random order after all first measurements, if it is a spike (its first price exceeds 1.5 x the median of its workload's first prices) or if it lies on the tau decision boundary (it is the depth induced on its workload by a tau whose bootstrap-averaged mean regret on the first measurements is within 0.05 of the minimum); (c) a re-measured point carries the lower of its two prices (the estimator of E2 and of the reference sweeps; applied to every decision-relevant point alike, points left single are at least 0.05 worse in bagged regret); (d) tau is reselected by C2's bootstrap-averaged rule with its tie rule unchanged. Every measurement, first and second, is an itemized CREATE ledger line. Expected cost on #117's recorded pairs: 11-18 of 26 points re-measured, induced sweep 0.064-0.073 priced s (E2 0.090, single 0.045), CREATE about 0.085-0.094; expected value: tau 0.6 selected in both run orders where single runs select 0.3. The spike factor 1.5 and boundary 0.05 were the only values considered for the choice (0.02 tried; it selected 0.3 in one run order).";
export const MECHANISM_RULE_F =
  "Mechanisms (declared before the seal; no change to a gate, threshold, margin, ordering, restart, learning charge or amortization rule): " +
  "E1 collection-controlled measurement, imported unchanged from #117 (every arm alike, learning and every measured phase). " +
  "F2 adaptive charged re-measurement of the development sweep (F2_RULE; targets A3, A4 and A6 through a lower learning charge while holding A9's tau decision). " +
  "E3 frozen (E3_FROZEN_RULE_F; NC2). " +
  "Held-out reference sweeps E@d are measured twice with the lower price kept, exactly as in #117 (uncharged reference arms; A9's measurement identical to #117's); the primary E arm and arms A-D are measured once. " +
  "#116's engine (E″b with M1 and M2), C2's bootstrap-averaged stopping selection, the induced sweep and D1 are reused unchanged; the primary is recorded as arm E and called E″f. " +
  "No engine-side change is made for A6 (no data-supported change applies to all families alike); A6 is targeted only through the lower learning charge. " +
  "Not changed: arms A-D, the served order rule, the restarts of the carried sequence, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, the 5% margin, the 10% regret bound, the noise rule, the bootstrap and its seed derivation (the first free number of the fresh 3288 block from 32880201, fixed at the seal).";
export const REPLICATION_RULE_F =
  "REPLICATION block — extra statistical power, NOT a mechanism, NOT part of the carried verdict: the pooled sequence is S1 + S2 (the carried 88) + S3 (88, P5 after restart 3, as #117) + R1-R3 (264, served consecutively in one phase P6 after restart 4), N = 440, all served by the one policy learned in P1 on the same journals. " +
  "R3, R4, R6 and R9 are A3's, A4's, A6's and A9's IDENTICAL computations by #113's evaluateACVR2 (same bootstrap seed, 10,000 resamples) over the pooled 440 (learning charged once in full; every restart's LOAD and every workload's COORDINATION charged as measured; P5's and P6's restart loads attributed to their first workload); RNC2 is NC2's identical metric and CI (#115's refinementAccuracyC) over the 440 pooled predictions, with n required to equal 440. " +
  "Replication verdict: MET only if R3, R4, R6, R9 and RNC2 are all MET. Expected (pre-registered, from the power analysis): R4 about 0.95, R6 about 0.99, R9 about 0.95, RNC2 about 0.7, R3 about 0.45 (structural; not reachable by N); joint about 0.3. Drive-time budget: about 10-15 minutes for the whole drive (P6 about 5 minutes). " +
  "The carried verdict is unchanged and is never replaced by the replication verdict; the two are reported side by side.";
export const VERDICT_RULE_F =
  "Amendment F verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator, A2 pins N = 88), N1-N2, NC1-NC5 and EW1-EW3 is MET on the primary 88-workload sequence S1 + S2; NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. DP1, EP1 and EP2 (N = 176) and the replication gates R3, R4, R6, R9 and RNC2 (N = 440) are reported and do not enter the verdict. TRC-1's G1-G9 are re-evaluated on S1 as a secondary, original-style report. Each closure-table row is CLOSED only if every gate listed for it is MET (rows 1-10 as #117; row 11: A3; row 12: A4; row 13: A6).";
export const SEED_RULE_F =
  "Seeds (declared): development 3281xxxx from 32810101; S1 held-out 3282xxxx from 32820001, S1 unseen 3283xxxx from 32830001; S2 held-out 3284xxxx from 32840001, S2 unseen 3285xxxx from 32850001; S3 held-out from 32825001 (3282xxxx), S3 unseen from 32835001 (3283xxxx); R1-R3 held-out 3286xxxx from 32860001, unseen 3287xxxx from 32870001; order 32880101, bootstrap 32880201, verification 32880301, probes 32880401, warm-up 32880501, calibration 32880601, tau bagging 32880701, enterprise schedule 32880801, TDD 32880901 (3288xxxx); smoke 32890001 and microbenchmarks 32899001 (3289xxxx, never evidence). Every declared seed skips the numbers already present in the repository's history in blocks 3281-3290 and the two analysis resampling seeds 32810001-32810002 (TAKEN_NUMBERS_F). #117 used 3274-3280 (and 32790201 as its bootstrap seed); earlier amendments used 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3273 and the 32475001 / 32485001 blocks; none is reused.";
export const SPLIT_RULE_F =
  "Phase plan (as #117, plus P6): P1 (Environment A, fresh process): calibration, development A / B, key passes and the F2 induced sweep, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; restart; P5 S3 (POWER); restart; P6 R1-R3 (REPLICATION) on the same journals; PE enterprise; P3 fresh-process reproduction of S1 + S2; PE3 enterprise reproduction.";
export const DIRECTORY_MAPPING_F =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments; #114-#117's walk their own trc1b-trc1e engine, execution-b to execution-e and scripts/trc1b to scripts/trc1e directories. Amendment F's files therefore live in src/lib/capability/engine/trc1f, src/workbench/execution-f and scripts/trc1f (sealed) and scripts/trc1f-post (post-run).";
export const EVIDENCE_BOUNDARY_F =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const FRAME_F =
  "Frame: Amendment F is a measured-shortfall closure amendment. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, verifies, records, reuses learned capabilities). Amendment E advanced prediction and decision quality (NC2 and A9 closed) but the economic verdict stayed NOT MET once learning was fully charged. F's goal is prediction that pays for itself through cheaper, more reliable execution, with every learning, loading, coordination, verification and execution cost charged.";
export const EXPECTED_PASS_F = { A3: 0.45, A4: 0.38, A6: 0.58, A9: 0.85, NC2: 0.48, otherCarriedEach: 0.95, carriedJoint: "0.06-0.09", R3: 0.45, R4: 0.95, R6: 0.99, R9: 0.95, RNC2: 0.7, replicationJoint: 0.3, EP1: 0.85, DP1: 0.7 } as const;
export const THRESHOLDS_F = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, unseenN: 42, carriedN: 88, powerN: 176, powerUnseenN: 84, replicationN: 440, replicationUnseenN: 210, tauBaggingResamples: 1000, remeasureSpikeFactor: 1.5, remeasureBoundaryRegret: 0.05, enterprisePacketsPerJournal: 12, enterpriseMinPrefix: 8 } as const;
/** Rows 1-10 are #117's closure table (recomputed by evaluateE); rows 11-13 are Amendment F's. */
export const SHORTFALL_ROWS_F = [
  { row: 11, shortfall: "#117 A3: break-even reached at n = 33 but not sustained (CI 9 to more than 88, censored)", hypothesis: "With F2's lower learning charge the cumulative cost stays below the baseline once crossed (expected P about 0.45; a first-passage statistic, not reachable by sample size).", change: "F2 (replaces E2's development double sweep)", metric: "A3's identical computation (first crossing n, sustained flag, bootstrap CI)", gate: "A3 (carried; R3 reported alongside)" },
  { row: 12, shortfall: "#117 A4: ΔC +9.9%, CI vs the development-selected baseline [-0.000683, 0.005052]", hypothesis: "With F2's lower learning charge the amortized saving's CI against both baselines lies entirely above zero with the 5% margin (expected P about 0.38 at N = 88; about 0.95 at the pooled 440).", change: "F2", metric: "A4's identical computation (ΔC, both CIs, margin) at N = 88; R4 the same at N = 440", gate: "A4 (carried; R4 reported alongside)" },
  { row: 13, shortfall: "#117 A6: unseen families +17.1%, CI [-0.0000217, 0.006806]", hypothesis: "With F2's lower learning charge (pro-rated by the unseen share) the unseen saving's CI lies entirely above zero (expected P about 0.58 at n = 42; about 0.99 at the pooled 210 unseen). The markov-family loss is a real engine property and stays in the gate.", change: "F2 (charge only; no family-specific change)", metric: "A6's identical computation (n = 42); R6 the same over 210 unseen", gate: "A6 (carried; R6 reported alongside)" },
] as const;
export const ENTERPRISE_RULE_F =
  "Enterprise track: #115's track carried unchanged (a repo Workbench task, NOT a customer or production workload; no revenue or customer claim): acceptance re-verification of the committed, non-PHI, non-clinical journals of #113 and #114 with #115's enterprise code (imported read-only), PLAIN vs REUSE, 12 packets per journal, the enterprise schedule drawn from Amendment F's fresh enterprise seed. EW1-EW3 carried with identical definitions.";
export const NEW_GATES_F = [
  "N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C), DP1 (Amendment D, reported) and EP1 and EP2 (Amendment E, reported) carried with identical definitions through #117's evaluateE (imported unchanged; NC1's reference stays #114's 0.116245).",
  "REPLICATION gates (extra statistical power, REPORTED, not part of the verdict): R3, R4, R6 and R9 = A3's, A4's, A6's and A9's identical computations by #113's evaluateACVR2 over the pooled 440-workload sequence S1 + S2 + S3 + R1-R3 (210 unseen) with the same bootstrap seed; RNC2 = NC2's identical metric and paired CI over the 440 pooled predictions (n must equal 440). Replication verdict MET only if all five are MET.",
] as const;
export const DISTINCTIONS_F = [
  "Correctness is never traded for cost: NC3 (and A7, EW1); an incorrect outcome earns no credit and its cost stays charged; a reference sweep record is correct only if both of its runs are; a re-measured development point only if both are.",
  "Independent reproduction: P3 fresh-process reproduction of S1 + S2 (A8 carried, EW3).",
  "Unseen-family validation: A6 carried (42 unseen workloads, identical to #115-#117); every family kept at its declared weight.",
  "Full-cost accounting: NC4; learning charged once in full in this run (every F2 measurement included), no credit for earlier amendments' learning, no reordering, no dropped restarts, no costs moved out of the ledger, no hypothetical volume; the replication block adds only measured LOAD and COORDINATION.",
  "Protocol frozen before measurement: NC5; E3 frozen; no tuning after results; post-run changes disclosed.",
] as const;
