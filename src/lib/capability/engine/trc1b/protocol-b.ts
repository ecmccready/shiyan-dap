/**
 * TRC-1 + ACVR-2 Amendment B — protocol. A pre-registered further amendment of TRC-1 + ACVR-2 (#113, Amendment A) that
 * targets #113's two measured shortfalls, A3 (break-even not sustained) and A6 (unseen families: CI crosses zero).
 * TRC-1 (#112) and #113 stay permanent NOT MET history; their files are imported read-only and pinned byte-identical.
 * A1-A10 are re-computed with IDENTICAL definitions by #113's own evaluator (evaluateACVR2, imported unchanged); the
 * two new gates N1-N2 are extra. The 5% margin, the depth-regret bound, the noise rule and the bootstrap are unchanged.
 */
import type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/engine/trc1";
import { BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1 } from "@/engine/trc1";
import { heldOrderTRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_B } from "./taken-b";

export const B_NAME = "Aethel Node — TRC-1 + ACVR-2 Amendment B: sustained break-even and unseen-family amendment (deferred-verification restart, lean verification, per-arm collection)";
export const B_SHORT = "TRC-1 + ACVR-2 Amendment B";
const FX = "fixtures/capability/trc1-acvr2b";
export const B_PATHS = {
  prereg: `${FX}/prereg.json`, p1: `${FX}/p1.json`, result: `${FX}/result.json`,
  unitJournalP1: `${FX}/unit-journal-p1.jsonl`, unitJournalFinal: `${FX}/unit-journal-final.jsonl`,
  policyJournalP1: `${FX}/policy-journal-p1.jsonl`, policyJournalFinal: `${FX}/policy-journal-final.jsonl`,
} as const;
export const RUN_DIR_B = "/workspace/trc1-acvr2b-run-data";
export const BASE_COMMIT_B = "49f98911271303c84ecd3ad7c10d2fb41203c33c";
export const PRIOR_PREREG_HASH_113 = "b0a4cdba3ad3a6996b8b6b9fc792edc8d024e68a5d1a8114ff4f264cef5fb46f";

const TAKEN = new Set(TAKEN_NUMBERS_B);
export function seedSequenceB(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}
export function specsOfB(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const seq = seedSequenceB(base, streams.reduce((s, x) => s + 1 + x.count, 0));
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) { const seed = seq[i]!; i += 1; out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } }); }
  }
  return out;
}

