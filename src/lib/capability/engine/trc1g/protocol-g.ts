/**
 * TRC-1 + ACVR-2 Amendment G — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 that targets #118's
 * (Amendment F's) four measured shortfalls on the primary 88-workload sequence — A4 (ΔC CI crossed zero), A5 (after-
 * learning CI crossed zero), NC2 (refined median error above frozen) and EW2 (enterprise CI crossed zero) — following
 * the owner's build order (t156u): economic stopping and value of information first, then NC2 refinement control, then
 * enterprise validation, then independent confirmation. TRC-1 (#112) and #113-#118 stay permanent NOT MET history;
 * their files are imported read-only and pinned byte-identical. A1-A10 are re-computed with IDENTICAL definitions by
 * #113's own evaluator (through #114's evaluateB, #115's evaluateC, #116's evaluateD, #117's evaluateE and #118's
 * evaluateF, all imported unchanged); N1-N2, NC1-NC5, EW1-EW3, the reported DP1, EP1, EP2 and the REPLICATION gates
 * R3, R4, R6, R9, RNC2 are carried with identical definitions. The 5% margin, the 10% regret bound, the noise rule and
 * the 10,000-resample bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { DEV_STREAMS_F, R_HELD_STREAMS_F, R_UNSEEN_STREAMS_F, S1_HELD_STREAMS_F, S1_UNSEEN_STREAMS_F, S2_HELD_STREAMS_F, S2_UNSEEN_STREAMS_F, S3_HELD_STREAMS_F, S3_UNSEEN_STREAMS_F, SMOKE_DEV_STREAMS_F, SMOKE_R_STREAMS_F, SMOKE_S1_STREAMS_F, SMOKE_S2_STREAMS_F, SMOKE_S3_STREAMS_F, REPLICATION_BLOCKS_F, THRESHOLDS_F } from "@/lib/capability/engine/trc1f/protocol-f";
import { TAKEN_NUMBERS_G } from "./taken-g";

export const G_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment G: memoized residual close, value-of-information re-measurement, confidence-gated refinement, collection-controlled enterprise measurement and unseen enterprise coverage";
export const G_SHORT = "TRC-1 + ACVR-2 Amendment G";
const FX = "fixtures/capability/trc1-acvr2g";
export const G_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_G = "/workspace/trc1-acvr2g-run-data";
/** #118's merge commit on main (the base of Amendment G). */
export const BASE_COMMIT_G = "c3a7ebacbedb0db996ade1adcf1dd944107dba4c";
export const PRIOR_PREREG_HASH_113_G = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";
export const PRIOR_PREREG_HASH_114_G = "f7258dbfcf2e35c39f8f5f18669e9e7276e6ea0d9e1fff24046eb220b61cf6c3";
export const PRIOR_PREREG_HASH_115_G = "0984c2b70a5b8e10ee4c8865b5ff363ed6cad98c7b46224ec0558193214fdc1f";
export const PRIOR_PREREG_HASH_116_G = "062fe9a64d660afd19ab1eb6845a0af1e11dfa4fd5545bd575887914445dc119";
export const PRIOR_PREREG_HASH_117_G = "33d5303a6bbc626f9daa579ca1b663e3cf602f145c95a8de3b21b70a51ef0cfb";
export const PRIOR_PREREG_HASH_118 = "e2f8a19187bbd3a710860c54b03e3454d05da5ba297058f045b00531a2d4b910";

const TAKEN = new Set(TAKEN_NUMBERS_G);
export function seedSequenceG(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfG(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceG(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}
const renamed = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/(^|-)f-/, "$1g-") }));

