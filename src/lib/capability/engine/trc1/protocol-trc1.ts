/**
 * TRC-1 + ACVR-1 decisive experiment: protocol (workloads, streams, seeds, arms, cost rule, gates). Sealed before any
 * measured run. Every rule lives in this milestone's own files; no earlier milestone file is changed.
 */
import type { FamilyTRC1, GenSpecTRC1 } from "./workloads-trc1";
import { TAKEN_NUMBERS_TRC1 } from "./taken-trc1";

export const TRC1_NAME = "Aethel Node — TRC-1 + ACVR-1: Tetrahedral Recursive Composition with Cost-Aware Verified Reuse";
export const TRC1_SHORT = "TRC-1 + ACVR-1";
export const TRC1_PREREG_PATH = "fixtures/capability/trc1-acvr1-prereg.json";
export const TRC1_P1_PATH = "fixtures/capability/trc1-acvr1-p1.json";
export const TRC1_FIXTURE_PATH = "fixtures/capability/trc1-acvr1.json";
export const TRC1_JOURNAL_P1_PATH = "fixtures/capability/trc1-acvr1-journal-p1.jsonl";
export const TRC1_JOURNAL_FINAL_PATH = "fixtures/capability/trc1-acvr1-journal-final.jsonl";
export const RUN_DIR_TRC1 = "/workspace/trc1-run-data";

const TAKEN = new Set(TAKEN_NUMBERS_TRC1);
/** Consecutive untaken numbers from base (step 1); throws if it would leave the 4-digit prefix block. */
export function seedSequenceTRC1(base: number, count: number): number[] {
  const out: number[] = [];
  const prefix = Math.floor(base / 10000);
  for (let x = base; out.length < count; x += 1) {
    if (Math.floor(x / 10000) !== prefix) throw new Error(`seed block ${prefix} exhausted`);
    if (!TAKEN.has(x)) out.push(x);
  }
  return out;
}

export type StreamDeclTRC1 = { readonly id: string; readonly family: FamilyTRC1; readonly L: number; readonly k: number; readonly count: number; readonly mu?: number; readonly period?: number; readonly stay?: number; readonly unseen: boolean };
export type WorkloadSpecTRC1 = { readonly id: string; readonly stream: string; readonly position: number; readonly unseen: boolean; readonly gen: GenSpecTRC1 };

