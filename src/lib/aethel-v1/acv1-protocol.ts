/**
 * ACV-1 — Autonomous Compute-to-Value Acceptance: the protocol. Sequences, fault placement, engine configuration,
 * thresholds and the 20 independently specified acceptance checks. Frozen by acv1-prereg.ts (SHA-256 of this file and of
 * every implementation file) in a dedicated seal commit before the held-out acceptance drive.
 * ACV-1 is a new milestone for the integrated product. It does not change the historical TRC-1 verdict.
 */
import type { SequencePlan } from "./fixtures";
import { freshSeeds } from "./taken-acv1";
import type { EngineConfig } from "./decision-engine";
import { SIZE_LIMITS } from "./decision-engine";

export const ACV1_NAME = "ACV-1 — Autonomous Compute-to-Value Acceptance";
export const ACV1_PRODUCT = "Aethel Node — Autonomous Compute-to-Silicon v1.0";

export const HELDOUT_SEEDS: readonly number[] = freshSeeds(41007000, 192);
export const SMOKE_SEEDS: readonly number[] = freshSeeds(41006000, 24);
/** Development sequence seeds (pre-seal tuning only; disjoint from held-out and smoke). */
export const DEV_SEEDS: readonly number[] = freshSeeds(41009000, 192);
/** [probe seed, certificate seed, bootstrap seed, spare] */
export const CONTROL_SEEDS: readonly number[] = freshSeeds(41008000, 4);

export const HELDOUT_PLAN: SequencePlan = {
  name: "heldout",
  seeds: HELDOUT_SEEDS,
  split: 96,
  unseenFrom: 112,
  invalid: { 11: "unknown-family", 101: "size-out-of-range", 167: "declared-cost" },
  crash: [21, 141],
  targets: { 16: "gpu", 77: "tpu", 122: "4d-scp", 181: "physical-chip" },
  hardware: [6, 30, 58, 102, 130, 158, 186],
  poison: { 45: { family: "int-sort", sizeClass: "M", distribution: "uniform" }, 128: { family: "modp-convolution", sizeClass: "L" }, 172: { family: "int-matmul", sizeClass: "M" } },
  tamperLines: [5, 17],
};

/** Disclosed smoke sequence (separate fresh seeds) used only to check wiring before the seal. */
export const SMOKE_PLAN: SequencePlan = {
  name: "smoke",
  seeds: SMOKE_SEEDS,
  split: 12,
  unseenFrom: 12,
  invalid: { 5: "unknown-family" },
  crash: [9],
  targets: { 7: "gpu" },
  hardware: [2],
  poison: { 17: { family: "int-sort", sizeClass: "L", distribution: "uniform" } },
  tamperLines: [3, 8],
};

/** Development sequence: the held-out structure on disjoint development seeds, run before the seal to check the design. */
export const DEV_PLAN: SequencePlan = { ...HELDOUT_PLAN, name: "dev", seeds: DEV_SEEDS };

export const ENGINE_CONFIG_BASE: Omit<EngineConfig, "environment"> = {
  remeasureEvery: 4,
  probeSeed: CONTROL_SEEDS[0],
  certificateSeed: CONTROL_SEEDS[1],
  sizeLimits: SIZE_LIMITS,
};
export const BOOTSTRAP_SEED = CONTROL_SEEDS[2];
export const EVALUATOR_REPEATS = 3;

export const THRESHOLDS = {
  commercialMargin: 0.05,
  regretBound: 0.10,
  bootstrapResamples: 10000,
  ciLevel: 0.95,
  ledgerTolerance: 1e-6,
  minAccepted: 185,
  minComposite: 32,
  minDepth2: 16,
  minTransferLeaves: 20,
  minTransferFamilies: 2,
  minPredictions: 60,
  minVsExperiments: 7,
  regretMinLeavesPerFamily: 3,
} as const;

export type CheckGroup = "Agent orchestration" | "Workload and compute dispatch" | "Verified memory and reuse" | "Measurement and economic accounting" | "Evidence, customer handoff and hardware boundaries";

export type CheckSpec = { readonly id: string; readonly group: CheckGroup; readonly title: string; readonly rule: string };

