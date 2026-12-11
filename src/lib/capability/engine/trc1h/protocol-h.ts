/**
 * TRC-1 + ACVR-2 Amendment H — protocol. A pre-registered NC2 closure amendment of TRC-1 + ACVR-2 (owner pt157u,
 * steering t158u): it targets #119's (Amendment G's) single carried shortfall, NC2 (refined median error 0.1327 vs
 * frozen 0.1310, paired CI [-0.0082, 0.0166]), with ONE prediction-only mechanism (H1) and no other change. TRC-1 (#112)
 * and #113-#119 stay permanent NOT MET history; their files are imported read-only and pinned byte-identical. Every
 * carried gate (A1-A10, N1-N2, NC1-NC5, EW1-EW3, the reported DP1, EP1, EP2, R3, R4, R6, R9, RNC2 and EW4) is computed by
 * #119's evaluateG (through #113's evaluator and #114-#118's evaluators), imported unchanged. G1, G2, G3, E1 and the
 * enterprise structures are #119's, imported unchanged. The frozen predictor is built identically. The 5% margin, the
 * 10% regret bound, the noise rule and the 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import {
  DEV_STREAMS_G, ENTERPRISE_UNSEEN_JOURNALS_G, PRIOR_RESULTS_G, R_HELD_STREAMS_G, R_UNSEEN_STREAMS_G, REPLICATION_BLOCKS_G, S1_HELD_STREAMS_G, S1_UNSEEN_STREAMS_G, S2_HELD_STREAMS_G, S2_UNSEEN_STREAMS_G,
  S3_HELD_STREAMS_G, S3_UNSEEN_STREAMS_G, SMOKE_DEV_STREAMS_G, SMOKE_R_STREAMS_G, SMOKE_S1_STREAMS_G, SMOKE_S2_STREAMS_G, SMOKE_S3_STREAMS_G, THRESHOLDS_G,
} from "@/lib/capability/engine/trc1g/protocol-g";
import { TAKEN_NUMBERS_H } from "./taken-h";

export const H_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment H: NC2 closure by process-aware hierarchical refinement of the prediction (prediction only; frozen predictor and every other mechanism unchanged)";
export const H_SHORT = "TRC-1 + ACVR-2 Amendment H";
const FX = "fixtures/capability/trc1-acvr2h";
export const H_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_H = "/workspace/trc1-acvr2h-run-data";
/** #119's head commit on cursor/trc-1g-amendment (the base of Amendment H; #119 is OPEN and not merged into main, so Amendment H is stacked on it). */
export const BASE_COMMIT_H = "df337c5cc3d823eac164c7fcbf90fee6dae617e5";
export const PRIOR_PREREG_HASH_119 = "c8618220acfe5269ede802963bdbdccaa78588fcd422a52a6955f9e2a9ec44de";

const TAKEN = new Set(TAKEN_NUMBERS_H);
export function seedSequenceH(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfH(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceH(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}
const renamed = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/(^|-)g-/, "$1h-") }));

/** #119's stream shapes (every family at its declared weight; none dropped or reweighted) as NEW streams with fresh seeds. */
export const DEV_STREAMS_H: readonly StreamDeclTRC1[] = renamed(DEV_STREAMS_G);
export const S1_HELD_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S1_HELD_STREAMS_G);
export const S1_UNSEEN_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S1_UNSEEN_STREAMS_G);
export const S2_HELD_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S2_HELD_STREAMS_G);
export const S2_UNSEEN_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S2_UNSEEN_STREAMS_G);
export const S3_HELD_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S3_HELD_STREAMS_G);
export const S3_UNSEEN_STREAMS_H: readonly StreamDeclTRC1[] = renamed(S3_UNSEEN_STREAMS_G);
export const REPLICATION_BLOCKS_H = REPLICATION_BLOCKS_G;
export const R_HELD_STREAMS_H: readonly StreamDeclTRC1[] = renamed(R_HELD_STREAMS_G);
export const R_UNSEEN_STREAMS_H: readonly StreamDeclTRC1[] = renamed(R_UNSEEN_STREAMS_G);
/** Pre-seal smoke streams (3307 seeds; never evidence). */
const smoke = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/^smoke-g-/, "smoke-h-") }));
export const SMOKE_DEV_STREAMS_H = smoke(SMOKE_DEV_STREAMS_G);
export const SMOKE_S1_STREAMS_H = smoke(SMOKE_S1_STREAMS_G);
export const SMOKE_S2_STREAMS_H = smoke(SMOKE_S2_STREAMS_G);
export const SMOKE_S3_STREAMS_H = smoke(SMOKE_S3_STREAMS_G);
export const SMOKE_R_STREAMS_H = smoke(SMOKE_R_STREAMS_G);

