/**
 * AIR-1 Amendment A (AIR-1A) — Adaptive Cost Intelligence: protocol (workloads, rounds, seeds, declared rules).
 * A new pre-registered experiment on top of the unchanged AIR-1 runtime: AIR-1's files, fixtures and results stay
 * byte-identical (history); every new rule lives in *-air1a.ts files. Sealed before any measured run.
 */
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import type { SuiteAIR1 } from "./protocol-air1";
import { NOISE_RULE_AR5 } from "../agent-runtime/demo-ar5";

export const AIR1A_NAME = "Aethel Node — AIR-1 Amendment A: Adaptive Cost Intelligence";
export const AIR1A_SHORT = "AIR-1A";
export const AIR1A_PREREG_PATH = "fixtures/capability/air-1a-prereg.json";
export const AIR1A_P1_PATH = "fixtures/capability/air-1a-p1.json";
export const AIR1A_DURABLE_P1_PATH = "fixtures/capability/air-1a-durable-p1.json";
export const AIR1A_FIXTURE_PATH = "fixtures/capability/air-1a.json";
export const AIR1A_DURABLE_FINAL_PATH = "fixtures/capability/air-1a-durable-final.json";

/** Development workloads (learning allowed). Same families and regimes as AIR-1's development set, at sizes new to the repository. */
export const DEV_SPECS_AIR1A: readonly JobSpecAR5[] = [
  { id: "d-matmul-80", params: { kind: "matmul", n: 80 }, regime: "tiny" },
  { id: "d-matmul-236", params: { kind: "matmul", n: 236 }, regime: "medium" },
  { id: "d-matmul-432", params: { kind: "matmul", n: 432 }, regime: "large, parallel" },
  { id: "d-chain-12x520", params: { kind: "chain", chains: 12, length: 520 }, regime: "tiny" },
  { id: "d-chain-80x2200", params: { kind: "chain", chains: 80, length: 2200 }, regime: "large, parallel" },
  { id: "d-chain-1x196000", params: { kind: "chain", chains: 1, length: 196000 }, regime: "large, inherently sequential" },
  { id: "d-sort-8800", params: { kind: "sort", n: 8800 }, regime: "tiny" },
  { id: "d-sort-8800k", params: { kind: "sort", n: 8800000 }, regime: "large, memory-heavy" },
  { id: "d-sieve-140k", params: { kind: "sieve", n: 140000 }, regime: "tiny" },
  { id: "d-sieve-38m", params: { kind: "sieve", n: 38000000 }, regime: "large, parallel" },
  { id: "d-cell-5000", params: { kind: "cell", vectors: 5000 }, regime: "tiny" },
  { id: "d-cell-1180k", params: { kind: "cell", vectors: 1180000 }, regime: "large, parallel" },
  { id: "d-gather-64mb-1150k", params: { kind: "gather", log2Words: 24, accesses: 1150000 }, regime: "memory-heavy, small" },
  { id: "d-gather-64mb-8500k", params: { kind: "gather", log2Words: 24, accesses: 8500000 }, regime: "memory-heavy, latency-bound" },
];

/**
 * Held-out workloads (never used for learning or tuning), declared before any run. 13 "seen-condition" workloads (each
 * falls in the condition cell of one development workload; AIR-1's in-boundary design) and 7 "unseen" workloads whose
 * condition key matches no development cell: 3 interpolated (a new work band inside the development size range: matmul,
 * sort, sieve) and 4 out-of-distribution (sieve and cell sizes above the development range, a chain width band and a
 * gather table size never seen in development). The unseen set is the generalization comparison's population.
 */