/** Development (P1, Environment A): six single-instance L5 streams, three seen families, parameters new to the repository. */
export const DEV_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "dev-b-subst-k8-L5", family: "subst", L: 5, k: 8, count: 1, unseen: false },
  { id: "dev-b-subst-k11-L5", family: "subst", L: 5, k: 11, count: 1, unseen: false },
  { id: "dev-b-mutsubst-k7-mu015-L5", family: "mutsubst", L: 5, k: 7, mu: 0.015, count: 1, unseen: false },
  { id: "dev-b-mutsubst-k10-mu008-L5", family: "mutsubst", L: 5, k: 10, mu: 0.008, count: 1, unseen: false },
  { id: "dev-b-iid-k13-L5", family: "iid", L: 5, k: 13, count: 1, unseen: false },
  { id: "dev-b-iid-k6-L5", family: "iid", L: 5, k: 6, count: 1, unseen: false },
];
/** S1 held-out (30 workloads): #113's eight held-out shapes (family, L, count), every parameter moved to an adjacent value never used before. */
export const S1_HELD_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "held-b-subst-k9-L8", family: "subst", L: 8, k: 9, count: 4, unseen: false },
  { id: "held-b-subst-k10-L7", family: "subst", L: 7, k: 10, count: 4, unseen: false },
  { id: "held-b-mutsubst-k10-mu011-L7", family: "mutsubst", L: 7, k: 10, mu: 0.011, count: 4, unseen: false },
  { id: "held-b-mutsubst-k7-mu004-L8", family: "mutsubst", L: 8, k: 7, mu: 0.004, count: 3, unseen: false },
  { id: "held-b-mutsubst-k6-mu045-L7", family: "mutsubst", L: 7, k: 6, mu: 0.045, count: 4, unseen: false },
  { id: "held-b-iid-k21-L7", family: "iid", L: 7, k: 21, count: 4, unseen: false },
  { id: "held-b-iid-k6-L7", family: "iid", L: 7, k: 6, count: 4, unseen: false },
  { id: "held-b-iid-k5-L8", family: "iid", L: 8, k: 5, count: 3, unseen: false },
];
/** S1 unseen families (14 workloads): #113's four unseen shapes with adjacent fresh parameters. */
export const S1_UNSEEN_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "unseen-b-periodic-p43-k15-L7", family: "periodic", L: 7, k: 15, period: 43, count: 4, unseen: true },
  { id: "unseen-b-periodic-p991-k21-L8", family: "periodic", L: 8, k: 21, period: 991, count: 3, unseen: true },
  { id: "unseen-b-markov-s950-k15-L7", family: "markov", L: 7, k: 15, stay: 0.95, count: 4, unseen: true },
  { id: "unseen-b-markov-s840-k14-L7", family: "markov", L: 7, k: 14, stay: 0.84, count: 3, unseen: true },
];
/** S2 held-out (16 workloads): S1's eight held-out shapes as NEW independent streams (fresh ruleSeeds), two instances each. */
export const S2_HELD_STREAMS_B: readonly StreamDeclTRC1[] = S1_HELD_STREAMS_B.map((s) => ({ ...s, id: `${s.id}-s2`, count: 2 }));
/**
 * S2 unseen families (28 workloads) — POWER, declared before the seal (not a mechanism): S1's four unseen shapes as new
 * streams (4 instances each) plus three further unseen streams (4 each), so the unseen sample is 42 of the same N = 88
 * (A2 requires N = 88) instead of #113's 28 (disclosed alongside).
 */
export const S2_UNSEEN_STREAMS_B: readonly StreamDeclTRC1[] = [
  ...S1_UNSEEN_STREAMS_B.map((s) => ({ ...s, id: `${s.id}-s2`, count: 4 })),
  { id: "unseen-b-periodic-p47-k17-L7-s2", family: "periodic", L: 7, k: 17, period: 47, count: 4, unseen: true },
  { id: "unseen-b-markov-s880-k12-L7-s2", family: "markov", L: 7, k: 12, stay: 0.88, count: 4, unseen: true },
  { id: "unseen-b-periodic-p983-k20-L8-s2", family: "periodic", L: 8, k: 20, period: 983, count: 4, unseen: true },
];
/** Pre-seal smoke streams (3259 seeds; never evidence). */
export const SMOKE_DEV_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "smoke-b-dev-subst-k6-L4", family: "subst", L: 4, k: 6, count: 1, unseen: false },
  { id: "smoke-b-dev-mutsubst-k6-mu030-L4", family: "mutsubst", L: 4, k: 6, mu: 0.03, count: 1, unseen: false },
  { id: "smoke-b-dev-iid-k10-L4", family: "iid", L: 4, k: 10, count: 1, unseen: false },
];
export const SMOKE_S1_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "smoke-b-held-subst-k5-L6", family: "subst", L: 6, k: 5, count: 3, unseen: false },
  { id: "smoke-b-held-iid-k9-L6", family: "iid", L: 6, k: 9, count: 3, unseen: false },
  { id: "smoke-b-unseen-markov-s900-k8-L6", family: "markov", L: 6, k: 8, stay: 0.9, count: 3, unseen: true },
];
export const SMOKE_S2_STREAMS_B: readonly StreamDeclTRC1[] = [
  { id: "smoke-b-held-subst-k5-L6-s2", family: "subst", L: 6, k: 5, count: 2, unseen: false },
  { id: "smoke-b-unseen-periodic-p29-k10-L6-s2", family: "periodic", L: 6, k: 10, period: 29, count: 3, unseen: true },
];