/** Development streams (Environment A, P1): small sizes (L 5-6) so the fully charged learning sweep stays small; three seen families. */
export const DEV_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "dev-subst-k6-L6", family: "subst", L: 6, k: 6, count: 2, unseen: false },
  { id: "dev-mutsubst-k8-mu030-L6", family: "mutsubst", L: 6, k: 8, mu: 0.03, count: 2, unseen: false },
  { id: "dev-mutsubst-k8-mu005-L6", family: "mutsubst", L: 6, k: 8, mu: 0.005, count: 1, unseen: false },
  { id: "dev-iid-k16-L6", family: "iid", L: 6, k: 16, count: 2, unseen: false },
  { id: "dev-iid-k4-L5", family: "iid", L: 5, k: 4, count: 1, unseen: false },
  { id: "dev-subst-k10-L5", family: "subst", L: 5, k: 10, count: 1, unseen: false },
];
/** Held-out streams (Environment B, P2): fresh seeds, larger sizes (L 7-8), the three seen families at new parameters. */
export const HELD_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "held-subst-k7-L8", family: "subst", L: 8, k: 7, count: 4, unseen: false },
  { id: "held-subst-k12-L7", family: "subst", L: 7, k: 12, count: 4, unseen: false },
  { id: "held-mutsubst-k8-mu010-L7", family: "mutsubst", L: 7, k: 8, mu: 0.01, count: 4, unseen: false },
  { id: "held-mutsubst-k9-mu002-L8", family: "mutsubst", L: 8, k: 9, mu: 0.002, count: 3, unseen: false },
  { id: "held-mutsubst-k6-mu060-L7", family: "mutsubst", L: 7, k: 6, mu: 0.06, count: 4, unseen: false },
  { id: "held-iid-k20-L7", family: "iid", L: 7, k: 20, count: 4, unseen: false },
  { id: "held-iid-k4-L7", family: "iid", L: 7, k: 4, count: 4, unseen: false },
  { id: "held-iid-k3-L8", family: "iid", L: 8, k: 3, count: 3, unseen: false },
];
/** Unseen-family streams (Environment B, P2): families that never occur in development. */
export const UNSEEN_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "unseen-periodic-p37-k16-L7", family: "periodic", L: 7, k: 16, period: 37, count: 4, unseen: true },
  { id: "unseen-periodic-p1001-k24-L8", family: "periodic", L: 8, k: 24, period: 1001, count: 3, unseen: true },
  { id: "unseen-markov-s970-k16-L7", family: "markov", L: 7, k: 16, stay: 0.97, count: 4, unseen: true },
  { id: "unseen-markov-s800-k12-L7", family: "markov", L: 7, k: 12, stay: 0.8, count: 3, unseen: true },
];
/** Pre-seal smoke streams (3242 seeds; never measured as evidence). */
export const SMOKE_DEV_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "smoke-dev-subst-k5-L5", family: "subst", L: 5, k: 5, count: 1, unseen: false },
  { id: "smoke-dev-mutsubst-k7-mu040-L5", family: "mutsubst", L: 5, k: 7, mu: 0.04, count: 1, unseen: false },
  { id: "smoke-dev-iid-k12-L5", family: "iid", L: 5, k: 12, count: 1, unseen: false },
];
export const SMOKE_HELD_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "smoke-held-subst-k6-L6", family: "subst", L: 6, k: 6, count: 3, unseen: false },
  { id: "smoke-held-iid-k10-L6", family: "iid", L: 6, k: 10, count: 3, unseen: false },
  { id: "smoke-held-mutsubst-k6-mu020-L6", family: "mutsubst", L: 6, k: 6, mu: 0.02, count: 2, unseen: false },
];
export const SMOKE_UNSEEN_STREAMS_TRC1: readonly StreamDeclTRC1[] = [
  { id: "smoke-unseen-periodic-p29-k10-L6", family: "periodic", L: 6, k: 10, period: 29, count: 2, unseen: true },
];

export const DEV_SEED_BASE_TRC1 = 32390001;
export const HELD_SEED_BASE_TRC1 = 32400001;
export const UNSEEN_SEED_BASE_TRC1 = 32430001;
export const ORDER_SEED_BASE_TRC1 = 32410101;
export const BOOTSTRAP_SEED_BASE_TRC1 = 32410201;
export const VERIFY_SEED_BASE_TRC1 = 32410301;
export const PROBE_SEED_BASE_TRC1 = 32410401;
export const WARMUP_SEED_BASE_TRC1 = 32410501;
export const TDD_SEED_BASE_TRC1 = 32410901;
export const SMOKE_SEED_BASE_TRC1 = 32420001;

/** One ruleSeed per stream, then one seed per workload (consecutive untaken numbers). */
function specsOf(streams: readonly StreamDeclTRC1[], base: number): WorkloadSpecTRC1[] {
  const need = streams.reduce((s, x) => s + 1 + x.count, 0);
  const seq = seedSequenceTRC1(base, need);
  let i = 0;
  const out: WorkloadSpecTRC1[] = [];
  for (const s of streams) {
    const ruleSeed = seq[i]!; i += 1;
    for (let p = 0; p < s.count; p += 1) {
      const seed = seq[i]!; i += 1;
      out.push({ id: `${s.id}-w${p + 1}`, stream: s.id, position: p, unseen: s.unseen, gen: { family: s.family, L: s.L, k: s.k, seed, ruleSeed, mu: s.mu, period: s.period, stay: s.stay } });
    }
  }
  return out;
}