export const HELDOUT_SPECS_AIR1A: readonly JobSpecAR5[] = [
  { id: "h-matmul-84", params: { kind: "matmul", n: 84 }, regime: "seen-condition" },
  { id: "h-matmul-248", params: { kind: "matmul", n: 248 }, regime: "seen-condition" },
  { id: "h-matmul-444", params: { kind: "matmul", n: 444 }, regime: "seen-condition" },
  { id: "h-chain-13x540", params: { kind: "chain", chains: 13, length: 540 }, regime: "seen-condition" },
  { id: "h-chain-84x2300", params: { kind: "chain", chains: 84, length: 2300 }, regime: "seen-condition" },
  { id: "h-chain-1x210000", params: { kind: "chain", chains: 1, length: 210000 }, regime: "seen-condition" },
  { id: "h-sort-9500", params: { kind: "sort", n: 9500 }, regime: "seen-condition" },
  { id: "h-sort-9500k", params: { kind: "sort", n: 9500000 }, regime: "seen-condition" },
  { id: "h-sieve-152k", params: { kind: "sieve", n: 152000 }, regime: "seen-condition" },
  { id: "h-sieve-42m", params: { kind: "sieve", n: 42000000 }, regime: "seen-condition" },
  { id: "h-cell-5200", params: { kind: "cell", vectors: 5200 }, regime: "seen-condition" },
  { id: "h-cell-1250k", params: { kind: "cell", vectors: 1250000 }, regime: "seen-condition" },
  { id: "h-gather-64mb-9200k", params: { kind: "gather", log2Words: 24, accesses: 9200000 }, regime: "seen-condition" },
  { id: "u-matmul-160", params: { kind: "matmul", n: 160 }, regime: "unseen, interpolated (new matmul work band inside the development range)" },
  { id: "u-chain-5x56000", params: { kind: "chain", chains: 5, length: 56000 }, regime: "unseen, out-of-distribution type (narrow chain width band, never seen in development)" },
  { id: "u-sort-2200k", params: { kind: "sort", n: 2200000 }, regime: "unseen, interpolated (new sort work band inside the development range)" },
  { id: "u-sieve-2500k", params: { kind: "sieve", n: 2500000 }, regime: "unseen, interpolated (new sieve work band inside the development range)" },
  { id: "u-sieve-70m", params: { kind: "sieve", n: 70000000 }, regime: "unseen, out-of-distribution (sieve size above the development range)" },
  { id: "u-cell-4500k", params: { kind: "cell", vectors: 4500000 }, regime: "unseen, out-of-distribution (cell size above the development range)" },
  { id: "u-gather-16mb-5500k", params: { kind: "gather", log2Words: 22, accesses: 5500000 }, regime: "unseen, out-of-distribution type (gather table size never seen in development)" },
];
export const isUnseenSpecAIR1A = (id: string) => id.startsWith("u-") || id.startsWith("s-u-");

/** Smoke workloads (pre-seal smoke only; disclosed): small sizes, 3228 seeds. */
export const SMOKE_SPECS_AIR1A: readonly JobSpecAR5[] = [
  { id: "s-matmul-54", params: { kind: "matmul", n: 54 }, regime: "smoke" },
  { id: "s-chain-24x650", params: { kind: "chain", chains: 24, length: 650 }, regime: "smoke" },
  { id: "s-chain-1x31000", params: { kind: "chain", chains: 1, length: 31000 }, regime: "smoke" },
  { id: "s-sort-550k", params: { kind: "sort", n: 550000 }, regime: "smoke" },
  { id: "s-sieve-2800k", params: { kind: "sieve", n: 2800000 }, regime: "smoke" },
  { id: "s-cell-85k", params: { kind: "cell", vectors: 85000 }, regime: "smoke" },
];
export const SMOKE_HELDOUT_SPECS_AIR1A: readonly JobSpecAR5[] = [
  { id: "s-h-matmul-58", params: { kind: "matmul", n: 58 }, regime: "smoke seen-condition" },
  { id: "s-h-sort-610k", params: { kind: "sort", n: 610000 }, regime: "smoke seen-condition" },
  { id: "s-u-chain-3x9500", params: { kind: "chain", chains: 3, length: 9500 }, regime: "smoke unseen" },
  { id: "s-u-sieve-200k", params: { kind: "sieve", n: 200000 }, regime: "smoke unseen" },
];

export const DEV_ROUNDS_AIR1A = 24;
export const HELDOUT_ROUNDS_AIR1A = 90;
export const WARMUP_ROUNDS_AIR1A = 1;
export const SMOKE_DEV_ROUNDS_AIR1A = 4;
export const SMOKE_HELDOUT_ROUNDS_AIR1A = 3;

export const DEV_SEED_BASE_AIR1A = 32250001;
export const HELDOUT_SEED_BASE_AIR1A = 32260001;
export const ORDER_SEED_BASE_AIR1A = 32270101;
export const BOOTSTRAP_SEED_BASE_AIR1A = 32270201;
export const UNSEEN_BOOTSTRAP_SEED_BASE_AIR1A = 32270251;
export const BOOTSTRAP_RESAMPLES_AIR1A = 10000;
export const PROBE_SEED_BASE_AIR1A = 32270301;
export const PROBE_SPEC_AIR1A: JobSpecAR5 = { id: "p-sort-10500", params: { kind: "sort", n: 10500 }, regime: "probe" };
export const SMOKE_SEED_BASE_AIR1A = 32280001;
export const SMOKE_ORDER_SEED_BASE_AIR1A = 32280901;

