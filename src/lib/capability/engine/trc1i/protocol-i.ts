/**
 * TRC-1 + ACVR-2 Amendment I — protocol. A pre-registered NC2 closure amendment of TRC-1 + ACVR-2 (owner pt159u,
 * steering t160u): it targets #120's (Amendment H's) single carried shortfall, NC2 (refined median error 0.1434 vs
 * frozen 0.1353, paired CI [-0.0066, 0.0060]) and its replication regression (RNC2), with ONE prediction-only
 * mechanism (I1, an evidence-gated refinement) and no other change. TRC-1 (#112) and #113-#120 stay permanent NOT MET
 * history; their files are imported read-only and pinned byte-identical. Every carried gate (A1-A10, N1-N2, NC1-NC5,
 * EW1-EW3, the reported DP1, EP1, EP2, R3, R4, R6, R9, RNC2 and EW4) is computed by #120's evaluateH (which runs #119's
 * evaluateG unchanged), imported unchanged. G1, G2, G3, E1 and the enterprise structures are #119's / #120's, imported
 * unchanged. The frozen predictor is built identically. The 5% margin, the 10% regret bound, the noise rule and the
 * 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import {
  ASSESSMENT_T158U, DEV_STREAMS_H, ENTERPRISE_UNSEEN_JOURNALS_H, PRIOR_RESULTS_H, R_HELD_STREAMS_H, R_UNSEEN_STREAMS_H, REPLICATION_BLOCKS_H, S1_HELD_STREAMS_H, S1_UNSEEN_STREAMS_H, S2_HELD_STREAMS_H, S2_UNSEEN_STREAMS_H,
  S3_HELD_STREAMS_H, S3_UNSEEN_STREAMS_H, SMOKE_DEV_STREAMS_H, SMOKE_R_STREAMS_H, SMOKE_S1_STREAMS_H, SMOKE_S2_STREAMS_H, SMOKE_S3_STREAMS_H, THRESHOLDS_H,
} from "@/lib/capability/engine/trc1h/protocol-h";
import { TAKEN_NUMBERS_I } from "./taken-i";

export const I_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment I: NC2 closure by evidence-gated refinement of the prediction (prediction only; frozen predictor and every other mechanism unchanged)";
export const I_SHORT = "TRC-1 + ACVR-2 Amendment I";
const FX = "fixtures/capability/trc1-acvr2i";
export const I_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_I = "/workspace/trc1-acvr2i-run-data";
/** #120's head commit on cursor/trc-1h-amendment (the base of Amendment I; #120 is OPEN and not merged into main, so Amendment I is stacked on it). */
export const BASE_COMMIT_I = "3e1c8416b540246585775d856416ed3e8f95bd24";
export const PRIOR_PREREG_HASH_120 = "1967a9b490167131343d978f9d6eda67f332f1f1d6dc351351570d1016f442ed";

const TAKEN = new Set(TAKEN_NUMBERS_I);
export function seedSequenceI(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfI(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceI(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}
const renamed = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/(^|-)h-/, "$1i-") }));

/** #120's (= #119's) stream shapes (every family at its declared weight; none dropped or reweighted) as NEW streams with fresh seeds. */
export const DEV_STREAMS_I: readonly StreamDeclTRC1[] = renamed(DEV_STREAMS_H);
export const S1_HELD_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S1_HELD_STREAMS_H);
export const S1_UNSEEN_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S1_UNSEEN_STREAMS_H);
export const S2_HELD_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S2_HELD_STREAMS_H);
export const S2_UNSEEN_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S2_UNSEEN_STREAMS_H);
export const S3_HELD_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S3_HELD_STREAMS_H);
export const S3_UNSEEN_STREAMS_I: readonly StreamDeclTRC1[] = renamed(S3_UNSEEN_STREAMS_H);
export const REPLICATION_BLOCKS_I = REPLICATION_BLOCKS_H;
export const R_HELD_STREAMS_I: readonly StreamDeclTRC1[] = renamed(R_HELD_STREAMS_H);
export const R_UNSEEN_STREAMS_I: readonly StreamDeclTRC1[] = renamed(R_UNSEEN_STREAMS_H);
/** Pre-seal smoke streams (3318 seeds; never evidence). */
const smoke = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/^smoke-h-/, "smoke-i-") }));
export const SMOKE_DEV_STREAMS_I = smoke(SMOKE_DEV_STREAMS_H);
export const SMOKE_S1_STREAMS_I = smoke(SMOKE_S1_STREAMS_H);
export const SMOKE_S2_STREAMS_I = smoke(SMOKE_S2_STREAMS_H);
export const SMOKE_S3_STREAMS_I = smoke(SMOKE_S3_STREAMS_H);
export const SMOKE_R_STREAMS_I = smoke(SMOKE_R_STREAMS_H);

