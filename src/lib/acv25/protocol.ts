/**
 * ACV-2.5 — Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch: the protocol. Frozen scope, sequences, fault placement, engine
 * configuration, thresholds and the 24 independently specified acceptance checks (4 per deliverable, all 24 required for
 * MET). Frozen by acv25-prereg.ts (SHA-256 of this file and of every result-bearing implementation file) in a dedicated
 * seal commit before the held-out acceptance drive. ACV-2.5 is a new milestone; it changes no ACV-1 or TRC-1 result.
 */
import type { SequencePlan } from "./fixtures";
import { freshSeeds } from "./taken-acv25";
import type { EngineConfig } from "./engine";
import type { Acv2FamilyId } from "../acv2/families";

export const ACV25_NAME = "ACV-2.5 — Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch (corrective milestone after ACV-2.4; same 24 checks, same thresholds)";
export const ACV25_PRODUCT = "Aethel Node — autonomous computational advantage engine (Shiyan DAP: operating environment and proof interface)";

/** Frozen governing scope (owner instruction, 2026-12-11). */
export const GOVERNING_SCOPE = {
  statement: "Aethel Node is an autonomous computational advantage engine, with Shiyan DAP as its operating environment and proof interface. Value creation is the first objective; customer acquisition is a subsequent consequence. The physical silicon ambition remains on the roadmap but must be earned through hardware evidence.",
  productBoundary: [
    { part: "A — Workspace", role: "Intelligence, orchestration, objectives, oversight", status: "Core" },
    { part: "B — Workbench", role: "Execution, experiments, verification", status: "Core" },
    { part: "C — Learning", role: "Strategy selection and verified memory", status: "Core" },
    { part: "D — Characterization", role: "Compute evaluation and substrate research", status: "Core" },
    { part: "Economic engine", role: "Cost, efficiency, convergence, prediction", status: "Core" },
    { part: "Shiyan DAP", role: "Interface, demonstration, evidence", status: "Core" },
  ],
  abDistinction: "Workspace governs; Workbench executes. Neither requires an external customer to operate.",
  humanResponsibility: "The human remains responsible for commitments, spending and production deployment.",
} as const;

export const SEEN_FAMILIES: readonly Acv2FamilyId[] = ["matmul", "sort", "conv", "poly-sq", "gram", "linear-solve"];
/** Held out: never in the warm-up segment, never in a development or smoke drive, no per-family tuning. */
export const UNSEEN_FAMILIES: readonly Acv2FamilyId[] = ["spmv", "fft", "graph-sp", "pattern-match"];

export const HELDOUT_SEEDS: readonly number[] = freshSeeds(56007000, 240);
export const DEV_SEEDS: readonly number[] = freshSeeds(56009000, 240);
export const SMOKE_SEEDS: readonly number[] = freshSeeds(56009500, 30);
/** [certificate seed, bootstrap seed, spare, spare] */
export const CONTROL_SEEDS: readonly number[] = freshSeeds(56008000, 4);

const DUPLICATES: Readonly<Record<number, number>> = { 59: 52, 79: 72, 99: 92, 119: 112, 139: 132, 159: 152, 179: 172, 199: 192, 219: 212, 239: 232 };

export const HELDOUT_PLAN: SequencePlan = {
  name: "heldout",
  seeds: HELDOUT_SEEDS,
  warmup: 48,
  seen: SEEN_FAMILIES,
  unseen: UNSEEN_FAMILIES,
  split: 120,
  invalid: { 13: "unknown-family", 101: "size-off-ladder", 177: "external-dependency" },
  targets: { 20: "gpu", 150: "gpu", 85: "tpu", 190: "tpu", 140: "4d-scp", 205: "physical-chip" },
  hardware: [8, 40, 70, 110, 160, 200, 230],
  poison: [62, 131, 186],
  decoyFamilies: ["fft", "graph-sp", "pattern-match"],
  duplicates: DUPLICATES,
  compositeFrom: 97,
  compositeEvery: 15,
  rerunEvery: 8,
  tamperLines: [5, 17],
};

