/**
 * AIR-1 sealed protocol: workloads, the development / held-out split, seeds, rounds, the fixed strategies, the
 * strongest-baseline rule, the J cost accounting, the noise rule, the success and verdict rules. Sealed (sha256,
 * committed) before any measured run. Fresh seed prefixes 3221 (development), 3222 (held-out), 3223 (order and
 * bootstrap) and 3224 (pre-seal smoke only); every 3221xxxx-3224xxxx number already present in the repository or its
 * history (481, digits inside floats and hashes included) is listed as taken and skipped.
 */
import type { JobAR5, JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { NOISE_RULE_AR5 } from "../agent-runtime/demo-ar5";
import { CONDITION_RULE_AIR1, FINGERPRINT_RULE_AIR1 } from "./compute-adapter-air1";
import { EXPERIENCE_RULE_AIR1, REUSE_RULE_AIR1 } from "./modules-air1";

export const AIR1_NAME = "Aethel Node — Autonomous Improvement Runtime v1";
export const AIR1_SHORT = "AIR-1";
export const AIR1_PREREG_PATH = "fixtures/capability/air-1-prereg.json";
export const AIR1_P1_PATH = "fixtures/capability/air-1-p1.json";
export const AIR1_DURABLE_P1_PATH = "fixtures/capability/air-1-durable-p1.json";
export const AIR1_FIXTURE_PATH = "fixtures/capability/air-1.json";
export const AIR1_DURABLE_FINAL_PATH = "fixtures/capability/air-1-durable-final.json";

/** Development workloads (learning allowed). Sizes new to the repository (no earlier AR suite uses them). */
export const DEV_SPECS_AIR1: readonly JobSpecAR5[] = [
  { id: "d-matmul-72", params: { kind: "matmul", n: 72 }, regime: "tiny" },
  { id: "d-matmul-256", params: { kind: "matmul", n: 256 }, regime: "medium" },
  { id: "d-matmul-416", params: { kind: "matmul", n: 416 }, regime: "large, parallel" },
  { id: "d-chain-10x500", params: { kind: "chain", chains: 10, length: 500 }, regime: "tiny" },
  { id: "d-chain-72x2400", params: { kind: "chain", chains: 72, length: 2400 }, regime: "large, parallel" },
  { id: "d-chain-1x180000", params: { kind: "chain", chains: 1, length: 180000 }, regime: "large, inherently sequential" },
  { id: "d-sort-10000", params: { kind: "sort", n: 10000 }, regime: "tiny" },
  { id: "d-sort-8m", params: { kind: "sort", n: 8000000 }, regime: "large, memory-heavy" },
  { id: "d-sieve-130k", params: { kind: "sieve", n: 130000 }, regime: "tiny" },
  { id: "d-sieve-36m", params: { kind: "sieve", n: 36000000 }, regime: "large, parallel" },
  { id: "d-cell-4500", params: { kind: "cell", vectors: 4500 }, regime: "tiny" },
  { id: "d-cell-1100k", params: { kind: "cell", vectors: 1100000 }, regime: "large, parallel" },
  { id: "d-gather-64mb-8m", params: { kind: "gather", log2Words: 24, accesses: 8000000 }, regime: "memory-heavy, latency-bound" },
];

/**
 * Held-out workloads (never used for learning or tuning). 13 nearby-but-unseen sizes (each falls in the condition
 * cell of one development workload, so reuse is possible only if that cell's knowledge was promoted) and 3 workloads
 * whose conditions match no development cell (narrow chain width, a new sort work band, a new gather table size), so
 * the reuse rule must recompute.
 */
export const HELDOUT_SPECS_AIR1: readonly JobSpecAR5[] = [
  { id: "h-matmul-88", params: { kind: "matmul", n: 88 }, regime: "in-boundary" },
  { id: "h-matmul-288", params: { kind: "matmul", n: 288 }, regime: "in-boundary" },
  { id: "h-matmul-456", params: { kind: "matmul", n: 456 }, regime: "in-boundary" },
  { id: "h-chain-14x600", params: { kind: "chain", chains: 14, length: 600 }, regime: "in-boundary" },
  { id: "h-chain-88x2600", params: { kind: "chain", chains: 88, length: 2600 }, regime: "in-boundary" },
  { id: "h-chain-1x220000", params: { kind: "chain", chains: 1, length: 220000 }, regime: "in-boundary" },
  { id: "h-sort-12000", params: { kind: "sort", n: 12000 }, regime: "in-boundary" },
  { id: "h-sort-10m", params: { kind: "sort", n: 10000000 }, regime: "in-boundary" },
  { id: "h-sieve-160k", params: { kind: "sieve", n: 160000 }, regime: "in-boundary" },
  { id: "h-sieve-44m", params: { kind: "sieve", n: 44000000 }, regime: "in-boundary" },
  { id: "h-cell-5500", params: { kind: "cell", vectors: 5500 }, regime: "in-boundary" },
  { id: "h-cell-1300k", params: { kind: "cell", vectors: 1300000 }, regime: "in-boundary" },
  { id: "h-gather-64mb-10m", params: { kind: "gather", log2Words: 24, accesses: 10000000 }, regime: "in-boundary" },
  { id: "h-chain-4x60000", params: { kind: "chain", chains: 4, length: 60000 }, regime: "out-of-boundary (narrow width)" },
  { id: "h-sort-2500k", params: { kind: "sort", n: 2500000 }, regime: "out-of-boundary (new work band)" },
  { id: "h-gather-16mb-6m", params: { kind: "gather", log2Words: 22, accesses: 6000000 }, regime: "out-of-boundary (new table size)" },
];

/** Smoke workloads (pre-seal smoke only; disclosed): small sizes, 3224 seeds. */
export const SMOKE_SPECS_AIR1: readonly JobSpecAR5[] = [
  { id: "s-matmul-60", params: { kind: "matmul", n: 60 }, regime: "smoke" },
  { id: "s-chain-20x700", params: { kind: "chain", chains: 20, length: 700 }, regime: "smoke" },
  { id: "s-sort-600k", params: { kind: "sort", n: 600000 }, regime: "smoke" },
  { id: "s-sieve-3m", params: { kind: "sieve", n: 3000000 }, regime: "smoke" },
  { id: "s-cell-90k", params: { kind: "cell", vectors: 90000 }, regime: "smoke" },
  { id: "s-gather-8mb-1m", params: { kind: "gather", log2Words: 21, accesses: 1000000 }, regime: "smoke" },
];
export const SMOKE_HELDOUT_SPECS_AIR1: readonly JobSpecAR5[] = [
  { id: "s-h-matmul-64", params: { kind: "matmul", n: 64 }, regime: "smoke" },
  { id: "s-h-sort-700k", params: { kind: "sort", n: 700000 }, regime: "smoke" },
  { id: "s-h-chain-3x9000", params: { kind: "chain", chains: 3, length: 9000 }, regime: "smoke (out-of-boundary)" },
];

export const DEV_ROUNDS_AIR1 = 16;
export const HELDOUT_ROUNDS_AIR1 = 110;
export const WARMUP_ROUNDS_AIR1 = 1;
export const SMOKE_DEV_ROUNDS_AIR1 = 10;
export const SMOKE_HELDOUT_ROUNDS_AIR1 = 2;

export const DEV_SEED_BASE_AIR1 = 32210001;
export const HELDOUT_SEED_BASE_AIR1 = 32220001;
export const SMOKE_SEED_BASE_AIR1 = 32240001;
export const ORDER_SEED_BASE_AIR1 = 32230101;
export const SMOKE_ORDER_SEED_BASE_AIR1 = 32240901;
export const BOOTSTRAP_SEED_BASE_AIR1 = 32230201;
export const BOOTSTRAP_RESAMPLES_AIR1 = 10000;
/** The G4 failed-verification probe's workload (a real execution checked against a deliberately wrong reference). */
export const PROBE_SEED_BASE_AIR1 = 32230301;
export const PROBE_SPEC_AIR1: JobSpecAR5 = { id: "p-sort-11000", params: { kind: "sort", n: 11000 }, regime: "probe" };

/** Every 3221xxxx-3224xxxx number found in the repository or its history before AIR-1 (skipped by every sequence). */
export const TAKEN_NUMBERS_AIR1: readonly number[] = [
  32210000, 32210012, 32210091, 32210116, 32210870, 32210878, 32210950, 32211234, 32211265, 32211596, 32211599, 32211666, 32211724,
  32211818, 32211846, 32212196, 32212201, 32212235, 32212465, 32212499, 32212500, 32212751, 32212844, 32212860, 32212894, 32212992,
  32212999, 32213125, 32213206, 32213229, 32213329, 32213363, 32213392, 32213482, 32213521, 32213624, 32213804, 32213875, 32213999,
  32214034, 32214099, 32214164, 32214194, 32214529, 32214702, 32214900, 32215075, 32215183, 32215229, 32215286, 32215395, 32215409,
  32215556, 32215841, 32215854, 32215879, 32215915, 32216160, 32216169, 32216199, 32216275, 32216303, 32216350, 32216521, 32216709,
  32216760, 32216799, 32216970, 32217000, 32217088, 32217132, 32217144, 32217164, 32217407, 32217457, 32217462, 32217524, 32217716,
  32217725, 32217798, 32217799, 32217801, 32217802, 32217803, 32217804, 32217862, 32217999, 32218074, 32218336, 32218659, 32218826,
  32218840, 32218921, 32218987, 32218999, 32219228, 32219544, 32219574, 32219594, 32219652, 32219663, 32219717, 32219870, 32219874,
  32219898, 32219999, 32220000, 32220103, 32220142, 32220152, 32220237, 32220250, 32220257, 32220350, 32220413, 32220499, 32220541,
  32220559, 32220597, 32220607, 32220686, 32220707, 32220737, 32220823, 32220864, 32220868, 32220989, 32220999, 32221000, 32221076,
  32221100, 32221103, 32221127, 32221151, 32221165, 32221184, 32221226, 32221265, 32221320, 32221405, 32221575, 32221618, 32221655,
  32221722, 32221945, 32222015, 32222032, 32222034, 32222087, 32222090, 32222234, 32222236, 32222295, 32222322, 32222395, 32222452,
  32222474, 32222486, 32222500, 32222537, 32222752, 32222757, 32223151, 32223188, 32223262, 32223281, 32223384, 32223580, 32223596,
  32223696, 32223965, 32223973, 32224067, 32224087, 32224199, 32224359, 32224419, 32224478, 32224616, 32224649, 32224660, 32224750,
  32224999, 32225009, 32225059, 32225090, 32225280, 32225394, 32225412, 32225446, 32225536, 32225811, 32225855, 32225934, 32225999,
  32226200, 32226223, 32226266, 32226287, 32226333, 32226375, 32226393, 32226541, 32226562, 32227000, 32227012, 32227068, 32227339,
  32227642, 32227673, 32227691, 32227718, 32227920, 32227975, 32227999, 32228000, 32228125, 32228182, 32228200, 32228201, 32228448,
  32228476, 32228646, 32228687, 32229123, 32229193, 32229298, 32229461, 32229500, 32229625, 32229769, 32229812, 32229834, 32229875,
  32229919, 32229925, 32229999, 32230000, 32230084, 32230125, 32230532, 32230549, 32230569, 32230588, 32230655, 32230783, 32230831,
  32230872, 32230875, 32230913, 32230999, 32231000, 32231218, 32231296, 32231388, 32231417, 32231475, 32231584, 32231822, 32231962,
  32231999, 32232022, 32232049, 32232226, 32232371, 32232375, 32232419, 32232584, 32232625, 32232706, 32232737, 32232864, 32232900,
  32232999, 32233000, 32233083, 32233199, 32233287, 32233312, 32233325, 32233443, 32233508, 32233575, 32233777, 32233800, 32233845,
  32233927, 32233999, 32234000, 32234056, 32234059, 32234165, 32234487, 32234514, 32234625, 32234699, 32234721, 32234773, 32234907,
  32234982, 32235099, 32235100, 32235191, 32235397, 32235504, 32235507, 32235663, 32235817, 32235835, 32235837, 32235847, 32235898,
  32235935, 32235957, 32236250, 32236346, 32236487, 32236527, 32236602, 32236625, 32236660, 32236725, 32236841, 32236850, 32236912,
  32237095, 32237131, 32237282, 32237417, 32237499, 32237504, 32237568, 32237634, 32237698, 32237797, 32237825, 32237899, 32238052,
  32238063, 32238079, 32238137, 32238237, 32238352, 32238499, 32238566, 32238642, 32238654, 32238725, 32238730, 32238750, 32238754,
  32238792, 32238916, 32238936, 32239014, 32239076, 32239358, 32239364, 32239629, 32239643, 32239739, 32239762, 32239999, 32240000,
  32240101, 32240253, 32240282, 32240362, 32240561, 32240612, 32240925, 32240993, 32241064, 32241242, 32241380, 32241608, 32241634,
  32241664, 32241685, 32241868, 32241919, 32241925, 32241937, 32242041, 32242175, 32242247, 32242251, 32242265, 32242266, 32242402,
  32242444, 32242499, 32242604, 32242722, 32242774, 32242786, 32242835, 32242862, 32242993, 32243000, 32243058, 32243063, 32243173,
  32243227, 32243260, 32243391, 32243500, 32243651, 32243700, 32243836, 32243859, 32243871, 32243972, 32243999, 32244000, 32244165,
  32244412, 32244520, 32244625, 32244735, 32244908, 32245000, 32245224, 32245259, 32245358, 32245408, 32245716, 32245737, 32245830,
  32245841, 32245999, 32246000, 32246056, 32246107, 32246250, 32246375, 32246487, 32246971, 32247020, 32247030, 32247162, 32247207,
  32247287, 32247371, 32247413, 32247448, 32247495, 32247569, 32247637, 32247814, 32247872, 32247875, 32247899, 32247966, 32248000,
  32248329, 32248363, 32248389, 32248419, 32248460, 32248472, 32248473, 32248512, 32248564, 32248618, 32248699, 32248735, 32248852,
  32248899, 32248999, 32249014, 32249209, 32249288, 32249413, 32249637, 32249643, 32249725, 32249927, 32249931, 32249987, 32249999,
];
const TAKEN = new Set(TAKEN_NUMBERS_AIR1);

/** Consecutive untaken numbers from base (step 1). Throws if it would leave the 4-digit prefix block. */
export function seedSequenceAIR1(base: number, count: number, exclude: ReadonlySet<number> = new Set()): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x) && !exclude.has(x)) out.push(x);
  }
  return out;
}

