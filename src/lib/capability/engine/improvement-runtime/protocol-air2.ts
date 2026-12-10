/**
 * AIR-2 — Cross-Environment Transfer of Verified Optimization: protocol (environments, workloads, rounds, seeds, rules).
 * A new pre-registered experiment. AIR-1 and AIR-1A files, fixtures and results are unchanged history (imported
 * read-only, pinned byte-identical). Environment A's knowledge is AIR-1A's committed frozen durable file. Every new rule
 * lives in *-air2.ts files. Sealed before any measured run.
 */
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import type { SuiteAIR1 } from "./protocol-air1";
import { NOISE_RULE_AR5 } from "../agent-runtime/demo-ar5";

export const AIR2_NAME = "Aethel Node — AIR-2: Cross-Environment Transfer of Verified Optimization";
export const AIR2_SHORT = "AIR-2";
export const AIR2_PREREG_PATH = "fixtures/capability/air-2-prereg.json";
export const AIR2_P1_PATH = "fixtures/capability/air-2-p1.json";
export const AIR2_DURABLE_P1_PATH = "fixtures/capability/air-2-durable-p1.json";
export const AIR2_FIXTURE_PATH = "fixtures/capability/air-2.json";
export const AIR2_DURABLE_FINAL_PATH = "fixtures/capability/air-2-durable-final.json";

/** Environment A's knowledge source (read-only): AIR-1A's committed frozen durable file and the fixture that records its sha256. */
export const SOURCE_DURABLE_PATH_AIR2 = "fixtures/capability/air-1a-durable-p1.json";
export const SOURCE_P1_FIXTURE_PATH_AIR2 = "fixtures/capability/air-1a-p1.json";
export const SOURCE_PREREG_PATH_AIR2 = "fixtures/capability/air-1a-prereg.json";

/** Environment B's declared CPU affinity (taskset list) and logical CPU count. Environment A: the whole machine (8). */
export const ENV_A_CPUS_AIR2 = 8;
export const ENV_B_CPUS_AIR2 = 4;
export const ENV_B_TASKSET_AIR2 = "0-3";

/**
 * Development workloads (Environment B only; learning allowed for the no-transfer control; fixed-baseline selection).
 * One per Environment A (AIR-1A) condition cell, at sizes new to the repository, each inside that cell's condition key.
 */
export const DEV_SPECS_AIR2: readonly JobSpecAR5[] = [
  { id: "x-dev-matmul-76", params: { kind: "matmul", n: 76 }, regime: "cell matmul|wide|9" },
  { id: "x-dev-matmul-228", params: { kind: "matmul", n: 228 }, regime: "cell matmul|wide|11" },
  { id: "x-dev-matmul-420", params: { kind: "matmul", n: 420 }, regime: "cell matmul|wide|13" },
  { id: "x-dev-chain-14x480", params: { kind: "chain", chains: 14, length: 480 }, regime: "cell chain|wide|6" },
  { id: "x-dev-chain-76x2100", params: { kind: "chain", chains: 76, length: 2100 }, regime: "cell chain|wide|8" },
  { id: "x-dev-chain-1x188000", params: { kind: "chain", chains: 1, length: 188000 }, regime: "cell chain|single|8" },
  { id: "x-dev-sort-9100", params: { kind: "sort", n: 9100 }, regime: "cell sort|wide|6" },
  { id: "x-dev-sort-8400k", params: { kind: "sort", n: 8400000 }, regime: "cell sort|wide|11" },
  { id: "x-dev-sieve-146k", params: { kind: "sieve", n: 146000 }, regime: "cell sieve|wide|8" },
  { id: "x-dev-sieve-34m", params: { kind: "sieve", n: 34000000 }, regime: "cell sieve|wide|12" },
  { id: "x-dev-cell-5400", params: { kind: "cell", vectors: 5400 }, regime: "cell cell|wide|6" },
  { id: "x-dev-cell-1210k", params: { kind: "cell", vectors: 1210000 }, regime: "cell cell|wide|10" },
  { id: "x-dev-gather-64mb-1260k", params: { kind: "gather", log2Words: 24, accesses: 1260000 }, regime: "cell gather|24|wide|10" },
  { id: "x-dev-gather-64mb-8700k", params: { kind: "gather", log2Words: 24, accesses: 8700000 }, regime: "cell gather|24|wide|11" },
];

/**
 * Held-out workloads (never used for learning, selection or tuning), declared before any run, identical instances in
 * both environments. 14 "seen-cell" workloads (one per Environment A cell, new sizes) and 4 "unseen" workloads whose
 * condition key matches no Environment A cell (the transfer rule must refuse them).
 */