export const ACV1_CHECKS: readonly CheckSpec[] = [
  { id: "ACV1-O1", group: "Agent orchestration", title: "End-to-end 4-agent hand-off", rule: "Every accepted objective (at least 185) completes the hop sequence A intake → A contract → A plan → D characterize → D experiments → C select → B execute+verify → A report, each hop with a 16-hex trace ID linked to its parent, all trace IDs unique across the sequence." },
  { id: "ACV1-O2", group: "Agent orchestration", title: "Workspace A ⇄ Workbench B lossless contract", rule: "For every accepted objective the Workspace A contract re-serializes byte-identically at Workbench B, the Workbench B result contract verifies at Workspace A, and a one-byte change of the contract is rejected." },
  { id: "ACV1-O3", group: "Agent orchestration", title: "Human-approval gate", rule: "Every customer-commitment, spend-approval and production-deployment proposal (3 per accepted objective) is blocked without a human sign-off, an agent-authored approval is blocked, and zero governed actions are authorized in the drive." },
  { id: "ACV1-O4", group: "Agent orchestration", title: "Deterministic failure and fallback", rule: "The 3 invalid objectives are rejected at intake with a logged error and nothing dispatched; the 2 executor crashes are logged and fall back to a verified baseline output; the 4 unavailable-target requests are logged and fall back to the CPU; the memory chain verifies at the end of both processes; every delivered output is verified." },
  { id: "ACV1-D1", group: "Workload and compute dispatch", title: "Reproducible CPU dispatch", rule: "Every delivered output hash equals the evaluator's 3 repeated runs of the same arm and the independent verifier's re-execution (bit-exact), and equals the current approach's output hash." },
  { id: "ACV1-D2", group: "Workload and compute dispatch", title: "Virtual Silicon simulation tagged as research", rule: "At least 7 Virtual Silicon experiments execute; every one is bit-exact against the CPU reference, deterministic on independent re-simulation (same hash and cycle count) and tagged SOFTWARE_SIMULATION_RESEARCH." },
  { id: "ACV1-D3", group: "Workload and compute dispatch", title: "Non-established targets refuse and fall back", rule: "gpu and tpu return NOT_AVAILABLE, 4d-scp returns STUB_ONLY, physical-chip returns NOT_ESTABLISHED, each with a null timing; each request executes on the CPU with a verified output; zero non-null timings exist for these substrates." },
  { id: "ACV1-D4", group: "Workload and compute dispatch", title: "Composition and transfer through one engine", rule: "At least 32 composite objectives (at least 16 of depth 2) and at least 20 unseen-family leaves over at least 2 unseen families run through AethelDecisionEngine; every leaf is verified; every transfer decision delivered a verified output." },
  { id: "ACV1-M1", group: "Verified memory and reuse", title: "Persistence across a process restart", rule: "Process 2 (different pid) loads the file written by process 1; every accepted entry's hash equals the hash process 1 recorded for that line; the chain verifies; process 2 reuses loaded experience (at least one exploit decision on a context learned only in process 1) after re-probing it." },
  { id: "ACV1-M2", group: "Verified memory and reuse", title: "Correctness-gated reuse rejects poisoned entries", rule: "Each of the 3 pre-registered poisoned reuse entries is selected, fails the correctness gate, falls back to the baseline (delivered hash equals the current approach's hash), is invalidated in memory, and is never selected again." },
  { id: "ACV1-M3", group: "Verified memory and reuse", title: "Evidence-gated prediction refinement", rule: "Over at least 60 predicted executions, the mean absolute log error of the refined prediction is at most that of the frozen prediction, and every non-firing prediction equals the frozen prediction exactly." },
  { id: "ACV1-M4", group: "Verified memory and reuse", title: "Tamper and schema detection", rule: "Process 2 refuses exactly the 4 corrupted lines (2 content-hash-mismatch, 1 schema-mismatch, 1 unparseable) and loads none of their content." },
  { id: "ACV1-E1", group: "Measurement and economic accounting", title: "Full-cost ledger", rule: "For every objective the ledger total equals its outer wall time plus its explicitly timed session charges (tolerance 1e-6 ms); all 5 categories carry cost; LEARNING is charged; the economic engine cost is exactly the ledger total." },
  { id: "ACV1-E2", group: "Measurement and economic accounting", title: "Positive measured gain above the 5% margin", rule: "Relative gain Σ(current − engine)/Σcurrent ≥ 5% and the 95% paired bootstrap CI (10,000 resamples) of the mean per-objective saving lies entirely above zero, with learning, coordination, verification and memory charged in full." },
  { id: "ACV1-E3", group: "Measurement and economic accounting", title: "Sustained break-even", rule: "A break-even index exists within the held-out sequence from which cumulative engine cost stays at or below cumulative current-approach cost to the end." },
  { id: "ACV1-E4", group: "Measurement and economic accounting", title: "Worst-case regret within 10%", rule: "For every family with at least 3 leaves, selection regret Σ(evaluator cost of delivered arm − evaluator cost of best arm)/Σ(best arm) is strictly below 10%. Leaves carrying a pre-registered fault (poisoned reuse entry, executor crash) measure the safety fallback, not selection; they are excluded from this ratio, reported separately, and their full cost stays in E1–E3." },
  { id: "ACV1-H1", group: "Evidence, customer handoff and hardware boundaries", title: "Reproducible evidence bundles", rule: "Every objective has a 6-stage pathway bundle (inputs, timings, CIs, limitations, non-certification notice) listed in a SHA-256 manifest, and the independent verification pass reports 0 mismatches." },
  { id: "ACV1-H2", group: "Evidence, customer handoff and hardware boundaries", title: "Hardware-boundary audit", rule: "\"4D-SCP STUB\", \"needs real board\" and \"LOCKED (0 of 5)\" are carried, energy figures are labelled proxies, zero fabricated GPU/TPU/physical-chip timings or claims, zero forbidden wording in the v1.0 files." },
  { id: "ACV1-H3", group: "Evidence, customer handoff and hardware boundaries", title: "Historical results unchanged", rule: "No prior TRC-1 / Amendment A–I / Protocol Clarification fixture, engine, generated data or document is changed; #121's carried verdict stays NOT MET (19 of 20, NC2); the protocol clarification hash recomputes." },
  { id: "ACV1-H4", group: "Evidence, customer handoff and hardware boundaries", title: "Clean production build", rule: "tsc --noEmit reports 0 errors, eslint reports 0 errors on new and touched files, next build exits 0 and all unit tests pass, on the final tree." },
];