export type SuiteAIR1 = { readonly name: "run" | "smoke"; readonly devSpecs: readonly JobSpecAR5[]; readonly heldSpecs: readonly JobSpecAR5[]; readonly devRounds: number; readonly heldRounds: number; readonly dev: readonly number[]; readonly held: readonly number[]; readonly orderSeed: number };
export function suiteAIR1(name: "run" | "smoke"): SuiteAIR1 {
  if (name === "run") {
    return {
      name, devSpecs: DEV_SPECS_AIR1, heldSpecs: HELDOUT_SPECS_AIR1, devRounds: DEV_ROUNDS_AIR1, heldRounds: HELDOUT_ROUNDS_AIR1,
      dev: seedSequenceAIR1(DEV_SEED_BASE_AIR1, 2 * (DEV_ROUNDS_AIR1 + WARMUP_ROUNDS_AIR1) * DEV_SPECS_AIR1.length),
      held: seedSequenceAIR1(HELDOUT_SEED_BASE_AIR1, 2 * (HELDOUT_ROUNDS_AIR1 + WARMUP_ROUNDS_AIR1) * HELDOUT_SPECS_AIR1.length),
      orderSeed: seedSequenceAIR1(ORDER_SEED_BASE_AIR1, 1)[0]!,
    };
  }
  const dev = seedSequenceAIR1(SMOKE_SEED_BASE_AIR1, 2 * (SMOKE_DEV_ROUNDS_AIR1 + WARMUP_ROUNDS_AIR1) * SMOKE_SPECS_AIR1.length);
  const held = seedSequenceAIR1(dev[dev.length - 1]! + 1, 2 * (SMOKE_HELDOUT_ROUNDS_AIR1 + WARMUP_ROUNDS_AIR1) * SMOKE_HELDOUT_SPECS_AIR1.length);
  return { name, devSpecs: SMOKE_SPECS_AIR1, heldSpecs: SMOKE_HELDOUT_SPECS_AIR1, devRounds: SMOKE_DEV_ROUNDS_AIR1, heldRounds: SMOKE_HELDOUT_ROUNDS_AIR1, dev, held, orderSeed: seedSequenceAIR1(SMOKE_ORDER_SEED_BASE_AIR1, 1)[0]! };
}
export const BOOTSTRAP_SEED_AIR1 = seedSequenceAIR1(BOOTSTRAP_SEED_BASE_AIR1, 1)[0]!;