export type SuiteTRC1 = { readonly name: "run" | "smoke"; readonly dev: WorkloadSpecTRC1[]; readonly held: WorkloadSpecTRC1[]; readonly orderSeed: number; readonly verifySeed: number; readonly warmupSeed: number; readonly bootstrapSeed: number; readonly probeSeeds: number[] };
export function suiteTRC1(name: "run" | "smoke"): SuiteTRC1 {
  if (name === "run") {
    return {
      name, dev: specsOf(DEV_STREAMS_TRC1, DEV_SEED_BASE_TRC1), held: [...specsOf(HELD_STREAMS_TRC1, HELD_SEED_BASE_TRC1), ...specsOf(UNSEEN_STREAMS_TRC1, UNSEEN_SEED_BASE_TRC1)],
      orderSeed: seedSequenceTRC1(ORDER_SEED_BASE_TRC1, 1)[0]!, verifySeed: seedSequenceTRC1(VERIFY_SEED_BASE_TRC1, 1)[0]!, warmupSeed: seedSequenceTRC1(WARMUP_SEED_BASE_TRC1, 1)[0]!,
      bootstrapSeed: seedSequenceTRC1(BOOTSTRAP_SEED_BASE_TRC1, 1)[0]!, probeSeeds: seedSequenceTRC1(PROBE_SEED_BASE_TRC1, 8),
    };
  }
  const seq = seedSequenceTRC1(SMOKE_SEED_BASE_TRC1 + 900, 13);
  return {
    name, dev: specsOf(SMOKE_DEV_STREAMS_TRC1, SMOKE_SEED_BASE_TRC1), held: [...specsOf(SMOKE_HELD_STREAMS_TRC1, SMOKE_SEED_BASE_TRC1 + 100), ...specsOf(SMOKE_UNSEEN_STREAMS_TRC1, SMOKE_SEED_BASE_TRC1 + 200)],
    orderSeed: seq[0]!, verifySeed: seq[1]!, warmupSeed: seq[2]!, bootstrapSeed: seq[3]!, probeSeeds: seq.slice(4, 12),
  };
}

/** Held-out run order: round r runs position r of every stream (declared stream order). P2a = positions 0..1, P2b (after the restart) = positions >= 2. */
export const P2A_POSITIONS_TRC1 = 2;
export function heldOrderTRC1(held: readonly WorkloadSpecTRC1[]): WorkloadSpecTRC1[] {
  const maxPos = Math.max(...held.map((w) => w.position));
  const out: WorkloadSpecTRC1[] = [];
  for (let r = 0; r <= maxPos; r += 1) for (const w of held) if (w.position === r) out.push(w);
  return out;
}

export const ARMS_TRC1 = ["A", "B", "C", "D", "E"] as const;
export type ArmTRC1 = (typeof ARMS_TRC1)[number];
export const ARM_LABELS_TRC1: Readonly<Record<ArmTRC1 | "F", string>> = {
  A: "A — flat computation (strict left-to-right product; per-token leaf memo)",
  B: "B — nonrecursive tetrahedral composition (one level of cells, one-level memo of identical cells, closure fold)",
  C: "C — recursive composition without compression (promotion at every level to the full depth L, every node built)",
  D: "D — recursive composition with compression (hash-consed DAG, learned online stopping depth, Merkle provenance, lossless reconstruction check)",
  E: "E — recursive compression with verified .self() (D plus a durable verified store: admission, independent verification, retention, journal; PRIMARY)",
  F: "F — oracle reference lower bound (per workload, the cheapest measured fixed depth d of E (E@d, run on a snapshot view of the store) chosen in hindsight; reference only, never a competitor or a success criterion)",
};
export const PRIMARY_ARM_TRC1: ArmTRC1 = "E";
export const BASELINE_CANDIDATES_TRC1: readonly ArmTRC1[] = ["A", "B"];
export const TAU_GRID_TRC1: readonly number[] = [0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1.01];
export const MIN_RELATIVE_MARGIN_TRC1 = 0.05;
export const BOOTSTRAP_RESAMPLES_TRC1 = 10000;
export const NOISE_MEAN_MAX_TRC1 = 1.0;
export const NOISE_MAX_MAX_TRC1 = 2.0;
export const DEPTH_REGRET_MAX_TRC1 = 0.1;
export const WARMUP_WORKLOADS_TRC1 = 3;

