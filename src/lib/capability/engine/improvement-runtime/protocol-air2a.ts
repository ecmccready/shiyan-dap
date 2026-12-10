/**
 * AIR-2A — Amendment A to AIR-2 (Cross-Environment Transfer of Verified Optimization): protocol (workloads, rounds,
 * seeds, rules). A new pre-registered experiment targeting AIR-2's measured margin shortfall (AIR-2: NOT MET, relative
 * improvement 4.50% < the declared 5%, CI entirely above zero). AIR-2, AIR-1A and AIR-1 files, fixtures and results are
 * unchanged history (imported read-only, pinned byte-identical). Every new rule lives in *-air2a.ts files. Sealed before
 * any measured run. The amendment is informed by AIR-2's held-out results; that is why every workload and seed is fresh.
 */
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import type { SuiteAIR1 } from "./protocol-air1";
import {
  BASELINE_RULE_AIR2, CONTROL_RULE_AIR2, ENVIRONMENTS_RULE_AIR2, NOISE_RULE_AIR2, SUCCESS_RULE_AIR2, SPLIT_RULE_AIR2, GATES_RULE_AIR2, J_RULE_AIR2,
  ENV_A_CPUS_AIR2, ENV_B_CPUS_AIR2, ENV_B_TASKSET_AIR2, MIN_RELATIVE_MARGIN_AIR2, BOOTSTRAP_RESAMPLES_AIR2, DEV_ROUNDS_AIR2, HELDOUT_ROUNDS_AIR2, WARMUP_ROUNDS_AIR2,
} from "./protocol-air2";

export const AIR2A_NAME = "Aethel Node — AIR-2A: Cross-Environment Transfer, Amendment A (capacity-calibrated transfer)";
export const AIR2A_SHORT = "AIR-2A";

export const AIR2A_PREREG_PATH = "fixtures/capability/air-2a-prereg.json";
export const AIR2A_P1_PATH = "fixtures/capability/air-2a-p1.json";
export const AIR2A_DURABLE_P1_PATH = "fixtures/capability/air-2a-durable-p1.json";
export const AIR2A_FIXTURE_PATH = "fixtures/capability/air-2a.json";
export const AIR2A_DURABLE_FINAL_PATH = "fixtures/capability/air-2a-durable-final.json";

/** Environment A's knowledge source (read-only): AIR-1A's committed frozen durable file and the fixture that records its sha256. */
export const SOURCE_DURABLE_PATH_AIR2A = "fixtures/capability/air-1a-durable-p1.json";
export const SOURCE_P1_FIXTURE_PATH_AIR2A = "fixtures/capability/air-1a-p1.json";
export const SOURCE_PREREG_PATH_AIR2A = "fixtures/capability/air-1a-prereg.json";

/**
 * Development workloads (Environment B only; the no-transfer control learns on them; fixed-baseline selection). One per
 * Environment A (AIR-1A) condition cell, at sizes new to the repository (none used by any AR, AIR-1, AIR-1A or AIR-2 suite).
 */
export const DEV_SPECS_AIR2A: readonly JobSpecAR5[] = [
  { id: "y-dev-matmul-86", params: { kind: "matmul", n: 86 }, regime: "cell matmul|wide|9" },
  { id: "y-dev-matmul-214", params: { kind: "matmul", n: 214 }, regime: "cell matmul|wide|11" },
  { id: "y-dev-matmul-434", params: { kind: "matmul", n: 434 }, regime: "cell matmul|wide|13" },
  { id: "y-dev-chain-13x500", params: { kind: "chain", chains: 13, length: 500 }, regime: "cell chain|wide|6" },
  { id: "y-dev-chain-74x2200", params: { kind: "chain", chains: 74, length: 2200 }, regime: "cell chain|wide|8" },
  { id: "y-dev-chain-1x194000", params: { kind: "chain", chains: 1, length: 194000 }, regime: "cell chain|single|8" },
  { id: "y-dev-sort-9400", params: { kind: "sort", n: 9400 }, regime: "cell sort|wide|6" },
  { id: "y-dev-sort-8700k", params: { kind: "sort", n: 8700000 }, regime: "cell sort|wide|11" },
  { id: "y-dev-sieve-154k", params: { kind: "sieve", n: 154000 }, regime: "cell sieve|wide|8" },
  { id: "y-dev-sieve-37m", params: { kind: "sieve", n: 37000000 }, regime: "cell sieve|wide|12" },
  { id: "y-dev-cell-5300", params: { kind: "cell", vectors: 5300 }, regime: "cell cell|wide|6" },
  { id: "y-dev-cell-1270k", params: { kind: "cell", vectors: 1270000 }, regime: "cell cell|wide|10" },
  { id: "y-dev-gather-64mb-1310k", params: { kind: "gather", log2Words: 24, accesses: 1310000 }, regime: "cell gather|24|wide|10" },
  { id: "y-dev-gather-64mb-8900k", params: { kind: "gather", log2Words: 24, accesses: 8900000 }, regime: "cell gather|24|wide|11" },
];