export const DEV_SEED_BASE_I = 33100101;
export const S1_HELD_SEED_BASE_I = 33110001;
export const S1_UNSEEN_SEED_BASE_I = 33120001;
export const S2_HELD_SEED_BASE_I = 33130001;
export const S2_UNSEEN_SEED_BASE_I = 33140001;
export const S3_HELD_SEED_BASE_I = 33115001;
export const S3_UNSEEN_SEED_BASE_I = 33125001;
export const R_HELD_SEED_BASE_I = 33150001;
export const R_UNSEEN_SEED_BASE_I = 33160001;
export const ORDER_SEED_BASE_I = 33170101;
export const BOOTSTRAP_SEED_BASE_I = 33170201;
export const VERIFY_SEED_BASE_I = 33170301;
export const PROBE_SEED_BASE_I = 33170401;
export const WARMUP_SEED_BASE_I = 33170501;
export const CALIBRATION_SEED_BASE_I = 33170601;
export const BAGGING_SEED_BASE_I = 33170701;
export const ENTERPRISE_SEED_BASE_I = 33170801;
export const TDD_SEED_BASE_I = 33170901;
export const ENTERPRISE_UNSEEN_SEED_BASE_I = 33171001;
export const SMOKE_SEED_BASE_I = 33180001;
export const MICROBENCH_SEED_BASE_I = 33189001;

/** EW4's unseen enterprise journals: #119's / #120's, reused unchanged (the same committed unit journals of #115-#118; disclosed: no longer previously unseen by the enterprise track after #119). */
export const ENTERPRISE_UNSEEN_JOURNALS_I = ENTERPRISE_UNSEEN_JOURNALS_H;