/** Every 3225xxxx-3228xxxx number found in the repository or its history before AIR-1A (skipped by every sequence). */
export const TAKEN_NUMBERS_AIR1A: readonly number[] = [
  32250000, 32250112, 32250125, 32250175, 32250263, 32250371, 32250433, 32250506, 32250541, 32250579, 32250625, 32250693, 32250828,
  32250999, 32251050, 32251085, 32251114, 32251200, 32251249, 32251266, 32251299, 32251319, 32251375, 32251404, 32251429, 32251449,
  32251511, 32251517, 32251551, 32251557, 32251608, 32251623, 32251728, 32251802, 32251999, 32252113, 32252178, 32252457, 32252674,
  32252759, 32252765, 32252839, 32252888, 32252991, 32253071, 32253073, 32253125, 32253343, 32253355, 32253358, 32253418, 32253591,
  32253666, 32253746, 32253750, 32253768, 32253787, 32253797, 32253799, 32254000, 32254037, 32254079, 32254125, 32254269, 32254324,
  32254333, 32254335, 32254413, 32254434, 32254568, 32254574, 32254601, 32254661, 32254815, 32254822, 32254863, 32254875, 32254999,
  32255092, 32255237, 32255341, 32255491, 32255600, 32255723, 32255875, 32255999, 32256116, 32256331, 32256387, 32256480, 32256554,
  32256565, 32256580, 32256739, 32256815, 32256818, 32256892, 32256902, 32256930, 32256958, 32257226, 32257303, 32257437, 32257757,
  32257800, 32257812, 32257831, 32258064, 32258069, 32258080, 32258125, 32258264, 32258296, 32258326, 32258356, 32258505, 32258600,
  32258658, 32258678, 32258750, 32258847, 32258862, 32258874, 32258875, 32258937, 32258942, 32258966, 32258967, 32259099, 32259126,
  32259127, 32259213, 32259250, 32259284, 32259379, 32259415, 32259600, 32259607, 32259620, 32259720, 32259754, 32259823, 32259935,
  32259999, 32260000, 32260108, 32260275, 32260287, 32260346, 32260353, 32260431, 32260448, 32260462, 32260628, 32260643, 32260719,
  32260949, 32260999, 32261025, 32261125, 32261287, 32261320, 32261362, 32261376, 32261425, 32261721, 32261771, 32261783, 32261799,
  32261870, 32262120, 32262144, 32262167, 32262194, 32262199, 32262214, 32262223, 32262442, 32262499, 32262500, 32262520, 32262800,
  32262875, 32263058, 32263139, 32263153, 32263177, 32263228, 32263391, 32263446, 32263498, 32263723, 32263770, 32263899, 32263978,
  32264116, 32264200, 32264306, 32264312, 32264321, 32264419, 32264634, 32264663, 32264720, 32264726, 32264953, 32264957, 32264960,
  32265099, 32265100, 32265114, 32265137, 32265353, 32265387, 32265447, 32265540, 32265542, 32265544, 32265549, 32265570, 32265677,
  32265697, 32265721, 32265726, 32265734, 32265794, 32265899, 32265962, 32266050, 32266055, 32266061, 32266125, 32266205, 32266345,
  32266358, 32266373, 32266384, 32266399, 32266401, 32266412, 32266446, 32266448, 32266475, 32266487, 32266604, 32266625, 32266692,
  32266800, 32266925, 32266933, 32266999, 32267011, 32267032, 32267115, 32267238, 32267407, 32267438, 32267527, 32267682, 32267683,
  32267748, 32267775, 32267808, 32267949, 32268070, 32268071, 32268169, 32268181, 32268333, 32268347, 32268375, 32268566, 32268587,
  32268656, 32268688, 32268700, 32268895, 32268945, 32269013, 32269118, 32269140, 32269330, 32269474, 32269478, 32269575, 32269687,
  32269718, 32269721, 32269725, 32269726, 32269734, 32269865, 32269999, 32270080, 32270092, 32270133, 32270146, 32270158, 32270225,
  32270304, 32270344, 32270420, 32270537, 32270551, 32270625, 32270650, 32270685, 32270707, 32270712, 32270725, 32270799, 32270868,
  32270870, 32270932, 32270942, 32270946, 32271013, 32271021, 32271041, 32271087, 32271100, 32271200, 32271275, 32271276, 32271302,
  32271375, 32271417, 32271592, 32271616, 32271662, 32271875, 32271886, 32272081, 32272125, 32272303, 32272334, 32272403, 32272431,
  32272515, 32272531, 32272536, 32272711, 32272803, 32272863, 32272875, 32272962, 32272982, 32273000, 32273112, 32273225, 32273240,
  32273262, 32273285, 32273375, 32273445, 32273556, 32273564, 32273662, 32273682, 32274212, 32274216, 32274271, 32274396, 32274432,
  32274453, 32274583, 32274624, 32274671, 32274688, 32274712, 32274766, 32274891, 32274999, 32275000, 32275020, 32275057, 32275117,
  32275335, 32275476, 32275543, 32275619, 32275673, 32275721, 32275723, 32275746, 32275774, 32275812, 32275873, 32276000, 32276125,
  32276379, 32276475, 32276564, 32276761, 32276925, 32276939, 32277000, 32277085, 32277204, 32277247, 32277375, 32277596, 32277677,
  32277707, 32277815, 32277950, 32277969, 32277999, 32278072, 32278200, 32278243, 32278414, 32278423, 32278612, 32278625, 32278681,
  32278762, 32278784, 32278875, 32278939, 32278974, 32279000, 32279091, 32279108, 32279251, 32279276, 32279308, 32279312, 32279403,
  32279625, 32279696, 32279742, 32279875, 32279999, 32280000, 32280012, 32280038, 32280071, 32280087, 32280125, 32280235, 32280300,
  32280329, 32280383, 32280427, 32280682, 32280895, 32281125, 32281127, 32281142, 32281170, 32281278, 32281405, 32281406, 32281426,
  32281510, 32281567, 32281617, 32281699, 32281812, 32281912, 32281923, 32281987, 32282125, 32282299, 32282307, 32282380, 32282419,
  32282624, 32282625, 32282880, 32282942, 32282961, 32283000, 32283012, 32283041, 32283459, 32283600, 32283875, 32283985, 32284125,
  32284220, 32284418, 32284696, 32284708, 32284719, 32284731, 32284786, 32284792, 32284857, 32284869, 32284936, 32284951, 32284999,
  32285000, 32285018, 32285099, 32285218, 32285312, 32285335, 32285481, 32285504, 32285699, 32285758, 32285871, 32285889, 32285999,
  32286125, 32286175, 32286249, 32286360, 32286375, 32286414, 32286417, 32286488, 32286575, 32286603, 32286643, 32286653, 32286670,
  32286766, 32286814, 32286823, 32286948, 32286976, 32287031, 32287078, 32287101, 32287132, 32287319, 32287351, 32287434, 32287499,
  32287531, 32287547, 32287665, 32287682, 32287728, 32287875, 32287986, 32288002, 32288175, 32288218, 32288378, 32288382, 32288461,
  32288471, 32288508, 32288625, 32288678, 32288722, 32288741, 32288910, 32288997, 32289058, 32289123, 32289204, 32289365, 32289396,
  32289487, 32289537, 32289580, 32289585, 32289625, 32289697, 32289723, 32289799, 32289999,
];
const TAKEN = new Set(TAKEN_NUMBERS_AIR1A);