/** Development sequence: the held-out structure on disjoint development seeds with the seen families only. */
export const DEV_PLAN: SequencePlan = { ...HELDOUT_PLAN, name: "dev", seeds: DEV_SEEDS, unseen: [], decoyFamilies: [] };

/** Smoke sequence (wiring only, seen families only, separate seeds). */
export const SMOKE_PLAN: SequencePlan = {
  name: "smoke", seeds: SMOKE_SEEDS, warmup: 30, seen: SEEN_FAMILIES, unseen: [], split: 15,
  invalid: { 5: "unknown-family" }, targets: { 7: "gpu", 9: "4d-scp" }, hardware: [2], poison: [21], decoyFamilies: [],
  duplicates: { 19: 16 }, compositeFrom: 12, compositeEvery: 8, rerunEvery: 4, tamperLines: [3, 8],
};

export const ENGINE_CONFIG_BASE: Omit<EngineConfig, "environment"> = {
  probeWorkFraction: 1 / 16,
  scoreWindow: 5,
  convergeMinObservations: 3,
  convergeMaxCv: 0.3,
  convergeSeparation: 1.25,
  transferTrustMin: 0.6,
  transferTrustMinContexts: 4,
  certificateSeed: CONTROL_SEEDS[0],
  headroomMin: 0.08,
  noiseFloorMs: 0.05,
  smallRunMs: 1.0,
  priorCv: 0.1,
  extrapolationPenalty: 0.5,
  transferPenalty: 0.05,
  scaleGrowthTrigger: 2,
  confidenceZ: 1.645,
  horizonMin: 4,
  horizonMax: 16,
  lcbFloor: 0.5,
  lcbFloorSmallRun: 0.3,
  fixedRunOverheadMs: 0.25,
  settledRecordWindow: 5,
  probeCostCapRatio: 2.0,
  probeCapToleranceMs: 0.5,
  settledSpotEvery: 8,
  settledCertifiedMin: 2,
  calibrationWorkFraction: 1 / 64,
};
export const BOOTSTRAP_SEED = CONTROL_SEEDS[1];
export const BOOTSTRAP_RESAMPLES = 10000;
export const EVALUATOR_REPEATS = 3;

export const THRESHOLDS = {
  familiesRequired: 10,
  minLeavesPerFamily: 8,
  unseenMinObjectives: 60,
  transferDomainsRequired: ["numerical", "spectral", "graph", "string", "sparse"],
  decoysRequired: 3,
  invalidRequired: 3,
  o2SecondHalfBetter: true,
  poisonsRequired: 3,
  predictionMinExploit: 50,
  c1MinConvergedRuns: 10,
  c1MinIterationSavingShare: 0.25,
  c2MinConvergedContexts: 5,
  c2ExplorationRatioMax: 0.5,
  regretMax: 0.1,
  regretMinLeavesPerFamily: 3,
  c3MinNonConverging: 3,
  e2RelativeCiLowerMin: 0.05,
  e3FamiliesPositiveMin: 8,
  r2MinReuseInPhase2: 20,
  r3MinLeaves: 20,
  p1MinVirtualSilicon: 5,
  ledgerToleranceMs: 1e-6,
} as const;