/**
 * Held-out workloads (never used for learning, selection or tuning), declared before any run, identical instances in
 * both environments. 14 "seen-cell" workloads (one per Environment A cell, fresh sizes) and 4 "unseen" workloads whose
 * condition key matches no Environment A cell (the transfer rule must refuse them).
 */
export const HELDOUT_SPECS_AIR2A: readonly JobSpecAR5[] = [
  { id: "y-held-matmul-98", params: { kind: "matmul", n: 98 }, regime: "seen-cell" },
  { id: "y-held-matmul-238", params: { kind: "matmul", n: 238 }, regime: "seen-cell" },
  { id: "y-held-matmul-446", params: { kind: "matmul", n: 446 }, regime: "seen-cell" },
  { id: "y-held-chain-16x440", params: { kind: "chain", chains: 16, length: 440 }, regime: "seen-cell" },
  { id: "y-held-chain-80x2050", params: { kind: "chain", chains: 80, length: 2050 }, regime: "seen-cell" },
  { id: "y-held-chain-1x208000", params: { kind: "chain", chains: 1, length: 208000 }, regime: "seen-cell" },
  { id: "y-held-sort-10200", params: { kind: "sort", n: 10200 }, regime: "seen-cell" },
  { id: "y-held-sort-9400k", params: { kind: "sort", n: 9400000 }, regime: "seen-cell" },
  { id: "y-held-sieve-164k", params: { kind: "sieve", n: 164000 }, regime: "seen-cell" },
  { id: "y-held-sieve-41m", params: { kind: "sieve", n: 41000000 }, regime: "seen-cell" },
  { id: "y-held-cell-5800", params: { kind: "cell", vectors: 5800 }, regime: "seen-cell" },
  { id: "y-held-cell-1400k", params: { kind: "cell", vectors: 1400000 }, regime: "seen-cell" },
  { id: "y-held-gather-64mb-1430k", params: { kind: "gather", log2Words: 24, accesses: 1430000 }, regime: "seen-cell" },
  { id: "y-held-gather-64mb-9600k", params: { kind: "gather", log2Words: 24, accesses: 9600000 }, regime: "seen-cell" },
  { id: "y-unseen-matmul-140", params: { kind: "matmul", n: 140 }, regime: "unseen (matmul work band with no Environment A cell)" },
  { id: "y-unseen-chain-5x26000", params: { kind: "chain", chains: 5, length: 26000 }, regime: "unseen (narrow chain width band with no Environment A cell)" },
  { id: "y-unseen-sieve-3300k", params: { kind: "sieve", n: 3300000 }, regime: "unseen (sieve work band with no Environment A cell)" },
  { id: "y-unseen-gather-16mb-5700k", params: { kind: "gather", log2Words: 22, accesses: 5700000 }, regime: "unseen (gather table size with no Environment A cell)" },
];
export const isUnseenSpecAIR2A = (id: string) => id.startsWith("y-unseen-") || id.startsWith("t-unseen-");

/** Smoke workloads (pre-seal smoke only; disclosed): small sizes plus one calibrated-transfer cell, 3237 seeds. */
export const SMOKE_DEV_SPECS_AIR2A: readonly JobSpecAR5[] = [
  { id: "t-dev-matmul-68", params: { kind: "matmul", n: 68 }, regime: "smoke" },
  { id: "t-dev-chain-11x420", params: { kind: "chain", chains: 11, length: 420 }, regime: "smoke" },
  { id: "t-dev-sort-7200", params: { kind: "sort", n: 7200 }, regime: "smoke" },
  { id: "t-dev-sieve-104k", params: { kind: "sieve", n: 104000 }, regime: "smoke" },
];
export const SMOKE_HELD_SPECS_AIR2A: readonly JobSpecAR5[] = [
  { id: "t-held-matmul-74", params: { kind: "matmul", n: 74 }, regime: "smoke seen-cell" },
  { id: "t-held-sort-7600", params: { kind: "sort", n: 7600 }, regime: "smoke seen-cell" },
  { id: "t-held-sort-4500k", params: { kind: "sort", n: 4500000 }, regime: "smoke seen-cell (calibrated transfer)" },
  { id: "t-unseen-matmul-124", params: { kind: "matmul", n: 124 }, regime: "smoke unseen" },
];

/** Environment B's declared configuration: AIR-2's, unchanged. */
export const ENV_A_CPUS_AIR2A = ENV_A_CPUS_AIR2;
export const ENV_B_CPUS_AIR2A = ENV_B_CPUS_AIR2;
export const ENV_B_TASKSET_AIR2A = ENV_B_TASKSET_AIR2;