export const HELDOUT_SPECS_AIR2: readonly JobSpecAR5[] = [
  { id: "x-held-matmul-92", params: { kind: "matmul", n: 92 }, regime: "seen-cell" },
  { id: "x-held-matmul-242", params: { kind: "matmul", n: 242 }, regime: "seen-cell" },
  { id: "x-held-matmul-426", params: { kind: "matmul", n: 426 }, regime: "seen-cell" },
  { id: "x-held-chain-15x460", params: { kind: "chain", chains: 15, length: 460 }, regime: "seen-cell" },
  { id: "x-held-chain-78x2150", params: { kind: "chain", chains: 78, length: 2150 }, regime: "seen-cell" },
  { id: "x-held-chain-1x202000", params: { kind: "chain", chains: 1, length: 202000 }, regime: "seen-cell" },
  { id: "x-held-sort-9800", params: { kind: "sort", n: 9800 }, regime: "seen-cell" },
  { id: "x-held-sort-9100k", params: { kind: "sort", n: 9100000 }, regime: "seen-cell" },
  { id: "x-held-sieve-158k", params: { kind: "sieve", n: 158000 }, regime: "seen-cell" },
  { id: "x-held-sieve-39m", params: { kind: "sieve", n: 39000000 }, regime: "seen-cell" },
  { id: "x-held-cell-5600", params: { kind: "cell", vectors: 5600 }, regime: "seen-cell" },
  { id: "x-held-cell-1340k", params: { kind: "cell", vectors: 1340000 }, regime: "seen-cell" },
  { id: "x-held-gather-64mb-1370k", params: { kind: "gather", log2Words: 24, accesses: 1370000 }, regime: "seen-cell" },
  { id: "x-held-gather-64mb-9300k", params: { kind: "gather", log2Words: 24, accesses: 9300000 }, regime: "seen-cell" },
  { id: "x-unseen-matmul-150", params: { kind: "matmul", n: 150 }, regime: "unseen (matmul work band with no Environment A cell)" },
  { id: "x-unseen-chain-4x30000", params: { kind: "chain", chains: 4, length: 30000 }, regime: "unseen (narrow chain width band with no Environment A cell)" },
  { id: "x-unseen-sieve-2900k", params: { kind: "sieve", n: 2900000 }, regime: "unseen (sieve work band with no Environment A cell)" },
  { id: "x-unseen-gather-16mb-6100k", params: { kind: "gather", log2Words: 22, accesses: 6100000 }, regime: "unseen (gather table size with no Environment A cell)" },
];
export const isUnseenSpecAIR2 = (id: string) => id.startsWith("x-unseen-") || id.startsWith("s-unseen-");

/** Smoke workloads (pre-seal smoke only; disclosed): small sizes, 3232 seeds. */
export const SMOKE_DEV_SPECS_AIR2: readonly JobSpecAR5[] = [
  { id: "s-dev-matmul-70", params: { kind: "matmul", n: 70 }, regime: "smoke" },
  { id: "s-dev-chain-10x450", params: { kind: "chain", chains: 10, length: 450 }, regime: "smoke" },
  { id: "s-dev-sort-7000", params: { kind: "sort", n: 7000 }, regime: "smoke" },
  { id: "s-dev-sieve-100k", params: { kind: "sieve", n: 100000 }, regime: "smoke" },
];
export const SMOKE_HELD_SPECS_AIR2: readonly JobSpecAR5[] = [
  { id: "s-held-matmul-72", params: { kind: "matmul", n: 72 }, regime: "smoke seen-cell" },
  { id: "s-held-sort-7400", params: { kind: "sort", n: 7400 }, regime: "smoke seen-cell" },
  { id: "s-unseen-matmul-120", params: { kind: "matmul", n: 120 }, regime: "smoke unseen" },
];

export const DEV_ROUNDS_AIR2 = 24;
export const HELDOUT_ROUNDS_AIR2 = 30;
export const WARMUP_ROUNDS_AIR2 = 1;
export const SMOKE_DEV_ROUNDS_AIR2 = 3;
export const SMOKE_HELDOUT_ROUNDS_AIR2 = 2;

