/**
 * TRC-1 + ACVR-2 Amendment E — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 that targets #116's
 * (Amendment D's) three measured shortfalls: NC2 (the refined prediction was not better than frozen), A6 (the unseen-family
 * CI crossed zero) and A9 (depth regret 13.2% > 10%). TRC-1 (#112), #113, #114, #115 and #116 stay permanent NOT MET
 * history; their files are imported read-only and pinned byte-identical. A1-A10 are re-computed with IDENTICAL
 * definitions by #113's own evaluator (through #114's evaluateB, #115's evaluateC and #116's evaluateD, all imported
 * unchanged); N1-N2, NC1-NC5, EW1-EW3 and DP1 (reported only) are carried with identical definitions; EP1 and EP2 are
 * extra, reported-only gates. The 5% margin, the 10% regret bound, the noise rule and the 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_E } from "./taken-e";

export const E_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment E: collection-controlled measurement, repeated depth sweep and a causal global-bias prediction refinement";
export const E_SHORT = "TRC-1 + ACVR-2 Amendment E";
const FX = "fixtures/capability/trc1-acvr2e";
export const E_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_E = "/workspace/trc1-acvr2e-run-data";
/** #116's merge commit on main (the base of Amendment E). */
export const BASE_COMMIT_E = "66796108f7dbe7809dfbfcb37008dbb479b2b74c";
export const PRIOR_PREREG_HASH_113_E = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";
export const PRIOR_PREREG_HASH_114_E = "f7258dbfcf2e35c39f8f5f18669e9e7276e6ea0d9e1fff24046eb220b61cf6c3";
export const PRIOR_PREREG_HASH_115_E = "0984c2b70a5b8e10ee4c8865b5ff363ed6cad98c7b46224ec0558193214fdc1f";
export const PRIOR_PREREG_HASH_116 = "062fe9a64d660afd19ab1eb6845a0af1e11dfa4fd5545bd575887914445dc119";