export const OPERATOR_INTERPRETATION_TRC1 =
  "The owner gave the operators only as notation; this is our interpretation, fixed before any measurement. A comma pair is an ordered pair of same-level units (one edge). \"y,x + y,x = z\" is PROMOTION: two ordered pairs (v0,v1) and (v2,v3) supply the four vertices of a tetrahedron, whose composition is a NEW type z = T(k+1) (the new letter z is read as: the type changes); materialized edges e01 = v0*v1, e23 = v2*v3, value e03 = e01*e23; edges 12, 02, 13 are derived on demand. \"x,y + x,y = x′\" is CLOSURE: two units of the same type compose into a refined unit x′ of the SAME type T(k) (the primed same letter is read as: same type, refined), value a*b, spans add; a structure that stops promoting at depth d folds its level-d units by closure. Letter order inside the pairs is read as operand order: neither operator reorders operands (matrix products do not commute).";
export const WORKLOAD_RULE_TRC1 =
  "Workload: an ordered sequence of 4^L tokens from a declared 64-token library; outcome: the ordered product over Z_p (p = 67108859) of the tokens' leaf transformations G_t^E_t (4x4, square-and-multiply, E_t = 262145 + 14t). Families: subst (substitution system iterated L times), mutsubst (subst with point mutations at rate mu), iid (uniform symbols), and two UNSEEN families never used in development: periodic (a random pattern of a period that is not a power of four) and markov (runs with stay probability). The workloads of one successive stream share the alphabet and rule (ruleSeed) and differ in axiom, mutations, symbols or phase (seed). Correctness oracle: an independent BigInt implementation (different code path and association order) of the strict left-to-right product; every outcome of every arm is compared with it.";
export const COST_RULE_TRC1 =
  "Primary cost metric (declared): measured wall-clock of everything an arm does on a workload (leaf kernels, key computation/compression, composition, provenance hashing, reconstruction check, verification, store admission, retention and journal persistence, the closure fold), in nanoseconds, priced at the environment backend's single-thread price (AIR-2A backends imported read-only: Environment A 1 + 1/8, Environment B 1 + 1/4 per second), so C = sum of priced cost / number of correct outcomes, pooled over the held-out workloads (ratio of sums). LEARNING IS CHARGED IN FULL to D and E (the two arms that use the learned stopping threshold): the priced cost of P1's entire development sweep E@d (every depth of every development workload) plus E's development retention pass is added to their held-out numerator. An incorrect or ABSTAIN outcome contributes its cost and no correct outcome. Counted primitive operations (field multiplies, adds, reductions, coordination handle moves, memory words, digests, comparisons) are recorded for every run and reported as a secondary, deterministic measure; they are not the primary metric. Memory/storage: bytes persisted and records retained are reported; their time is in the primary metric. Energy: none measured; any energy figure would be a labelled proxy; power needs a real board.";
export const ARMS_RULE_TRC1 =
  "Arms A-E and the fixed-depth sweep E@d (d = 0..L) run on every held-out workload in a seeded random order (order seed), once each. E@d runs E at exactly depth d on a copy-on-write snapshot view of the store taken before any arm of the workload runs (it admits only records retained before the workload, retains into the view, persists to a scratch journal with real I/O, and never changes the live store); F is computed from E@d. All arms share the per-token leaf memo, the contract and the oracle. A and B never recurse; C recurses to full depth without compression; D compresses up to the learned online stopping depth; E is D plus the verified durable store (it admits verified retained units by provenance: REUSE in the same environment, TRANSFER across environments under AIR-2A's environment rule, otherwise COMPUTE; it verifies every unit it computes with an independent one-level check before retaining it (LEARN); it persists one hash-chained journal batch per workload). PRIMARY recursive arm: E. Best applicable baseline: the cheaper of A and B by C on DEVELOPMENT data only (P1, Environment A), frozen before the held-out run; the strongest held-out non-recursive arm is disclosed ex post. C and D are ablations.";