/** Consecutive untaken numbers from base (step 1). Throws if it would leave the 4-digit prefix block. */
export function seedSequenceAIR1A(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}

/** The suite in AIR-1's SuiteAIR1 shape, so AIR-1's unchanged jobsAIR1 / orderAIR1 / runSegmentAIR1 can run it. */
export function suiteAIR1A(name: "run" | "smoke"): SuiteAIR1 {
  if (name === "run") {
    return {
      name, devSpecs: DEV_SPECS_AIR1A, heldSpecs: HELDOUT_SPECS_AIR1A, devRounds: DEV_ROUNDS_AIR1A, heldRounds: HELDOUT_ROUNDS_AIR1A,
      dev: seedSequenceAIR1A(DEV_SEED_BASE_AIR1A, 2 * (DEV_ROUNDS_AIR1A + WARMUP_ROUNDS_AIR1A) * DEV_SPECS_AIR1A.length),
      held: seedSequenceAIR1A(HELDOUT_SEED_BASE_AIR1A, 2 * (HELDOUT_ROUNDS_AIR1A + WARMUP_ROUNDS_AIR1A) * HELDOUT_SPECS_AIR1A.length),
      orderSeed: seedSequenceAIR1A(ORDER_SEED_BASE_AIR1A, 1)[0]!,
    };
  }
  const dev = seedSequenceAIR1A(SMOKE_SEED_BASE_AIR1A, 2 * (SMOKE_DEV_ROUNDS_AIR1A + WARMUP_ROUNDS_AIR1A) * SMOKE_SPECS_AIR1A.length);
  const held = seedSequenceAIR1A(dev[dev.length - 1]! + 1, 2 * (SMOKE_HELDOUT_ROUNDS_AIR1A + WARMUP_ROUNDS_AIR1A) * SMOKE_HELDOUT_SPECS_AIR1A.length);
  return { name, devSpecs: SMOKE_SPECS_AIR1A, heldSpecs: SMOKE_HELDOUT_SPECS_AIR1A, devRounds: SMOKE_DEV_ROUNDS_AIR1A, heldRounds: SMOKE_HELDOUT_ROUNDS_AIR1A, dev, held, orderSeed: seedSequenceAIR1A(SMOKE_ORDER_SEED_BASE_AIR1A, 1)[0]! };
}
export const BOOTSTRAP_SEED_AIR1A = seedSequenceAIR1A(BOOTSTRAP_SEED_BASE_AIR1A, 1)[0]!;
export const UNSEEN_BOOTSTRAP_SEED_AIR1A = seedSequenceAIR1A(UNSEEN_BOOTSTRAP_SEED_BASE_AIR1A, 1)[0]!;
export const PROBE_SEEDS_AIR1A = seedSequenceAIR1A(PROBE_SEED_BASE_AIR1A, 2);