/** #118's stream shapes (every family at its declared weight; none dropped or reweighted) as NEW streams with fresh seeds. */
export const DEV_STREAMS_G: readonly StreamDeclTRC1[] = renamed(DEV_STREAMS_F);
export const S1_HELD_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S1_HELD_STREAMS_F);
export const S1_UNSEEN_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S1_UNSEEN_STREAMS_F);
export const S2_HELD_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S2_HELD_STREAMS_F);
export const S2_UNSEEN_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S2_UNSEEN_STREAMS_F);
export const S3_HELD_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S3_HELD_STREAMS_F);
export const S3_UNSEEN_STREAMS_G: readonly StreamDeclTRC1[] = renamed(S3_UNSEEN_STREAMS_F);
export const REPLICATION_BLOCKS_G = REPLICATION_BLOCKS_F;
export const R_HELD_STREAMS_G: readonly StreamDeclTRC1[] = renamed(R_HELD_STREAMS_F);
export const R_UNSEEN_STREAMS_G: readonly StreamDeclTRC1[] = renamed(R_UNSEEN_STREAMS_F);
/** Pre-seal smoke streams (3298 seeds; never evidence). */
const smoke = (xs: readonly StreamDeclTRC1[]) => xs.map((s) => ({ ...s, id: s.id.replace(/^smoke-f-/, "smoke-g-") }));
export const SMOKE_DEV_STREAMS_G = smoke(SMOKE_DEV_STREAMS_F);
export const SMOKE_S1_STREAMS_G = smoke(SMOKE_S1_STREAMS_F);
export const SMOKE_S2_STREAMS_G = smoke(SMOKE_S2_STREAMS_F);
export const SMOKE_S3_STREAMS_G = smoke(SMOKE_S3_STREAMS_F);
export const SMOKE_R_STREAMS_G = smoke(SMOKE_R_STREAMS_F);

export const DEV_SEED_BASE_G = 32900101;
export const S1_HELD_SEED_BASE_G = 32910001;
export const S1_UNSEEN_SEED_BASE_G = 32920001;
export const S2_HELD_SEED_BASE_G = 32930001;
export const S2_UNSEEN_SEED_BASE_G = 32940001;
export const S3_HELD_SEED_BASE_G = 32915001;
export const S3_UNSEEN_SEED_BASE_G = 32925001;
export const R_HELD_SEED_BASE_G = 32950001;
export const R_UNSEEN_SEED_BASE_G = 32960001;
export const ORDER_SEED_BASE_G = 32970101;
export const BOOTSTRAP_SEED_BASE_G = 32970201;
export const VERIFY_SEED_BASE_G = 32970301;
export const PROBE_SEED_BASE_G = 32970401;
export const WARMUP_SEED_BASE_G = 32970501;
export const CALIBRATION_SEED_BASE_G = 32970601;
export const BAGGING_SEED_BASE_G = 32970701;
export const ENTERPRISE_SEED_BASE_G = 32970801;
export const TDD_SEED_BASE_G = 32970901;
export const ENTERPRISE_UNSEEN_SEED_BASE_G = 32971001;
export const SMOKE_SEED_BASE_G = 32980001;
export const MICROBENCH_SEED_BASE_G = 32989001;

/** EW4's previously unseen enterprise workloads: the committed unit journals of #115-#118, never used by the enterprise track (smoke: #115's and #116's P1 journals). */
export const ENTERPRISE_UNSEEN_JOURNALS_G = {
  run: [
    { id: "j115-final", path: "fixtures/capability/trc1-acvr2c/unit-journal-final.jsonl" }, { id: "j116-final", path: "fixtures/capability/trc1-acvr2d/unit-journal-final.jsonl" },
    { id: "j117-final", path: "fixtures/capability/trc1-acvr2e/unit-journal-final.jsonl" }, { id: "j118-final", path: "fixtures/capability/trc1-acvr2f/unit-journal-final.jsonl" },
  ],
  smoke: [{ id: "j115-p1", path: "fixtures/capability/trc1-acvr2c/unit-journal-p1.jsonl" }, { id: "j116-p1", path: "fixtures/capability/trc1-acvr2d/unit-journal-p1.jsonl" }],
} as const;