/** Rounds: AIR-2's, unchanged. */
export const DEV_ROUNDS_AIR2A = DEV_ROUNDS_AIR2;
export const HELDOUT_ROUNDS_AIR2A = HELDOUT_ROUNDS_AIR2;
export const WARMUP_ROUNDS_AIR2A = WARMUP_ROUNDS_AIR2;
export const SMOKE_DEV_ROUNDS_AIR2A = 3;
export const SMOKE_HELDOUT_ROUNDS_AIR2A = 2;

export const DEV_SEED_BASE_AIR2A = 32340001;
export const HELDOUT_SEED_BASE_AIR2A = 32350001;
export const ORDER_SEED_BASE_AIR2A = 32360101;
export const BOOTSTRAP_SEED_BASE_AIR2A = 32360201;
export const BOOTSTRAP_RESAMPLES_AIR2A = BOOTSTRAP_RESAMPLES_AIR2;
export const PROBE_SEED_BASE_AIR2A = 32360301;
export const PROBE_SPEC_AIR2A: JobSpecAR5 = { id: "q-sort-10900", params: { kind: "sort", n: 10900 }, regime: "probe" };
export const SMOKE_SEED_BASE_AIR2A = 32370001;
export const SMOKE_ORDER_SEED_BASE_AIR2A = 32370901;