/** Exploration budget (development only, declared): targeted at conditional cells, never at held-out workloads. */
export const EXPLORATION_BUDGET_AIR1A = 96;
export const EXPLORATION_CELL_CAP_AIR1A = 24;
export const EXPLORATION_SEED_BASE_AIR1A = 32258001;
export const SMOKE_EXPLORATION_BUDGET_AIR1A = 12;
export const SMOKE_EXPLORATION_CELL_CAP_AIR1A = 6;
export const SMOKE_EXPLORATION_SEED_BASE_AIR1A = 32288001;
export function explorationPlanAIR1A(name: "run" | "smoke") {
  const budget = name === "run" ? EXPLORATION_BUDGET_AIR1A : SMOKE_EXPLORATION_BUDGET_AIR1A;
  return { budget, cellCap: name === "run" ? EXPLORATION_CELL_CAP_AIR1A : SMOKE_EXPLORATION_CELL_CAP_AIR1A, seeds: seedSequenceAIR1A(name === "run" ? EXPLORATION_SEED_BASE_AIR1A : SMOKE_EXPLORATION_SEED_BASE_AIR1A, 2 * budget) };
}

/** Similarity rule for the feature-based cost model (declared). */
export const TRANSFER_MIN_CELLS_AIR1A = 2;
export const TRANSFER_WORK_RANGE_FACTOR_AIR1A = 16;

/** Declared minimum relative improvement for MET (practical value): ΔJ / J(dev-selected fixed) >= 5%. */
export const MIN_RELATIVE_MARGIN_AIR1A = 0.05;
/** Declared generalization non-inferiority margin on the unseen subset. */
export const GENERALIZATION_MARGIN_AIR1A = 0.05;

export const QUESTION_AIR1A =
  "With AIR-1's runtime and results unchanged as history, does an amended Strategist (development exploration targeted at conditional cells within a declared budget; conditional cells resolved from their own verified evidence; every workload without a reusable or resolvable cell decided by a feature-based per-family cost model under a declared similarity rule instead of a global fallback; memoised decisions; an append-only held-out journal) lower the cost per verified outcome J on fresh held-out workloads, after ALL execution, planning, learning, exploration, verification and memory costs, below the fixed strategy selected on development data only, with a paired-bootstrap 95% CI entirely above zero, a relative improvement >= 5%, non-inferior generalization on unseen and out-of-distribution workloads, correctness, and a durable restart that reproduces every decision?";

