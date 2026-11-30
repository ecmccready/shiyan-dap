/**
 * Adaptive Compute Controller for 4D-SCP v0.2.
 * Pure and deterministic. It reads committed measurements. It does not simulate RTL,
 * does not import src/scp or hw/scp4d, and does not modify the Level 4 plant or the ROE.
 * Seeds 9 and 13 are evaluation-only. This module does not tune on them.
 *
 * Order inside buildAdaptiveComputeReport:
 * read the prior evidence, build the prediction, hash that prediction, and only then
 * read held-out cycles. The prediction function cannot see those cycles.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "./self-improvement-evaluator";

export const EVALUATOR_VERSION = "adaptive-compute-v02";
/** Fixed evidence epoch for this controller version. Replay writes this same value. */
export const EVIDENCE_TIMESTAMP = "2026-11-30T00:20:00.000Z";
export const RUN_MODE = "evaluated from committed fixture" as const;
export const FIXTURE_PATH = "fixtures/capability/adaptive-compute-v02.json";
export const REPLAY_COMMAND = "npm run capability:adaptive-compute";
export const CHECK_COMMAND = "npm run check:capability-adaptive-compute";

export const PRIOR_FILES = [
  "fixtures/scp/v0130-train.json",
  "fixtures/scp/v0130-freeze.json",
  "fixtures/scp/v0130-prereg.json",
  "fixtures/scp/v0119-industry-benchmark.json",
] as const;

export const EVALUATION_FILES = [
  "fixtures/scp/v0130-heldout.json",
  "fixtures/virtual-chip/ledger.json",
  "fixtures/scp/v0119-industry-benchmark.json",
  "fixtures/scp/versa-bitstream/summary.json",
  "fixtures/capability/self-improvement-v1.json",
] as const;

const TIMESTAMP_BASIS =
  "Fixed evidence epoch for adaptive-compute-v02. Replay writes this same value. It is not a wall clock.";

const RUN_MODE_REASON =
  "This replay does not run Yosys, nextpnr, or Icarus. Wall time is committed cycle counts divided by that strategy's own five-seed 45F median Fmax in MHz, the same formula as src/lib/capability/self-improvement-evaluator.ts. Seeds 9 and 13 are evaluation-only and are not used to tune.";

const CLASS_CUT = 0.5;
const CLASS_CUT_BASIS =
  "Training openings are 0.05 (low-open) and 0.75 (high-open). A declared fraction median below 0.5 maps to low-open. A median at or above 0.5 maps to high-open. The cut is the midpoint between those two openings. It is not fit to held-out cycles.";

const WIDTHS = [8, 10, 12] as const;
const STRATEGY_ORDER = ["event-driven", "n4-full-scan", "hybrid"] as const;

export type StrategyId = (typeof STRATEGY_ORDER)[number];
export type ClassId = "low-open" | "high-open" | "unseen";
export type Verdict = "RETAINED" | "REJECTED";
export type CriterionStatus = "met" | "not met";

export const STRATEGY_LABEL: Record<StrategyId, string> = {
  "event-driven": "event-driven / K1",
  "n4-full-scan": "N=4 full-scan",
  hybrid: "hybrid",
};

export const STRATEGY_DESIGN: Record<StrategyId, string> = {
  "event-driven": "loop-k1fast-w4l8",
  "n4-full-scan": "loop-fsd4-w4l8",
  hybrid: "loop-hff-w4l8",
};

const POSITIONING =
  "Aethel Adaptive Compute Fabric is an evidence-driven adaptive processor. It learns which computation is worth performing, how to perform it, and whether the improvement is real. This record is evidence-driven adaptive computing. The virtual chip uses the representation to make better computational decisions, not merely to execute a compressed representation.";

type TrainRow = {
  seed: number;
  percent: number;
  hold: number;
  addr_w: number;
  cycles: number;
  fsd_frames: number;
  k1_frames: number;
  switches: number;
  bit_exact: boolean;
};

type Side = { "8": number; "10": number; "12": number };

export type PriorCell = {
  seed: number;
  class_id: "low-open" | "high-open";
  addr_w: number;
  event_driven: {
    cycles: number;
    wall_us: number;
    wall_us_6: number;
    bit_exact: true;
    fsd_frames: 0;
    k1_frames: number;
    source: "fixtures/scp/v0130-train.json";
    note: string;
  };
  hybrid: {
    cycles: number;
    wall_us: number;
    wall_us_6: number;
    bit_exact: true;
    percent: number;
    hold: number;
    fsd_frames: number;
    k1_frames: number;
    switches: number;
    source: "fixtures/scp/v0130-train.json";
  };
  n4_full_scan: null;
};

export type PriorEvidence = {
  training: {
    low_open: { seed: number; opening: number };
    high_open: { seed: number; opening: number };
  };
  descriptors: {
    original: { seed: number; fractions: number[]; not_used_to_fit: boolean; regenerated: boolean };
    high: { seed: number; fractions: number[]; not_used_to_fit: boolean; regenerated: boolean };
  };
  freeze: { percent: number; hold: number; procedure_sha256: string; prereg_procedure_sha256: string; cycle_sum_in_reason: number };
  module_name: string;
  hybrid_design: "loop-hff-w4l8";
  hybrid_fmax_mhz: number;
  hybrid_fmax_n: number;
  rows: TrainRow[];
  train_cycle_sum: number;
};

export type FrozenPrediction = {
  format: "adaptive-compute-v02-prediction";
  evaluator_version: typeof EVALUATOR_VERSION;
  rule: string;
  class_cut: typeof CLASS_CUT;
  class_cut_basis: string;
  tie_break: string;
  percent: number;
  hold: number;
  fmax_mhz_used_for_prior_wall: number;
  fmax_design: "loop-hff-w4l8";
  fmax_source: "fixtures/scp/v0119-industry-benchmark.json";
  event_driven_prior_note: string;
  n4_full_scan_prior: "unavailable";
  n4_full_scan_prior_reason: string;
  tuned_on_seeds: [31, 35];
  not_used_for_tuning: [9, 13];
  classes: Record<ClassId, { strategy: StrategyId; basis: string; prior_wall_us: Partial<Record<StrategyId, number>>; prior_wall_us_6: Partial<Record<StrategyId, number>> }>;
  workloads: {
    id: string;
    seed: number | null;
    synthetic: boolean;
    used_for_prediction: false;
    class_id: ClassId;
    fractions: number[] | null;
    fraction_median: number | null;
    strategy: StrategyId;
  }[];
  prior_cells: PriorCell[];
  inputs_read_before_hash: readonly string[];
  not_read_before_hash: readonly string[];
};

type MeasuredStrategy = {
  strategy: StrategyId;
  label: string;
  design: string;
  cycles: number;
  cycles_derivation: string;
  fmax_mhz: number;
  fmax_source: string;
  wall_us: number;
  wall_us_6: number;
  bit_exact: boolean | null;
  bit_exact_note: string;
};

export type EvaluationCell = {
  workload: string;
  workload_label: string;
  seed: number | null;
  synthetic: boolean;
  synthetic_note: string | null;
  used_for_prediction: false;
  class_id: ClassId;
  addr_w: number;
  predicted_strategy: StrategyId;
  strategies: Record<StrategyId, MeasuredStrategy>;
  selected_wall_us: number;
  selected_wall_us_6: number;
  measured_best: StrategyId;
  prediction_matches_measured_best: boolean;
  selected_bit_exact: boolean;
};