/** Every 3234xxxx-3238xxxx number found anywhere in the repository or its history before AIR-2A (every diff of every revision plus the working tree; skipped by every sequence). */
export const TAKEN_NUMBERS_AIR2A: readonly number[] = [
  32340000, 32340010, 32340022, 32340127, 32340156, 32340200, 32340224, 32340352, 32340353, 32340362, 32340375, 32340399, 32340575,
  32340625, 32340746, 32340757, 32340763, 32340770, 32340805, 32340999, 32341000, 32341199, 32341250, 32341292, 32341341, 32341349,
  32341392, 32341393, 32341394, 32341423, 32341478, 32341539, 32341576, 32341601, 32341602, 32341612, 32341691, 32341720, 32341724,
  32341760, 32341873, 32341905, 32341923, 32342161, 32342179, 32342187, 32342235, 32342299, 32342399, 32342438, 32342499, 32342529,
  32342532, 32342586, 32342602, 32342686, 32342735, 32342782, 32342798, 32342837, 32342845, 32342872, 32342996, 32343006, 32343017,
  32343077, 32343134, 32343167, 32343187, 32343235, 32343350, 32343356, 32343412, 32343489, 32343556, 32343645, 32343829, 32343861,
  32343947, 32344015, 32344029, 32344134, 32344225, 32344320, 32344373, 32344425, 32344517, 32344571, 32344693, 32344707, 32344784,
  32344812, 32344851, 32344881, 32344932, 32344988, 32344999, 32345083, 32345134, 32345156, 32345193, 32345194, 32345216, 32345331,
  32345341, 32345364, 32345383, 32345403, 32345439, 32345455, 32345622, 32345628, 32345695, 32345801, 32345845, 32345993, 32346005,
  32346067, 32346161, 32346274, 32346285, 32346384, 32346415, 32346493, 32346523, 32346625, 32346704, 32346755, 32346874, 32346892,
  32346901, 32346961, 32346998, 32346999, 32347029, 32347049, 32347069, 32347125, 32347333, 32347384, 32347462, 32347536, 32347554,
  32347577, 32347710, 32347883, 32347999, 32348097, 32348148, 32348175, 32348295, 32348396, 32348624, 32348625, 32348672, 32348782,
  32348828, 32348871, 32348874, 32348875, 32349025, 32349028, 32349335, 32349438, 32349566, 32349611, 32349708, 32349807, 32349937,
  32349999, 32350000, 32350099, 32350186, 32350265, 32350278, 32350331, 32350338, 32350371, 32350372, 32350587, 32350685, 32350704,
  32350739, 32350808, 32350875, 32350899, 32350937, 32350957, 32350961, 32350987, 32350999, 32351000, 32351012, 32351354, 32351405,
  32351625, 32351875, 32351924, 32351974, 32351999, 32352000, 32352022, 32352115, 32352166, 32352174, 32352194, 32352260, 32352382,
  32352433, 32352453, 32352500, 32352513, 32352559, 32352589, 32352603, 32352645, 32352655, 32352660, 32352662, 32352768, 32352772,
  32352800, 32352999, 32353106, 32353125, 32353186, 32353207, 32353249, 32353280, 32353361, 32353434, 32353462, 32353579, 32353595,
  32353775, 32353842, 32353863, 32353875, 32353900, 32354036, 32354121, 32354125, 32354223, 32354242, 32354247, 32354299, 32354301,
  32354399, 32354412, 32354475, 32354529, 32354551, 32354610, 32354625, 32354650, 32354704, 32354765, 32354843, 32354998, 32354999,
  32355015, 32355072, 32355123, 32355217, 32355374, 32355375, 32355399, 32355499, 32355562, 32355620, 32355625, 32355645, 32355685,
  32355702, 32355787, 32355836, 32355975, 32356048, 32356059, 32356162, 32356274, 32356352, 32356355, 32356427, 32356449, 32356458,
  32356488, 32356496, 32356537, 32356765, 32356784, 32356799, 32356912, 32356913, 32357000, 32357029, 32357120, 32357153, 32357167,
  32357232, 32357248, 32357320, 32357336, 32357403, 32357419, 32357433, 32357547, 32357558, 32357568, 32357587, 32357707, 32357756,
  32357794, 32357809, 32357825, 32357860, 32357981, 32358088, 32358119, 32358132, 32358172, 32358206, 32358226, 32358231, 32358274,
  32358299, 32358395, 32358400, 32358457, 32358542, 32358568, 32358625, 32358656, 32358716, 32358800, 32358837, 32358864, 32358925,
  32358969, 32359062, 32359192, 32359200, 32359263, 32359375, 32359478, 32359506, 32359624, 32359714, 32359752, 32359817, 32359821,
  32359999, 32360000, 32360071, 32360099, 32360180, 32360192, 32360245, 32360361, 32360394, 32360399, 32360581, 32360597, 32360625,
  32360650, 32360699, 32360704, 32360777, 32360822, 32360875, 32360924, 32360987, 32360996, 32361000, 32361104, 32361108, 32361167,
  32361311, 32361371, 32361399, 32361407, 32361422, 32361445, 32361465, 32361530, 32361697, 32361825, 32362076, 32362134, 32362158,
  32362384, 32362448, 32362471, 32362485, 32362500, 32362533, 32362541, 32362686, 32362963, 32363016, 32363258, 32363295, 32363296,
  32363299, 32363354, 32363385, 32363418, 32363743, 32363762, 32363787, 32363905, 32363958, 32364000, 32364001, 32364003, 32364016,
  32364035, 32364100, 32364153, 32364154, 32364288, 32364318, 32364355, 32364375, 32364400, 32364471, 32364513, 32364625, 32364647,
  32364736, 32364825, 32364860, 32364869, 32364907, 32364989, 32364999, 32365107, 32365125, 32365137, 32365200, 32365225, 32365337,
  32365375, 32365412, 32365428, 32365440, 32365488, 32365512, 32365643, 32365700, 32365806, 32365875, 32366000, 32366010, 32366031,
  32366137, 32366276, 32366308, 32366321, 32366333, 32366386, 32366413, 32366475, 32366508, 32366603, 32366615, 32366714, 32366775,
  32366812, 32366868, 32366955, 32366999, 32367012, 32367063, 32367072, 32367137, 32367404, 32367421, 32367443, 32367448, 32367478,
  32367483, 32367500, 32367543, 32367601, 32367625, 32367675, 32367837, 32367875, 32367962, 32368125, 32368222, 32368412, 32368421,
  32368479, 32368575, 32368749, 32368750, 32368752, 32368828, 32368926, 32368999, 32369062, 32369133, 32369189, 32369250, 32369322,
  32369413, 32369523, 32369625, 32369652, 32369708, 32369911, 32369999, 32370000, 32370125, 32370263, 32370287, 32370325, 32370404,
  32370472, 32370492, 32370624, 32370651, 32370860, 32370870, 32370923, 32370964, 32371275, 32371321, 32371351, 32371395, 32371405,
  32371406, 32371625, 32371762, 32371765, 32371775, 32371834, 32371839, 32371875, 32371967, 32372000, 32372060, 32372117, 32372145,
  32372150, 32372231, 32372275, 32372322, 32372389, 32372391, 32372462, 32372480, 32372611, 32372654, 32372679, 32372849, 32372898,
  32372912, 32372958, 32372987, 32372992, 32373098, 32373225, 32373229, 32373283, 32373300, 32373547, 32373593, 32373613, 32373614,
  32373655, 32373704, 32373750, 32373873, 32373875, 32373899, 32373900, 32373941, 32373943, 32374027, 32374079, 32374117, 32374374,
  32374375, 32374632, 32374633, 32374681, 32374763, 32374764, 32374889, 32374937, 32374999, 32375000, 32375004, 32375013, 32375086,
  32375093, 32375275, 32375372, 32375400, 32375407, 32375448, 32375508, 32375536, 32375559, 32375653, 32375656, 32375682, 32375688,
  32375738, 32375751, 32375881, 32375899, 32375959, 32376024, 32376099, 32376250, 32376301, 32376369, 32376375, 32376396, 32376533,
  32376545, 32376551, 32376562, 32376571, 32376576, 32376592, 32376803, 32376850, 32376875, 32376899, 32376995, 32376999, 32377096,
  32377132, 32377150, 32377162, 32377306, 32377332, 32377375, 32377418, 32377474, 32377477, 32377500, 32377512, 32377558, 32377598,
  32377625, 32377639, 32377691, 32377800, 32377856, 32377875, 32377915, 32377959, 32378000, 32378087, 32378141, 32378220, 32378256,
  32378277, 32378312, 32378316, 32378353, 32378402, 32378475, 32378495, 32378564, 32378595, 32378633, 32378691, 32378695, 32378750,
  32378821, 32378875, 32378879, 32378925, 32378999, 32379019, 32379199, 32379275, 32379335, 32379375, 32379457, 32379465, 32379473,
  32379487, 32379569, 32379666, 32379760, 32379837, 32379895, 32379915, 32380000, 32380252, 32380275, 32380437, 32380466, 32380600,
  32380728, 32380746, 32380779, 32380881, 32380928, 32381000, 32381114, 32381125, 32381184, 32381350, 32381375, 32381396, 32381440,
  32381503, 32381538, 32381605, 32381623, 32381651, 32381887, 32381889, 32381921, 32381973, 32381997, 32381999, 32382099, 32382174,
  32382262, 32382486, 32382495, 32382499, 32382516, 32382749, 32382756, 32382795, 32382830, 32382833, 32382839, 32382946, 32382964,
  32383035, 32383049, 32383125, 32383177, 32383199, 32383337, 32383417, 32383464, 32383516, 32383575, 32383652, 32383670, 32383767,
  32383785, 32383844, 32383855, 32383991, 32383999, 32384057, 32384166, 32384167, 32384213, 32384361, 32384366, 32384400, 32384420,
  32384424, 32384441, 32384500, 32384513, 32384541, 32384600, 32384628, 32384810, 32384812, 32384939, 32384999, 32385000, 32385024,
  32385138, 32385146, 32385220, 32385253, 32385254, 32385258, 32385280, 32385299, 32385325, 32385375, 32385384, 32385427, 32385466,
  32385472, 32385498, 32385526, 32385625, 32385682, 32385689, 32385706, 32385848, 32385999, 32386033, 32386113, 32386125, 32386173,
  32386191, 32386225, 32386248, 32386250, 32386322, 32386374, 32386552, 32386700, 32386725, 32386750, 32386762, 32386812, 32386840,
  32386875, 32387006, 32387234, 32387240, 32387287, 32387375, 32387446, 32387499, 32387500, 32387515, 32387553, 32387613, 32387625,
  32387852, 32387875, 32387888, 32387925, 32387942, 32388004, 32388012, 32388125, 32388172, 32388212, 32388319, 32388379, 32388400,
  32388469, 32388599, 32388625, 32388666, 32388678, 32388702, 32388728, 32388750, 32388827, 32388836, 32388864, 32388875, 32388899,
  32389039, 32389065, 32389120, 32389215, 32389255, 32389376, 32389457, 32389471, 32389491, 32389552, 32389559, 32389608, 32389875,
];
const TAKEN = new Set(TAKEN_NUMBERS_AIR2A);