export const DECISION_RULE_AIR1A =
  "Held-out decision rule (declared; learning disabled on held-out; decisions derive only from the durable knowledge loaded in a fresh process). First AIR-1's unchanged TransferEvaluator. RECOMPUTE: a reuse-context mismatch (machine fingerprint, preregistration, adapter id/version/code) invalidates all stored knowledge -> the declared default strategy runs. REUSE: the workload's condition key matches a RETAINED cell (AIR-1's reuse rule) -> the retained strategy. RESOLVE: the matching cell is CONDITIONAL and at least one candidate is still active (not eliminated by separated bounds), never failed verification and has n >= N_MIN verified development observations -> the lowest-mean such candidate. TRANSFER (feature-based cost model; replaces AIR-1's global fallback): the condition key matches no cell (unseen), or the matching cell is conditional with no candidate qualifying for RESOLVE, or REJECTED -> if the similarity rule admits the workload, the model's lowest predicted cost runs. ABSTAIN: the similarity rule does not admit the workload -> the declared default strategy runs. ABSTAIN is never counted as a success: every outcome, whatever the action, is costed and verified the same way. Decisions are memoised per workload specification for the process lifetime (the knowledge is frozen); the memo time is charged to C_planning.";

export const SIMILARITY_RULE_AIR1A =
  "Similarity rule (declared). Reuse of an experience (REUSE, RESOLVE) requires the exact condition key: same family, same width band (single 1 / narrow 2-7 / wide >= 8 parallel units), same gather table size, and work in the same base-4 band floor(log2(work)/2) (work within a factor 4 of the cell's band). Otherwise nothing is reused. The cost model (TRANSFER) is admitted only if its family group (gather: the table group if that table size was seen, else the family) has >= 2 development cells with a verified mean for every candidate, and the workload's work lies within [min cell work / 16, max cell work * 16] of that group's development cells; otherwise ABSTAIN to the declared default.";

export const MODEL_RULE_AIR1A =
  "Feature-based cost model (declared, development evidence only, features: family, work, parallel units, gather table size): per family group, with cells c (one per development condition key) carrying the mean verified development cost m(s,c) of every candidate s with n >= ELIM_MIN_N and no failed verification, the cell's work w(c) and parallel units u(c) (from the development workloads in the cell). inline: m(inline,c) = a_inline + b * w(c), least squares over the group's cells (a >= 0, b >= 0; one cell: a = 0). Worker strategies s with k workers (w1: 1, w4: 4, w8: 8): m(s,c) = a_s + g_s * x_s(c), x_s(c) = b * w(c) / min(k, u(c)), least squares (a_s >= 0, g_s >= 0; if the unconstrained fit violates a bound the bound is fixed and the other parameter refitted; one cell: a_s = 0). Prediction for a workload (w, u): inline a_inline + b*w; s: a_s + g_s * b * w / min(k, u). The lowest prediction runs (ties: inline, w1, w4, w8). The model is fitted at the P1 freeze (after exploration), stored in the durable file, refitted from the durable knowledge in every process (P2, P3), and its sha256 must equal the frozen one.";

export const EXPLORATION_RULE_AIR1A =
  `Exploration (declared, development only, after the ${DEV_ROUNDS_AIR1A} measured development rounds and before the freeze). Budget: at most ${EXPLORATION_BUDGET_AIR1A} executions in total and at most ${EXPLORATION_CELL_CAP_AIR1A} per cell; it is not a raise of every test count. Allocation rule: at each step, among the cells still CONDITIONAL with remaining per-cell budget, pick the one with the fewest exploration executions so far (ties: condition key order); in it, run the still-active candidate with the fewest verified observations (ties: lower mean, then inline, w1, w4, w8) on the cell's first development workload with fresh 3225 exploration inputs, verify it against the independent reference, and record the observation in the ExperienceGraph exactly as AIR-1's development cycle does (cost = C_execution + C_verification; a failed verification rejects the candidate). Stop when no cell is conditional or the budget is spent. Every exploration execution's full cost (execution + planning + verification + memory) is C_exploration.`;

export const J_RULE_AIR1A =
  "J (primary metric, declared) = (C_execution + C_planning + C_learning + C_exploration + C_verification + C_memory) / N_verified per arm over the held-out measured instances, AR-5 price proxy. Amortization (declared): the whole development cost of becoming better is charged in full to the single held-out evaluation (no amortization over future use): C_learning = max(0, adaptive development total incl. its persists − lowest fixed development total) (AIR-1's rule) and C_exploration = the full cost of every exploration execution; both are also reported alongside, separately. C_memory (adaptive): Memory Agent per workload, every held-out journal append, the final durable write, the P1 freeze and the P2 load. Fixed strategies pay C_execution + C_verification only. An unverified outcome counts in cost and not in N_verified.";