export type SuiteG = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly s3: WorkloadSpecTRC1[]; readonly r: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number; readonly baggingSeed: number; readonly enterpriseSeed: number; readonly enterpriseUnseenSeed: number };
function replicationOrder(specs: WorkloadSpecTRC1[], blocks: readonly string[]): WorkloadSpecTRC1[] {
  return blocks.flatMap((b) => heldOrderTRC1A(specs.filter((s) => new RegExp(`-${b}b?$`).test(s.stream))));
}
export function suiteG(name: "run" | "smoke"): SuiteG {
  if (name === "run") {
    return {
      name, dev: specsOfG(DEV_STREAMS_G, DEV_SEED_BASE_G),
      s1: heldOrderTRC1A([...specsOfG(S1_HELD_STREAMS_G, S1_HELD_SEED_BASE_G), ...specsOfG(S1_UNSEEN_STREAMS_G, S1_UNSEEN_SEED_BASE_G)]),
      s2: heldOrderTRC1A([...specsOfG(S2_HELD_STREAMS_G, S2_HELD_SEED_BASE_G), ...specsOfG(S2_UNSEEN_STREAMS_G, S2_UNSEEN_SEED_BASE_G)]),
      s3: heldOrderTRC1A([...specsOfG(S3_HELD_STREAMS_G, S3_HELD_SEED_BASE_G), ...specsOfG(S3_UNSEEN_STREAMS_G, S3_UNSEEN_SEED_BASE_G)]),
      r: replicationOrder([...specsOfG(R_HELD_STREAMS_G, R_HELD_SEED_BASE_G), ...specsOfG(R_UNSEEN_STREAMS_G, R_UNSEEN_SEED_BASE_G)], REPLICATION_BLOCKS_G),
      orderSeed: seedSequenceG(ORDER_SEED_BASE_G, 1)[0]!, verifySeed: seedSequenceG(VERIFY_SEED_BASE_G, 1)[0]!, warmupSeed: seedSequenceG(WARMUP_SEED_BASE_G, 1)[0]!,
      bootstrapSeed: seedSequenceG(BOOTSTRAP_SEED_BASE_G, 1)[0]!, probeSeeds: seedSequenceG(PROBE_SEED_BASE_G, 8), calibrationSeed: seedSequenceG(CALIBRATION_SEED_BASE_G, 1)[0]!, baggingSeed: seedSequenceG(BAGGING_SEED_BASE_G, 1)[0]!, enterpriseSeed: seedSequenceG(ENTERPRISE_SEED_BASE_G, 1)[0]!,
      enterpriseUnseenSeed: seedSequenceG(ENTERPRISE_UNSEEN_SEED_BASE_G, 1)[0]!,
    };
  }
  const seq = seedSequenceG(SMOKE_SEED_BASE_G + 900, 16);
  return {
    name, dev: specsOfG(SMOKE_DEV_STREAMS_G, SMOKE_SEED_BASE_G), s1: heldOrderTRC1A(specsOfG(SMOKE_S1_STREAMS_G, SMOKE_SEED_BASE_G + 100)), s2: heldOrderTRC1A(specsOfG(SMOKE_S2_STREAMS_G, SMOKE_SEED_BASE_G + 300)), s3: heldOrderTRC1A(specsOfG(SMOKE_S3_STREAMS_G, SMOKE_SEED_BASE_G + 500)), r: heldOrderTRC1A(specsOfG(SMOKE_R_STREAMS_G, SMOKE_SEED_BASE_G + 700)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!, baggingSeed: seq[13]!, enterpriseSeed: seq[14]!, enterpriseUnseenSeed: seq[15]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_G_CHECK(): void {
  const s = suiteG("run");
  const ws = [...s.dev, ...s.s1, ...s.s2, ...s.s3, ...s.r];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, s.baggingSeed, s.enterpriseSeed, s.enterpriseUnseenSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_G + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^329[0-7]/.test(String(x)))) throw new Error("a seed is outside the declared 3290-3297 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_G =
  "Prior results, permanent history (unchanged): TRC-1 (#112) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A) NOT MET: A3 and A6. Amendment B (#114) NOT MET: ΔC -0.002178 (-8.9%) vs the strongest baseline; A3, A4, A5, A6 and A9 (regret 11.7%). " +
  "Amendment C (#115) NOT MET: A4 (CI vs the dev-selected baseline [-0.0000174, 0.005459]) and NC2 (refined 0.230 vs frozen 0.192). Amendment D (#116) NOT MET: NC2 (0.1917 vs 0.1803), A6 (+15.5%, CI [-0.000418, 0.006350]) and A9 (regret 13.2% at tau 0.7). " +
  "Amendment E (#117) NOT MET: A3 (break-even at n = 33, not sustained), A4 (+9.9%, CI vs the dev-selected baseline [-0.000683, 0.005052]) and A6 (+17.1%, CI [-0.0000217, 0.006806]). " +
  "Amendment F (#118, preregistration e2f8a191…b910, sealed 2026-12-10 22:57:31 PST) NOT MET on four gates of the primary 88-workload sequence: A4 — C E 0.021513 vs B 0.022750, ΔC +5.4%, CI vs the development-selected baseline [-0.002125, 0.004452] (vs the strongest [-0.002133, 0.004366]); A5 — after learning +10.0%, CI [-0.001041, 0.005432]; NC2 — refined 0.1457 vs frozen 0.1381; EW2 — enterprise +14.4%, CI [-0.003261, 0.009915] (24 packets). " +
  "#118 MET A3 (76, sustained), A6 (+18.7%, CI [0.000357, 0.006708]) and A9 (0.71% at tau 0.7); DP1 NOT MET, EP1 and EP2 MET (reported). Its 440-workload replication (extra statistical power): R4 +11.4%, CI [0.001257, 0.004428], R6, R9 (1.17%) and RNC2 MET, R3 NOT MET (crossed at 76, not sustained). CREATE 0.092145, LOAD 0.035950, COORDINATION 0.026090.";
export const SHORTFALL_ANALYSIS_G =
  "Analysis of #118's recorded data (#114-#117's for comparison), no new held-out run; written before the Amendment G code was sealed (trc1g-notes/analysis/FINDINGS.md and its t156u addendum). " +
  "(1) Composition is identical in every sequence (per 88: subst 12, mutsubst 17, iid 17, periodic 23, markov 19); S1 + S2's execution saving (0.00269 per workload) versus S3 + R's (0.00370) is a low draw (one-sided permutation p = 0.31); about half of the 88-vs-440 gap is the learning charge amortized over 88 (0.001047 per workload) versus 440 (0.000209). " +
  "(2) The iid family loses in every run (#118 S1 + S2 -0.01357 per iid workload), driven by the held-*-iid-k9-L8 class: at depth 0 the engine's flat close of the residual top sequence costs about what arm A costs while arm B's cell memo is cheaper. G1 removes that cost for every family alike (analysis bench on #118's workloads: +0.00329 per workload on S1 + S2, +0.00363 on S3, +0.00325 on R; markov from -0.00209 to about -0.0003). " +
  "(3) Cumulative cost (served order, CREATE up front, restart LOADs where charged): recorded, the line first crosses at 76 and re-crosses five times at n = 112-123 after P5's restart LOAD (0.0535) and a run of losing workloads — the reason R3 was not sustained; with G1's bench delta the gap at 88 is 0.40 (recorded 0.11) and the only re-crossing is at n = 20-21. " +
  "(4) Remaining losses after G1 are first workloads that retain units (repaid within their stream: 37 streams, first-workload losses -0.285, stream totals +0.481) and depth-0 timing noise (mean +0.0018); a per-workload fallback was analysed and not adopted (it would need the stream's future length, i.e. a stream or family label). The engine already chooses per unit, before committing, between reuse and recomputation from the frozen model. " +
  "(5) Value of information: in #118 F2 re-measured 11 points (0.017235 priced s) and the tau decision did not change; in #117 the full double measurement changed tau only through 3 of 18 candidate points. A flip test (re-measure a candidate only if its own price, lowered to 0.8 x, changes the bagged tau) reaches the same tau in both recorded runs at 0.004578 (#117) and 0 (#118) re-measurement cost. " +
  "(6) NC2: an offline replay of E3 reproduces #117's 0.1476 and #118's 0.1457 exactly; no E3 operation degrades consistently (b alone 0.1341 and g alone 0.1412 vs both 0.1457 on #118; the reverse on #117); confidence gates on the bias estimate and backtest gates lowered the development average; a magnitude threshold (accept only corrections of at least 0.05 in log terms) raised the development average P(pass) from 0.499 to 0.531 (#114-#117) and was no better than E3 on #118's 88 (0.315 vs 0.325; S3 0.645 vs 0.58; R 0.965 vs 0.97). P(NC2) about 0.40. " +
  "(7) EW2: #118's packet differences had sd 0.0167 (CV 4.6) against 0.0064-0.0094 in #115-#117; the worst packets are packets whose first-served arm was slow (REUSE first in j114-final #12, #8 and #10), a first-position penalty; the enterprise arms never had the collection every workload arm has had since #114; an analysis bench with E1 collection before each arm lowered the packet-difference sd by about 20% (means about equal). EW2's code requires at least 10 packets (it does not pin 24).";
export const G1_RULE =
  "G1 memoized residual close (engine, applied to every workload, every family and every depth alike; no family switch): where #114's engine closes the residual top sequence of m units above the stopping level with a left fold (m - 1 products), G1 — when m >= 4 and m is a multiple of 4 — interns that sequence into consecutive cells of four with TRC-1's one-level interning (internLevelTRC1; timed in the arm's keys phase like every other interning pass), computes each UNIQUE cell once with the same promotion operator (three products; not retained, not journaled) and folds the m / 4 cell values (3 x unique + m / 4 - 1 products, never more than m - 1); otherwise the left fold is unchanged. The value is the same ordered matrix product modulo p and every outcome is compared with the oracle. The engine's predicted fold counts the products G1 performs. Runs in the primary E arm, every sweep arm E@d (development and held-out reference), the warm-up and learning. Pre-registered expected value from the analysis bench: about +0.0033 per workload at N = 88 (about 11.8% -> 26% execution saving before learning and loads); expected cost: the interning pass (charged).";
export const G2_RULE =
  "G2 collection-controlled enterprise measurement (both arms alike): #117's untimed E1 collection (conditional full, then D1 minor) runs before EVERY enterprise arm, PLAIN and REUSE, in PE, PE3 and PE4. Timing, price, outputs, packet schedule rule, journals, 12 packets per journal and the 5% margin are unchanged; EW1-EW3 keep their definitions. Pre-registered: packet-difference sd about 20% lower, mean unchanged; P(EW2) about 0.85.";
export const G3_RULE =
  "G3 value-of-information re-measurement (replaces F2's blanket re-measurement of every candidate; learning stops when a measurement cannot change the decision): every induced development sweep point is measured once (E1 + D1); F2's candidate set is unchanged (spike points above 1.5 x the workload median and boundary points induced by taus within 0.05 bagged regret of the minimum); a candidate is re-measured only if lowering its own first price to 0.80 x changes the tau chosen by C2's bootstrap-averaged rule (same bagging seed, tie rule unchanged); a re-measured point keeps the lower price; tau is reselected. Every measurement and the flip tests' selection time are itemized CREATE lines; learning is charged once and in full. Pre-registered expected value: CREATE about 0.012-0.024 lower than F2 (learning per workload at N = 88 about 0.00014-0.00027 lower) with the tau decision unchanged in expectation (recorded: same tau as full re-measurement in #117 and #118); expected cost: the flip tests (charged); risk: a point F2 would have corrected stays single only when even a 20% lower price cannot change the decision.";
export const G4_RULE =
  "G4 confidence-gated refinement (owner direction t156u; updates 'E3 frozen'): E3's form and hyperparameters are #117's, imported read-only and unchanged (refined = frozen x exp(g + b), g the shrunk running median of earlier log(actual / frozen), b the ridge-20 length slope, history carried across restarts); G4 adds a pre-registered acceptance threshold — the refinement is used for a workload only if |g + b| >= 0.05 (a correction of at least about 5%); otherwise the frozen prediction is kept exactly. The frozen model is never changed or weakened; the refined model is prediction only (decisions use the frozen model). NC2 is unchanged (median absolute log error refined < frozen AND paired CI above zero, n = 88). Chosen on #114-#117's recorded predictions (development) and checked on #118's (held-out, not used to choose): no better than E3 on #118's 88. Pre-registered P(NC2) about 0.40.";
export const EW4_RULE =
  "EW4 — previously unseen enterprise workloads (pre-registered, REPORTED next to the verdict, NOT part of it): the committed unit journals of #115, #116, #117 and #118 (never used by the enterprise track; 94, 182, 182 and 446 batches; 25,612 to 78,404 records — heterogeneous in size and record density; the task type stays acceptance re-verification of committed, non-PHI, non-clinical journals), 12 packets per journal (48 packets) by #115's schedule rule from Amendment G's fresh unseen-enterprise seed, PLAIN vs REUSE with G2's collection, in a fresh process PE4 after PE3; every packet, output and tamper probe recorded. EW4 = EW2's formula (at least 10 packets, mean > 0, paired CI above zero, relative >= 5%) on the 48 packets AND outputs identical across arms AND every tamper probe refused; the per-journal breakdown is reported. Policy journals use a different schema that the enterprise verifier does not accept and are excluded (disclosed). EW2 itself keeps its carried 24 packets on #113's and #114's journals.";
export const MECHANISM_RULE_G =
  "Mechanisms (declared before the seal; no change to a gate definition, threshold, margin, ordering, restart, learning charge or amortization rule), in the owner's build order (t156u): " +
  "economic stopping and value of information first — G3 (G3_RULE) and G1 (G1_RULE; the engine executes the residual close at its real cost instead of a flat fold) targeting A4, A5 and R3 together; " +
  "NC2 refinement control — G4 (G4_RULE); enterprise validation — G2 (G2_RULE) for EW2 and EW4 (EW4_RULE) for unseen coverage; " +
  "carried unchanged: E1 collection-controlled measurement (every workload arm), held-out reference sweeps E@d measured twice with the lower price kept (#117's A9 measurement), C2's bootstrap-averaged stopping selection, the induced sweep, D1, M1 and M2. The primary is recorded as arm E and called E″g. " +
  "Not changed: arms A-D, the served order rule, the restarts, the learning charge (once, in full, no credit for earlier amendments), amortization over measured workloads only, every family at its declared weight (no mechanism uses a family name; the markov weakness stays disclosed), the 5% margin, the 10% regret bound, the noise rule, the bootstrap and its seed derivation (the first free number of the fresh 3297 block from 32970201, fixed at the seal).";
export const REPLICATION_RULE_G =
  "REPLICATION block — extra statistical power, NOT a mechanism, NOT part of the carried verdict (as #118): S1 + S2 (the carried 88) + S3 (88, P5 after restart 3) + R1-R3 (264, one phase P6 after restart 4), N = 440 fixed before the seal, one policy learned in P1. R3, R4, R6 and R9 are A3's, A4's, A6's and A9's IDENTICAL computations by #113's evaluateACVR2 over the pooled 440; RNC2 is NC2's identical metric and CI over the 440 pooled predictions (n must equal 440). Replication verdict MET only if all five are MET. Expected: R3 about 0.6, R4 about 0.99, R6 about 0.99, R9 about 0.95, RNC2 about 0.8; joint about 0.45. Machine-time budget: about 12-18 minutes for the whole drive (#118's took about 9.3 minutes; G adds PE4). The carried verdict is never replaced by the replication verdict; both are reported side by side.";
export const VERDICT_RULE_G =
  "Amendment G verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator, A2 pins N = 88), N1-N2, NC1-NC5 and EW1-EW3 is MET on the primary 88-workload sequence S1 + S2; NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. DP1, EP1, EP2 (N = 176), the replication gates R3, R4, R6, R9, RNC2 (N = 440) and EW4 (48 unseen enterprise packets) are reported and do not enter the verdict. TRC-1's G1-G9 are re-evaluated on S1 as a secondary, original-style report. Each closure-table row is CLOSED only if every gate listed for it is MET (rows 1-13 as #118; row 14: A4; row 15: A5; row 16: NC2; row 17: EW2).";
export const SEED_RULE_G =
  "Seeds (declared): development 3290xxxx from 32900101; S1 held-out 3291xxxx from 32910001, S1 unseen 3292xxxx from 32920001; S2 held-out 3293xxxx from 32930001, S2 unseen 3294xxxx from 32940001; S3 held-out from 32915001 (3291xxxx), S3 unseen from 32925001 (3292xxxx); R1-R3 held-out 3295xxxx from 32950001, unseen 3296xxxx from 32960001; order 32970101, bootstrap 32970201, verification 32970301, probes 32970401, warm-up 32970501, calibration 32970601, tau bagging 32970701, enterprise schedule 32970801, TDD 32970901, unseen-enterprise schedule 32971001 (3297xxxx); smoke 32980001 and microbenchmarks 32989001 (3298xxxx, never evidence). Every declared seed skips the numbers already present in the repository's history in blocks 3290-3299 and the Step 1 analysis seeds (TAKEN_NUMBERS_G). Earlier amendments used every block up to 3289; none is reused.";
export const SPLIT_RULE_G =
  "Phase plan (as #118, plus PE4): P1 (Environment A, fresh process): calibration, development A / B, key passes and the induced sweep with G3's value-of-information re-measurement, tau and baseline, policy CREATE + APPROVE, retention; P2a (Environment B, taskset 0-3) S1 positions 1-2; restart; P2b S1 positions 3+; restart; P4 S2; restart; P5 S3 (POWER); restart; P6 R1-R3 (REPLICATION) on the same journals; PE enterprise; P3 fresh-process reproduction of S1 + S2; PE3 enterprise reproduction; PE4 unseen enterprise workloads (EW4). Development data (P1) and held-out confirmation data (S1-S3, R1-R3, PE4's journals) are separate; nothing is tuned after a result.";
export const DIRECTORY_MAPPING_G =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments; #114-#118's walk their own trc1b-trc1f engine, execution-b to execution-f and scripts/trc1b to scripts/trc1f directories. Amendment G's files therefore live in src/lib/capability/engine/trc1g, src/workbench/execution-g and scripts/trc1g (sealed) and scripts/trc1g-post (post-run).";
export const EVIDENCE_BOUNDARY_G =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";
export const FRAME_G =
  "Frame: Amendment G is a measured-shortfall closure amendment aimed at economic convergence. A = Workspace (predicts when an action is worth taking, governs, allocates, evaluates); B = Workbench (executes, measures, verifies, records, reuses). A takes a measurement only when it can change a decision (G3), B executes the residual close at its real cost (G1), A accepts a prediction refinement only when it is confident (G4), and the enterprise track is measured with the same collection control as every workload arm (G2) and confirmed on unseen enterprise workloads (EW4). Every learning, loading, coordination, verification and execution cost stays charged.";
export const EXPECTED_PASS_G = { A3: 0.78, A4: 0.9, A5: 0.95, A6: 0.8, A9: 0.85, NC2: 0.4, EW2: 0.85, otherCarriedJoint: 0.77, carriedJoint: "about 0.12", R3: 0.6, R4: 0.99, R6: 0.99, R9: 0.95, RNC2: 0.8, replicationJoint: 0.45, EW4: 0.9, EP1: 0.9, DP1: 0.7, attempt: "7th sealed attempt at the carried verdict (#113-#118 were the previous six)" } as const;
export const THRESHOLDS_G = { ...THRESHOLDS_F, g1MinResidual: 4, g3Rho: 0.8, g4MinAbsLogFactor: 0.05, enterpriseUnseenPacketsPerJournal: 12, enterpriseUnseenN: 48 } as const;
/** Rows 1-13 are #118's closure table (recomputed by evaluateF); rows 14-17 are Amendment G's. */
export const SHORTFALL_ROWS_G = [
  { row: 14, shortfall: "#118 A4: ΔC +5.4%, CI vs the development-selected baseline [-0.002125, 0.004452]", hypothesis: "G1 removes the residual-close cost (bench +0.0033 per workload) and G3 lowers the learning charge; the amortized saving's CI against both baselines lies entirely above zero with the 5% margin (expected P about 0.90).", change: "G1 + G3", metric: "A4's identical computation (ΔC, both CIs, margin) at N = 88; R4 the same at N = 440", gate: "A4 (carried; R4 reported alongside)" },
  { row: 15, shortfall: "#118 A5: after learning +10.0%, CI [-0.001041, 0.005432]", hypothesis: "G1's execution saving moves the after-learning CI entirely above zero (expected P about 0.95).", change: "G1", metric: "A5's identical computation at N = 88", gate: "A5 (carried)" },
  { row: 16, shortfall: "#118 NC2: refined 0.1457 vs frozen 0.1381", hypothesis: "G4 keeps the frozen prediction when E3's correction is below 5% and refines otherwise; the refined median error is below frozen with a paired CI above zero (expected P about 0.40 — near a coin flip at N = 88, stated before the run).", change: "G4", metric: "NC2's identical computation (n = 88); RNC2 the same over 440", gate: "NC2 (carried; RNC2 reported alongside)" },
  { row: 17, shortfall: "#118 EW2: enterprise +14.4%, CI [-0.003261, 0.009915] (24 packets)", hypothesis: "G2's collection before every enterprise arm removes the first-position penalty; the 24-packet CI lies above zero with the 5% margin (expected P about 0.85); EW4 confirms on 48 unseen packets (reported).", change: "G2 (+ EW4 reported)", metric: "EW2's identical computation (24 packets); EW4 on 48 unseen packets", gate: "EW2 (carried; EW4 reported alongside)" },
] as const;
export const ENTERPRISE_RULE_G =
  "Enterprise track: #115's track carried unchanged except G2's collection (a repo Workbench task, NOT a customer or production workload; no revenue or customer claim): acceptance re-verification of the committed, non-PHI, non-clinical journals of #113 and #114 with #115's enterprise code (imported read-only), PLAIN vs REUSE, 12 packets per journal, the schedule drawn from Amendment G's fresh enterprise seed. EW1-EW3 carried with identical definitions. EW4 (EW4_RULE) is reported alongside.";
export const NEW_GATES_G = [
  "N1-N2, NC1-NC5, EW1-EW3, DP1, EP1, EP2 and the REPLICATION gates R3, R4, R6, R9 and RNC2 carried with identical definitions through #118's evaluateF (imported unchanged).",
  "EW4 (REPORTED, not part of the verdict): EW2's formula on 48 previously unseen enterprise packets (the unit journals of #115-#118) AND outputs identical across arms AND every tamper probe refused.",
] as const;
export const DISTINCTIONS_G = [
  "Correctness is never traded for cost: NC3 (and A7, EW1, EW4); an incorrect outcome earns no credit and its cost stays charged; G1's value is compared with the oracle like every outcome.",
  "Independent reproduction: P3 fresh-process reproduction of S1 + S2 (A8 carried, EW3).",
  "Unseen-family validation: A6 carried (42 unseen workloads); every family kept at its declared weight; no mechanism uses a family name.",
  "Full-cost accounting: NC4; learning charged once in full in this run (every measurement and every flip test included), no credit for earlier amendments' learning, no reordering, no dropped restarts, no costs moved out of the ledger, no hypothetical volume.",
  "Protocol frozen before measurement: NC5; no tuning after results; post-run changes disclosed; development (P1) and confirmation (held-out sequences, unseen enterprise journals) data are separate.",
] as const;