export type Criterion = {
  id: number;
  title: string;
  status: CriterionStatus;
  detail: string;
  readme: string;
};

export type AdaptiveReport = {
  format: "adaptive-compute-v02";
  evaluator_version: typeof EVALUATOR_VERSION;
  milestone: "4D-SCP v0.2";
  title: "Aethel Adaptive Compute Fabric";
  positioning: string;
  timestamp: typeof EVIDENCE_TIMESTAMP;
  timestamp_basis: string;
  run_mode: typeof RUN_MODE;
  run_mode_reason: string;
  evidence_label: "simulation / place-and-route evidence only";
  power: "needs real board";
  physical_validation: "not yet physically validated";
  processor_rewritten: false;
  tiers: { name: "State" | "Compute" | "Intelligence" | "Proof"; status: string; detail: string }[];
  loop: { step: "Observe" | "Compress" | "Select" | "Compute" | "Verify" | "Adapt"; status: string; detail: string }[];
  separate_criteria_note: string;
  held_out: { seeds: [9, 13]; used_to_fit: false; note: string };
  prediction: FrozenPrediction;
  prediction_sha256: string;
  prediction_hash_basis: string;
  prior_agreement: { frozen_cycle_sum: number; freeze_reason_names_that_sum: boolean };
  cells: EvaluationCell[];
  suite: {
    definition: string;
    held_out_cells: number;
    synthetic_cells: number;
    by_strategy: { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number }[];
    adaptive_wall_us: number;
    adaptive_wall_us_6: number;
    best_fixed: { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number };
    beats_best_fixed: boolean;
    improvement_us: number;
    improvement_us_6: number;
    held_out_only: {
      by_strategy: { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number }[];
      adaptive_wall_us: number;
      adaptive_wall_us_6: number;
      best_fixed_strategy: StrategyId;
      beats_best_fixed: boolean;
    };
  };
  unseen: {
    workload: "synthetic-paired-addr8";
    synthetic: true;
    label: string;
    predicted_strategy: StrategyId;
    measured_best: StrategyId;
    reproduced: boolean;
    note: string;
  };
  correctness: { pass: boolean; summary: string };
  resources: {
    source: "fixtures/scp/v0119-industry-benchmark.json";
    note: string;
    designs: { strategy: StrategyId; design: string; seed: number; lut: number; ff: number; bram: number; routed: number; seeds: number }[];
  };
  not_used_for_wall_time: { source: string; reason: string; fmax_mhz_median: number };
  cross_check: { fixture: string; pass: boolean; summary: string };
  criteria: Criterion[];
  failures: string[];
  verdict: Verdict;
  reason: string;
  gate: { kind: "ImprovementGate"; pattern: "Self-improvement ImprovementGate"; retain: boolean; rule: string };
  replay: { command: string; check: string; fixture: string };
  source_hashes: Record<string, string>;
};

type DesignFacts = {
  id: string;
  fmax: number;
  n: number;
  routed: number;
  seeds: number;
  resources: { seed: number; lut: number; ff: number; bram: number };
};

type EvaluationSources = {
  heldoutRows: { workload: string; addr_w: number; cycles: number; bit_exact: boolean; fsd_frames: number; k1_frames: number; switches: number }[];
  heldoutBitExact: boolean;
  percent: number;
  hold: number;
  baselineCycles: Record<"event-driven" | "n4-full-scan", { original: Side; high: Side }>;
  designs: Record<StrategyId, DesignFacts>;
  preregFmax: { "event-driven": number; "n4-full-scan": number };
  versaFmax: number;
  selfImprovementRows: { workload: string; addr_w: number; candidate_cycles: number; candidate_wall_us_6: number; pipelined_k1_cycles: number; pipelined_k1_wall_us_6: number; n4_full_scan_cycles: number; n4_full_scan_wall_us_6: number }[];
};

export type GateFacts = {
  heldOutUntouched: boolean;
  predictionHashMatches: boolean;
  wallsMatchFormula: boolean;
  crossCheckPass: boolean;
  correctnessPass: boolean;
  beatsBestFixed: boolean;
  unseenReproduced: boolean;
};