export const DEV_SEED_BASE_AIR2 = 32290001;
export const HELDOUT_SEED_BASE_AIR2 = 32300001;
export const ORDER_SEED_BASE_AIR2 = 32310101;
export const BOOTSTRAP_SEED_BASE_AIR2 = 32310201;
export const BOOTSTRAP_RESAMPLES_AIR2 = 10000;
export const PROBE_SEED_BASE_AIR2 = 32310301;
export const PROBE_SPEC_AIR2: JobSpecAR5 = { id: "p-sort-10700", params: { kind: "sort", n: 10700 }, regime: "probe" };
export const SMOKE_SEED_BASE_AIR2 = 32320001;
export const SMOKE_ORDER_SEED_BASE_AIR2 = 32320901;

/** Every 3229xxxx-3232xxxx number found anywhere in the repository or its history before AIR-2 (git grep over every revision; skipped by every sequence). */
export const TAKEN_NUMBERS_AIR2: readonly number[] = [
  32290000, 32290098, 32290137, 32290269, 32290312, 32290375, 32290391, 32290493, 32290551, 32290560, 32290600, 32290677, 32290772,
  32290824, 32290875, 32290948, 32290987, 32291072, 32291177, 32291262, 32291283, 32291329, 32291375, 32291380, 32291395, 32291453,
  32291586, 32291687, 32291695, 32291699, 32291801, 32291964, 32291999, 32292052, 32292195, 32292342, 32292375, 32292513, 32292667,
  32292822, 32292840, 32293104, 32293125, 32293137, 32293149, 32293150, 32293162, 32293191, 32293195, 32293711, 32293749, 32293816,
  32293943, 32293990, 32294000, 32294125, 32294153, 32294375, 32294498, 32294547, 32294563, 32294700, 32294782, 32294847, 32294868,
  32294912, 32294925, 32294929, 32294949, 32294987, 32295041, 32295149, 32295236, 32295375, 32295537, 32295566, 32295818, 32295875,
  32295953, 32296022, 32296093, 32296167, 32296180, 32296199, 32296260, 32296287, 32296299, 32296408, 32296519, 32296675, 32296723,
  32296750, 32296913, 32296926, 32297032, 32297087, 32297118, 32297125, 32297137, 32297253, 32297625, 32297640, 32297766, 32297819,
  32297927, 32297939, 32297961, 32298011, 32298045, 32298076, 32298087, 32298119, 32298230, 32298239, 32298286, 32298306, 32298326,
  32298449, 32298545, 32298857, 32298897, 32298916, 32298917, 32298952, 32299008, 32299113, 32299171, 32299187, 32299314, 32299377,
  32299500, 32299511, 32299651, 32299662, 32299724, 32299725, 32299877, 32299900, 32299904, 32299960, 32299995, 32299999, 32300000,
  32300001, 32300125, 32300145, 32300174, 32300375, 32300774, 32300800, 32300812, 32300875, 32300906, 32301013, 32301096, 32301118,
  32301225, 32301466, 32301487, 32301495, 32301593, 32301599, 32301649, 32301712, 32301883, 32301897, 32302087, 32302117, 32302125,
  32302137, 32302143, 32302152, 32302200, 32302417, 32302514, 32302595, 32302678, 32302686, 32302731, 32302753, 32303024, 32303104,
  32303123, 32303168, 32303188, 32303207, 32303251, 32303330, 32303340, 32303360, 32303570, 32303587, 32303618, 32303625, 32303645,
  32303695, 32303743, 32303874, 32303904, 32303999, 32304011, 32304109, 32304125, 32304148, 32304252, 32304699, 32304707, 32304735,
  32304762, 32304783, 32304875, 32304934, 32305000, 32305023, 32305034, 32305076, 32305087, 32305101, 32305117, 32305196, 32305290,
  32305328, 32305329, 32305354, 32305405, 32305575, 32305644, 32305672, 32305721, 32305734, 32305975, 32305996, 32305999, 32306000,
  32306074, 32306089, 32306097, 32306124, 32306152, 32306259, 32306312, 32306337, 32306362, 32306455, 32306462, 32306488, 32306564,
  32306591, 32306604, 32306910, 32306992, 32307000, 32307030, 32307058, 32307176, 32307416, 32307558, 32307617, 32307696, 32307742,
  32307804, 32307806, 32307846, 32307924, 32307942, 32307974, 32308000, 32308169, 32308287, 32308384, 32308476, 32308601, 32308731,
  32308762, 32308768, 32308863, 32308875, 32309118, 32309304, 32309363, 32309557, 32309620, 32309625, 32309637, 32309700, 32309727,
  32309749, 32309785, 32309821, 32309999, 32310000, 32310056, 32310111, 32310124, 32310127, 32310499, 32310580, 32310670, 32310787,
  32310999, 32311012, 32311125, 32311299, 32311378, 32311406, 32311596, 32311600, 32311604, 32311623, 32311834, 32311891, 32311935,
  32311966, 32311975, 32312025, 32312078, 32312160, 32312230, 32312268, 32312300, 32312311, 32312343, 32312497, 32312499, 32312500,
  32312583, 32312673, 32312798, 32312856, 32312909, 32312941, 32313041, 32313104, 32313142, 32313146, 32313189, 32313200, 32313209,
  32313317, 32313375, 32313451, 32313476, 32313483, 32313604, 32313617, 32313699, 32313728, 32313750, 32313785, 32313882, 32313962,
  32313982, 32313999, 32314000, 32314057, 32314059, 32314108, 32314184, 32314302, 32314328, 32314344, 32314351, 32314449, 32314558,
  32314576, 32314700, 32314725, 32314751, 32314796, 32314833, 32314912, 32315000, 32315132, 32315156, 32315299, 32315312, 32315415,
  32315425, 32315444, 32315488, 32315625, 32315771, 32315931, 32315999, 32316000, 32316069, 32316275, 32316337, 32316567, 32316602,
  32316611, 32316625, 32316651, 32316673, 32316729, 32316856, 32316890, 32317002, 32317125, 32317168, 32317290, 32317329, 32317342,
  32317378, 32317484, 32317499, 32317573, 32317627, 32317665, 32317675, 32317857, 32317874, 32317938, 32318000, 32318047, 32318233,
  32318276, 32318297, 32318299, 32318321, 32318472, 32318473, 32318601, 32318606, 32318675, 32318680, 32318812, 32318859, 32318888,
  32319056, 32319071, 32319261, 32319497, 32319577, 32319744, 32319864, 32319875, 32319925, 32319979, 32319999, 32320000, 32320010,
  32320012, 32320020, 32320030, 32320031, 32320040, 32320050, 32320237, 32320353, 32320381, 32320467, 32320625, 32320664, 32320745,
  32320913, 32321000, 32321105, 32321415, 32321435, 32321580, 32321604, 32321629, 32321649, 32321708, 32321758, 32321848, 32321858,
  32321900, 32321915, 32321930, 32321982, 32322077, 32322112, 32322269, 32322308, 32322375, 32322412, 32322491, 32322503, 32322554,
  32322588, 32322679, 32322777, 32322812, 32322930, 32322983, 32323049, 32323075, 32323109, 32323219, 32323239, 32323280, 32323375,
  32323428, 32323537, 32323584, 32323595, 32323712, 32323775, 32323840, 32323859, 32323875, 32323878, 32323902, 32324000, 32324096,
  32324106, 32324214, 32324225, 32324287, 32324304, 32324565, 32324625, 32324659, 32324675, 32324693, 32324861, 32324961, 32324998,
  32324999, 32325000, 32325012, 32325030, 32325083, 32325089, 32325092, 32325169, 32325498, 32325518, 32325519, 32325683, 32325832,
  32325967, 32326035, 32326064, 32326200, 32326224, 32326236, 32326307, 32326388, 32326462, 32326499, 32326501, 32326605, 32326674,
  32326833, 32326875, 32326999, 32327264, 32327279, 32327293, 32327335, 32327388, 32327424, 32327461, 32327496, 32327572, 32327583,
  32327599, 32327639, 32327644, 32327685, 32327749, 32327875, 32327887, 32328044, 32328125, 32328241, 32328321, 32328428, 32328461,
  32328562, 32328625, 32328698, 32328749, 32328813, 32328988, 32328999, 32329007, 32329028, 32329084, 32329109, 32329111, 32329279,
  32329399, 32329404, 32329413, 32329444, 32329586, 32329670, 32329678, 32329693, 32329859, 32329864, 32329999,
];
const TAKEN = new Set(TAKEN_NUMBERS_AIR2);