export const DEV_SEED_BASE_H = 32990101;
export const S1_HELD_SEED_BASE_H = 33000001;
export const S1_UNSEEN_SEED_BASE_H = 33010001;
export const S2_HELD_SEED_BASE_H = 33020001;
export const S2_UNSEEN_SEED_BASE_H = 33030001;
export const S3_HELD_SEED_BASE_H = 33005001;
export const S3_UNSEEN_SEED_BASE_H = 33015001;
export const R_HELD_SEED_BASE_H = 33040001;
export const R_UNSEEN_SEED_BASE_H = 33050001;
export const ORDER_SEED_BASE_H = 33060101;
export const BOOTSTRAP_SEED_BASE_H = 33060201;
export const VERIFY_SEED_BASE_H = 33060301;
export const PROBE_SEED_BASE_H = 33060401;
export const WARMUP_SEED_BASE_H = 33060501;
export const CALIBRATION_SEED_BASE_H = 33060601;
export const BAGGING_SEED_BASE_H = 33060701;
export const ENTERPRISE_SEED_BASE_H = 33060801;
export const TDD_SEED_BASE_H = 33060901;
export const ENTERPRISE_UNSEEN_SEED_BASE_H = 33061001;
export const SMOKE_SEED_BASE_H = 33070001;
export const MICROBENCH_SEED_BASE_H = 33079001;

/** EW4's unseen enterprise journals: #119's, reused unchanged (the same committed unit journals of #115-#118; disclosed: no longer previously unseen by the enterprise track after #119). */
export const ENTERPRISE_UNSEEN_JOURNALS_H = ENTERPRISE_UNSEEN_JOURNALS_G;