export type SegmentAIR1 = "development" | "held-out";
/** Round r (0 = warmup) of a segment: its jobs with their two seeds each. */
export function jobsAIR1(s: SuiteAIR1, segment: SegmentAIR1, round: number): JobAR5[] {
  const specs = segment === "development" ? s.devSpecs : s.heldSpecs;
  const seq = segment === "development" ? s.dev : s.held;
  return specs.map((spec, index) => {
    const k = 2 * (round * specs.length + index);
    if (k + 1 >= seq.length) throw new Error("seed sequence exhausted");
    return { ...spec, index, seeds: [seq[k]!, seq[k + 1]!] as const };
  });
}

export const FIXED_STRATEGIES_AIR1 = ["inline", "w1", "w4", "w8"] as const;
export const ARMS_AIR1 = ["adaptive", ...FIXED_STRATEGIES_AIR1] as const;
export type ArmAIR1 = (typeof ARMS_AIR1)[number];

export const QUESTION_AIR1 =
  "Does the full AIR-1 improvement cycle (Profiler, Strategist, Executor, Verifier and Memory Agent over the runtime SystemModel, CounterfactualEngine, ExperimentPlanner, ExperienceGraph and TransferEvaluator, with a durable .self() file across a real process restart) achieve a lower cost per verified outcome J than the strongest fixed execution strategy on held-out computational workloads, after charging every planning, memory, verification and learning cost?";