const TAKEN = new Set(TAKEN_NUMBERS_E);
export function seedSequenceE(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfE(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceE(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}

/** Development (P1, Environment A): #116's six single-instance L5 development shapes, every parameter moved to a value new to the repository. */
export const DEV_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "dev-e-subst-k16-L5", family: "subst", L: 5, k: 16, count: 1, unseen: false },
  { id: "dev-e-subst-k4-L5", family: "subst", L: 5, k: 4, count: 1, unseen: false },
  { id: "dev-e-mutsubst-k13-mu011-L5", family: "mutsubst", L: 5, k: 13, mu: 0.011, count: 1, unseen: false },
  { id: "dev-e-mutsubst-k7-mu013-L5", family: "mutsubst", L: 5, k: 7, mu: 0.013, count: 1, unseen: false },
  { id: "dev-e-iid-k15-L5", family: "iid", L: 5, k: 15, count: 1, unseen: false },
  { id: "dev-e-iid-k9-L5", family: "iid", L: 5, k: 9, count: 1, unseen: false },
];
/** S1 held-out (30 workloads): #116's eight held-out shapes (family, L, count), every parameter moved to a value never used before. */
export const S1_HELD_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "held-e-subst-k5-L8", family: "subst", L: 8, k: 5, count: 4, unseen: false },
  { id: "held-e-subst-k14-L7", family: "subst", L: 7, k: 14, count: 4, unseen: false },
  { id: "held-e-mutsubst-k13-mu015-L7", family: "mutsubst", L: 7, k: 13, mu: 0.015, count: 4, unseen: false },
  { id: "held-e-mutsubst-k11-mu006-L8", family: "mutsubst", L: 8, k: 11, mu: 0.006, count: 3, unseen: false },
  { id: "held-e-mutsubst-k5-mu032-L7", family: "mutsubst", L: 7, k: 5, mu: 0.032, count: 4, unseen: false },
  { id: "held-e-iid-k18-L7", family: "iid", L: 7, k: 18, count: 4, unseen: false },
  { id: "held-e-iid-k10-L7", family: "iid", L: 7, k: 10, count: 4, unseen: false },
  { id: "held-e-iid-k9-L8", family: "iid", L: 8, k: 9, count: 3, unseen: false },
];
/** S1 unseen families (14 workloads): #116's four unseen shapes with fresh parameters. */
export const S1_UNSEEN_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "unseen-e-periodic-p59-k12-L7", family: "periodic", L: 7, k: 12, period: 59, count: 4, unseen: true },
  { id: "unseen-e-periodic-p983-k19-L8", family: "periodic", L: 8, k: 19, period: 983, count: 3, unseen: true },
  { id: "unseen-e-markov-s950-k13-L7", family: "markov", L: 7, k: 13, stay: 0.95, count: 4, unseen: true },
  { id: "unseen-e-markov-s850-k15-L7", family: "markov", L: 7, k: 15, stay: 0.85, count: 3, unseen: true },
];
/** S2 held-out (16 workloads): S1's eight held-out shapes as NEW independent streams (fresh ruleSeeds), two instances each. */
export const S2_HELD_STREAMS_E: readonly StreamDeclTRC1[] = S1_HELD_STREAMS_E.map((s) => ({ ...s, id: `${s.id}-s2`, count: 2 }));
/** S2 unseen families (28 workloads): S1's four unseen shapes as new streams (4 each) plus three further unseen streams (4 each); 42 unseen of N = 88, identical to #115 and #116. */
export const S2_UNSEEN_STREAMS_E: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_E.map((s) => ({ ...s, id: `${s.id}-s2`, count: 4 })),
  { id: "unseen-e-periodic-p71-k14-L7-s2", family: "periodic", L: 7, k: 14, period: 71, count: 4, unseen: true },
  { id: "unseen-e-markov-s920-k9-L7-s2", family: "markov", L: 7, k: 9, stay: 0.92, count: 4, unseen: true },
  { id: "unseen-e-periodic-p947-k17-L8-s2", family: "periodic", L: 8, k: 17, period: 947, count: 4, unseen: true },
];
/**
 * S3 — POWER (not a mechanism; declared before the seal; as #116): 88 further fresh workloads with S1 + S2's shape mix
 * (46 held-out, 42 unseen) as NEW independent streams, served in P5 after a third restart. The carried gates stay on the
 * 88-workload sequence S1 + S2 (A2 requires N = 88); S3 feeds only the reported gates DP1, EP1 and EP2.
 */
export const S3_HELD_STREAMS_E: readonly StreamDeclTRC1[] = [
  ...S1_HELD_STREAMS_E.map((s) => ({ ...s, id: `${s.id}-s3` })),
  ...S1_HELD_STREAMS_E.map((s) => ({ ...s, id: `${s.id}-s3b`, count: 2 })),
];
export const S3_UNSEEN_STREAMS_E: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_E.map((s) => ({ ...s, id: `${s.id}-s3` })),
  ...S2_UNSEEN_STREAMS_E.map((s) => ({ ...s, id: `${s.id.replace(/-s2$/, "")}-s3b` })),
];
/** Pre-seal smoke streams (3280 seeds; never evidence). */
export const SMOKE_DEV_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "smoke-e-dev-subst-k8-L4", family: "subst", L: 4, k: 8, count: 1, unseen: false },
  { id: "smoke-e-dev-mutsubst-k8-mu022-L4", family: "mutsubst", L: 4, k: 8, mu: 0.022, count: 1, unseen: false },
  { id: "smoke-e-dev-iid-k13-L4", family: "iid", L: 4, k: 13, count: 1, unseen: false },
];
export const SMOKE_S1_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "smoke-e-held-subst-k4-L6", family: "subst", L: 6, k: 4, count: 3, unseen: false },
  { id: "smoke-e-held-iid-k11-L6", family: "iid", L: 6, k: 11, count: 3, unseen: false },
  { id: "smoke-e-unseen-markov-s880-k8-L6", family: "markov", L: 6, k: 8, stay: 0.88, count: 3, unseen: true },
];
export const SMOKE_S2_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "smoke-e-held-subst-k4-L6-s2", family: "subst", L: 6, k: 4, count: 2, unseen: false },
  { id: "smoke-e-unseen-periodic-p37-k10-L6-s2", family: "periodic", L: 6, k: 10, period: 37, count: 3, unseen: true },
];
export const SMOKE_S3_STREAMS_E: readonly StreamDeclTRC1[] = [
  { id: "smoke-e-held-iid-k11-L6-s3", family: "iid", L: 6, k: 11, count: 2, unseen: false },
  { id: "smoke-e-unseen-markov-s880-k8-L6-s3", family: "markov", L: 6, k: 8, stay: 0.88, count: 2, unseen: true },
];