/** Consecutive untaken numbers from base (step 1). Throws if it would leave the 4-digit prefix block. */
export function seedSequenceAIR2A(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}

/** The suite in AIR-1's SuiteAIR1 shape (AIR-1's unchanged jobsAIR1 builds every round's jobs and seeds). */
export function suiteAIR2A(name: "run" | "smoke"): SuiteAIR1 {
  if (name === "run") {
    return {
      name, devSpecs: DEV_SPECS_AIR2A, heldSpecs: HELDOUT_SPECS_AIR2A, devRounds: DEV_ROUNDS_AIR2A, heldRounds: HELDOUT_ROUNDS_AIR2A,
      dev: seedSequenceAIR2A(DEV_SEED_BASE_AIR2A, 2 * (DEV_ROUNDS_AIR2A + WARMUP_ROUNDS_AIR2A) * DEV_SPECS_AIR2A.length),
      held: seedSequenceAIR2A(HELDOUT_SEED_BASE_AIR2A, 2 * (HELDOUT_ROUNDS_AIR2A + WARMUP_ROUNDS_AIR2A) * HELDOUT_SPECS_AIR2A.length),
      orderSeed: seedSequenceAIR2A(ORDER_SEED_BASE_AIR2A, 1)[0]!,
    };
  }
  const dev = seedSequenceAIR2A(SMOKE_SEED_BASE_AIR2A, 2 * (SMOKE_DEV_ROUNDS_AIR2A + WARMUP_ROUNDS_AIR2A) * SMOKE_DEV_SPECS_AIR2A.length);
  const held = seedSequenceAIR2A(dev[dev.length - 1]! + 1, 2 * (SMOKE_HELDOUT_ROUNDS_AIR2A + WARMUP_ROUNDS_AIR2A) * SMOKE_HELD_SPECS_AIR2A.length);
  return { name, devSpecs: SMOKE_DEV_SPECS_AIR2A, heldSpecs: SMOKE_HELD_SPECS_AIR2A, devRounds: SMOKE_DEV_ROUNDS_AIR2A, heldRounds: SMOKE_HELDOUT_ROUNDS_AIR2A, dev, held, orderSeed: seedSequenceAIR2A(SMOKE_ORDER_SEED_BASE_AIR2A, 1)[0]! };
}
/** Bootstrap seeds: [0] primary (transfer vs dev-selected fixed), [1] ex-post strongest fixed, [2] transfer vs no-transfer control, [3] Environment A descriptive. */
export const BOOTSTRAP_SEEDS_AIR2A = seedSequenceAIR2A(BOOTSTRAP_SEED_BASE_AIR2A, 4);
export const PROBE_SEEDS_AIR2A = seedSequenceAIR2A(PROBE_SEED_BASE_AIR2A, 2);