export const J_RULE_AIR1 =
  "J (primary metric, declared) = (C_execution + C_planning + C_learning + C_verification + C_memory) / N_verified, per arm over the held-out measured instances. Costs use the AR-5 price proxy (seconds x (1 + cores held / 8)); every main-thread phase is priced at 1.125 per second. C_execution: every executed phase of the trial except verification (output allocation, spawn, dispatch, compute, collect, terminate, combine, and any failed attempt). C_verification: the verification phase (SHA-256 of the delivered bytes and comparison with the oracle reference). C_planning (adaptive only): the Profiler (contract construction and the G1 validation, SystemModel state) and the Strategist (TransferEvaluator, CounterfactualEngine, ExperimentPlanner), timed per workload. C_memory (adaptive only): the Memory Agent per workload (ExperienceGraph update, durable record), every durable persist, the P1 freeze and the P2 durable load. C_learning (adaptive only, charged in full to the held-out numerator): the development learning overhead = max(0, the adaptive arm's total development cost (every component above, every exploratory trial) minus the lowest total development cost of any fixed strategy on the same development instances). Fixed strategies pay C_execution + C_verification only. Inputs and the independent reference outputs are generated before the trials and charged to no arm (every arm pays the same verification). An unverified outcome counts in cost and not in N_verified. Wall-clock and core-seconds are reported as secondary figures.";