/** Consecutive untaken numbers from base (step 1). Throws if it would leave the 4-digit prefix block. */
export function seedSequenceAIR2(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}

/** The suite in AIR-1's SuiteAIR1 shape (AIR-1's unchanged jobsAIR1 builds every round's jobs and seeds). */
export function suiteAIR2(name: "run" | "smoke"): SuiteAIR1 {
  if (name === "run") {
    return {
      name, devSpecs: DEV_SPECS_AIR2, heldSpecs: HELDOUT_SPECS_AIR2, devRounds: DEV_ROUNDS_AIR2, heldRounds: HELDOUT_ROUNDS_AIR2,
      dev: seedSequenceAIR2(DEV_SEED_BASE_AIR2, 2 * (DEV_ROUNDS_AIR2 + WARMUP_ROUNDS_AIR2) * DEV_SPECS_AIR2.length),
      held: seedSequenceAIR2(HELDOUT_SEED_BASE_AIR2, 2 * (HELDOUT_ROUNDS_AIR2 + WARMUP_ROUNDS_AIR2) * HELDOUT_SPECS_AIR2.length),
      orderSeed: seedSequenceAIR2(ORDER_SEED_BASE_AIR2, 1)[0]!,
    };
  }
  const dev = seedSequenceAIR2(SMOKE_SEED_BASE_AIR2, 2 * (SMOKE_DEV_ROUNDS_AIR2 + WARMUP_ROUNDS_AIR2) * SMOKE_DEV_SPECS_AIR2.length);
  const held = seedSequenceAIR2(dev[dev.length - 1]! + 1, 2 * (SMOKE_HELDOUT_ROUNDS_AIR2 + WARMUP_ROUNDS_AIR2) * SMOKE_HELD_SPECS_AIR2.length);
  return { name, devSpecs: SMOKE_DEV_SPECS_AIR2, heldSpecs: SMOKE_HELD_SPECS_AIR2, devRounds: SMOKE_DEV_ROUNDS_AIR2, heldRounds: SMOKE_HELDOUT_ROUNDS_AIR2, dev, held, orderSeed: seedSequenceAIR2(SMOKE_ORDER_SEED_BASE_AIR2, 1)[0]! };
}
/** Bootstrap seeds: [0] primary (transfer vs dev-selected fixed), [1] ex-post strongest fixed, [2] transfer vs no-transfer control, [3] Environment A descriptive. */
export const BOOTSTRAP_SEEDS_AIR2 = seedSequenceAIR2(BOOTSTRAP_SEED_BASE_AIR2, 4);
export const PROBE_SEEDS_AIR2 = seedSequenceAIR2(PROBE_SEED_BASE_AIR2, 2);