/** Declared minimum relative improvement for G5 (practical value): AIR-2's 5%, UNCHANGED (inherited from protocol-air2.ts, pinned): ΔJ / J(dev-selected Environment B fixed) >= 5%. */
export const MIN_RELATIVE_MARGIN_AIR2A = MIN_RELATIVE_MARGIN_AIR2;

/** Arms. Environment B: the transferred strategy, the no-transfer control and the four fixed allocations. Environment A: AIR-1A's runtime and the four fixed allocations. */
export const FIXED_STRATEGIES_AIR2A = ["inline", "w1", "w4", "w8"] as const;
export const ARMS_B_AIR2A = ["transfer", "cold", ...FIXED_STRATEGIES_AIR2A] as const;
export const ARMS_A_AIR2A = ["air1a", ...FIXED_STRATEGIES_AIR2A] as const;
export const DEV_ARMS_B_AIR2A = ["cold", ...FIXED_STRATEGIES_AIR2A] as const;
export type FixedAIR2A = (typeof FIXED_STRATEGIES_AIR2A)[number];
export type ArmBAIR2A = (typeof ARMS_B_AIR2A)[number];
export type ArmAAIR2A = (typeof ARMS_A_AIR2A)[number];
export type ArmAIR2A = ArmBAIR2A | ArmAAIR2A;

export const QUESTION_AIR2A =
  "AIR-2 found that transferring Environment A's (8 logical CPUs) verified strategies to Environment B (the same typed workloads on a backend confined to 4 logical CPUs) beat Environment B's dev-selected strongest fixed allocation by 4.50% with a 95% CI entirely above zero, short of the declared 5% margin (NOT MET). With the transfer step amended to calibrate Environment A's evidence to Environment B's capacity (absolute worker count and Environment B's declared price schedule), applied only where AIR-2's unchanged reuse conditions match, does the transferred strategy lower Environment B's cost per verified outcome J on FRESH held-out workloads with FRESH seeds, after ALL execution, planning, verification, memory and transfer costs, below Environment B's strongest fixed allocation selected on Environment B development data only, with a paired-bootstrap 95% CI entirely above zero and a relative improvement >= 5% (the same margin)?";

export const AMENDMENT_RULE_AIR2A =
  "Amendment (declared). AIR-2A is Amendment A to AIR-2. AIR-2's sealed result (preregistration 307e5377c3cb5add03fcd19902bbcbd9607b699295cbe85435a1de60f779b2a2; verdict NOT MET: ΔJ 0.006181, relative 4.50% < 5%, 95% CI [0.002303, 0.010194] entirely above zero; G1-G4 MET) is permanent history: no AIR-2 file, fixture, threshold or number is changed (all pinned byte-identical). AIR-2A IS INFORMED BY AIR-2's HELD-OUT RESULTS (the shortfall analysis in this preregistration reads them); that is exactly why every AIR-2A development and held-out workload size is new and every seed is fresh (3234-3237 blocks, none used anywhere in the repository or its history), so no AIR-2 held-out instance can be re-scored. The thresholds are AIR-2's, unchanged: margin 5% relative, paired bootstrap 95% CI with 10,000 resamples entirely above zero, the fixed baseline selected on Environment B development data only (the strongest held-out fixed arm disclosed ex post), the noise rule per environment, gates G1-G5, P1 / P2 restart / P3 reproduction with checksums and hash-chained journals, and the no-transfer control reported. Exactly one mechanism changes (K, capacity calibration of transferred strategies); everything else is AIR-2's code imported unchanged.";

export const ENVIRONMENTS_RULE_AIR2A = `Environments (declared): AIR-2's, UNCHANGED (the same two backends, imported from backend-air2.ts, pinned byte-identical). AIR-2's text: ${ENVIRONMENTS_RULE_AIR2}`;