export const BASELINE_RULE_AIR1 =
  "Strongest fixed baseline (declared): every fixed strategy (always inline, always 1 worker, always 4 workers, always 8 workers) runs every held-out instance. The strongest is the fixed strategy with the LOWEST held-out J (ex post, on the evaluation data itself: the most demanding choice). Inside every bootstrap resample the strongest is re-chosen as the minimum J of that resample. The runtime's declared default strategy (used when it recomputes or abstains on held-out) is chosen BEFORE the held-out segment: the fixed strategy with the lowest development J (ties: inline, w1, w4, w8 order).";

export const SPLIT_RULE_AIR1 =
  "Development / held-out split (declared): process 1 (P1) runs the development segment (1 warmup round + 16 measured rounds of the 13 development workloads, fresh 3221 inputs each round); only these observations update the experience graph; at the end of P1 the knowledge is FROZEN (sha256 recorded) and written to the durable file. Process 2 (P2) is a fresh OS process (cleared environment, own TMPDIR) that loads ONLY the durable file and runs the held-out segment (1 warmup round + 110 measured rounds of the 16 held-out workloads, fresh 3222 inputs each round) with learning DISABLED: held-out outcomes are verified, recorded in the durable file as run records with status uncertain (evaluation only, never admitted for reuse) and never update the graph. In every round every workload runs once on every arm (adaptive + the four fixed strategies) in an order shuffled by Fisher-Yates on splitmix32(order seed + global round). Warmup rounds are excluded from every total and disclosed.";