export const DEPTH_RULE_TRC1 =
  "Stopping depth (discovered, not assumed): D and E decide level by level. Before promoting level l+1 they compute its four-tuple keys (charged) and its observed duplicate ratio r = 1 - unique/total; they promote iff r >= tau, else STOP (not spend) and fold the level-l units by closure. Promotion without duplicates costs about the same field arithmetic as folding, but E pays verification, retention and persistence for every unit it computes, so depth beyond the recurrence region costs E real resources. tau is learned in P1 on development data only: for every development workload E runs at every fixed depth d = 0..L (E@d on a view of an empty store: cold, measured); tau is the grid value (0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1.01) whose induced depths minimize the summed measured development cost of E@d (ties: larger tau, i.e. shallower). D uses the same tau (ablation without retention). This is the V1.4 multiscale decision shape (deeper level only when separated, else the simpler level) generalized to arbitrary depth. Ex post, on every held-out workload, the measured sweep E@d gives the best depth in hindsight; E's chosen depth is compared with it.";
export const SPLIT_RULE_TRC1 =
  "P1 (Environment A, the whole 8-CPU machine, fresh process): development A/B runs (baseline selection), the E@d depth sweep, tau learning, then E's development retention pass (records carry Environment A's key); the policy and the store journal are frozen and committed. P2a (Environment B, taskset -c 0-3, fresh process): loads the committed policy and journal (every checksum and link verified), runs held-out positions 1-2 of every stream. P2b (Environment B, a NEW process: the restart): reloads the journal P2a extended, runs positions >= 3, then the probes. P3 (Environment B, fresh process, no restart): reproduces every deterministic output (values, depths, actions, counted operations, Merkle roots, retained records, the final journal head) from the P1 journal alone.";
export const NOISE_RULE_TRC1 =
  "Noise rule: foreign CPU load (machine busy core-seconds minus this process's CPU seconds, over wall seconds; /proc/stat, 10 ms ticks) is measured over every measured workload and aggregated per measurement round (sums of busy, own CPU and wall within the round, so that the 10 ms tick granularity cannot dominate): P1 development, P1 E retention pass, and each held-out round (position r of every stream, in P2a and P2b). Over the rounds it must have mean <= 1.0 and max <= 2.0 cores, else G7 and G8 are INSUFFICIENT_EVIDENCE.";
export const GATES_RULE_TRC1 = [
  "G1 contract and TDD guarantees: every workload passes the shared workload contract; every contract probe passes; the TDD guarantee suite (check:trc1-acvr1-tdd) passes.",
  "G2 composition correctness at arbitrary depth: every outcome of C (depth L), D, E and every sweep depth E@d equals the oracle; the depth probes (every depth 0..L, and depth 10 compressed) pass.",
  "G3 compression reconstruction: every D, E and E@d run reconstructs its input losslessly from the compressed representation and its Merkle root recomputes.",
  "G4 .self() restart and reproduction: P2b's restart loads the journal with every checksum and chain link verified; P3 (a fresh process without a restart) reproduces every deterministic output and the final journal head exactly.",
  "G5 verification of every outcome: every outcome of every arm was compared with the oracle, all arms have the same number of correct outcomes (equivalent correctness), and E's independent unit checks never failed.",
  "G6 ACVR safe admission: every REUSE is a same-environment record and every TRANSFER an other-environment record, all matching A1-A5 (re-derived by P3); every admission probe (tampered checksum, other contract, unverified, provenance mismatch) is refused; ABSTAIN probes yield no correct outcome and keep their cost.",
  "G7 cost improvement: C_E < C_baseline (dev-selected), the paired bootstrap 95% CI (10,000 resamples over held-out workloads, learning charge constant) of C_baseline - C_E is entirely above zero, and the relative improvement is >= 5% (the declared margin); with equivalent correctness and the noise rule passing.",
  "G8 unseen-family generalization: on the unseen-family workloads, C_E < C_baseline with the paired bootstrap 95% CI entirely above zero (learning charge apportioned by workload count).",
  "G9 stopping-depth discovery: E's depths re-derive from the learned tau and the online signals; the chosen depth is below L on at least one held-out workload and above 0 on at least one; the learned policy costs less than always-maximum-depth on the measured sweep E@d; and its regret against the per-workload best depth in hindsight is <= 10%.",
] as const;
export const VERDICT_RULE_TRC1 = "Verdict MET iff G1-G9 are all MET; any NOT MET -> NOT MET; a noise failure makes G7/G8 INSUFFICIENT_EVIDENCE (verdict INSUFFICIENT_EVIDENCE unless something is NOT MET). F is never a success criterion. ABSTAIN is never a success.";
export const SEED_RULE_TRC1 =
  "Seeds (declared): development 3239xxxx from 32390001, held-out 3240xxxx from 32400001, unseen 3243xxxx from 32430001 (one ruleSeed per stream, one seed per workload), order / bootstrap / verification / probes / warm-up / TDD tests 3241xxxx, pre-seal smoke 3242xxxx; 3244 and 3245 reserved, unused. Every 3239-3245 number found in any diff of any revision or in the tree at the base (1391 numbers) is skipped. Prefixes 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109 and 3204-3238 are never used. The workload type (tetrahedral token products) is new to the repository: no earlier milestone has workload sizes of this kind.";