export const BASELINE_RULE_AIR1A =
  "Fixed baseline (declared; changed from AIR-1 by the user before the seal): the comparison strategy is SELECTED ON DEVELOPMENT DATA ONLY: the fixed strategy with the lowest development J (ties: inline, w1, w4, w8), fixed at the P1 freeze, before any held-out run (the same strategy is the runtime's declared default). No held-out information enters the choice. Every fixed strategy (inline, w1, w4, w8) still runs every held-out instance; held-out J of every fixed arm is reported, and as a disclosure whether any other fixed arm beats the adaptive arm on held-out, with the AIR-1-style ex-post strongest comparison (strongest re-chosen per resample) and its CI.";

export const SPLIT_RULE_AIR1A =
  "Split (declared): P1 (fresh OS process) runs the development segment (1 warmup + 24 measured rounds of the 14 development workloads, fresh 3225 inputs every round) with AIR-1's unchanged development cycle (successive elimination), then the declared exploration; at the end the knowledge (cells, default, cell shapes and fitted model) is FROZEN, written to the durable .self() file and committed. P2 (a fresh OS process, cleared environment) loads ONLY that durable file and runs the held-out segment (1 warmup + 90 measured rounds of the 20 held-out workloads, fresh 3226 inputs every round) with learning DISABLED; each round's run records are appended to a checksummed, hash-chained journal and the final durable file is written once. P3 (another fresh OS process, no measurement) loads only the P1 durable file twice and re-derives the model and every held-out decision; they must equal P2's (rerun-load determinism). Every round runs every workload on every arm (adaptive + 4 fixed) in a Fisher-Yates order on splitmix32(order seed + global round). Warmup rounds are excluded from every total.";

export const SUCCESS_RULE_AIR1A =
  "Success (declared, sealed). MET requires ALL of: (1) Correctness: every adaptive held-out outcome verified against its oracle and every measured trial completed; (2) Reliability: P2 accepted the P1 durable file in a fresh process with knowledge and model sha256 equal to the frozen ones, every P2 decision re-derives from it, P3 reproduced the knowledge, model and every decision on two loads, the journal verifies, and every durable/tamper probe holds; (3) Efficiency: ΔJ = J(dev-selected fixed) − J(adaptive) > 0 after all costs; (4) Statistical confidence: the paired bootstrap 95% CI of ΔJ (10,000 resamples of held-out instances paired across arms; development instances resampled independently for C_learning; C_exploration as realized) lies entirely above 0; (5) Practical value: ΔJ / J(dev-selected fixed) >= 5% (point estimate); (6) Generalization: on the unseen subset, ΔJ_u >= 0 and its 95% CI lower bound > −5% of J_u(dev-selected fixed) (non-inferiority); (7) the noise rule passed; (8) G1-G4 MET. Verdict order: NOT MET if (1) fails, or the CI upper bound <= 0, or any of G1-G4 is NOT MET; INSUFFICIENT_EVIDENCE if a measured trial did not complete, the noise rule failed, (2) fails, any of G1-G4 is INSUFFICIENT_EVIDENCE, or the CI straddles zero; NOT MET if ΔJ <= 0, the margin is below 5%, or ΔJ_u < 0; INSUFFICIENT_EVIDENCE if ΔJ_u >= 0 but its CI lower bound <= −5% of J_u(fallback); otherwise MET.";

export const SECONDARY_RULE_AIR1A =
  "Generalization comparison (declared; part of the MET rule): on the 7 unseen held-out workloads only (3 interpolated, 4 out-of-distribution), the adaptive arm vs the dev-selected fixed strategy (= AIR-1's global fallback). J_u(arm) = sum of the arm's per-trial costs / verified outcomes over the unseen measured instances (per-trial costs only; the shared C_learning, C_exploration, journal, freeze and load costs are charged in the primary metric). ΔJ_u = J_u(fallback) − J_u(adaptive); paired bootstrap 95% CI over unseen instances (10,000 resamples, its own seed). Reported as BETTER if the CI lower bound > 0, NON-INFERIOR if ΔJ_u >= 0 and the CI lower bound > −5% of J_u(fallback), WORSE if ΔJ_u < 0, otherwise INCONCLUSIVE. Also reported: the same split into interpolated and out-of-distribution workloads (descriptive), and each unseen workload's action, chosen strategy and ex-post lowest-cost fixed strategy.";