export const DEV_SEED_BASE_B = 32530001;
export const S1_HELD_SEED_BASE_B = 32540001;
export const S1_UNSEEN_SEED_BASE_B = 32550001;
export const S2_HELD_SEED_BASE_B = 32560001;
export const S2_UNSEEN_SEED_BASE_B = 32570001;
export const ORDER_SEED_BASE_B = 32580101;
export const BOOTSTRAP_SEED_BASE_B = 32580201;
export const VERIFY_SEED_BASE_B = 32580301;
export const PROBE_SEED_BASE_B = 32580401;
export const WARMUP_SEED_BASE_B = 32580501;
export const CALIBRATION_SEED_BASE_B = 32580601;
export const TDD_SEED_BASE_B = 32580901;
export const SMOKE_SEED_BASE_B = 32590001;
export const MICROBENCH_SEED_BASE_B = 32599001;

export type SuiteB = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly s1: WorkloadSpecTRC1[]; readonly s2: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[]; readonly calibrationSeed: number };
export function suiteB(name: "run" | "smoke"): SuiteB {
  if (name === "run") {
    return {
      name, dev: specsOfB(DEV_STREAMS_B, DEV_SEED_BASE_B),
      s1: heldOrderTRC1A([...specsOfB(S1_HELD_STREAMS_B, S1_HELD_SEED_BASE_B), ...specsOfB(S1_UNSEEN_STREAMS_B, S1_UNSEEN_SEED_BASE_B)]),
      s2: heldOrderTRC1A([...specsOfB(S2_HELD_STREAMS_B, S2_HELD_SEED_BASE_B), ...specsOfB(S2_UNSEEN_STREAMS_B, S2_UNSEEN_SEED_BASE_B)]),
      orderSeed: seedSequenceB(ORDER_SEED_BASE_B, 1)[0]!, verifySeed: seedSequenceB(VERIFY_SEED_BASE_B, 1)[0]!, warmupSeed: seedSequenceB(WARMUP_SEED_BASE_B, 1)[0]!,
      bootstrapSeed: seedSequenceB(BOOTSTRAP_SEED_BASE_B, 1)[0]!, probeSeeds: seedSequenceB(PROBE_SEED_BASE_B, 8), calibrationSeed: seedSequenceB(CALIBRATION_SEED_BASE_B, 1)[0]!,
    };
  }
  const seq = seedSequenceB(SMOKE_SEED_BASE_B + 900, 14);
  return {
    name, dev: specsOfB(SMOKE_DEV_STREAMS_B, SMOKE_SEED_BASE_B), s1: heldOrderTRC1A(specsOfB(SMOKE_S1_STREAMS_B, SMOKE_SEED_BASE_B + 100)), s2: heldOrderTRC1A(specsOfB(SMOKE_S2_STREAMS_B, SMOKE_SEED_BASE_B + 300)),
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12), calibrationSeed: seq[12]!,
  };
}

/** Refuse if a declared run seed is a taken number, outside its block, or repeated (run at the seal and by the check). */
export function TAKEN_NUMBERS_B_CHECK(): void {
  const s = suiteB("run");
  const ws = [...s.dev, ...s.s1, ...s.s2];
  const all = [...ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, s.calibrationSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_B + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^325[3-8]/.test(String(x)))) throw new Error("a seed is outside the declared 3253-3258 blocks");
  if (new Set(ws.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!])).size !== new Set(ws.map((w) => w.stream)).size + ws.length) throw new Error("a workload / rule seed repeats");
}