export const SEPARATION_RULE_AIR2A =
  "Separation (declared; AIR-2's with one clarification). The engine (the Strategist and the transfer rule) decides WHAT runs (one of the contract's candidate strategies inline / w1 / w4 / w8), WHY (the reuse evidence, the declared conditions and the calibration K) and HOW success is measured (verification against the contract's oracle; J). A backend decides WHERE and HOW it executes: it resolves a strategy to a concrete worker count for its own CPU count, prices it with its own N, measures every phase itself and reports its own fingerprint. Clarification for K: the engine reads the target backend's DECLARED capability descriptor (logical CPU count, allocation map, price schedule 1 + held/N), never an Environment B measurement, to calibrate Environment A's committed evidence; no backend reads another backend's numbers, and no Environment A number enters any Environment B cost. The workload contract is AIR-1's typed WorkloadContractAIR1, built environment-neutrally, so the same instance has the same contract sha256 in both environments.";

export const TRANSFER_RULE_AIR2A =
  "Cross-environment transfer rule (declared; Environment B held-out; learning disabled). Import and conditions: AIR-2's, UNCHANGED (transfer-air2.ts imported, pinned): the source durable file's sha256 must equal AIR-1A's committed record; AIR-1's loader must accept it with AIR-1A's re-hashing preregistration hash and the source's own recorded fingerprint, frozen; portable conditions C1 contract, C2 condition key, C3 evidence (RETAINED, or CONDITIONAL resolvable by AIR-1A's RESOLVE rule), C4 expressible, C5 environment differs; any failure -> REFUSE (Environment B's declared default runs). NEW (K, capacity calibration; applied to every admitted TRANSFER): for every candidate t that Environment B can express, take the Environment A candidate c of the same source cell with the SAME absolute worker count (Environment A: inline 0, w1 1, w4 4, w8 8; Environment B: inline 0, w1 1, w4 2, w8 4); c is eligible when it never failed verification, is not rejected and has n >= N_MIN (3) Environment A measurements in AIR-1A's committed knowledge; its Environment A mean cost is re-priced with the target backend's declared price schedule, est_B(t) = mean_A(c) x price_B(held) / price_A(held) (the same held cores for the same worker count); the transferred strategy is the eligible t with the lowest est_B (ties: inline, w1, w4, w8). No eligible candidate -> REFUSE (K). K uses no Environment B measurement and transfers no cost into Environment B's accounting; it is a pure function of the stored import and the declared descriptor (P2-B, P3 and the check re-derive it). Revocation: AIR-2's (a transferred strategy whose Environment B outcome fails verification is revoked for its cell for the rest of the process). NOT transferred: absolute costs into any Environment B total, AIR-1A's feature cost model, AIR-1A's default strategy. Decisions are memoised per workload specification (memo time charged to C_planning).";

export const CONTROL_RULE_AIR2A = `No-transfer control (declared): AIR-2's, UNCHANGED, re-run in a fresh P1 on AIR-2A's fresh development workloads (its durable file is AIR-2A's). AIR-2's text: ${CONTROL_RULE_AIR2}`;

export const J_RULE_AIR2A = `J (primary metric, declared): AIR-2's formula and charging rules, UNCHANGED: J = (C_execution + C_planning + C_learning + C_exploration + C_verification + C_memory + C_transfer) / N_verified. In AIR-2A the transferred arm's C_transfer = the P1 import plus the calibrated transfer-table build (K is computed inside it), C_exploration = 0 because K performs no Environment B exploration (it reads no Environment B measurement), C_learning = 0; C_memory as AIR-2 (every held-out journal append charged in full to EACH adaptive arm, the P1 freeze write, the P2 durable load and the final durable write charged in full to EACH adaptive arm). AIR-2's text: ${J_RULE_AIR2}`;

export const BASELINE_RULE_AIR2A = `Fixed baseline (declared): AIR-2's, UNCHANGED, on AIR-2A's fresh Environment B development data. AIR-2's text: ${BASELINE_RULE_AIR2}`;

export const SPLIT_RULE_AIR2A = `Split and processes (declared): AIR-2's, UNCHANGED, with AIR-2A's fresh workloads and seeds (development 3234xxxx where AIR-2's text says 3229) and AIR-2A's own durable file, journals and run directory. AIR-2's text: ${SPLIT_RULE_AIR2}`;

export const GATES_RULE_AIR2A = `Gates (declared): AIR-2's G1-G5, UNCHANGED, with one addition to G2: every TRANSFER's executed strategy must equal K's re-derived choice from the stored import and Environment B's declared descriptor, and the G2 probes add: (K1) a cell whose only eligible Environment A evidence is w4 (4 workers) is transferred to Environment B as w8 (N = 4 workers), not as the label w4 (2 workers); (K2) a cell with no eligible Environment A evidence at any Environment B worker count is REFUSED; (K3) a candidate with a failed verification or n < N_MIN is never chosen by K; (K4) K is a pure function of the stored import and Environment B's declared descriptor: the calibrated table from a JSON round-tripped import and a re-created descriptor is identical (K takes no Environment B measurement). AIR-2's capacity probe is kept for AIR-2's C4 (a backend with N = 1 cannot express the label w4 -> REFUSE). AIR-2's text: ${GATES_RULE_AIR2}`;