export const DEV_SEED_BASE_E = 32740101;
export const S1_HELD_SEED_BASE_E = 32750001;
export const S1_UNSEEN_SEED_BASE_E = 32760001;
export const S2_HELD_SEED_BASE_E = 32770001;
export const S2_UNSEEN_SEED_BASE_E = 32780001;
export const S3_HELD_SEED_BASE_E = 32775001;
export const S3_UNSEEN_SEED_BASE_E = 32785001;
export const ORDER_SEED_BASE_E = 32790101;
export const BOOTSTRAP_SEED_BASE_E = 32790201;
export const VERIFY_SEED_BASE_E = 32790301;
export const PROBE_SEED_BASE_E = 32790401;
export const WARMUP_SEED_BASE_E = 32790501;
export const CALIBRATION_SEED_BASE_E = 32790601;
export const BAGGING_SEED_BASE_E = 32790701;
export const ENTERPRISE_SEED_BASE_E = 32790801;
export const TDD_SEED_BASE_E = 32790901;
export const SMOKE_SEED_BASE_E = 32800001;
export const MICROBENCH_SEED_BASE_E = 32809001;

export type SuiteE = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number };
export function suiteE(name: "run" | "smoke"): SuiteE {
  if (name === "run") {
    return {
      name, dev: specsOfE(DEV_STREAMS_E, DEV_SEED_BASE_E),
      s1: heldOrderTRC1A([...specsOfE(S1_HELD_STREAMS_E, S1_HELD_SEED_BASE_E), ...specsOfE(S1_UNSEEN_STREAMS_E, S1_UNSEEN_SEED_BASE_E)]),
      s2: heldOrderTRC1A([...specsOfE(S2_HELD_STREAMS_E, S2_HELD_SEED_BASE_E), ...specsOfE(S2_UNSEEN_STREAMS_E, S2_UNSEEN_SEED_BASE_E)]),
      s3: heldOrderTRC1A([...specsOfE(S3_HELD_STREAMS_E, S3_HELD_SEED_BASE_E), ...specsOfE(S3_UNSEEN_STREAMS_E, S3_UNSEEN_SEED_BASE_E)]),
      orderSeed: seedSequenceE(ORDER_SEED_BASE_E, 1)[0]!, verifySeed: seedSequenceE(VERIFY_SEED_BASE_E, 1)[0]!, warmupSeed: seedSequenceE(WARMUP_SEED_BASE_E, 1)[0]!,
      bootstrapSeed: seedSequenceE(BOOTSTRAP_SEED_BASE_E, 1)[0]!, probeSeeds: seedSequenceE(PROBE_SEED_BASE_E, 8), calibrationSeed: seedSequenceE(CALIBRATION_SEED_BASE_E, 1)[0]!, baggingSeed: seedSequenceE(BAGGING_SEED_BASE_E, 1)[0]!, enterpriseSeed: seedSequenceE(ENTERPRISE_SEED_BASE_E, 1)[0]!,
    };
  }
  const seq = seedSequenceE(SMOKE_SEED_BASE_E + 900, 15);
  return {
    name, dev: specsOfE(SMOKE_DEV_STREAMS_E, SMOKE_SEED_BASE_E), s1: heldOrderTRC1A(specsOfE(SMOKE_S1_STREAMS_E, SMOKE_SEED_BASE_E + 100)), s2: heldOrderTRC1A(specsOfE(SMOKE_S2_STREAMS_E, SMOKE_SEED_BASE_E + 300)), s3: heldOrderTRC1A(specsOfE(SMOKE_S3_STREAMS_E, SMOKE_SEED_BASE_E + 500)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_E_CHECK(): void {
  const s = suiteE("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_E + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^327[4-9]/.test(String(x)))) throw new Error("a seed is outside the declared 3274-3279 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_E =
  "Prior results, permanent history (unchanged): TRC-1 (#112) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A, preregistration b0a4cdba…f46f) NOT MET: A3 (break-even not sustained) and A6 (unseen CI crossed zero). Amendment B (#114, preregistration f7258dbf…f6c3) NOT MET: ΔC -0.002178 (-8.9%) vs the strongest baseline; A3, A4, A5, A6 and A9 (regret 11.7%) NOT MET. " +
  "Amendment C (#115, preregistration 0984c2b7…dc1f) NOT MET: A4 (CI vs the dev-selected baseline [-0.0000174, 0.005459] touched zero; ΔC +0.002743, +13.6%) and NC2 (refined 0.230 vs frozen 0.192, paired CI [-0.035, 0.008]). " +
  "Amendment D (#116, preregistration 062fe9a6…c119, sealed 2026-12-10 21:12:40 PST) NOT MET on three gates: NC2 — refined median |log error| 0.1917 vs frozen 0.1803, paired CI [-0.0115, 0.0247]; A6 — unseen families n = 42, +15.5%, CI [-0.000418, 0.006350] (A6 was MET in #115); A9 — depth regret 13.2% at tau 0.7 (limit 10%; A9 was MET in #115). #116's A4 was MET (ΔC +0.003187, +14.6%, CIs [0.000836, 0.005608] and [0.000867, 0.005597]); break-even 21 sustained; DP1 MET; enterprise 28.2%; original-style G7, G8 and G9 NOT MET.";
export const SHORTFALL_ANALYSIS_E =
  "Analysis of #116's recorded data (and #115's for comparison), no new held-out run; written up before the Amendment E code (trc1e-notes/analysis/FINDINGS.md). " +
  "(1) A6 is sampling noise at the boundary: per-workload unseen d has mean 0.004345, sd 0.011572, net of the pro-rated charge 0.002827, SE 0.001786 (z 1.6; #115: net 0.003612, SE 0.001642, z 2.2). Resampling the recorded values at the pinned n = 42 gives P(pass) 0.35-0.38 (#116) and 0.57-0.60 (#115); the two runs' means differ by well under one SE. The markov unseen streams are negative in both runs and the periodic streams positive: a real engine property, not changed here (no family is dropped or reweighted). n = 42 of 88 is kept identical to #115 and #116; A6 is not redefined; more power is reported only (EP1). " +
  "(2) A9 failed on one sweep point: held-d-iid-k8-L7-w2's E@0 sweep run was priced 0.1903 (fold phase 150.7 ms vs about 30 ms) while the primary at the same depth cost 0.0324; iid carries 72% of the excess and the top 8 workloads 92%. No tau reaches 10% on #116's recorded sweep (0.121-0.151 for tau 0.3-0.7); with timing spikes (> 2.5x the class-arm median) capped, regret is 0.055 at tau 0.7 and 0.043-0.074 for tau 0.4-0.6 (#115 unchanged at 0.055). Spikes per run: #113 24, #114 3, #115 18, #116 18. The dev bagged regret was an exact 4-way tie (tau 0.4-0.7); C2's tie rule (largest) is kept. " +
  "(3) A microbenchmark on fresh non-held-out inputs (seed block 3280, never evidence) found that with D1 alone about 1% of arms spike while V8 reports incremental-marking collection work, and a major collection inside an arm cost 179 ms once; an untimed conditional full collection before an arm (only when the used heap exceeds 1.5x the heap after the previous full collection plus 64 MB) removed the incremental-marking entries and cut spikes to 0.13-0.27% (3 repetitions each); all arms' medians moved +2-4% and E/B about +0.016 in 2 repetitions (disclosed). " +
  "(4) NC2: #116's frozen model under-predicted globally (mean log(actual/frozen) +0.176, median +0.150, sd 0.286) with no class structure (noise-corrected between-class sd 0.000), so D3's per-class factor learned slowly; #115 had almost no global bias (+0.058) and some class structure (0.161). Ceiling on #116: oracle global median +0.029 [0.002, 0.056], cross-validated per-class +0.017 [0.001, 0.032], causal D3 +0.0066 (crosses zero). The only consistent feature is length L (corr with log ratio -0.26 / -0.27); errors are heteroscedastic (corr(|x|, log frozen) -0.25), which favours an L1 (median) location estimate because NC2 scores absolute log error. The calibrated frozen model is near the floor; only a global bias, when present, is causally learnable. " +
  "(5) For reference only (not a gate of #116; recorded data): A6's identical computation over #116's S1 + S2 + S3 (84 unseen) gives ΔC +0.004098 with CI [0.001499, 0.006867] entirely above zero, and A9's over 176 workloads regret 8.9%; this informs EP1 and EP2 and is why their expected pass probabilities are higher than A6's and A9's at N = 88. " +
  "(6) Joint pass probability under Amendment E's mechanisms: A4 about 0.7, A6 about 0.45, A9 about 0.85, NC2 about 0.3, other gates about 0.95: about 0.08 under independence, about 0.1 allowing for A4 / A6 correlation. A MET verdict is unlikely; Amendment E is the best real attempt.";
export const E3_RULE =
  "E3 causal global-bias refinement (targets NC2; prediction only, never a decision input; replaces D3): for each primary workload the Workspace hands the engine a refined model equal to the frozen policy cost model with every coefficient multiplied by k = exp(g + b). With x_i = log(actual / frozen-predicted) of the n EARLIER completed primary workloads (carried across every restart in the phase record) and L their lengths: g = median(x) * n / (n + 8) (a shrunk running median; 0 when n = 0); b = 0 when n < 3, else beta * (L - mean(L)) with beta = sum((L_i - mean L)(x_i - g)) / (sum((L_i - mean L)^2) + 20) (an online ridge slope on length). The current workload's actual cost is never used for its own prediction. Chosen from 14 causal candidates on #114's, #115's and #116's recorded predictions (disclosed; the estimate is optimistic): recorded-data pass in #114 and #116, fail in #115; pre-registered expected P(NC2) about 0.3. The frozen model is built exactly as in #115 and #116; the NC2 metric is unchanged; a pure fallback to frozen is not used (it cannot pass NC2).";
export const MECHANISM_RULE_E =
  "Mechanisms (declared before the seal; no change to a gate, threshold, margin, ordering, restart, learning charge or amortization rule): " +
  "E1 collection-controlled measurement, for every arm alike (targets A9, analysis points 2 and 3; expected to lower A4's and A6's spread too): before every arm, outside its timed region, an untimed full garbage collection runs only when the used heap exceeds 1.5x the used heap after the previous E1 full collection plus 64 MB (decided from the heap alone, never from the arm), then #116's D1 untimed minor collection runs as before; in learning (P1) and every measured phase. " +
  "E2 repeated depth sweep (targets A9, analysis point 2): every fixed-depth sweep arm E@d (held-out sweeps and the development sweep used for tau selection) is measured twice in independent positions of the same seeded random arm order, on two separate snapshot views, and the E@d record carries the lower priced of the two (both timings and both correctness flags are kept on the record; the record counts as correct only if both are). The primary E arm and arms A-D are measured once, as before; learning pays for both sweep runs in full in CREATE. Expected A9 pass probability about 0.85 (spike-capped recorded data: 0.74-0.99 for tau 0.4-0.7; 0.12-0.18 if tau were 0.3). " +
  "E3 causal global-bias prediction refinement (E3_RULE); expected NC2 pass probability about 0.3. " +
  "#116's engine (E″b with M1 and M2), C2's bootstrap-averaged stopping selection (tie rule unchanged), the induced sweep and D1 are reused unchanged; the primary is recorded as arm E and called E″e. Expected A6 pass probability at the pinned n = 42 about 0.45 (no mechanism targets A6's mean; E1 may lower its spread). " +
  "POWER (labelled as power, not a mechanism; as #116): S3, 88 further fresh workloads with S1 + S2's shape mix, served in P5 after a third restart; DP1 (carried, reported), and the new reported-only gates EP1 (A6's identical computation over S1 + S2 + S3, 84 unseen; expected pass probability about 0.6-0.85) and EP2 (A9's identical computation over S1 + S2 + S3). None of DP1, EP1 or EP2 enters the verdict. " +
  "Not changed: arms A-D, the served order rule, the restarts, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, the 5% margin, the 10% regret bound, the noise rule, the bootstrap and its seed derivation (the first free number of the fresh 3279 block from 32790201, fixed at the seal).";
export const FRAME_E =
  "Frame: Amendment E is a measured-shortfall closure amendment. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, verifies, records, reuses learned capabilities). E tests whether accumulated knowledge makes later execution cheaper than the baseline, with every learning, loading, coordination, verification and execution cost charged, whether the learned depth stays within 10% of the best fixed depth, whether the saving holds on unseen families, and whether the Workspace's refined prediction beats its frozen model.";
/** Rows 1-7 are #116's closure table (imported read-only and recomputed by evaluateD); rows 8-10 are Amendment E's. */
export const SHORTFALL_ROWS_E = [
  { row: 8, shortfall: "#116 NC2: refined median |log error| 0.1917 vs frozen 0.1803, paired CI [-0.0115, 0.0247]", hypothesis: "A causal shrunk global-median bias plus a ridge length slope beats the frozen model with the paired CI entirely above zero (expected P about 0.3).", change: "E3 (replaces D3); E1's lower timing noise", metric: "NC2's identical metric and CI (median |log(actual/predicted)| and the 10,000-resample paired CI over the 88 primary workloads)", gate: "NC2 (carried, identical definition)" },
  { row: 9, shortfall: "#116 A6: unseen families n = 42, +15.5%, CI [-0.000418, 0.006350] (MET in #115)", hypothesis: "The saving on unseen families is positive with the CI entirely above zero at the pinned n = 42 (expected P about 0.45); EP1 reports the same computation at 84 unseen.", change: "E1 (spread only); POWER S3 reported separately as EP1", metric: "A6's identical computation (unseen ΔC and paired CI, n = 42); EP1 the same over 84 unseen", gate: "A6 (carried; EP1 reported alongside)" },
  { row: 10, shortfall: "#116 A9: depth regret 13.2% at tau 0.7 (limit 10%; MET in #115 at 5.5%)", hypothesis: "With collection-controlled measurement and a repeated sweep, a single timing spike no longer dominates the regret, which stays at most 10% (expected P about 0.85).", change: "E1, E2", metric: "A9's identical computation (regret vs the best fixed held-out depth, D/E agreement); EP2 the same over 176", gate: "A9 (carried; EP2 reported alongside)" },
] as const;
export const ENTERPRISE_RULE_E =
  "Enterprise track: #115's track carried unchanged (a repo Workbench task, NOT a customer or production workload; no revenue or customer claim): acceptance re-verification of the committed, non-PHI, non-clinical journals of #113 and #114 with #115's enterprise code (imported read-only), PLAIN vs REUSE, 12 packets per journal, the enterprise schedule drawn from Amendment E's fresh enterprise seed. EW1-EW3 carried with identical definitions.";
export const NEW_GATES_E = [
  "N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C) and DP1 (Amendment D, reported only) carried with identical definitions through #116's evaluateD (imported unchanged; NC1's reference stays #114's 0.116245).",
  "EP1 unseen power extension (extra, REPORTED, not part of the verdict): A6's identical computation (#113's evaluateACVR2: the noise rule, dC > 0 and the 10,000-resample CI entirely above zero over the unseen workloads, learning and loads pro-rated by the unseen share) over the 176-workload sequence S1 + S2 + S3 (84 unseen) with the same bootstrap seed; P5's restart loads are attributed to P5's first workload (as DP1). It does not change A6.",
  "EP2 depth power extension (extra, REPORTED, not part of the verdict): A9's identical computation (D/E agreement, at least one depth below maximum and above zero, learned below maximum, regret at most 10%) over the same 176-workload sequence. It does not change A9.",
] as const;
export const DISTINCTIONS_E = [
  "Correctness is never traded for cost: NC3 (and A7, EW1); an incorrect outcome earns no credit and its cost stays charged; an E2 sweep record is correct only if both of its runs are.",
  "Independent reproduction: P3 fresh-process reproduction of S1 + S2 (A8 carried, EW3).",
  "Unseen-family validation: A6 carried (42 unseen workloads from families and parameters absent from development; identical to #115 and #116).",
  "Full-cost accounting: NC4; learning charged once in full in this run (both E2 sweep runs included), no credit for earlier amendments' learning, no reordering, no dropped restarts, no costs moved out of the ledger, no hypothetical volume.",
  "Protocol frozen before measurement: NC5; no tuning after results; post-run changes disclosed.",
] as const;
export const VERDICT_RULE_E =
  "Amendment E verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator), N1-N2, NC1-NC5 and EW1-EW3 is MET; NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. DP1, EP1 and EP2 are reported and do not enter the verdict. TRC-1's G1-G9 are re-evaluated on S1 as a secondary, original-style report. Each closure-table row is CLOSED only if every gate listed for it is MET (rows 1-7 as #116; row 8: NC2; row 9: A6; row 10: A9).";
export const SEED_RULE_E =
  "Seeds (declared): development 3274xxxx from 32740101; S1 held-out 3275xxxx from 32750001, S1 unseen 3276xxxx from 32760001; S2 held-out 3277xxxx from 32770001, S2 unseen 3278xxxx from 32780001; S3 held-out from 32775001 (3277xxxx), S3 unseen from 32785001 (3278xxxx); order 32790101, bootstrap 32790201, verification 32790301, probes 32790401, warm-up 32790501, calibration 32790601, tau bagging 32790701, enterprise schedule 32790801, TDD 32790901 (3279xxxx); smoke 32800001 and microbenchmarks 32809001 (3280xxxx, never evidence). Every declared seed skips the numbers already present in the repository's history in these blocks and the three analysis resampling seeds 32740001-32740003 (TAKEN_NUMBERS_E). #116 used 3267-3273 (and 32720201 as its bootstrap seed); earlier amendments used 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3266 and the 32475001 / 32485001 blocks.";
export const SPLIT_RULE_E =
  "Phase plan (as #116): P1 (Environment A, fresh process): calibration, development A / B, key passes and the induced sweep (E2: each sweep arm twice), tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; restart; P5 S3 (POWER) on the same journals; PE enterprise; P3 fresh-process reproduction of S1 + S2; PE3 enterprise reproduction.";
export const DIRECTORY_MAPPING_E =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments; #114's walks src/lib/capability/engine/trc1b, src/workbench/execution-b and scripts/trc1b; #115's walks src/lib/capability/engine/trc1c, src/workbench/execution-c and scripts/trc1c; #116's walks src/lib/capability/engine/trc1d, src/workbench/execution-d and scripts/trc1d. Amendment E's files therefore live in src/lib/capability/engine/trc1e, src/workbench/execution-e and scripts/trc1e (sealed) and scripts/trc1e-post (post-run).";
export const EVIDENCE_BOUNDARY_E =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const EXPECTED_PASS_E = { A4: 0.7, A6: 0.45, A9: 0.85, NC2: 0.3, otherCarriedEach: 0.95, jointIndependent: 0.08, jointWithCorrelation: 0.1, EP1: "0.6-0.85" } as const;
export const THRESHOLDS_E = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, unseenN: 42, carriedN: 88, powerN: 176, powerUnseenN: 84, tauBaggingResamples: 1000, refineMedianShrinkage: 8, refineLengthRidge: 20, fullCollectionHeapFactor: 1.5, fullCollectionHeapSlackBytes: 64e6, sweepRepeats: 2, enterprisePacketsPerJournal: 12, enterpriseMinPrefix: 8 } as const;