export const PRIOR_RESULTS_B =
  "Prior results, permanent history (unchanged): TRC-1 (#112, merged) NOT MET: ΔC -0.007522, G7 and G8 NOT MET. TRC-1 + ACVR-2 (#113, Amendment A, preregistration b0a4cdba…f46f sealed 2026-12-10 16:28:19 PST) NOT MET: primary E″ C 0.010952 vs B 0.013472, ΔC +0.002520 (18.7%), 95% CI [0.000626, 0.004493] (above zero; margin met); A3 NOT MET (cumulative cost incl. learning first below B at n = 23, above again at n = 24-27, below 28..88; break-even bootstrap CI [7, 58]); A6 NOT MET (unseen families n = 28: ΔC +0.000212 (1.7%), CI [-0.003813, 0.004261]); A1, A2, A4, A5, A7-A10 MET; ledger CREATE 0.072562, LOAD 0.053610 (6 entries, 2 restarts); original-style G1-G9 on S1: G7 and G8 NOT MET.";
export const SHORTFALL_ANALYSIS_B =
  "Analysis of #113's recorded data only (no new held-out run; the design is informed by #113's held-out data, which is why Amendment B is tested on fresh held-out seeds sealed before the first run). A3: the cumulative gap was -0.002668 at n = 23, +0.000742 at n = 24 (an unseen markov workload where E″ cost more than B), +0.006893 at n = 25 where the restart-1 LOAD one-off 0.023696 landed (unit journal load with every record checksum recomputed: 6201 records, 0.023006, about 3 us per record; policy memory 0.000690); below again from n = 28. The restart LOAD grows with the journal (P2a 123 records 0.001219, P2b 6201 0.023006, P4 7251 0.027443). A6: periodic-p41 +0.006232 per workload (sd 0.003208), periodic-p997 +0.005345 (sd 0.022267: cold first instances and baseline noise), markov-s960 -0.002137, markov-s820 -0.003126; on markov E″ stops at depth 1, the same structure as B, so it cannot beat B and pays its own overheads (provenance, unit verification, record creation, reconstruct check, journal) on top of an equal closure fold; the unseen comparison also carries the pro-rated learning + loads (0.00143 per unseen workload).";
export const MECHANISM_RULE_B =
  "Mechanisms (declared before the seal; real engineering, no change to a gate, threshold, margin, ordering, restart, learning charge or amortization rule): " +
  "M1 deferred-verification restart (targets A3's cause): at every process start the unit journal is loaded by verifying the sequence numbers, every chain link and every batch hash (which covers the ordered record checksums); each record's own checksum is recomputed at its first admission in that process, inside the primary's measured cost (counted in deferredChecks), so a record altered in the journal is never reused (admission refuses it, the unit is recomputed); the LOAD is still charged in full at the workload where it occurs. " +
  "M2 lean verification (targets E″'s own overhead on computed units): the independent one-level check of a computed tetrahedral unit runs allocation-free with exactly the same arithmetic, random vector and verdict; the cost-model calibration in P1 uses 128 instead of 512 repetitions per primitive (cheaper learning, still charged in full as CREATE). The algebra kernel used for promotion and the closure fold is TRC-1's matMulTRC1, the baselines' own kernel, unchanged (a faster kernel would favour E″b for a reason unrelated to TRC / ACVR and is deliberately not used). " +
  "M3 lower-variance measurement for every arm alike: one untimed full garbage collection before each arm, so no arm pays for another arm's garbage. " +
  "Power (declared, not a mechanism): S2's unseen share is raised so the unseen sample is 42 of N = 88 (#113: 28). " +
  "Not changed: arms A-D, the served order (S1 positions 1-2, restart, positions 3+, restart, S2), both restarts, the learning charge (once, in full), the amortization over measured workloads only, the A1-A10 definitions, the 5% margin, the 10% depth-regret bound, the stopping depth (still discovered by the learned tau), the noise rule and the paired bootstrap (10,000).";