export type SuiteI = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly r: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number; readonly enterpriseUnseenSeed: number };
function replicationOrder(specs: WorkloadSpecTRC1[], blocks: readonly string[]): WorkloadSpecTRC1[] {
  return blocks.flatMap((b) => heldOrderTRC1A(specs.filter((s) => new RegExp(`-${b}b?$`).test(s.stream))));
}
export function suiteI(name: "run" | "smoke"): SuiteI {
  if (name === "run") {
    return {
      name, dev: specsOfI(DEV_STREAMS_I, DEV_SEED_BASE_I),
      s1: heldOrderTRC1A([...specsOfI(S1_HELD_STREAMS_I, S1_HELD_SEED_BASE_I), ...specsOfI(S1_UNSEEN_STREAMS_I, S1_UNSEEN_SEED_BASE_I)]),
      s2: heldOrderTRC1A([...specsOfI(S2_HELD_STREAMS_I, S2_HELD_SEED_BASE_I), ...specsOfI(S2_UNSEEN_STREAMS_I, S2_UNSEEN_SEED_BASE_I)]),
      s3: heldOrderTRC1A([...specsOfI(S3_HELD_STREAMS_I, S3_HELD_SEED_BASE_I), ...specsOfI(S3_UNSEEN_STREAMS_I, S3_UNSEEN_SEED_BASE_I)]),
      r: replicationOrder([...specsOfI(R_HELD_STREAMS_I, R_HELD_SEED_BASE_I), ...specsOfI(R_UNSEEN_STREAMS_I, R_UNSEEN_SEED_BASE_I)], REPLICATION_BLOCKS_I),
      orderSeed: seedSequenceI(ORDER_SEED_BASE_I, 1)[0]!, verifySeed: seedSequenceI(VERIFY_SEED_BASE_I, 1)[0]!, warmupSeed: seedSequenceI(WARMUP_SEED_BASE_I, 1)[0]!,
      bootstrapSeed: seedSequenceI(BOOTSTRAP_SEED_BASE_I, 1)[0]!, probeSeeds: seedSequenceI(PROBE_SEED_BASE_I, 8), calibrationSeed: seedSequenceI(CALIBRATION_SEED_BASE_I, 1)[0]!, baggingSeed: seedSequenceI(BAGGING_SEED_BASE_I, 1)[0]!, enterpriseSeed: seedSequenceI(ENTERPRISE_SEED_BASE_I, 1)[0]!,
      enterpriseUnseenSeed: seedSequenceI(ENTERPRISE_UNSEEN_SEED_BASE_I, 1)[0]!,
    };
  }
  const seq = seedSequenceI(SMOKE_SEED_BASE_I + 900, 16);
  return {
    name, dev: specsOfI(SMOKE_DEV_STREAMS_I, SMOKE_SEED_BASE_I), s1: heldOrderTRC1A(specsOfI(SMOKE_S1_STREAMS_I, SMOKE_SEED_BASE_I + 100)), s2: heldOrderTRC1A(specsOfI(SMOKE_S2_STREAMS_I, SMOKE_SEED_BASE_I + 300)), s3: heldOrderTRC1A(specsOfI(SMOKE_S3_STREAMS_I, SMOKE_SEED_BASE_I + 500)), r: heldOrderTRC1A(specsOfI(SMOKE_R_STREAMS_I, SMOKE_SEED_BASE_I + 700)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!, enterpriseUnseenSeed: seq[15]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_I_CHECK(): void {
  const s = suiteI("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3, ...s.r];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, s.enterpriseUnseenSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_I + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^(331[0-7])/.test(String(x)))) throw new Error("a seed is outside the declared 3310-3317 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_I =
  PRIOR_RESULTS_H + " " +
  "Amendment H (#120, preregistration 1967a9b4…42ed, sealed 2026-12-11 01:04:23 PST) NOT MET on ONE carried gate: NC2 — refined median |log error| 0.1434 vs frozen 0.1353, paired CI [-0.0066, 0.0060] (H1's process-aware refinement; the fresh S1 + S2 frozen bias was only +0.003). " +
  "#120 MET the other 19 of its 20 carried gates, among them A4 (ΔC +0.003121, +14.8%; CIs [0.001285, 0.004899] vs the development-selected and [0.001315, 0.004902] vs the strongest baseline), A5 (+20.3%), A3 (break-even 22, sustained), A6 (+21.2%), A9 (0.43% at tau 0.9), EW2 (+32.0%); EW4 MET (reported). " +
  "Its 440-workload replication was NOT MET: R3, R4 (+20.7%), R6 and R9 MET, RNC2 NOT MET (refined 0.1531 vs frozen 0.1476; a regression against #119, caused by H1's process term overshooting in P6). " +
  "NC2 history: NOT MET in sealed runs #115, #116, #118, #119 and #120 (#114 had no NC2 gate, but its refined prediction was worse than frozen, 0.335 vs 0.211); MET in #117, which failed A3, A4 and A6.";
export { ASSESSMENT_T158U };
export const ATTEMPT_I = "9th sealed attempt at the carried verdict (#113-#120 were the previous eight)";
export const SHORTFALL_ANALYSIS_I =
  "Pre-seal analysis of #115-#120's recorded predictions (/workspace/trc1i-notes/analysis/FINDINGS.md; design informed by that recorded held-out data; the fresh sealed run is the only test). " +
  "(1) Exact replay: decisions and costs use only the frozen model, so each workload's log(actual / frozen) does not depend on the refinement rule; actual = compose + fold + reconstruct + memory and frozen = the sum of its four per-phase predictions exactly in every recorded ledger. " +
  "(2) Why H1 failed on #120: the fresh S1 + S2 frozen bias was only +0.003 (P2a -0.005, P2b +0.055, P4 +0.006); with the median at zero no shift can lower the median error with a paired CI above zero — on #120's 88 every rule tried has pass share 0.00, including the hindsight-best constant shift. H1's process term overshot in P6 (process bias +0.072), so RNC2 regressed (replay on #120: E3 0.1386 / 0.1431, E3 + G4 0.1353 / 0.1451, H1 0.1434 / 0.1531 at N = 88 / 440). A refinement built mainly on a global or process-level shift fails whenever a fresh draw has near-zero bias. " +
  "(3) Cross-run residual structure: per-phase residuals are stable (reconstruct over-predicted by about e^-0.6 to e^-1.2, compose and memory under-predicted) but the frozen phase shares vary little between workloads, and a causal per-phase refinement scores 0.00-0.09 mean pass share; G1's memoized close is priced correctly by the frozen form (corr(products / flatProducts, fold log error) = +0.03 on #119, +0.00 on #120); a ridge regression on pre-execution features (log frozen, L, depth, k, reuse share, phase shares, G1 memo ratio, unseen) has out-of-run R² -0.20 to 0.08 and makes the median error worse out of run. There is no cross-run-invariant per-workload signal that beats a near-calibrated frozen model; what varies is the run- and process-level bias. " +
  "(4) Gating on the bias estimate (t-statistic, James-Stein, per-component SE gates) lowers P(NC2) (mean pass share 0.01-0.20); gating on the measured prequential improvement of the correction keeps it (0.40-0.44) and, with two candidates chosen by evidence, passes RNC2 on all five recorded 440-workload runs. " +
  "(5) I1 (z = 1, two candidates) by run #115 / #116 / #117 / #118 / #119 / #120: pass share 0.00 / 0.88 / 0.70 / 0.50 / 0.42 / 0.00; fires on 2% / 89% / 95% / 98% / 93% / 76% of workloads; N = 440 pass share - / 0.995 / 0.875 / 0.895 / 0.795 / 0.495. Leave-one-run-out: P(NC2) 0.00, 0.89, 0.75, 0.43, 0.44, 0.00 (mean 0.42); P(RNC2) mean 0.84. A zero-bias draw (as #115 and #120) cannot pass NC2: there the frozen prediction is already optimal.";
export const I1_RULE =
  "I1 evidence-gated refinement (the ONLY new mechanism; replaces H1 as the refined prediction; prediction only): two causal candidate corrections are computed before each workload from the earlier history only — c_H = H1's g + p + b (#120's logFactorH, imported read-only and unchanged) and c_G = g + b (the same global median shrunk by n / (n + 64) plus #117's ridge-20 length slope, no process term). " +
  "After each workload executes, I1 records for each candidate the gain it would have produced, gain = |log(actual / frozen)| - |log(actual / frozen) - c| (prequential: known only after that workload, never the current workload's actual). " +
  "Gate (owner t160u: correct only when the expected improvement exceeds the expected error of the correction): before the next workload, for each candidate with at least 5 recorded gains, t = mean(gain) / (sd(gain) / sqrt(n)); the candidate with the largest t is applied if t > 1 (c_H wins a tie), refined = frozen x exp(c); otherwise the refined prediction is the frozen prediction EXACTLY (factor 1). " +
  "The history and the gain records are carried across restarts exactly as E3's / H1's history. The frozen model is never changed and is built identically; every decision uses the frozen model; the bookkeeping is outside the measured spans and uncharged, exactly as E3's, G4's and H1's. No family name, workload class or label is used.";
export const MECHANISM_RULE_I =
  "Mechanisms (declared before the seal; no change to a gate definition, threshold, margin, ordering, restart, learning charge or amortization rule): I1 (I1_RULE) for NC2 / RNC2 only. " +
  "Carried unchanged from #119 / #120 and imported read-only: G1 memoized residual close (engine), G2 collection-controlled enterprise measurement, G3 value-of-information re-measurement, E1 collection-controlled measurement, the held-out reference sweeps, C2's bootstrap-averaged stopping selection, the induced sweep, D1, M1, M2, the enterprise track (EW1-EW3) and EW4's unseen enterprise journals. H1 is used only as one of I1's two candidates; G4 is not applied. " +
  "Not changed: arms A-D, the served order rule, the restarts, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, every family at its declared weight.";
export const REPLICATION_RULE_I =
  "REPLICATION block — extra statistical power and supporting evidence only, NOT a mechanism, NOT part of the carried verdict (as #118-#120): S1 + S2 (the carried 88) + S3 (88, P5 after restart 3) + R1-R3 (264, P6 after restart 4), N = 440 fixed before the seal; R3, R4, R6, R9 and RNC2 carried with identical definitions and reported alongside the carried verdict.";
export const VERDICT_RULE_I =
  "Amendment I verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator, A2 pins N = 88), N1-N2, NC1-NC5 and EW1-EW3 is MET on the primary 88-workload sequence S1 + S2 (recomputed in full by #120's evaluateH / #119's evaluateG, imported unchanged); NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. The replication verdict, EW4, DP1, EP1, EP2 and TRC-1's G1-G9 on S1 are reported alongside, never substituted.";
export const SEED_RULE_I =
  "Seeds (declared; fresh blocks 3310-3318, nothing at or below block 3309; every number already in the repository history or HEAD inside blocks 3310-3320 is skipped, taken-i.ts): development from 33100101; S1 held-out from 33110001, S1 unseen from 33120001; S2 held-out from 33130001, S2 unseen from 33140001; S3 held-out from 33115001, S3 unseen from 33125001; R held-out from 33150001, R unseen from 33160001; order, bootstrap, verify, probe, warm-up, calibration, bagging, enterprise, TDD and unseen-enterprise seeds from 33170101, 33170201, ..., 33171001; smoke 3318 from 33180001; microbenchmark 33189001.";
export const SPLIT_RULE_I =
  "Phase plan (as #119 / #120): P1 (Environment A, fresh process): calibration, development, key passes and the induced sweep with G3, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; restart; P5 S3 (POWER); restart; P6 R1-R3 (REPLICATION); PE enterprise; P3 fresh-process reproduction of S1 + S2; PE3 enterprise reproduction; PE4 unseen enterprise workloads (EW4). Nothing is tuned after a result.";
export const DIRECTORY_MAPPING_I =
  "Directory mapping: #113-#120's sealed checks walk their own directories; Amendment I's files live in src/lib/capability/engine/trc1i and scripts/trc1i (sealed) and scripts/trc1i-post (post-run). Amendment I adds no Workbench executor (src/workbench/execution-g is imported read-only).";
export const EVIDENCE_BOUNDARY_I =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const FRAME_I =
  "Frame: Amendment I is an NC2 closure effort, not another broad expansion. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, measures, verifies, records, reuses). A's prediction refinement is now applied only when its measured improvement exceeds its standard error (I1); everything else is #119's / #120's. Every learning, loading, coordination, verification and execution cost stays charged.";
export const EXPECTED_PASS_I = { NC2: 0.42, NC2IfZeroBiasDraw: "about 0 (the frozen prediction is already optimal on a zero-bias draw such as #115 or #120)", otherCarriedJoint: "about 0.6-0.65", carriedJoint: "about 0.26", RNC2: 0.82, attempt: ATTEMPT_I, note: "The most likely single outcome is still NOT MET; NC2 has failed in sealed runs #115, #116, #118, #119 and #120." } as const;
export const THRESHOLDS_I = { ...THRESHOLDS_H, i1GainT: 1, i1MinGains: 5, i1GlobalShrinkage: 64 } as const;
/** Rows 1-18 are #120's closure table (recomputed by evaluateH); row 19 is Amendment I's. */
export const SHORTFALL_ROWS_I = [
  { row: 19, shortfall: "#120 NC2: refined 0.1434 vs frozen 0.1353, paired CI [-0.0066, 0.0060]; RNC2 regressed (0.1531 vs 0.1476)", hypothesis: "I1 applies a correction only when its measured prequential improvement exceeds its standard error, choosing between H1's and the plain global correction by evidence, and otherwise keeps the frozen prediction exactly; the refined median error is below frozen with a paired CI above zero (expected P about 0.42, about 0 on a zero-bias draw — stated before the run).", change: "I1 (replaces H1 as the refined prediction)", metric: "NC2's identical computation (n = 88); RNC2 the same over 440", gate: "NC2 (carried; RNC2 reported alongside)" },
] as const;