export const EVIDENCE_BOUNDARY_TRC1 =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs (Environment A: 8 logical CPUs; Environment B: taskset 0-3) only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB stays a stub; power needs a real board; the acquisition gate stays LOCKED (0 of 5). No clinical content.";
export const SMOKE_DISCLOSURE_TRC1 =
  "Pre-seal smoke runs (all on the dedicated smoke seed prefix 3242xxxx; tiny L4-L6 streams; no development, held-out or unseen seed was generated or run; all times America/Los_Angeles, PST, 2026-12-10): " +
  "smoke-1 14:34:53-14:34:58; smoke-2 14:36:18-14:36:23; smoke-3 14:37:50-14:37:55; smoke-4 14:40:10-14:40:16. " +
  "Changes made because of smoke runs, all before the seal and before any held-out run: (1) after smoke-1, the noise rule was changed from per-workload windows (10 ms scheduler ticks made them unreliable) to aggregation per round group (p1-development, p1-e-retention, held-round-r) with the same thresholds (mean <= 1.0, max <= 2.0); " +
  "(2) after smoke-1 and smoke-2, implementation overheads were removed without changing any rule: the contract id is cached per contract object, level interning uses one numeric key when K^4 <= 2^53, the Merkle root hashes bytes instead of a string, records use a one-shot hash, AIR-2A environment equality is memoized and loaded environments are interned; " +
  "(3) after smoke-3, the stopping-depth reference was changed from a fixed-depth sweep of D (D@d) to a fixed-depth sweep of E (E@d on a copy-on-write snapshot view of the store), because smoke-3 showed D's sweep is flat beyond the recurrence region (promotion without duplicates costs about the same as folding), so it cannot tell where depth stops paying for the arm that retains and verifies; tau is now learned from E@d on development data, F is the cheapest E@d in hindsight, and the learning charge is the E@d development sweep plus E's development pass. " +
  "Smoke outcomes (tiny, not evidence): G1-G6 MET in every smoke; probes 25/25; P3 identical; smoke-4 G9 MET, G7 and G8 NOT MET (the full learning charge dominated the tiny held-out smoke). No threshold, margin, gate, stream, seed range or arm was changed in response to smoke cost outcomes. " +
  "Test-first corrections (before any implementation ran; logged 14:22-14:25 PST): the counted reduction count in the matmul test 16 -> 80, the tau tie-case expectation 0.2 -> 0.5 (the test's own larger-tau tie rule) and the tau = 1.01 cost 14. A snapshot-view guarantee test was added before smoke-4 (44 tests). " +
  "Design-time microbenchmarks (synthetic, not on any experiment seed) informed the per-node cost estimates only.";
/** Refuse if any declared seed is a taken number or outside its block (run at the seal and by the check). */
export function TAKEN_NUMBERS_TRC1_CHECK(): void {
  const s = suiteTRC1("run");
  const all = [...s.dev.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), ...s.held.flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]), s.orderSeed, s.verifySeed, s.warmupSeed, s.bootstrapSeed, ...s.probeSeeds];
  const tdd = Array.from({ length: 20 }, (_, i) => TDD_SEED_BASE_TRC1 + i);
  for (const x of [...all, ...tdd]) if (TAKEN.has(x)) throw new Error(`seed ${x} is taken`);
  if (!all.every((x) => /^32(39|40|41|43)/.test(String(x)))) throw new Error("a seed is outside its declared block");
}