export const NEW_GATES_B = [
  "N1 deferred-verification safety (extra): every M1 probe passes: (a) a journal whose record value was altered loads (chain intact) but admission refuses that record (COMPUTE) and never reuses it; (b) an altered record checksum, (c) a dropped batch and (d) two swapped batches are each refused whole at load; (e) the full verifier still verifies the live journal; and deferred checks occurred after each restart (P2b, P4).",
  "N2 restart load cost (extra): at each restart (P2b, P4) the unit-journal LOAD charge per loaded record is below #113's at the same restart (P2b 0.023006 / 6201, P4 0.027443 / 7251).",
] as const;
export const VERDICT_RULE_B =
  "Amendment B verdict: MET only if every carried gate A1-A10 (identical definitions, #113's evaluator) and both new gates N1-N2 are MET; NOT MET if at least one is NOT MET; otherwise INSUFFICIENT_EVIDENCE. G1-G9 are re-evaluated original-style on S1 (TRC-1's evaluateTRC1, unchanged) as a secondary comparison and do not enter the verdict.";
export const SEED_RULE_B =
  "Seeds (declared): development 3253xxxx from 32530001; S1 held-out 3254xxxx from 32540001, S1 unseen 3255xxxx from 32550001; S2 held-out 3256xxxx from 32560001, S2 unseen 3257xxxx from 32570001; order 32580101, bootstrap 32580201, verification 32580301, probes 32580401, warm-up 32580501, calibration 32580601, TDD 32580901 (3258xxxx); pre-seal smoke 3259xxxx from 32590001; design-time microbenchmarks 32599xxx (not evidence). Every 3253-3259 number found as an 8-digit window in every revision on every ref up to 49f98911 or in its tree (1568 numbers) is skipped. Prefixes 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3252 (incl. the 32475001 / 32485001 blocks) are never used.";
export const SPLIT_RULE_B =
  "Same phase plan as #113: P1 (Environment A, whole machine, fresh process): calibration, development A / B, key passes and the induced sweep E″b@d, tau and baseline, policy CREATE + APPROVE, E″b's development retention pass; committed. P2a (Environment B, taskset -c 0-3, fresh process): load both journals (M1 loader for units), S1 positions 1-2. P2b (NEW process: restart 1): S1 positions 3+, then TRC-1's contract / depth probes are in P2a and the admission, .self() and M1 probes in P2b. P4 (NEW process: restart 2): S2 (44 workloads), then the policy-memory probes. P3 (fresh process, no restart): S1 then S2 from the P1 journals alone; must reproduce every deterministic output and both final journal heads. Arms A, B, C, D, E (= E″b) and the sweep E″b@0..L on every workload in a seeded random order.";
export const DIRECTORY_MAPPING_B =
  "Directory mapping: #113's sealed check walks src/engine, src/workspace, src/workbench/{execution,workloads,results}, src/lib/capability/engine/trc1a and scripts/experiments and reads every new file there as an added sealed file, so Amendment B adds nothing there: engine, store, protocol, preregistration and probes in src/lib/capability/engine/trc1b/ (Workspace control-plane modules in its workspace/ subfolder: learning orchestration and gates), the Workbench execution plane in src/workbench/execution-b/, the launcher in scripts/trc1b/, checks in scripts/validation/, fixtures in fixtures/capability/trc1-acvr2b/. #113's and TRC-1's files are imported read-only.";
export const EVIDENCE_BOUNDARY_B =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB stays a stub; power needs a real board; energy figures, if shown, are labelled proxies; the acquisition gate stays LOCKED (0 of 5). No clinical content.";
export const THRESHOLDS_B = { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, sequenceN: 88, unseenN: 42, unseenN113: 28 } as const;
/** #113's measured per-record unit-journal LOAD at each restart (N2's reference, from #113's sealed result). */
export const LOAD_PER_RECORD_113 = { p2b: 0.02300574625 / 6201, p4: 0.0274428675 / 7251 } as const;