export const CONDITIONAL_RULE_AIR1A =
  "Conditional cells (declared report): counts by AIR-1 status (retained / conditional / rejected) after the 24 development rounds (before exploration) and at the freeze (after exploration). Decision coverage: before (AIR-1's rule) every conditional or rejected cell falls back to the global default; after (AIR-1A) a conditional cell is RESOLVED when a candidate qualifies, otherwise decided by the feature model (TRANSFER) or ABSTAIN. The same counts are reported retrospectively on AIR-1's committed frozen knowledge (decision counts only; no cost claim).";

export const GATES_RULE_AIR1A =
  "Gates (declared; AIR-1's G1-G4 definitions, extended). G1: every development, exploration and held-out workload entered through AIR-1's validateContractAIR1 (exploration executions use AIR-1's contract builder) and its contract sha256 recomputes. G2: one launcher invocation ran P1, P2 and P3 without manual steps; every adaptive workload carries a complete agent trace. G3: every outcome of every arm, every exploration execution and the probe carries a verification against the independent reference. G4: MET if (a) replaying the development observations followed by the exploration observations reproduces the frozen knowledge, (b) P2 accepted the durable file in a fresh process, every REUSE is inside its evidence boundary, every RESOLVE picks a still-active, never-failed candidate with n >= N_MIN, every TRANSFER is admitted by the similarity rule for a workload with no retained or resolvable cell, every ABSTAIN/RECOMPUTE runs the default, and every P2 decision re-derives from the loaded knowledge, (c) AIR-1's probes (repeated with AIR-1A's seeds) and AIR-1A's probes hold, (d) P3 reproduced the knowledge, the model and every decision, and the journal verifies; INSUFFICIENT_EVIDENCE if no held-out REUSE occurred.";

export const NOISE_RULE_AIR1A = `Noise rule (declared): AIR-1's (the AR-5 rule unchanged), over every measured round of P1 and P2. ${NOISE_RULE_AR5} Failure => INSUFFICIENT_EVIDENCE.`;

export const SEED_RULE_AIR1A =
  "Seeds (declared): development 3225xxxx from 32250001, exploration 3225xxxx from 32258001, held-out 3226xxxx (consecutive untaken numbers, two per workload instance), order, bootstraps and probes 3227xxxx, pre-seal smoke 3228xxxx. Every 3225-3228 number already in the repository or its history is skipped. Freshness is checked on the input fingerprint (sieve: seed0 mod 10000) and on the reference output hash: no held-out instance equals a development or exploration instance or any instance in any earlier fixture; every workload size is new to the repository (AR suites and AIR-1 included).";

export const PROVENANCE_AIR1A =
  "Provenance of these rules: the user's steering update (12:02 PT, 2026-12-09: feature-based selection instead of a global fallback, targeted exploration within a declared budget, out-of-distribution held-out workloads with a declared similarity rule, an explicit exploration cost, the fixed baseline selected on development data only, and the six MET evidence requirements) arrived before this preregistration was sealed and is folded into the original seal; there is no addendum. AIR-1's INSUFFICIENT_EVIDENCE verdict stays unchanged; AIR-1A has its own results.";

export const SCOPE_AIR1A = [
  "Computational workloads only (AIR-1's adapter). CPU only, no GPU on this machine. One shared, virtualized 8-core machine. Real wall-clock measurement through AR-5's real CPU dispatch; nothing here is simulated hardware, and none of it is physical-hardware evidence for 4D-SCP.",
  "Costs are the AR-5 price proxy, not a market price.",
  "Not a customer-facing product. Customer acquisition is not claimed. The acquisition gate stays LOCKED (0 of 5). 4D-SCP STUB. Power: needs real board.",
  "No PHI. No clinical claims.",
] as const;

export const RULES_AIR1A = {
  decision: DECISION_RULE_AIR1A, similarity: SIMILARITY_RULE_AIR1A, model: MODEL_RULE_AIR1A, exploration: EXPLORATION_RULE_AIR1A, j: J_RULE_AIR1A, baseline: BASELINE_RULE_AIR1A, split: SPLIT_RULE_AIR1A,
  success: SUCCESS_RULE_AIR1A, generalization: SECONDARY_RULE_AIR1A, conditional: CONDITIONAL_RULE_AIR1A, gates: GATES_RULE_AIR1A, noise: NOISE_RULE_AIR1A, seeds: SEED_RULE_AIR1A, provenance: PROVENANCE_AIR1A,
} as const;