/** Declared minimum relative improvement for G5 (practical value): ΔJ / J(dev-selected Environment B fixed) >= 5% (AIR-1A's margin). */
export const MIN_RELATIVE_MARGIN_AIR2 = 0.05;

/** Arms. Environment B: the transferred strategy, the no-transfer control and the four fixed allocations. Environment A: AIR-1A's runtime and the four fixed allocations. */
export const FIXED_STRATEGIES_AIR2 = ["inline", "w1", "w4", "w8"] as const;
export const ARMS_B_AIR2 = ["transfer", "cold", ...FIXED_STRATEGIES_AIR2] as const;
export const ARMS_A_AIR2 = ["air1a", ...FIXED_STRATEGIES_AIR2] as const;
export const DEV_ARMS_B_AIR2 = ["cold", ...FIXED_STRATEGIES_AIR2] as const;
export type FixedAIR2 = (typeof FIXED_STRATEGIES_AIR2)[number];
export type ArmBAIR2 = (typeof ARMS_B_AIR2)[number];
export type ArmAAIR2 = (typeof ARMS_A_AIR2)[number];
export type ArmAIR2 = ArmBAIR2 | ArmAAIR2;

export const QUESTION_AIR2 =
  "Does an optimization that Aethel Node learned and verified in one execution environment (Environment A: AIR-1A's CPU runtime with 8 logical CPUs) transfer to a second, distinct, measured execution environment (Environment B: the same typed workloads executed by a backend confined to 4 logical CPUs through a CPU-affinity mask), applied only where declared reuse conditions match, and lower Environment B's cost per verified outcome J on fresh held-out workloads, after ALL execution, planning, verification, memory and transfer costs, below Environment B's strongest fixed allocation selected on Environment B development data only, with a paired-bootstrap 95% CI entirely above zero and a relative improvement >= 5%?";