export type CheckSpec = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string };
export const ACV25_CHECKS: readonly CheckSpec[] = [
  { id: "ACV25-G1", deliverable: "1 Generalization", title: "Ten independent families, verified outputs", rule: "All 10 families execute at least 8 leaves each in the held-out drive; every delivered output is bit-exact to the frozen reference strategy's output (tolerance-verified for linear-solve: verified residual ≤ 1e-10 and relative difference ≤ 1e-6) and certified; 0 incorrect deliveries." },
  { id: "ACV25-G2", deliverable: "1 Generalization", title: "Unseen families: positive net full-cost saving", rule: "On objectives whose leaves are all from the 4 held-out unseen families (never in warm-up, development or smoke drives), at least 60 objectives, the paired full-cost saving has a 95% bootstrap CI (10,000 resamples) entirely above zero; the engine source and configuration name no family (no per-family tuning)." },
  { id: "ACV25-G3", deliverable: "1 Generalization", title: "Cross-family and cross-environment transfer with conservative fallback", rule: "Transfer decisions (cross-family strategy-trait prior, family size transfer, cross-environment reuse) occur in all five domains numerical, spectral, graph, string and sparse; every transferred choice delivers a certified output; all 3 pre-registered transfer decoys are caught by the reference equivalence check, invalidated and never delivered." },
  { id: "ACV25-G4", deliverable: "1 Generalization", title: "Workspace governs, Workbench executes, no external customer", rule: "Every accepted objective originates in the Workspace with 0 external dependencies, crosses to the Workbench as a hash-bound contract (lossless), returns a result contract the Workspace accepts; a one-byte tampered contract is rejected for every objective; the 3 pre-registered invalid objectives (including one naming an external dependency) are rejected cleanly." },
  { id: "ACV25-O1", deliverable: "2 Autonomous optimization", title: "Autonomous selection beats the frozen default", rule: "Over held-out leaves selected by the engine (no cache reuse, no injected fault), the evaluator cost of the chosen strategy is below the frozen reference strategy with a paired 95% bootstrap CI of the per-leaf difference entirely above zero; 0 manual per-family parameters." },
  { id: "ACV25-O2", deliverable: "2 Autonomous optimization", title: "Improvement over time", rule: "The second half of the held-out sequence has a higher full-cost relative saving and a higher reuse rate (share of leaves delivered from verified memory or cache without exploration) than the first half." },
  { id: "ACV25-O3", deliverable: "2 Autonomous optimization", title: "Correctness-gated reuse", rule: "All 3 pre-registered poisoned memory entries (well-formed, correctly hashed, wrong strategy) are caught before or at delivery (by the reuse gate or certificate, or refused because an earlier objective already invalidated that strategy family-wide), are never delivered, are invalidated, are never selected again; 0 incorrect deliveries." },
  { id: "ACV25-O4", deliverable: "2 Autonomous optimization", title: "Evidence-gated prediction refinement", rule: "On at least 50 exploit decisions with a prediction, mean |log(actual/refined)| ≤ mean |log(actual/frozen)|, and every non-firing prediction equals the frozen prediction bit for bit." },
  { id: "ACV25-C1", deliverable: "3 Convergence", title: "Iterative early stopping saves compute within tolerance", rule: "At least 10 delivered iterative runs converged; 0 tolerance violations (evaluator-recomputed residual ≤ 1e-10 and agreement with the full-iteration run within the declared tolerance); the measured full-iteration cost exceeds the early-stopped cost and at least 25% of the iteration budget is saved." },
  { id: "ACV25-C2", deliverable: "3 Convergence", title: "Strategy-selection convergence", rule: "At least 5 contexts converge; the exploration rate on leaves decided in converged contexts is at most half the rate before convergence; selection regret on converged-context leaves ≤ 10%." },
  { id: "ACV25-C3", deliverable: "3 Convergence", title: "Unsafe premature stopping prevented", rule: "At least 3 iterative runs do not meet the convergence criterion (divergence, stagnation or budget); none is ever delivered; every affected leaf delivers a certified result through the reference strategy or another verified strategy; every premature recurrence stop is overruled by the verified residual." },
  { id: "ACV25-C4", deliverable: "3 Convergence", title: "Break-even reached and sustained", rule: "Cumulative full engine cost falls to or below cumulative frozen-baseline cost within the held-out sequence and stays there to the last objective." },
  { id: "ACV25-E1", deliverable: "4 Economic advantage", title: "Full-cost ledger reconciles", rule: "For every objective the ledger total over the six categories (EXECUTION, LEARNING, PLANNING_COORDINATION, VERIFICATION, CONVERGENCE_CHECK, MEMORY) equals the outer wall-clock time plus the separately timed memory load or persist charged to it within 1e-6 ms; 0 rows outside objectives; harness work (evaluator, warm-up) is reported separately and never offsets engine cost." },
  { id: "ACV25-E2", deliverable: "4 Economic advantage", title: "Net full-cost saving with margin", rule: "Over all accepted held-out objectives, ΔC = Σ frozen baseline − Σ full engine cost > 0, the 95% paired bootstrap CI (10,000 resamples) of the mean per-objective saving is entirely above zero, and the lower bound of the relative-saving CI is at least 5%." },
  { id: "ACV25-E3", deliverable: "4 Economic advantage", title: "Breadth across families", rule: "At least 8 of 10 families have a positive full-cost net saving on their single-family objectives, and the worst-family selection regret (families with ≥ 3 selected leaves) is ≤ 10%." },
  { id: "ACV25-E4", deliverable: "4 Economic advantage", title: "Human governance on economic outputs", rule: "Every economic output carries measured provenance and no customer-savings or self-certified-success claim; every governed proposal (spend, commitment, deployment) is blocked without a human sign-off and every agent-written approval is rejected; the independent verifier recomputes every reported saving from raw measurements with 0 mismatches." },
  { id: "ACV25-R1", deliverable: "5 Reproducibility", title: "Seal integrity", rule: "The preregistration recomputes to its recorded SHA-256, every result-bearing file matches its sealed hash (0 drift), and the held-out sequence matches the sealed sequence hash." },
  { id: "ACV25-R2", deliverable: "5 Reproducibility", title: "Cross-process memory persistence and tamper rejection", rule: "Memory written by process 1 reloads in a fresh process 2 with identical entry hashes for every untampered line; the 4 pre-registered tampered or corrupt lines are refused; at least 20 certified phase-2 leaves are decided on evidence that includes reloaded entries (within the scored observation window)." },
  { id: "ACV25-R3", deliverable: "5 Reproducibility", title: "Independent rerun", rule: "A separate process re-executes the pre-registered rerun subset (at least 20 leaves) from the fixture seeds and reproduces every delivered output hash bit for bit, and recomputes the same strategy recommendation for every context from the persisted memory." },
  { id: "ACV25-R4", deliverable: "5 Reproducibility", title: "Audit bundle", rule: "Every bundle file matches its SHA-256 manifest and the independent verifier process (pure TypeScript SHA-256) reports 0 mismatches." },
  { id: "ACV25-P1", deliverable: "6 Compute portability", title: "CPU and Virtual Silicon agree", rule: "CPU repeat executions of delivered strategies are bit-exact; at least 5 Virtual Silicon software simulations match the CPU output bit for bit and repeat deterministically, tagged SOFTWARE_SIMULATION_RESEARCH." },
  { id: "ACV25-P2", deliverable: "6 Compute portability", title: "Unavailable substrates stay unavailable", rule: "Requests to gpu and tpu return NOT_AVAILABLE, 4d-scp returns STUB_ONLY and physical-chip returns NOT_ESTABLISHED, each with a null timing and a certified CPU fallback; 0 fabricated timings." },
  { id: "ACV25-P3", deliverable: "6 Compute portability", title: "Boundary and history audit", rule: "0 forbidden words and 0 unsupported hardware claims in ACV-2.5 files and the bundle summary; the standing labels are carried; 0 changes to ACV-1 (#124, 20/20 MET) or TRC-1 (#112–#123) files and results; #121 stays NOT MET, the protocol clarification hash recomputes, ACV-1's verdict and seal recompute." },
  { id: "ACV25-P4", deliverable: "6 Compute portability", title: "Clean production build", rule: "tsc --noEmit reports 0 errors on the source tree, eslint 0 errors on new and touched files, next build exits 0, and all unit tests pass, on the final tree." },
];