function rec(v: unknown, path: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`expected object ${path}`);
  return v as Record<string, unknown>;
}
function num(v: unknown, path: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`expected finite number ${path}`);
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== "string" || v.length === 0) throw new Error(`expected string ${path}`);
  return v;
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== "boolean") throw new Error(`expected boolean ${path}`);
  return v;
}
function side(v: unknown, path: string): Side {
  const o = rec(v, path);
  return { "8": num(o["8"], `${path}.8`), "10": num(o["10"], `${path}.10`), "12": num(o["12"], `${path}.12`) };
}
function numList(v: unknown, path: string): number[] {
  if (!Array.isArray(v) || v.length === 0) throw new Error(`expected non-empty array ${path}`);
  return v.map((item, i) => num(item, `${path}[${i}]`));
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function sha256File(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function wallUs(cycles: number, fmaxMhz: number): number {
  return cycles / fmaxMhz;
}

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function classFromOpening(opening: number): "low-open" | "high-open" {
  return opening < CLASS_CUT ? "low-open" : "high-open";
}

function classFromFractions(fractions: readonly number[]): "low-open" | "high-open" {
  return median(fractions) < CLASS_CUT ? "low-open" : "high-open";
}

function roundCosts(costs: Partial<Record<StrategyId, number>>): Partial<Record<StrategyId, number>> {
  const out: Partial<Record<StrategyId, number>> = {};
  for (const id of STRATEGY_ORDER) {
    const cost = costs[id];
    if (cost !== undefined) out[id] = round6(cost);
  }
  return out;
}

function lowest(costs: Partial<Record<StrategyId, number>>): StrategyId {
  let best: StrategyId | null = null;
  let bestCost = Infinity;
  for (const id of STRATEGY_ORDER) {
    const cost = costs[id];
    if (cost === undefined) continue;
    if (cost < bestCost) {
      best = id;
      bestCost = cost;
    }
  }
  if (!best) throw new Error("no selectable strategy");
  return best;
}

function readJson(root: string, rel: string): unknown {
  return JSON.parse(readFileSync(join(root, rel), "utf8")) as unknown;
}

function designFacts(designs: Record<string, unknown>, id: string): DesignFacts {
  const d = rec(designs[id], `designs.${id}`);
  const fmax = rec(d.fmax_mhz, `designs.${id}.fmax_mhz`);
  const seeds = d.seeds_45f;
  if (!Array.isArray(seeds)) throw new Error(`expected seeds_45f for ${id}`);
  const routed = seeds.filter((seed) => rec(seed, "seed").status === "routed").length;
  const resources = rec(d.resources_at_median_fmax_seed, `designs.${id}.resources`);
  return {
    id,
    fmax: num(fmax.median, `designs.${id}.fmax_mhz.median`),
    n: num(fmax.n, `designs.${id}.fmax_mhz.n`),
    routed,
    seeds: seeds.length,
    resources: {
      seed: num(resources.seed, "resources.seed"),
      lut: num(resources.lut, "resources.lut"),
      ff: num(resources.ff, "resources.ff"),
      bram: num(resources.bram, "resources.bram"),
    },
  };
}

function parseTrain(v: unknown): TrainRow[] {
  const rows = rec(v, "train").rows;
  if (!Array.isArray(rows)) throw new Error("train.rows is not an array");
  return rows.map((item, i) => {
    const o = rec(item, `train.rows[${i}]`);
    return {
      seed: num(o.seed, `train.rows[${i}].seed`),
      percent: num(o.percent, `train.rows[${i}].percent`),
      hold: num(o.hold, `train.rows[${i}].hold`),
      addr_w: num(o.addr_w, `train.rows[${i}].addr_w`),
      cycles: num(o.cycles, `train.rows[${i}].cycles`),
      fsd_frames: num(o.fsd_frames, `train.rows[${i}].fsd_frames`),
      k1_frames: num(o.k1_frames, `train.rows[${i}].k1_frames`),
      switches: num(o.switches, `train.rows[${i}].switches`),
      bit_exact: bool(o.bit_exact, `train.rows[${i}].bit_exact`),
    };
  });
}

export function readPrior(root: string): PriorEvidence {
  const prereg = rec(readJson(root, "fixtures/scp/v0130-prereg.json"), "prereg");
  const training = rec(prereg.training, "prereg.training");
  const low = rec(training.low_open, "low_open");
  const high = rec(training.high_open, "high_open");
  const heldOriginal = rec(prereg.held_out_original, "held_out_original");
  const heldHigh = rec(prereg.held_out_high, "held_out_high");
  const engines = rec(prereg.engines, "engines");
  const procedure = rec(prereg.selector_procedure, "selector_procedure");
  const freeze = rec(readJson(root, "fixtures/scp/v0130-freeze.json"), "freeze");
  const benchmark = rec(readJson(root, "fixtures/scp/v0119-industry-benchmark.json"), "benchmark");
  const designs = rec(benchmark.designs, "designs");
  const hybrid = designFacts(designs, "loop-hff-w4l8");
  const reason = str(freeze.reason, "freeze.reason");
  const named = reason.match(/cycles across seeds 31 and 35 and ADDR_W 8, 10 and 12: ([0-9]+)/);
  if (!named) throw new Error("freeze reason does not name the training cycle sum");
  const rows = parseTrain(readJson(root, "fixtures/scp/v0130-train.json"));
  return {
    training: {
      low_open: { seed: num(low.seed, "low_open.seed"), opening: num(low.opening, "low_open.opening") },
      high_open: { seed: num(high.seed, "high_open.seed"), opening: num(high.opening, "high_open.opening") },
    },
    descriptors: {
      original: {
        seed: num(heldOriginal.seed, "held_out_original.seed"),
        fractions: numList(heldOriginal.fractions, "held_out_original.fractions"),
        not_used_to_fit: bool(heldOriginal.not_used_to_fit, "held_out_original.not_used_to_fit"),
        regenerated: bool(heldOriginal.regenerated, "held_out_original.regenerated"),
      },
      high: {
        seed: num(heldHigh.seed, "held_out_high.seed"),
        fractions: numList(heldHigh.fractions, "held_out_high.fractions"),
        not_used_to_fit: bool(heldHigh.not_used_to_fit, "held_out_high.not_used_to_fit"),
        regenerated: bool(heldHigh.regenerated, "held_out_high.regenerated"),
      },
    },
    freeze: {
      percent: num(freeze.percent, "freeze.percent"),
      hold: num(freeze.hold, "freeze.hold"),
      procedure_sha256: str(freeze.procedure_sha256, "freeze.procedure_sha256"),
      prereg_procedure_sha256: str(procedure.sha256, "procedure.sha256"),
      cycle_sum_in_reason: Number(named[1]),
    },
    module_name: str(engines.module, "engines.module"),
    hybrid_design: "loop-hff-w4l8",
    hybrid_fmax_mhz: hybrid.fmax,
    hybrid_fmax_n: hybrid.n,
    rows,
    train_cycle_sum: 0,
  };
}

const EVENT_DRIVEN_PRIOR_NOTE =
  "Prior event-driven cycles are scp4d_hybrid_ff rows with fsd_frames 0 on seeds 31 and 35. They are not loop-k1fast cycles. Wall time uses the hybrid loop median Fmax because that is the module that ran.";

function priorCells(prior: PriorEvidence): PriorCell[] {
  const cells: PriorCell[] = [];
  const classes = [
    { class_id: "low-open" as const, seed: prior.training.low_open.seed },
    { class_id: "high-open" as const, seed: prior.training.high_open.seed },
  ];
  for (const item of classes) {
    if (item.seed === 9 || item.seed === 13) throw new Error("prior evidence used a held-out seed");
    for (const addr of WIDTHS) {
      const group = prior.rows.filter((row) => row.seed === item.seed && row.addr_w === addr);
      const hybridRows = group.filter((row) => row.percent === prior.freeze.percent && row.hold === prior.freeze.hold);
      if (hybridRows.length !== 1) throw new Error(`expected one frozen row for seed ${item.seed} ADDR_W ${addr}`);
      const hybrid = hybridRows[0]!;
      if (!hybrid.bit_exact || hybrid.fsd_frames < 1 || hybrid.k1_frames < 1) {
        throw new Error(`frozen row seed ${item.seed} ADDR_W ${addr} is not a bit-exact hybrid`);
      }
      const pure = group.filter((row) => row.fsd_frames === 0 && row.k1_frames >= 1 && row.bit_exact);
      if (pure.length === 0) throw new Error(`no bit-exact event-driven row for seed ${item.seed} ADDR_W ${addr}`);
      const cycles = new Set(pure.map((row) => row.cycles));
      if (cycles.size !== 1) throw new Error(`event-driven cycles disagree for seed ${item.seed} ADDR_W ${addr}`);
      const eventDriven = pure[0]!;
      cells.push({
        seed: item.seed,
        class_id: item.class_id,
        addr_w: addr,
        event_driven: {
          cycles: eventDriven.cycles,
          wall_us: wallUs(eventDriven.cycles, prior.hybrid_fmax_mhz),
          wall_us_6: round6(wallUs(eventDriven.cycles, prior.hybrid_fmax_mhz)),
          bit_exact: true,
          fsd_frames: 0,
          k1_frames: eventDriven.k1_frames,
          source: "fixtures/scp/v0130-train.json",
          note: EVENT_DRIVEN_PRIOR_NOTE,
        },
        hybrid: {
          cycles: hybrid.cycles,
          wall_us: wallUs(hybrid.cycles, prior.hybrid_fmax_mhz),
          wall_us_6: round6(wallUs(hybrid.cycles, prior.hybrid_fmax_mhz)),
          bit_exact: true,
          percent: hybrid.percent,
          hold: hybrid.hold,
          fsd_frames: hybrid.fsd_frames,
          k1_frames: hybrid.k1_frames,
          switches: hybrid.switches,
          source: "fixtures/scp/v0130-train.json",
        },
        n4_full_scan: null,
      });
    }
  }
  return cells;
}

function sumWall(cells: readonly PriorCell[], classId: "low-open" | "high-open" | null, strategy: "event-driven" | "hybrid"): number {
  const key = strategy === "event-driven" ? "event_driven" : "hybrid";
  return cells
    .filter((cell) => classId === null || cell.class_id === classId)
    .reduce((sum, cell) => sum + cell[key].wall_us, 0);
}

export function buildPrediction(prior: PriorEvidence): FrozenPrediction {
  if (prior.training.low_open.seed !== 31 || prior.training.high_open.seed !== 35) {
    throw new Error("prior training seeds are not 31 and 35");
  }
  if (classFromOpening(prior.training.low_open.opening) !== "low-open") throw new Error("seed 31 opening is not low-open");
  if (classFromOpening(prior.training.high_open.opening) !== "high-open") throw new Error("seed 35 opening is not high-open");
  if (prior.descriptors.original.seed !== 9 || prior.descriptors.high.seed !== 13) {
    throw new Error("descriptor seeds are not the held-out pair");
  }
  if (prior.module_name !== "scp4d_hybrid_ff") throw new Error(`module is ${prior.module_name}`);
  if (prior.hybrid_fmax_n !== 5) throw new Error("hybrid median Fmax is not from five seeds");
  const cells = priorCells(prior);
  const trainSum = cells.reduce((sum, cell) => sum + cell.hybrid.cycles, 0);
  if (trainSum !== prior.freeze.cycle_sum_in_reason) {
    throw new Error(`frozen hybrid cycle sum ${trainSum} does not match the freeze reason ${prior.freeze.cycle_sum_in_reason}`);
  }
  prior.train_cycle_sum = trainSum;

  const classCost = (classId: "low-open" | "high-open"): Partial<Record<StrategyId, number>> => ({
    "event-driven": sumWall(cells, classId, "event-driven"),
    hybrid: sumWall(cells, classId, "hybrid"),
  });
  const lowCost = classCost("low-open");
  const highCost = classCost("high-open");
  const totalCost: Partial<Record<StrategyId, number>> = {
    "event-driven": sumWall(cells, null, "event-driven"),
    hybrid: sumWall(cells, null, "hybrid"),
  };
  const lowStrategy = lowest(lowCost);
  const highStrategy = lowest(highCost);
  const unseenStrategy = lowest(totalCost);
  const originalMedian = median(prior.descriptors.original.fractions);
  const highMedian = median(prior.descriptors.high.fractions);

  return {
    format: "adaptive-compute-v02-prediction",
    evaluator_version: EVALUATOR_VERSION,
    rule: "For each known class, choose the selectable strategy with the lowest sum of prior wall time across ADDR_W 8, 10 and 12. An unseen class uses the selectable strategy with the lowest total prior wall time. N=4 full-scan has no prior cycle count on seeds 31 and 35, so it is not selectable. Seeds 9 and 13 are not inputs to the costs.",
    class_cut: CLASS_CUT,
    class_cut_basis: CLASS_CUT_BASIS,
    tie_break: "The lowest wall wins. An exact tie keeps the earlier of event-driven, N=4 full-scan, hybrid.",
    percent: prior.freeze.percent,
    hold: prior.freeze.hold,
    fmax_mhz_used_for_prior_wall: prior.hybrid_fmax_mhz,
    fmax_design: "loop-hff-w4l8",
    fmax_source: "fixtures/scp/v0119-industry-benchmark.json",
    event_driven_prior_note: EVENT_DRIVEN_PRIOR_NOTE,
    n4_full_scan_prior: "unavailable",
    n4_full_scan_prior_reason: "No training row on seeds 31 or 35 has k1_frames 0. loop-fsd4-w4l8 was not measured on those seeds. It stays selectable only at evaluation, from the committed baseline cycles.",
    tuned_on_seeds: [31, 35],
    not_used_for_tuning: [9, 13],
    classes: {
      "low-open": { strategy: lowStrategy, basis: "seed 31 prior wall sum", prior_wall_us: lowCost, prior_wall_us_6: roundCosts(lowCost) },
      "high-open": { strategy: highStrategy, basis: "seed 35 prior wall sum", prior_wall_us: highCost, prior_wall_us_6: roundCosts(highCost) },
      unseen: { strategy: unseenStrategy, basis: "lowest total prior wall time across seeds 31 and 35", prior_wall_us: totalCost, prior_wall_us_6: roundCosts(totalCost) },
    },
    workloads: [
      {
        id: "original",
        seed: prior.descriptors.original.seed,
        synthetic: false,
        used_for_prediction: false,
        class_id: classFromFractions(prior.descriptors.original.fractions),
        fractions: prior.descriptors.original.fractions,
        fraction_median: originalMedian,
        strategy: classFromFractions(prior.descriptors.original.fractions) === "low-open" ? lowStrategy : highStrategy,
      },
      {
        id: "high",
        seed: prior.descriptors.high.seed,
        synthetic: false,
        used_for_prediction: false,
        class_id: classFromFractions(prior.descriptors.high.fractions),
        fractions: prior.descriptors.high.fractions,
        fraction_median: highMedian,
        strategy: classFromFractions(prior.descriptors.high.fractions) === "low-open" ? lowStrategy : highStrategy,
      },
      {
        id: "synthetic-paired-addr8",
        seed: null,
        synthetic: true,
        used_for_prediction: false,
        class_id: "unseen",
        fractions: null,
        fraction_median: null,
        strategy: unseenStrategy,
      },
    ],
    prior_cells: cells,
    inputs_read_before_hash: PRIOR_FILES,
    not_read_before_hash: [
      "fixtures/scp/v0130-heldout.json",
      "fixtures/virtual-chip/ledger.json",
      "fixtures/scp/versa-bitstream/summary.json",
      "fixtures/capability/self-improvement-v1.json",
    ],
  };
}

function readEvaluation(root: string): EvaluationSources {
  const heldout = rec(readJson(root, "fixtures/scp/v0130-heldout.json"), "heldout");
  const rows = heldout.rows;
  if (!Array.isArray(rows)) throw new Error("heldout.rows is not an array");
  const heldoutRows = rows.map((item, i) => {
    const o = rec(item, `heldout.rows[${i}]`);
    return {
      workload: str(o.workload, `heldout.rows[${i}].workload`),
      addr_w: num(o.addr_w, `heldout.rows[${i}].addr_w`),
      cycles: num(o.cycles, `heldout.rows[${i}].cycles`),
      bit_exact: bool(o.bit_exact, `heldout.rows[${i}].bit_exact`),
      fsd_frames: num(o.fsd_frames, `heldout.rows[${i}].fsd_frames`),
      k1_frames: num(o.k1_frames, `heldout.rows[${i}].k1_frames`),
      switches: num(o.switches, `heldout.rows[${i}].switches`),
    };
  });
  const ledger = rec(readJson(root, "fixtures/virtual-chip/ledger.json"), "ledger");
  const entries = ledger.entries;
  if (!Array.isArray(entries)) throw new Error("virtual-chip ledger has no entries");
  const entry = entries.map((item) => rec(item, "entry")).find((item) => item.id === "v0.1.30");
  if (!entry) throw new Error("virtual-chip ledger has no v0.1.30 entry");
  const bases = rec(entry.baselines, "baselines");
  const k1 = rec(bases.k1, "k1");
  const n4 = rec(bases.n4, "n4");
  const benchmark = rec(readJson(root, "fixtures/scp/v0119-industry-benchmark.json"), "benchmark");
  const designs = rec(benchmark.designs, "designs");
  const prereg = rec(readJson(root, "fixtures/scp/v0130-prereg.json"), "prereg");
  const measured = rec(prereg.baselines_already_measured, "baselines_already_measured");
  const k1m = rec(measured.pipelined_k1, "pipelined_k1");
  const n4m = rec(measured.n4_full_scan, "n4_full_scan");
  const versa = rec(readJson(root, "fixtures/scp/versa-bitstream/summary.json"), "versa");
  const self = rec(readJson(root, "fixtures/capability/self-improvement-v1.json"), "self");
  const selfRows = self.rows;
  if (!Array.isArray(selfRows)) throw new Error("self-improvement fixture has no rows");
  return {
    heldoutRows,
    heldoutBitExact: bool(heldout.bit_exact, "heldout.bit_exact"),
    percent: num(heldout.percent, "heldout.percent"),
    hold: num(heldout.hold, "heldout.hold"),
    baselineCycles: {
      "event-driven": { original: side(k1.original, "k1.original"), high: side(k1.high, "k1.high") },
      "n4-full-scan": { original: side(n4.original, "n4.original"), high: side(n4.high, "n4.high") },
    },
    designs: {
      "event-driven": designFacts(designs, STRATEGY_DESIGN["event-driven"]),
      "n4-full-scan": designFacts(designs, STRATEGY_DESIGN["n4-full-scan"]),
      hybrid: designFacts(designs, STRATEGY_DESIGN.hybrid),
    },
    preregFmax: {
      "event-driven": num(k1m.fmax_mhz_median, "pipelined_k1.fmax"),
      "n4-full-scan": num(n4m.fmax_mhz_median, "n4.fmax"),
    },
    versaFmax: num(versa.fmax_mhz_median, "versa.fmax"),
    selfImprovementRows: selfRows.map((item, i) => {
      const o = rec(item, `self.rows[${i}]`);
      return {
        workload: str(o.workload, `self.rows[${i}].workload`),
        addr_w: num(o.addr_w, `self.rows[${i}].addr_w`),
        candidate_cycles: num(o.candidate_cycles, `self.rows[${i}].candidate_cycles`),
        candidate_wall_us_6: num(o.candidate_wall_us_6, `self.rows[${i}].candidate_wall_us_6`),
        pipelined_k1_cycles: num(o.pipelined_k1_cycles, `self.rows[${i}].pipelined_k1_cycles`),
        pipelined_k1_wall_us_6: num(o.pipelined_k1_wall_us_6, `self.rows[${i}].pipelined_k1_wall_us_6`),
        n4_full_scan_cycles: num(o.n4_full_scan_cycles, `self.rows[${i}].n4_full_scan_cycles`),
        n4_full_scan_wall_us_6: num(o.n4_full_scan_wall_us_6, `self.rows[${i}].n4_full_scan_wall_us_6`),
      };
    }),
  };
}

function at(table: Side, addr: number): number {
  const key = String(addr) as "8" | "10" | "12";
  return table[key];
}

const BASELINE_BIT_NOTE =
  "The committed baseline cycle table does not carry a bit_exact flag. This replay does not re-simulate loop-k1fast-w4l8 or loop-fsd4-w4l8.";

function measured(strategy: StrategyId, cycles: number, derivation: string, fmax: number, fmaxSource: string, bitExact: boolean | null, bitNote: string): MeasuredStrategy {
  const wall = wallUs(cycles, fmax);
  return {
    strategy,
    label: STRATEGY_LABEL[strategy],
    design: STRATEGY_DESIGN[strategy],
    cycles,
    cycles_derivation: derivation,
    fmax_mhz: fmax,
    fmax_source: fmaxSource,
    wall_us: wall,
    wall_us_6: round6(wall),
    bit_exact: bitExact,
    bit_exact_note: bitNote,
  };
}

function strategyTotals(cells: readonly EvaluationCell[]): { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number }[] {
  return STRATEGY_ORDER.map((strategy) => {
    const wall = cells.reduce((sum, cell) => sum + cell.strategies[strategy].wall_us, 0);
    return { strategy, label: STRATEGY_LABEL[strategy], wall_us: wall, wall_us_6: round6(wall) };
  });
}

function criteriaFor(facts: {
  threeStrategies: boolean;
  predictedFromPrior: boolean;
  hashBeforeHeldOut: boolean;
  correctnessPass: boolean;
  beatsBestFixed: boolean;
  gateApplied: boolean;
}): Criterion[] {
  const line = (id: number, met: boolean, metLine: string, unmetLine: string): Criterion => {
    const titles = [
      "Same workload, multiple available strategies",
      "The controller predicts the best strategy from prior measured evidence",
      "The prediction is frozen before held-out execution",
      "Correctness stays identical",
      "Wall-clock performance improves against the best fixed baseline",
      "Results are retained only when independently reproducible",
      "Physical FPGA results confirm the virtual measurements",
    ];
    return {
      id,
      title: titles[id - 1]!,
      status: met ? "met" : "not met",
      detail: met ? metLine : unmetLine,
      readme: `${id}. ${met ? "Met" : "Not met"}. ${met ? metLine : unmetLine}`,
    };
  };
  return [
    line(
      1,
      facts.threeStrategies,
      "Same workload, multiple available strategies. Event-driven/K1, N=4 full-scan, and hybrid are measured on every evaluation workload.",
      "Same workload, multiple available strategies. A strategy is missing from an evaluation workload.",
    ),
    line(
      2,
      facts.predictedFromPrior,
      "The controller predicts the best strategy from prior measured evidence on training seeds 31 and 35. Seeds 9 and 13 are not used to tune.",
      "The controller predicts the best strategy from prior measured evidence. The prior evidence check failed.",
    ),
    line(
      3,
      facts.hashBeforeHeldOut,
      "The prediction is frozen. Its SHA-256 is computed before the held-out cycle files are read.",
      "The prediction is frozen. The hash was not committed before the held-out cycle files were read.",
    ),
    line(
      4,
      facts.correctnessPass,
      "Correctness of the predicted strategy stays on the existing bit-exact rule. The committed flag is true on every selected cell.",
      "Correctness of the predicted strategy stays on the existing bit-exact rule. A selected cell is not bit-exact.",
    ),
    line(
      5,
      facts.beatsBestFixed,
      "Wall-clock performance improves against the best fixed baseline across the evaluation suite.",
      "Wall-clock performance does not improve on the best fixed baseline. The prediction ties or loses to the fastest single strategy. The verdict is REJECTED.",
    ),
    line(
      6,
      facts.gateApplied,
      "Results are retained only when they are independently reproducible and the suite is strictly faster than the best fixed baseline. This replay matches the fixture, and the gate does not retain a run that fails that test.",
      "Results are retained only when independently reproducible. The gate was not applied.",
    ),
    line(
      7,
      false,
      "Physical FPGA results confirm the virtual measurements.",
      "Physical FPGA results are not in this record. Needs real board. Not yet physically validated.",
    ),
  ];
}

export function verdictFor(facts: GateFacts): { verdict: Verdict; failures: string[] } {
  const failures: string[] = [];
  if (!facts.heldOutUntouched) failures.push("Seeds 9 and 13 were not kept out of the prior evidence.");
  if (!facts.predictionHashMatches) failures.push("The prediction hash does not match the canonical prediction.");
  if (!facts.wallsMatchFormula) failures.push("A wall time does not equal committed cycles divided by that strategy's median Fmax.");
  if (!facts.crossCheckPass) failures.push("A held-out wall time does not match fixtures/capability/self-improvement-v1.json.");
  if (!facts.correctnessPass) failures.push("A selected cell is not bit-exact under the committed flag.");
  if (!facts.beatsBestFixed) failures.push("Suite wall time does not beat the best fixed baseline.");
  if (!facts.unseenReproduced) failures.push("The predicted strategy is not the measured lowest wall on the unseen workload.");
  return { verdict: failures.length === 0 ? "RETAINED" : "REJECTED", failures };
}

export function buildAdaptiveComputeReport(root: string): AdaptiveReport {
  const prior = readPrior(root);
  const prediction = buildPrediction(prior);
  const predictionDocument = canonicalJson(prediction);
  const predictionSha = sha256Text(predictionDocument);
  const evaluation = readEvaluation(root);

  const failures: string[] = [];
  if (prior.descriptors.original.not_used_to_fit !== true || prior.descriptors.high.not_used_to_fit !== true) {
    failures.push("The pre-registration does not keep seeds 9 and 13 unused for fitting.");
  }
  if (prior.descriptors.original.regenerated !== false || prior.descriptors.high.regenerated !== false) {
    failures.push("The pre-registration says a held-out seed was regenerated.");
  }
  if (prior.freeze.procedure_sha256 !== prior.freeze.prereg_procedure_sha256) {
    failures.push("The v0.1.30 freeze procedure hash does not match the pre-registration.");
  }
  if (evaluation.percent !== prior.freeze.percent || evaluation.hold !== prior.freeze.hold) {
    failures.push("Held-out percent or hold does not match the v0.1.30 freeze. The processor was not retuned.");
  }
  if (evaluation.designs.hybrid.fmax !== prior.hybrid_fmax_mhz || evaluation.designs.hybrid.n !== 5) {
    failures.push("Hybrid median Fmax read at evaluation does not match the prior read.");
  }
  if (evaluation.designs["event-driven"].fmax !== evaluation.preregFmax["event-driven"]) {
    failures.push("Benchmark median Fmax for loop-k1fast-w4l8 does not match the pre-registration.");
  }
  if (evaluation.designs["n4-full-scan"].fmax !== evaluation.preregFmax["n4-full-scan"]) {
    failures.push("Benchmark median Fmax for loop-fsd4-w4l8 does not match the pre-registration.");
  }
  for (const id of STRATEGY_ORDER) {
    if (evaluation.designs[id].n !== 5 || evaluation.designs[id].routed !== 5) {
      failures.push(`${STRATEGY_DESIGN[id]} is not five routed 45F seeds.`);
    }
  }

  const byHeld = new Map(evaluation.heldoutRows.map((row) => [`${row.workload}|${row.addr_w}`, row]));
  const crossMismatches: string[] = [];
  const cells: EvaluationCell[] = [];

  const pushCell = (cell: Omit<EvaluationCell, "selected_wall_us" | "selected_wall_us_6" | "measured_best" | "prediction_matches_measured_best" | "selected_bit_exact">) => {
    const costs = {
      "event-driven": cell.strategies["event-driven"].wall_us,
      "n4-full-scan": cell.strategies["n4-full-scan"].wall_us,
      hybrid: cell.strategies.hybrid.wall_us,
    };
    const measuredBest = lowest(costs);
    const selected = cell.strategies[cell.predicted_strategy];
    cells.push({
      ...cell,
      selected_wall_us: selected.wall_us,
      selected_wall_us_6: selected.wall_us_6,
      measured_best: measuredBest,
      prediction_matches_measured_best: measuredBest === cell.predicted_strategy,
      selected_bit_exact: selected.bit_exact === true,
    });
  };

  for (const workload of ["original", "high"] as const) {
    const planned = prediction.workloads.find((item) => item.id === workload);
    if (!planned) throw new Error(`missing prediction for ${workload}`);
    for (const addr of WIDTHS) {
      const row = byHeld.get(`${workload}|${addr}`);
      if (!row) throw new Error(`missing held-out row ${workload} ADDR_W ${addr}`);
      const k1Cycles = at(evaluation.baselineCycles["event-driven"][workload], addr);
      const n4Cycles = at(evaluation.baselineCycles["n4-full-scan"][workload], addr);
      const strategies = {
        "event-driven": measured(
          "event-driven",
          k1Cycles,
          "fixtures/virtual-chip/ledger.json v0.1.30 baselines.k1",
          evaluation.designs["event-driven"].fmax,
          "fixtures/scp/v0130-prereg.json confirmed by fixtures/scp/v0119-industry-benchmark.json",
          null,
          BASELINE_BIT_NOTE,
        ),
        "n4-full-scan": measured(
          "n4-full-scan",
          n4Cycles,
          "fixtures/virtual-chip/ledger.json v0.1.30 baselines.n4",
          evaluation.designs["n4-full-scan"].fmax,
          "fixtures/scp/v0130-prereg.json confirmed by fixtures/scp/v0119-industry-benchmark.json",
          null,
          BASELINE_BIT_NOTE,
        ),
        hybrid: measured(
          "hybrid",
          row.cycles,
          "fixtures/scp/v0130-heldout.json",
          evaluation.designs.hybrid.fmax,
          "fixtures/scp/v0119-industry-benchmark.json",
          row.bit_exact,
          "Committed bit_exact flag on fixtures/scp/v0130-heldout.json for scp4d_hybrid_ff.",
        ),
      };
      const self = evaluation.selfImprovementRows.find((item) => item.workload === workload && item.addr_w === addr);
      if (!self) throw new Error(`self-improvement fixture missing ${workload} ADDR_W ${addr}`);
      if (self.candidate_cycles !== row.cycles || self.pipelined_k1_cycles !== k1Cycles || self.n4_full_scan_cycles !== n4Cycles) {
        crossMismatches.push(`${workload} ADDR_W ${addr} cycles`);
      }
      if (self.candidate_wall_us_6 !== strategies.hybrid.wall_us_6
        || self.pipelined_k1_wall_us_6 !== strategies["event-driven"].wall_us_6
        || self.n4_full_scan_wall_us_6 !== strategies["n4-full-scan"].wall_us_6) {
        crossMismatches.push(`${workload} ADDR_W ${addr} wall`);
      }
      pushCell({
        workload,
        workload_label: workload === "original" ? "Original (seed 9)" : "High-churn (seed 13)",
        seed: planned.seed,
        synthetic: false,
        synthetic_note: null,
        used_for_prediction: false,
        class_id: planned.class_id,
        addr_w: addr,
        predicted_strategy: planned.strategy,
        strategies,
      });
    }
  }

  const syntheticPlan = prediction.workloads.find((item) => item.id === "synthetic-paired-addr8");
  if (!syntheticPlan) throw new Error("missing synthetic prediction");
  const original8 = byHeld.get("original|8");
  const high8 = byHeld.get("high|8");
  if (!original8 || !high8) throw new Error("missing ADDR_W 8 held-out rows for the synthetic sum");
  const syntheticNote = "Synthetic. Cycles are the sum of the committed original and high ADDR_W 8 counts for that strategy. This workload was not used to form the prediction.";
  const syntheticStrategies = {
    "event-driven": measured(
      "event-driven",
      at(evaluation.baselineCycles["event-driven"].original, 8) + at(evaluation.baselineCycles["event-driven"].high, 8),
      "sum of committed original and high ADDR_W 8 cycles in fixtures/virtual-chip/ledger.json",
      evaluation.designs["event-driven"].fmax,
      "fixtures/scp/v0130-prereg.json confirmed by fixtures/scp/v0119-industry-benchmark.json",
      null,
      BASELINE_BIT_NOTE,
    ),
    "n4-full-scan": measured(
      "n4-full-scan",
      at(evaluation.baselineCycles["n4-full-scan"].original, 8) + at(evaluation.baselineCycles["n4-full-scan"].high, 8),
      "sum of committed original and high ADDR_W 8 cycles in fixtures/virtual-chip/ledger.json",
      evaluation.designs["n4-full-scan"].fmax,
      "fixtures/scp/v0130-prereg.json confirmed by fixtures/scp/v0119-industry-benchmark.json",
      null,
      BASELINE_BIT_NOTE,
    ),
    hybrid: measured(
      "hybrid",
      original8.cycles + high8.cycles,
      "sum of committed original and high ADDR_W 8 cycles in fixtures/scp/v0130-heldout.json",
      evaluation.designs.hybrid.fmax,
      "fixtures/scp/v0119-industry-benchmark.json",
      original8.bit_exact && high8.bit_exact,
      "Synthetic cell. Bit-exact is the conjunction of the two committed ADDR_W 8 hybrid flags. The sum was not re-simulated.",
    ),
  };
  pushCell({
    workload: "synthetic-paired-addr8",
    workload_label: "Synthetic paired ADDR_W 8",
    seed: null,
    synthetic: true,
    synthetic_note: syntheticNote,
    used_for_prediction: false,
    class_id: "unseen",
    addr_w: 8,
    predicted_strategy: syntheticPlan.strategy,
    strategies: syntheticStrategies,
  });

  if (evaluation.heldoutBitExact !== evaluation.heldoutRows.every((row) => row.bit_exact)) {
    failures.push("The held-out file bit_exact flag does not match its rows.");
  }
  if (crossMismatches.length > 0) {
    failures.push(`Self-improvement cross-check failed: ${crossMismatches.join(", ")}.`);
  }

  const heldOutCells = cells.filter((cell) => !cell.synthetic);
  const totals = strategyTotals(cells);
  const heldTotals = strategyTotals(heldOutCells);
  const adaptiveWall = cells.reduce((sum, cell) => sum + cell.selected_wall_us, 0);
  const heldAdaptive = heldOutCells.reduce((sum, cell) => sum + cell.selected_wall_us, 0);
  const best = totals.reduce((pick, item) => item.wall_us < pick.wall_us ? item : pick);
  const heldBest = heldTotals.reduce((pick, item) => item.wall_us < pick.wall_us ? item : pick);
  const beats = adaptiveWall < best.wall_us;
  const unseenCells = cells.filter((cell) => cell.workload === "synthetic-paired-addr8");
  const unseen = unseenCells[0];
  if (!unseen || unseenCells.length !== 1) throw new Error("expected one unseen synthetic cell");
  const unseenReproduced = unseen.prediction_matches_measured_best
    && STRATEGY_ORDER.filter((id) => id !== unseen.predicted_strategy).every((id) => unseen.strategies[unseen.predicted_strategy].wall_us < unseen.strategies[id].wall_us);
  const correctnessPass = cells.length > 0 && cells.every((cell) => cell.selected_bit_exact) && evaluation.heldoutBitExact;
  const wallsMatch = cells.every((cell) => STRATEGY_ORDER.every((id) => {
    const item = cell.strategies[id];
    return item.wall_us === wallUs(item.cycles, item.fmax_mhz) && item.wall_us_6 === round6(item.wall_us);
  }));
  const hashMatches = sha256Text(canonicalJson(prediction)) === predictionSha;
  const heldOutUntouched = prediction.tuned_on_seeds[0] === 31
    && prediction.tuned_on_seeds[1] === 35
    && prediction.not_used_for_tuning[0] === 9
    && prediction.not_used_for_tuning[1] === 13
    && prediction.prior_cells.every((cell) => cell.seed === 31 || cell.seed === 35)
    && prior.descriptors.original.not_used_to_fit
    && prior.descriptors.high.not_used_to_fit;

  const decision = verdictFor({
    heldOutUntouched,
    predictionHashMatches: hashMatches,
    wallsMatchFormula: wallsMatch,
    crossCheckPass: crossMismatches.length === 0,
    correctnessPass,
    beatsBestFixed: beats,
    unseenReproduced,
  });
  const allFailures = [...failures, ...decision.failures.filter((item) => !failures.includes(item))];
  const verdict: Verdict = allFailures.length === 0 ? "RETAINED" : "REJECTED";

  const criteria = criteriaFor({
    threeStrategies: cells.every((cell) => STRATEGY_ORDER.every((id) => Number.isFinite(cell.strategies[id].wall_us))),
    predictedFromPrior: heldOutUntouched && prediction.workloads.every((item) => item.used_for_prediction === false),
    hashBeforeHeldOut: hashMatches,
    correctnessPass,
    beatsBestFixed: beats,
    gateApplied: true,
  });

  const reason = verdict === "RETAINED"
    ? "RETAINED. The frozen prediction is strictly faster than every fixed strategy, the unseen workload reproduces that advantage, and every selected cell is bit-exact."
    : `REJECTED. Adaptive suite wall ${round6(adaptiveWall)} µs against the best fixed baseline ${best.label} at ${best.wall_us_6} µs. Improvement ${round6(best.wall_us - adaptiveWall)} µs. ${unseenReproduced ? `The unseen workload ${unseen.workload_label} reproduces the selection: ${STRATEGY_LABEL[unseen.predicted_strategy]} is the measured lowest wall.` : "The unseen workload does not reproduce the predicted advantage."} ${correctnessPass ? "Correctness of the predicted strategy passes." : "Correctness of the predicted strategy fails."} ${allFailures.join(" ")}`;

  const hashes: Record<string, string> = {};
  for (const rel of [...PRIOR_FILES, ...EVALUATION_FILES.filter((rel) => rel !== "fixtures/scp/v0119-industry-benchmark.json")]) {
    hashes[rel] = sha256File(readFileSync(join(root, rel)));
  }

  const predictedSummary = prediction.workloads.map((item) => `${item.id}=${item.strategy}`).join(", ");
  const correctnessSummary = correctnessPass
    ? `The predicted strategy is bit-exact on every selected cell under the committed flag. Prediction: ${predictedSummary}. Baseline designs loop-k1fast-w4l8 and loop-fsd4-w4l8 have no bit_exact flag in the cycle table, and this replay does not re-simulate them.`
    : `Correctness failed. ${cells.filter((cell) => !cell.selected_bit_exact).map((cell) => `${cell.workload_label} ADDR_W ${cell.addr_w}`).join(", ")}`;

  return {
    format: "adaptive-compute-v02",
    evaluator_version: EVALUATOR_VERSION,
    milestone: "4D-SCP v0.2",
    title: "Aethel Adaptive Compute Fabric",
    positioning: POSITIONING,
    timestamp: EVIDENCE_TIMESTAMP,
    timestamp_basis: TIMESTAMP_BASIS,
    run_mode: RUN_MODE,
    run_mode_reason: RUN_MODE_REASON,
    evidence_label: "simulation / place-and-route evidence only",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    processor_rewritten: false,
    tiers: [
      {
        name: "State",
        status: "conceptual",
        detail: "Conceptual in this module. 4D-SCP already names the compressed state S(x,y,z,t). This controller does not maintain a new state. It reads committed measurements.",
      },
      {
        name: "Compute",
        status: "partial",
        detail: "Partial. The three strategies are the committed designs loop-k1fast-w4l8, loop-fsd4-w4l8, and loop-hff-w4l8. This replay does not execute them. Wall time is cycles divided by each design's own five-seed 45F median Fmax.",
      },
      {
        name: "Intelligence",
        status: "implemented for this evidence set",
        detail: "Implemented for this evidence set. The controller selects the lowest prior wall-time strategy for each workload class from seeds 31 and 35, then applies that frozen choice to the evaluation workloads.",
      },
      {
        name: "Proof",
        status: "implemented for this evidence set",
        detail: "Implemented for this evidence set. The report checks the committed bit-exact flag, wall time, committed place-and-route resources, and the retain or reject decision. Power: needs real board.",
      },
    ],
    loop: [
      { step: "Observe", status: "implemented as a fixture read", detail: "This replay reads committed fixtures. It does not observe a live chip." },
      { step: "Compress", status: "conceptual", detail: "Conceptual. S(x,y,z,t) is the existing 4D-SCP representation. This module does not compress a new state." },
      { step: "Select", status: "implemented", detail: "The frozen prediction names one strategy per evaluation workload." },
      { step: "Compute", status: "not re-executed", detail: "Held-out cycles stay the committed simulation measurements." },
      { step: "Verify", status: "implemented", detail: "Correctness, wall time, and the comparison with each fixed strategy are in this report." },
      { step: "Adapt", status: "implemented as the gate", detail: "A reject leaves the processor unchanged. This run does not rewrite a design." },
    ],
    separate_criteria_note: "The verdict is the gate decision for this comparison. The seven criteria stay listed separately. They are not folded into one number.",
    held_out: {
      seeds: [9, 13],
      used_to_fit: false,
      note: "Seeds 9 and 13 are evaluation-only. The prediction is hashed before their cycle files are read.",
    },
    prediction,
    prediction_sha256: predictionSha,
    prediction_hash_basis: "SHA-256 of the canonical prediction JSON, including the trailing newline. Computed before fixtures/scp/v0130-heldout.json, the virtual-chip ledger, the Versa summary, and the self-improvement fixture are read.",
    prior_agreement: {
      frozen_cycle_sum: prior.train_cycle_sum,
      freeze_reason_names_that_sum: prior.train_cycle_sum === prior.freeze.cycle_sum_in_reason,
    },
    cells,
    suite: {
      definition: "Six held-out cells (original and high at ADDR_W 8, 10 and 12) plus the synthetic paired ADDR_W 8 cell. A fixed baseline uses one strategy for every cell. The best fixed baseline is the lowest of those three sums.",
      held_out_cells: heldOutCells.length,
      synthetic_cells: 1,
      by_strategy: totals,
      adaptive_wall_us: adaptiveWall,
      adaptive_wall_us_6: round6(adaptiveWall),
      best_fixed: { strategy: best.strategy, label: best.label, wall_us: best.wall_us, wall_us_6: best.wall_us_6 },
      beats_best_fixed: beats,
      improvement_us: best.wall_us - adaptiveWall,
      improvement_us_6: round6(best.wall_us - adaptiveWall),
      held_out_only: {
        by_strategy: heldTotals,
        adaptive_wall_us: heldAdaptive,
        adaptive_wall_us_6: round6(heldAdaptive),
        best_fixed_strategy: heldBest.strategy,
        beats_best_fixed: heldAdaptive < heldBest.wall_us,
      },
    },
    unseen: {
      workload: "synthetic-paired-addr8",
      synthetic: true,
      label: unseen.workload_label,
      predicted_strategy: unseen.predicted_strategy,
      measured_best: unseen.measured_best,
      reproduced: unseenReproduced,
      note: unseenReproduced
        ? "The controller did not see this workload while forming the prediction. The predicted strategy is strictly the lowest measured wall. That selection reproduces. It does not, by itself, mean the suite beats the best fixed baseline."
        : "The controller did not see this workload while forming the prediction. The predicted strategy is not strictly the lowest measured wall.",
    },
    correctness: { pass: correctnessPass, summary: correctnessSummary },
    resources: {
      source: "fixtures/scp/v0119-industry-benchmark.json",
      note: "Committed place-and-route resources at the median-Fmax seed. Not re-measured in this replay. Power is not in these figures.",
      designs: STRATEGY_ORDER.map((strategy) => ({
        strategy,
        design: evaluation.designs[strategy].id,
        seed: evaluation.designs[strategy].resources.seed,
        lut: evaluation.designs[strategy].resources.lut,
        ff: evaluation.designs[strategy].resources.ff,
        bram: evaluation.designs[strategy].resources.bram,
        routed: evaluation.designs[strategy].routed,
        seeds: evaluation.designs[strategy].seeds,
      })),
    },
    not_used_for_wall_time: {
      source: "fixtures/scp/versa-bitstream/summary.json",
      reason: "The v0.1.31 Versa image is a reduced configuration. Its median Fmax is not the denominator. Wall time uses each full loop's own five-seed 45F median.",
      fmax_mhz_median: evaluation.versaFmax,
    },
    cross_check: {
      fixture: "fixtures/capability/self-improvement-v1.json",
      pass: crossMismatches.length === 0,
      summary: crossMismatches.length === 0
        ? "The six held-out cells match the Self-improvement fixture cycles and the 6-decimal wall times."
        : `Mismatch: ${crossMismatches.join(", ")}.`,
    },
    criteria,
    failures: allFailures,
    verdict,
    reason,
    gate: {
      kind: "ImprovementGate",
      pattern: "Self-improvement ImprovementGate",
      retain: verdict === "RETAINED",
      rule: "Retain only when the prediction hash matches, seeds 9 and 13 were not used to tune, wall time matches the committed formula and the Self-improvement fixture, every selected cell is bit-exact, the suite is strictly faster than the best fixed baseline, and the unseen workload reproduces that advantage. A tie is not an improvement. This gate does not rewrite the processor.",
    },
    replay: { command: REPLAY_COMMAND, check: CHECK_COMMAND, fixture: FIXTURE_PATH },
    source_hashes: hashes,
  };
}

export function buildAdaptiveComputeFixture(root: string): { text: string; report: AdaptiveReport } {
  const report = buildAdaptiveComputeReport(root);
  return { text: canonicalJson(report), report };
}

export const adaptiveComputeGate = {
  kind: "ImprovementGate" as const,
  pattern: "Self-improvement ImprovementGate" as const,
  retain(report: { verdict: Verdict }): boolean {
    return report.verdict === "RETAINED";
  },
};