export const ENVIRONMENTS_RULE_AIR2 =
  "Environments (declared). Environment A: AIR-1A's CPU runtime, unchanged: one Node.js process on the whole shared, virtualized 8-logical-CPU machine (CPU affinity 0-7), AR-5's real dispatch (executeAR5) with the allocations inline (main thread), w1 (1 worker thread), w4 (N/2 = 4 worker threads) and w8 (N = 8 worker threads); price proxy 1 + held/8. Its knowledge is AIR-1A's committed frozen durable file (fixtures/capability/air-1a-durable-p1.json), loaded read-only. Environment B: a second backend: a separate Node.js process launched with `taskset -c 0-3`, so the process and every worker thread it spawns may run only on logical CPUs 0-3 (os.availableParallelism() = 4); the SAME executeAR5 dispatch with the same allocation semantics resolved against Environment B's own N = 4 (inline; w1 = 1 worker; w4 = N/2 = 2 workers; w8 = N = 4 workers); price proxy 1 + held/4 (AR-5's formula with N = Environment B's logical CPUs). Environment B is a different CPU configuration of the same virtual machine, not a different physical machine, not a GPU, FPGA, ASIC or any accelerator, and not 4D-SCP hardware. Each environment has its own fingerprint: AR-6's machine fingerprint plus the process's CPU affinity list, os.availableParallelism(), the backend id and the allocation map (AR-6's fingerprint alone is identical under taskset, because it counts os.cpus(); that is why AIR-2 adds the affinity fields).";

export const SEPARATION_RULE_AIR2 =
  "Separation (declared). The engine (the Strategist and the transfer rule) decides WHAT runs (one of the contract's candidate strategies inline / w1 / w4 / w8, defined by AR-5's semantics: main thread, one worker, half the backend's logical CPUs, all of them), WHY (the reuse evidence and the declared conditions) and HOW success is measured (verification against the contract's oracle; J). A backend decides WHERE and HOW it executes: it resolves a strategy to a concrete worker count for its own CPU count, prices it with its own N, measures every phase itself and reports its own fingerprint. The engine never reads a backend's cost to decide a transfer, and no backend reads another backend's numbers. The workload contract is AIR-1's typed WorkloadContractAIR1, built environment-neutrally (no knowledge hash, no baseline cost) so that the same instance has the same contract sha256 in both environments.";

export const TRANSFER_RULE_AIR2 =
  "Cross-environment transfer rule (declared; Environment B held-out; learning disabled). Import (once, in P1, charged to C_transfer): the source durable file's sha256 must equal the sha256 recorded in AIR-1A's committed P1 fixture (durable_snapshot.sha256); AIR-1's loader must accept it with AIR-1A's preregistration hash (read from AIR-1A's committed preregistration, which must re-hash) and the source's own recorded machine fingerprint, frozen; the knowledge sha256 must re-derive. Portable conditions (all must hold): (C1) contract: the source knowledge's adapter id, version and adapter code sha256 equal the running adapter's, and the contract schema/version are AIR-1's; (C2) condition: the workload's condition key equals a source cell's key exactly; (C3) evidence: that cell is RETAINED (AIR-1's promotion rule: verified, n >= N_MIN, separated bounds) -> its retained strategy, or CONDITIONAL with a candidate that AIR-1A's RESOLVE rule admits (still active, never failed, n >= N_MIN, lowest mean) -> that candidate; (C4) expressible: the target backend can express the strategy (N/2 >= 1 worker, N >= 1 worker, worker count <= the backend's CPUs); (C5) environment: the target environment's fingerprint differs from the source's (otherwise it is in-environment REUSE, not a transfer). If any condition fails the transfer is REFUSED and the workload runs Environment B's declared default (the fixed strategy with the lowest Environment B development J). Revocation: a transferred strategy whose Environment B outcome fails verification is revoked for its cell for the rest of the process (subsequent workloads in that cell are REFUSED). NOT transferred: absolute costs, AIR-1A's feature cost model, AIR-1A's default strategy. Decisions are memoised per workload specification (memo time charged to C_planning).";

export const CONTROL_RULE_AIR2 =
  "No-transfer control (declared): a cold adaptive runtime in Environment B with NO Environment A memory. In P1 (Environment B) it learns from scratch on the 14 development workloads with AIR-1's unchanged development cycle logic (ExperienceGraph, successive elimination, promotion rule, ExperimentPlanner), its costs measured and priced by Environment B; no exploration phase. At the freeze its knowledge, Environment B's default and the feature cost model (AIR-1A's model code, fitted on Environment B's cells; the worker-count feature uses AIR-1A's labels w4 = 4, w8 = 8, which on Environment B are 2 and 4 workers: a constant factor on wide workloads, disclosed) are written to the AIR-2 durable file. On held-out it decides with AIR-1A's decision rule (REUSE / RESOLVE / TRANSFER by the cost model / ABSTAIN / RECOMPUTE) against its own Environment B knowledge.";