export const SUCCESS_RULE_AIR2A = `G5 / verdict (declared, sealed): AIR-2's rule, UNCHANGED (margin 5%, CI entirely above zero, same verdict order). Reported alongside, with no effect on the verdict: AIR-2's original result (NOT MET, 4.50%) next to AIR-2A's, the share of TRANSFER decisions K changed, and the per-cell comparison. AIR-2's text: ${SUCCESS_RULE_AIR2}`;

export const NOISE_RULE_AIR2A = `Noise rule (declared): AIR-2's, UNCHANGED. AIR-2's text: ${NOISE_RULE_AIR2}`;

export const SEED_RULE_AIR2A =
  "Seeds (declared): Environment B development 3234xxxx from 32340001, held-out 3235xxxx from 32350001 (consecutive untaken numbers, two per workload instance; the SAME held-out instances run in both environments), order, bootstraps and probes 3236xxxx, pre-seal smoke 3237xxxx (3238 reserved, unused). Every 3234-3238 number found in any diff of any revision of the repository or in its working tree (871 numbers) is skipped. Every development and held-out workload size is new to the repository's AR, AIR-1, AIR-1A and AIR-2 suites; every held-out workload except the four unseen ones falls in exactly one Environment A cell (checked at the seal).";

export const PROVENANCE_AIR2A =
  "Provenance: the owner's AIR-2 amendment request (2026-12-10): AIR-2's sealed result is NOT MET; start an amendment against the actual measured failure (the transferred strategy beat Environment B's strongest fixed baseline by 4.50% with a 95% CI entirely above zero but fell short of the declared 5% margin); the original result stays as history; seal the amendment plan before any new held-out run; do not change the original thresholds or evidence after the fact; Environment B must still report its own measured costs; preserve AIR-1A and the original cross-environment files as immutable; disclose the original NOT MET and the shortfall.";

export const SCOPE_AIR2A = [
  "Computational workloads only (AIR-1's adapter). CPU only; no GPU, FPGA, ASIC or accelerator exists or is simulated here. Both environments are CPU configurations of one shared, virtualized 8-logical-CPU machine: Environment A the whole machine, Environment B a 4-CPU affinity mask. Real wall-clock measurement through AR-5's real dispatch in each environment's own process. Nothing here is physical-silicon or 4D-SCP evidence (4D-SCP STUB).",
  "Costs are the AR-5 price proxy with each environment's own N, not a market price. The energy figure is a core-seconds PROXY, not measured power. Power: needs real board.",
  "Not a customer-facing product. Customer acquisition is not claimed. The acquisition gate stays LOCKED (0 of 5).",
  "No PHI. No clinical claims.",
] as const;

export const K_PROVENANCE_AIR2A = "Where K comes from (stated plainly). K is a rule, not a stored table of choices: at run time the transfer table is computed from exactly two inputs, (1) Environment A's committed AIR-1A knowledge (the stored import, read through AIR-1's loader; no AIR-2 or AIR-2A measurement) and (2) Environment B's declared backend descriptor (allocation map and price schedule; no Environment B measurement). No number from AIR-2's held-out data, AIR-2's development data or AIR-2A's smoke runs is an input to K, and no per-workload choice is hard-coded. The DESIGN of K was informed by AIR-2's results, including its held-out results: the shortfall analysis read AIR-2's held-out fixture (the four w4-label transfers lost 3.615 against the per-workload best fixed arm), and K was checked against AIR-2's Environment B development data (label rule 10 of 14 cells matched the cheapest fixed allocation, K 14 of 14) and against AIR-2's held-out data (K's choices match the ex-post best fixed arm in 18 of 18 workloads; this is in-sample and partly true by construction, so it is NOT evidence that K works). The only independent test is AIR-2A's fresh held-out run: new workload sizes and new seeds (3235xxxx), never seen when K was designed, with the same thresholds as AIR-2." as const;

export const RULES_AIR2A = {
  amendment: AMENDMENT_RULE_AIR2A, environments: ENVIRONMENTS_RULE_AIR2A, separation: SEPARATION_RULE_AIR2A, transfer: TRANSFER_RULE_AIR2A, control: CONTROL_RULE_AIR2A, j: J_RULE_AIR2A, baseline: BASELINE_RULE_AIR2A,
  split: SPLIT_RULE_AIR2A, gates: GATES_RULE_AIR2A, success: SUCCESS_RULE_AIR2A, noise: NOISE_RULE_AIR2A, seeds: SEED_RULE_AIR2A, provenance: PROVENANCE_AIR2A, kProvenance: K_PROVENANCE_AIR2A,
} as const;