export type SuiteH = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly r: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number; readonly enterpriseUnseenSeed: number };
function replicationOrder(specs: WorkloadSpecTRC1[], blocks: readonly string[]): WorkloadSpecTRC1[] {
  return blocks.flatMap((b) => heldOrderTRC1A(specs.filter((s) => new RegExp(`-${b}b?$`).test(s.stream))));
}
export function suiteH(name: "run" | "smoke"): SuiteH {
  if (name === "run") {
    return {
      name, dev: specsOfH(DEV_STREAMS_H, DEV_SEED_BASE_H),
      s1: heldOrderTRC1A([...specsOfH(S1_HELD_STREAMS_H, S1_HELD_SEED_BASE_H), ...specsOfH(S1_UNSEEN_STREAMS_H, S1_UNSEEN_SEED_BASE_H)]),
      s2: heldOrderTRC1A([...specsOfH(S2_HELD_STREAMS_H, S2_HELD_SEED_BASE_H), ...specsOfH(S2_UNSEEN_STREAMS_H, S2_UNSEEN_SEED_BASE_H)]),
      s3: heldOrderTRC1A([...specsOfH(S3_HELD_STREAMS_H, S3_HELD_SEED_BASE_H), ...specsOfH(S3_UNSEEN_STREAMS_H, S3_UNSEEN_SEED_BASE_H)]),
      r: replicationOrder([...specsOfH(R_HELD_STREAMS_H, R_HELD_SEED_BASE_H), ...specsOfH(R_UNSEEN_STREAMS_H, R_UNSEEN_SEED_BASE_H)], REPLICATION_BLOCKS_H),
      orderSeed: seedSequenceH(ORDER_SEED_BASE_H, 1)[0]!, verifySeed: seedSequenceH(VERIFY_SEED_BASE_H, 1)[0]!, warmupSeed: seedSequenceH(WARMUP_SEED_BASE_H, 1)[0]!,
      bootstrapSeed: seedSequenceH(BOOTSTRAP_SEED_BASE_H, 1)[0]!, probeSeeds: seedSequenceH(PROBE_SEED_BASE_H, 8), calibrationSeed: seedSequenceH(CALIBRATION_SEED_BASE_H, 1)[0]!, baggingSeed: seedSequenceH(BAGGING_SEED_BASE_H, 1)[0]!, enterpriseSeed: seedSequenceH(ENTERPRISE_SEED_BASE_H, 1)[0]!,
      enterpriseUnseenSeed: seedSequenceH(ENTERPRISE_UNSEEN_SEED_BASE_H, 1)[0]!,
    };
  }
  const seq = seedSequenceH(SMOKE_SEED_BASE_H + 900, 16);
  return {
    name, dev: specsOfH(SMOKE_DEV_STREAMS_H, SMOKE_SEED_BASE_H), s1: heldOrderTRC1A(specsOfH(SMOKE_S1_STREAMS_H, SMOKE_SEED_BASE_H + 100)), s2: heldOrderTRC1A(specsOfH(SMOKE_S2_STREAMS_H, SMOKE_SEED_BASE_H + 300)), s3: heldOrderTRC1A(specsOfH(SMOKE_S3_STREAMS_H, SMOKE_SEED_BASE_H + 500)), r: heldOrderTRC1A(specsOfH(SMOKE_R_STREAMS_H, SMOKE_SEED_BASE_H + 700)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!, enterpriseUnseenSeed: seq[15]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_H_CHECK(): void {
  const s = suiteH("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3, ...s.r];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, s.enterpriseUnseenSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_H + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^(3299|330[0-6])/.test(String(x)))) throw new Error("a seed is outside the declared 3299-3306 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_H =
  PRIOR_RESULTS_G + " " +
  "Amendment G (#119, preregistration c8618220…44de, sealed 2026-12-11 00:10:32 PST) NOT MET on ONE carried gate: NC2 — refined median |log error| 0.1327 vs frozen 0.1310, paired CI [-0.0082, 0.0166] (G4 accepted E3's refinement on 48 of 88 workloads and kept the frozen prediction on 40). " +
  "#119 MET the other 19 of its 20 carried gates, among them A4 (ΔC +0.004780, +21.5%; CIs [0.003227, 0.006507] vs the development-selected and [0.003192, 0.006446] vs the strongest baseline), A5 (+25.5%), A3 (break-even 13, sustained), A6 (+24.5%), A9 (1.07% at tau 0.9), EW2 (+37.1%); EW4 MET (reported). " +
  "Its 440-workload replication (extra statistical power) was MET: R3, R4 (+22.8%), R6, R9 and RNC2 (refined 0.1538 vs frozen 0.1585, CI [0.0124, 0.0261]).";
export const ASSESSMENT_T158U =
  "Close to a complete acceptance result, but 20/21 is not 21/21. Amendment H is an NC2 closure effort, not another broad expansion; the objective is to get the overall MET legitimately and reproducibly.";
export const SHORTFALL_ANALYSIS_H =
  "Analysis of #115-#119's recorded data (no new held-out run; written before the Amendment H code was sealed; trc1h-notes/analysis/FINDINGS.md). The design was informed by recorded held-out data of #115-#119; the fresh, sealed run is the test. " +
  "(1) Exact replay: decisions and costs use only the frozen model and the refined model is prediction only, so each workload's log(actual / frozen) does not depend on the refinement rule; replaying E3 reproduces #117's and #118's refined numbers and E3 + G4 reproduces #119's (0.1327, CI [-0.0077, 0.0168] in the replay bootstrap). " +
  "(2) Why NC2 failed at N = 88 while RNC2 passed at N = 440: what shifts is the process-level bias after each restart (median signed log(actual / frozen) in #119 by process: P2a -0.013, P2b +0.173, P4 +0.033, P5 +0.072, P6 +0.150; the same pattern in #117 and #118), not workload class, length, reuse or position (cross-run regression on pre-execution features R² <= 0.13 and negative out of run; a per-phase cost-component correction is worse). NC2 needs the paired CI of mean(|lf| - |lr|) above zero; each paired term is bounded by the size of the correction, so at N = 88 it clears zero only when the carried sequence is clearly asymmetric, while at N = 440 R1-R3's large process bias (+0.150) and five times the n pass easily. " +
  "(3) Why G4 (|log f| >= 0.05) did not reach acceptance (t158u): on S1 + S2 it accepted 48 workloads (25 helped, 23 hurt; median of the accepted 0.1191 -> 0.1301) and kept frozen on 40. In P2b (process bias +0.173) E3's pooled factor was only +0.034 and G4 rejected 11 of 20 — exactly where a correction was needed; in P4 (bias +0.033) E3 carried P2b's history into +0.092, too large, and G4 accepted 37 of 44 (net -0.0002). G4 gates on the size of the correction, not on whether it fits the current process; E3 pools across restarts, so after each restart its factor is calibrated to the wrong process, which a magnitude threshold cannot fix. " +
  "(4) Exact replay, share of 300 resamples of the 88 pairs passing NC2's rule (#115 / #116 / #117 / #118 / #119): E3 0.01 / 0.45 / 0.45 / 0.39 / 0.03; E3 + G4 0.00 / 0.44 / 0.64 / 0.39 / 0.07; H1 0.02 / 0.93 / 0.73 / 0.44 / 0.54 (H1 on #119 S1 + S2, in sample: refined 0.1206 vs frozen 0.1310, CI [+0.0016, +0.0168]; N = 440: 0.1520 vs 0.1585, MET). Leave-one-run-out selection over 64 settings gives held-out pass shares 0.02, 0.93, 0.67, 0.45, 0.11 (mean 0.44; fixed E3 0.26, E3 + G4 0.30). #115 fails under every causal rule (its frozen bias on S1 + S2 was only +0.02).";
export const H1_RULE =
  "H1 process-aware hierarchical refinement (the ONLY new mechanism; replaces G4's acceptance threshold in front of E3; prediction only): refined = frozen x exp(g + p + b), where g = median(log(actual / frozen) of ALL earlier primary workloads) x n / (n + 64); p = (median of the earlier workloads from the SAME process - that global median) x m / (m + 16), m the number of same-process earlier workloads (a process = one fresh-process phase P2a, P2b, P4, P5, P6 or P3; in a fresh process m = 0 so p = 0); b = E3's ridge-20 slope on length, #117's logFactorE(...).b imported read-only and unchanged (needs n >= 3). " +
  "The history (workload, length, log ratio, process) is carried across restarts exactly as E3's history and never uses the current workload's actual. Confidence control: the shrinkage keeps the factor near 1 (the frozen prediction) while evidence is thin; no magnitude threshold (G4's threshold rejected the corrections most needed). " +
  "The frozen model is never changed and is built identically (same calibration, same rule, same code); every decision uses the frozen model; the bookkeeping is outside the measured spans and uncharged, exactly as E3's and G4's. No family name, workload class or label is used.";
export const MECHANISM_RULE_H =
  "Mechanisms (declared before the seal; no change to a gate definition, threshold, margin, ordering, restart, learning charge or amortization rule): H1 (H1_RULE) for NC2 only. " +
  "Carried unchanged from #119 and imported read-only: G1 memoized residual close (engine), G2 collection-controlled enterprise measurement, G3 value-of-information re-measurement, E1 collection-controlled measurement, the held-out reference sweeps, C2's bootstrap-averaged stopping selection, the induced sweep, D1, M1, M2, the enterprise track (EW1-EW3) and EW4's unseen enterprise journals. G4 is not applied (H1 replaces it). " +
  "Not changed: arms A-D, the served order rule, the restarts, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, every family at its declared weight.";
export const REPLICATION_RULE_H =
  "REPLICATION block — extra statistical power, NOT a mechanism, NOT part of the carried verdict (as #118 and #119): S1 + S2 (the carried 88) + S3 (88, P5 after restart 3) + R1-R3 (264, P6 after restart 4), N = 440 fixed before the seal; R3, R4, R6, R9 and RNC2 carried with identical definitions and reported alongside the carried verdict.";
export const VERDICT_RULE_H =
  "Amendment H verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator, A2 pins N = 88), N1-N2, NC1-NC5 and EW1-EW3 is MET on the primary 88-workload sequence S1 + S2 (recomputed in full by #119's evaluateG, imported unchanged); NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. The replication verdict, EW4, DP1, EP1, EP2 and TRC-1's G1-G9 on S1 are reported alongside, never substituted.";
export const SEED_RULE_H =
  "Seeds (declared; fresh blocks 3299-3307, every number already in the repository history or HEAD inside those blocks is skipped, taken-h.ts): development from 32990101; S1 held-out from 33000001, S1 unseen from 33010001; S2 held-out from 33020001, S2 unseen from 33030001; S3 held-out from 33005001, S3 unseen from 33015001; R held-out from 33040001, R unseen from 33050001; order, bootstrap, verify, probe, warm-up, calibration, bagging, enterprise, TDD and unseen-enterprise seeds from 33060101, 33060201, ..., 33061001; smoke 3307 from 33070001; microbenchmark 33079001.";
export const SPLIT_RULE_H =
  "Phase plan (as #119): P1 (Environment A, fresh process): calibration, development, key passes and the induced sweep with G3, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; restart; P5 S3 (POWER); restart; P6 R1-R3 (REPLICATION); PE enterprise; P3 fresh-process reproduction of S1 + S2; PE3 enterprise reproduction; PE4 unseen enterprise workloads (EW4). Nothing is tuned after a result.";
export const DIRECTORY_MAPPING_H =
  "Directory mapping: #113-#119's sealed checks walk their own directories; Amendment H's files live in src/lib/capability/engine/trc1h and scripts/trc1h (sealed) and scripts/trc1h-post (post-run). Amendment H adds no Workbench executor (src/workbench/execution-g is imported read-only).";
export const EVIDENCE_BOUNDARY_H =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const FRAME_H =
  "Frame: Amendment H is an NC2 closure effort, not another broad expansion. A = Workspace (predicts, governs, allocates, evaluates); B = Workbench (executes, measures, verifies, records, reuses). A's prediction refinement now accounts for the process it runs in (H1); everything else is #119's. Every learning, loading, coordination, verification and execution cost stays charged.";
export const EXPECTED_PASS_H = { NC2: 0.44, otherCarriedJoint: "about 0.6-0.65", carriedJoint: "about 0.28", RNC2: 0.85, attempt: "8th sealed attempt at the carried verdict (#113-#119 were the previous seven)", note: "The most likely single outcome is still NOT MET; NC2 at N = 88 is structurally close to a coin flip when the carried sequence's frozen bias is small." } as const;
export const THRESHOLDS_H = { ...THRESHOLDS_G, h1GlobalShrinkage: 64, h1ProcessShrinkage: 16 } as const;
/** Rows 1-17 are #119's closure table (recomputed by evaluateG); row 18 is Amendment H's. */
export const SHORTFALL_ROWS_H = [
  { row: 18, shortfall: "#119 NC2: refined 0.1327 vs frozen 0.1310, paired CI [-0.0082, 0.0166]", hypothesis: "H1's process-aware hierarchical refinement corrects the bias of the current process instead of the pooled bias; the refined median error is below frozen with a paired CI above zero (expected P about 0.44 — stated before the run).", change: "H1 (replaces G4)", metric: "NC2's identical computation (n = 88); RNC2 the same over 440", gate: "NC2 (carried; RNC2 reported alongside)" },
] as const;