export const SUCCESS_RULE_AIR1 =
  "G5 success (declared): MET requires ALL of: (1) ΔJ = J(strongest fixed) − J(adaptive) > 0 on the held-out measured instances; (2) the paired bootstrap 95% CI of ΔJ (10,000 resamples of held-out instances, paired across arms; development instances resampled independently for C_learning; strongest re-chosen per resample) has its lower bound > 0; (3) every adaptive held-out outcome verified against its oracle (correctness is a hard constraint); (4) every measured trial completed; (5) the noise rule passed; (6) P2 loaded the durable file, accepted it, and its knowledge sha256 equals the frozen P1 knowledge; every P2 adaptive decision derives from that loaded knowledge. Verdict order: NOT MET if (3) fails or the CI upper bound <= 0; INSUFFICIENT_EVIDENCE if (4), (5) or (6) fails or the CI straddles zero; otherwise MET.";

export const GATES_RULE_AIR1 =
  "Gates (declared). G1 Workload: every development and held-out workload entered through validateContractAIR1 (all eight fields typed, permissions inside the adapter allowlist, held-out learning disabled) and its contract sha256 recomputes in the check; MET if all, NOT MET otherwise. G2 Autonomy: one launcher invocation ran P1 and P2 without manual steps and every adaptive workload carries a complete agent trace (Profiler, Strategist, Executor, Verifier, Memory Agent) with its decision; MET if all. G3 Verification: every outcome of every arm (development, held-out, probes) carries a verification result against the independent reference; MET if every outcome was checked (the pass count is reported). G4 Learning: MET if (a) every development record's promotion re-derives by replaying the observations, (b) P2 accepted the durable file in a fresh process and every REUSE decision was inside its evidence boundary (exact condition match, retained cell, no failed verification), (c) the deterministic probes hold: condition mismatch -> RECOMPUTE, insufficient evidence -> ABSTAIN, a failed verification (a real execution checked against a deliberately wrong reference) -> never promoted, a tampered record or file -> rejected, another machine fingerprint -> file rejected, and (d) at least one held-out REUSE occurred (otherwise INSUFFICIENT_EVIDENCE). G5 Improvement: the success rule.";

export const NOISE_RULE_AIR1 = `Noise rule (declared): the AR-5 rule unchanged, over every measured round of both processes (development and held-out). ${NOISE_RULE_AR5} Failure => G5 INSUFFICIENT_EVIDENCE.`;

export const SEED_RULE_AIR1 =
  "Seeds (declared): development 3221xxxx, held-out 3222xxxx (step 1, consecutive untaken numbers, two per workload instance: seed0 and seed1), order and bootstrap 3223xxxx, pre-seal smoke 3224xxxx. All 3221-3224 numbers already in the repository or its history are skipped. Freshness is checked on the input fingerprint and the reference output hash: no held-out instance may equal any development instance or any instance in any earlier AR fixture; every workload size is new to the repository; held-out sieve range starts are distinct (seed0 mod 10000 is unique inside the 3222 block).";

export const SCOPE_AIR1 = [
  "Computational workloads only (the first adapter). CPU only, no GPU on this machine. One shared, virtualized 8-core machine.",
  "Costs are the AR-5 price proxy, not a market price.",
  "Not a customer-facing product. Customer acquisition is not claimed. The acquisition gate stays LOCKED (0 of 5). 4D-SCP STUB. Power: needs real board. V1.5 hardware correspondence stays a separate proposed track.",
  "No PHI. No clinical claims.",
] as const;

export const RULES_AIR1 = {
  j: J_RULE_AIR1, baseline: BASELINE_RULE_AIR1, split: SPLIT_RULE_AIR1, success: SUCCESS_RULE_AIR1, gates: GATES_RULE_AIR1, noise: NOISE_RULE_AIR1, seeds: SEED_RULE_AIR1,
  experience: EXPERIENCE_RULE_AIR1, reuse: REUSE_RULE_AIR1, conditions: CONDITION_RULE_AIR1, fingerprint: FINGERPRINT_RULE_AIR1,
} as const;