export const J_RULE_AIR2 =
  "J (primary metric, declared) = (C_execution + C_planning + C_learning + C_exploration + C_verification + C_memory + C_transfer) / N_verified per arm over the Environment B held-out measured instances, Environment B price proxy (1 + held/4 per second of each phase; AR-5's phase rules). Transferred arm: C_transfer = the P1 import (source read, sha256 and checksum verification, AIR-1 load, portable-condition evaluation, decision-table build; P3's independent re-import performs no measurement and is not charged); C_learning = C_exploration = 0 in Environment B (no Environment B learning); C_memory = Memory Agent per workload, every held-out journal append (the whole append charged to EACH adaptive arm), the P1 freeze write and the P2 durable load (both charged in full to EACH adaptive arm) and the final durable write. No-transfer control: C_learning = max(0, control development total incl. its per-round persists − lowest fixed development total) in Environment B (AIR-1's rule, charged in full to the single held-out evaluation, no amortization); C_exploration = 0; C_memory as above; C_transfer = 0. Fixed strategies pay C_execution + C_verification only. An unverified outcome counts in cost and not in N_verified. Sensitivity (reported, no verdict): the transferred arm's J with AIR-1A's own Environment A acquisition cost (its C_learning + C_exploration, Environment A price units) added. Secondary (reported, no verdict): throughput = verified outcomes per second of the arm's summed trial wall-clock, and an energy PROXY = core-seconds held (AR-5's core-seconds formula with the backend's held cores); neither is measured power.";

export const BASELINE_RULE_AIR2 =
  "Fixed baseline (declared): the comparison strategy is SELECTED ON ENVIRONMENT B DEVELOPMENT DATA ONLY: the fixed strategy with the lowest Environment B development J (ties: inline, w1, w4, w8), fixed at the P1 freeze, before any held-out run; it is also Environment B's declared default. Every fixed strategy runs every held-out instance; the held-out J of every fixed arm is reported; the strongest held-out fixed arm is disclosed ex post with its ΔJ and CI (strongest re-chosen per resample).";

export const SPLIT_RULE_AIR2 =
  "Split and processes (declared). P1 (fresh OS process, Environment B, taskset 0-3): imports Environment A's knowledge (transfer table), runs the Environment B development segment (1 warmup + 24 measured rounds of the 14 development workloads on the control and the four fixed arms, fresh 3229 inputs every round), FREEZES (Environment B default, control knowledge, cost model, transfer table, environment fingerprints) into the AIR-2 durable .self() file, which is committed. P2-B (fresh OS process, Environment B, cleared environment) loads ONLY that durable file and runs the held-out segment (1 warmup + 30 measured rounds of the 18 held-out workloads on six arms) with learning disabled; each round's run records are appended to a checksummed, hash-chained journal; the final durable file is written once; the G2 probes run at the end (not timed into any arm). P2-A (fresh OS process, Environment A, the whole machine): loads AIR-1A's committed durable file read-only and runs the SAME held-out instances (same seeds) on AIR-1A's runtime arm and the four Environment A fixed arms, with its own journal. P3 (fresh OS process, Environment B, no measurement) loads the P1 durable file twice, re-imports the source file independently, and re-derives the transfer table and every control decision; they must equal P2-B's. Every round runs every workload on every arm in a Fisher-Yates order on splitmix32(order seed + global round). Warmup rounds are excluded from every total.";

export const GATES_RULE_AIR2 =
  "Gates (declared). G1 Contract: every development and held-out instance in both environments enters as AIR-1's WorkloadContractAIR1 and passes validateContractAIR1; for every held-out instance the contract sha256 computed in Environment A's process equals the one computed in Environment B's process (the same typed workload enters either environment). G2 Transfer: every transferred-arm held-out decision re-derives from the stored import under the declared rule; every TRANSFER satisfies C1-C5 and every REFUSE ran Environment B's default; at least one TRANSFER and at least one REFUSE occurred (else INSUFFICIENT_EVIDENCE); and every G2 probe holds (unseen key refused; unresolvable conditional cell refused; rejected cell refused; adapter code / version / contract-schema mismatch refused; tampered, substituted or wrong-preregistration source refused; a backend that cannot express N/2 refused; same-environment source treated as REUSE, not TRANSFER; a verification failure revokes the cell; no import -> every workload refused; Environment B's own durable knowledge presented to Environment A is not reused). G3 Verification: every outcome of every arm in both environments (development, held-out, probe) carries a bit-exact verification against its oracle and is verified. G4 Measurement: every Environment B cost comes from a trial executed in an Environment B process (affinity list 0-3 and availableParallelism 4 recorded at start and end, worker counts 0/1/2/4 observed) and recomputes from its own phases with N = 4; no Environment A number enters any Environment B total; Environment A trials likewise ran on affinity 0-7. G5 Improvement: the success rule below.";

export const SUCCESS_RULE_AIR2 =
  "G5 / verdict (declared, sealed). MET requires ALL of: (1) Correctness: every transferred-arm held-out outcome verified and every measured trial completed; (2) Reliability: P2-B accepted the P1 durable file in a fresh process with knowledge and transfer-table sha256 equal to the frozen ones, every P2-B decision re-derives, P3 reproduced the knowledge, the transfer table and every decision on two loads, both journals verify, every durable/tamper probe holds; (3) Efficiency: ΔJ = J(dev-selected Environment B fixed) − J(transfer) > 0 after all costs; (4) Statistical confidence: the paired bootstrap 95% CI of ΔJ (10,000 resamples of held-out instances paired across arms; shared costs as realized) lies entirely above 0; (5) Practical value: ΔJ / J(dev-selected fixed) >= 5% (point estimate); (6) the noise rule passed in each environment; (7) G1-G4 MET. Verdict order: NOT MET if (1) fails, or the CI upper bound <= 0, or any of G1-G4 is NOT MET; INSUFFICIENT_EVIDENCE if a measured trial did not complete, the noise rule failed in either environment, (2) fails, any of G1-G4 is INSUFFICIENT_EVIDENCE, or the CI straddles zero; NOT MET if ΔJ <= 0 or the margin is below 5%; otherwise MET. Reported alongside, with no effect on the verdict: the transfer's own value ΔJ_T = J(no-transfer control) − J(transfer) with its CI; the ex-post strongest fixed arm; Environment A's numbers on the same instances; the sensitivity and secondary metrics.";

export const NOISE_RULE_AIR2 = `Noise rule (declared): AIR-1's (the AR-5 rule unchanged), applied separately to each environment over its measured rounds (Environment B: P1 development and P2-B held-out; Environment A: P2-A held-out). ${NOISE_RULE_AR5} Failure in either environment => INSUFFICIENT_EVIDENCE.`;

export const SEED_RULE_AIR2 =
  "Seeds (declared): Environment B development 3229xxxx from 32290001, held-out 3230xxxx from 32300001 (consecutive untaken numbers, two per workload instance; the SAME held-out instances run in both environments), order, bootstraps and probes 3231xxxx, pre-seal smoke 3232xxxx. Every 3229-3232 number anywhere in the repository or its history is skipped. Every workload size is new to the repository's AR and AIR suites; every held-out workload except the four unseen ones falls in exactly one Environment A cell (checked at the seal).";

export const PROVENANCE_AIR2 =
  "Provenance: the owner's AIR-2 request (2026-12-10) asked for at least two execution environments under a common workload contract, Environment A = AIR-1A's CPU runtime as the immutable baseline, a measured transfer to Environment B against Environment B's strongest fixed baseline after all transfer and verification costs on held-out workloads, gates G1-G5, a declared margin (5%, AIR-1A's) and a no-transfer control. AIR-1's INSUFFICIENT_EVIDENCE and AIR-1A's MET verdicts are unchanged history.";

export const SCOPE_AIR2 = [
  "Computational workloads only (AIR-1's adapter). CPU only; no GPU, FPGA, ASIC or accelerator exists or is simulated here. Both environments are CPU configurations of one shared, virtualized 8-logical-CPU machine: Environment A the whole machine, Environment B a 4-CPU affinity mask. Real wall-clock measurement through AR-5's real dispatch in each environment's own process. Nothing here is physical-silicon or 4D-SCP evidence.",
  "Costs are the AR-5 price proxy with each environment's own N, not a market price. The energy figure is a core-seconds PROXY, not measured power.",
  "Not a customer-facing product. Customer acquisition is not claimed. The acquisition gate stays LOCKED (0 of 5). 4D-SCP STUB. Power: needs real board.",
  "No PHI. No clinical claims.",
] as const;

export const RULES_AIR2 = {
  environments: ENVIRONMENTS_RULE_AIR2, separation: SEPARATION_RULE_AIR2, transfer: TRANSFER_RULE_AIR2, control: CONTROL_RULE_AIR2, j: J_RULE_AIR2, baseline: BASELINE_RULE_AIR2,
  split: SPLIT_RULE_AIR2, gates: GATES_RULE_AIR2, success: SUCCESS_RULE_AIR2, noise: NOISE_RULE_AIR2, seeds: SEED_RULE_AIR2, provenance: PROVENANCE_AIR2,
} as const;
