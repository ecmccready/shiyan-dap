/**
 * Governing ratios, read from committed fixtures.
 * Every numeric input is taken from a fixture field. Nothing here writes a fixture,
 * a production route, or Level 4.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type EvidenceStatus = "MEASURED" | "INSUFFICIENT_EVIDENCE";

export type SourceRef = {
  readonly path: string;
  readonly sha256: string;
  readonly pointer: string;
  readonly body_sha256: string | null;
};

export type RatioComponent = {
  readonly id: string;
  readonly formula: string;
  readonly status: EvidenceStatus;
  readonly value: number | null;
  readonly numerator: number | null;
  readonly denominator: number | null;
  readonly unit: string;
  readonly in_primary_value: boolean;
  readonly caveat: string;
  readonly sources: readonly SourceRef[];
};

export type GoverningRatio = {
  readonly id: string;
  readonly name: string;
  readonly formula: string;
  readonly status: EvidenceStatus;
  readonly value: number | null;
  readonly numerator: number | null;
  readonly denominator: number | null;
  readonly unit: string;
  readonly caveat: string;
  readonly sources: readonly SourceRef[];
  readonly components: readonly RatioComponent[];
};

type Loaded = {
  readonly path: string;
  readonly sha256: string;
  readonly bodySha: string | null;
  readonly json: unknown;
};

const V03 = "fixtures/capability/adaptive-compute-v03.json";
const CELL = "fixtures/capability/tetrahedral-cell-v1.json";
const L2 = "fixtures/capability/tetrahedral-cluster-l2-v1.json";
const L3 = "fixtures/capability/tetrahedral-cluster-l3-v1.json";
const V1 = "fixtures/capability/tetrahedral-adaptive-v1.json";
const V2 = "fixtures/capability/tetrahedral-adaptive-v2.json";
const V3 = "fixtures/capability/tetrahedral-adaptive-v3.json";
const HYBRID = "fixtures/capability/hybrid-addrw12-fix-v1.json";
const TRANSFER_V1 = "fixtures/capability/transfer-silicon-to-robotics-v1.json";
const TRANSFER_V2 = "fixtures/capability/transfer-silicon-to-robotics-v2.json";
const FEATURE = "fixtures/capability/transfer-feature-selected-v1.json";
const DISCOVERY = "fixtures/capability/adaptive-model-discovery-v1.json";
const GRAPH = "fixtures/capability/experience-graph-snapshot.json";

const REUSE_KEYS = ["reused_experience", "new_work", "reused_vs_new", "experience_reused", "reused_count", "new_work_count"];

function load(root: string, path: string): Loaded {
  const bytes = readFileSync(join(root, path));
  const text = bytes.toString("utf8");
  const json: unknown = JSON.parse(text);
  const bodySha = typeof json === "object" && json !== null && "fixture_sha256" in json && typeof json.fixture_sha256 === "string"
    ? json.fixture_sha256
    : typeof json === "object" && json !== null && "snapshot_sha256" in json && typeof json.snapshot_sha256 === "string"
      ? json.snapshot_sha256
      : null;
  return { path, sha256: createHash("sha256").update(bytes).digest("hex"), bodySha, json };
}

function at(value: unknown, pointer: string): unknown {
  let cur = value;
  for (const part of pointer.split(".")) {
    if (cur === null || typeof cur !== "object" || Array.isArray(cur) || !(part in cur)) {
      throw new Error(`missing ${pointer}`);
    }
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function num(loaded: Loaded, pointer: string): number {
  const value = at(loaded.json, pointer);
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${loaded.path} ${pointer} is not a finite number`);
  return value;
}

function str(loaded: Loaded, pointer: string): string {
  const value = at(loaded.json, pointer);
  if (typeof value !== "string") throw new Error(`${loaded.path} ${pointer} is not a string`);
  return value;
}

function list(loaded: Loaded, pointer: string): unknown[] {
  const value = at(loaded.json, pointer);
  if (!Array.isArray(value)) throw new Error(`${loaded.path} ${pointer} is not an array`);
  return value;
}

function source(loaded: Loaded, pointer: string): SourceRef {
  return { path: loaded.path, sha256: loaded.sha256, pointer, body_sha256: loaded.bodySha };
}

function divide(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return numerator / denominator;
}

function component(input: RatioComponent): RatioComponent {
  return input;
}

function measured(id: string, formula: string, numerator: number, denominator: number, unit: string, caveat: string, sources: readonly SourceRef[], inPrimary = false): RatioComponent {
  return component({
    id,
    formula,
    status: "MEASURED",
    value: divide(numerator, denominator),
    numerator,
    denominator,
    unit,
    in_primary_value: inPrimary,
    caveat,
    sources,
  });
}

function insufficient(id: string, formula: string, unit: string, caveat: string, sources: readonly SourceRef[]): RatioComponent {
  return component({
    id,
    formula,
    status: "INSUFFICIENT_EVIDENCE",
    value: null,
    numerator: null,
    denominator: null,
    unit,
    in_primary_value: false,
    caveat,
    sources,
  });
}

function findReuseKeys(value: unknown, found: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) findReuseKeys(item, found);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (REUSE_KEYS.includes(key) && typeof child === "number") found.push(key);
      findReuseKeys(child, found);
    }
  }
}

function countBitExact(cells: unknown[], selectedOnly: boolean): { verified: number; total: number } {
  let verified = 0;
  for (const cell of cells) {
    if (cell === null || typeof cell !== "object") throw new Error("cell is not an object");
    const row = cell as Record<string, unknown>;
    const strategies = row.strategies;
    if (strategies === null || typeof strategies !== "object") throw new Error("cell strategies missing");
    const names = selectedOnly ? [row.predicted_strategy] : Object.keys(strategies);
    for (const name of names) {
      if (typeof name !== "string") throw new Error("strategy name missing");
      const strategy = (strategies as Record<string, unknown>)[name];
      if (strategy === null || typeof strategy !== "object" || typeof (strategy as { bit_exact?: unknown }).bit_exact !== "boolean") {
        throw new Error("bit_exact missing");
      }
      if ((strategy as { bit_exact: boolean }).bit_exact) verified += 1;
    }
  }
  const total = selectedOnly ? cells.length : cells.reduce((sum: number, cell) => {
    const strategies = (cell as { strategies: Record<string, unknown> }).strategies;
    return sum + Object.keys(strategies).length;
  }, 0);
  return { verified, total };
}

function seedVerified(seed: unknown, pass: boolean): { verified: number; total: number } {
  if (seed === null || typeof seed !== "object" || typeof (seed as { seed?: unknown }).seed !== "number") {
    throw new Error("transfer seed row is missing seed");
  }
  return { verified: pass ? 1 : 0, total: 1 };
}

export function buildGoverningRatios(root: string): readonly GoverningRatio[] {
  const v03 = load(root, V03);
  const cell = load(root, CELL);
  const l2 = load(root, L2);
  const l3 = load(root, L3);
  const adaptiveV1 = load(root, V1);
  const adaptiveV2 = load(root, V2);
  const adaptiveV3 = load(root, V3);
  const hybrid = load(root, HYBRID);
  const transferV1 = load(root, TRANSFER_V1);
  const transferV2 = load(root, TRANSFER_V2);
  const feature = load(root, FEATURE);
  const discovery = load(root, DISCOVERY);
  const graph = load(root, GRAPH);

  const siliconImprovement = num(v03, "suite.improvement_us");
  const siliconBaseline = num(v03, "suite.best_fixed.wall_us");
  const siliconAdaptive = num(v03, "suite.adaptive_wall_us");
  if (Math.abs(siliconBaseline - siliconAdaptive - siliconImprovement) > 1e-9) {
    throw new Error("v0.3 improvement_us does not equal best fixed wall time minus adaptive wall time");
  }
  if (str(v03, "power") !== "needs real board") throw new Error("v0.3 power drifted");

  const v3Tasks = num(adaptiveV3, "adaptive_v3.tasks");
  const v3Verified = num(adaptiveV3, "adaptive_v3.verified_useful_outcomes");
  const v3Ops = num(adaptiveV3, "adaptive_v3.sequential_total_operations");
  const v3Base = num(adaptiveV3, "adaptive_v3.base_operations");
  const v3Verification = num(adaptiveV3, "adaptive_v3.verification_operations");
  const v3Coordination = num(adaptiveV3, "adaptive_v3.coordination_operations");
  if (v3Base + v3Verification + v3Coordination !== v3Ops) throw new Error("Adaptive v3 sequential total drifted");
  const l1Verified = num(adaptiveV3, "fixed_level_1.verified_useful_outcomes");
  const l1Ops = num(adaptiveV3, "fixed_level_1.sequential_total_operations");
  const l1Critical = num(adaptiveV3, "fixed_level_1.modeled_parallel_critical_path_operations");
  const l2Verified = num(adaptiveV3, "fixed_level_2.verified_useful_outcomes");
  const l2Ops = num(adaptiveV3, "fixed_level_2.sequential_total_operations");
  const l2Coordination = num(adaptiveV3, "fixed_level_2.coordination_operations");
  const l2Critical = num(adaptiveV3, "fixed_level_2.modeled_parallel_critical_path_operations");
  const l3VerifiedV3 = num(adaptiveV3, "fixed_level_3.verified_useful_outcomes");
  const l3CoordinationV3 = num(adaptiveV3, "fixed_level_3.coordination_operations");
  if (list(adaptiveV3, "traces").length !== v3Tasks) throw new Error("Adaptive v3 trace count drifted");
  if (num(adaptiveV3, "acquisition_gate.met_count") !== 0 || num(adaptiveV3, "acquisition_gate.condition_count") !== 5) {
    throw new Error("Adaptive v3 acquisition gate drifted");
  }

  const silicon = measured(
    "silicon_v03_wall_time",
    "suite.improvement_us / suite.best_fixed.wall_us",
    siliconImprovement,
    siliconBaseline,
    "hardware-simulation microseconds / hardware-simulation microseconds",
    "Icarus host cycles divided by the committed median Fmax. The published six-decimal figures are suite.improvement_us_6 and suite.best_fixed.wall_us_6. This ratio uses the unrounded fields. It is not a software operation count and it is not economic value. Power needs a real board.",
    [source(v03, "suite.improvement_us"), source(v03, "suite.best_fixed.wall_us")],
    true,
  );
  const softwareGain = measured(
    "adaptive_v3_extra_verified_per_extra_sequential_op",
    "(adaptive_v3.verified_useful_outcomes - fixed_level_1.verified_useful_outcomes) / (adaptive_v3.sequential_total_operations - fixed_level_1.sequential_total_operations)",
    v3Verified - l1Verified,
    v3Ops - l1Ops,
    "verified useful outcomes / additional sequential operation",
    "Software operation counts on the Adaptive v3 suite. Not hardware-simulation microseconds. Not economic value. Fixed Level 1 is the lower-depth column in the same fixture.",
    [source(adaptiveV3, "adaptive_v3.verified_useful_outcomes"), source(adaptiveV3, "fixed_level_1.verified_useful_outcomes"), source(adaptiveV3, "adaptive_v3.sequential_total_operations"), source(adaptiveV3, "fixed_level_1.sequential_total_operations")],
  );
  const softwareEfficiency = measured(
    "adaptive_v3_verified_per_op_over_fixed_level_1",
    "(adaptive_v3.verified_useful_outcomes / adaptive_v3.sequential_total_operations) / (fixed_level_1.verified_useful_outcomes / fixed_level_1.sequential_total_operations)",
    v3Verified / v3Ops,
    l1Verified / l1Ops,
    "dimensionless software-operation efficiency ratio",
    "How many times higher Adaptive v3's verified outcomes per sequential operation are than Fixed Level 1 on the same suite. The stored numerator and denominator are those two rates. Not microseconds.",
    [source(adaptiveV3, "adaptive_v3.verified_useful_outcomes"), source(adaptiveV3, "adaptive_v3.sequential_total_operations"), source(adaptiveV3, "fixed_level_1.verified_useful_outcomes"), source(adaptiveV3, "fixed_level_1.sequential_total_operations")],
  );

  const outcomeSlices = outcomeComponents({
    v03, cell, l2, l3, adaptiveV1, adaptiveV2, adaptiveV3, hybrid, transferV1, transferV2, feature, discovery,
    v3Verified, v3Tasks, l1Verified, l2Verified, l3VerifiedV3,
  });
  const pooled = outcomeSlices.filter((item) => item.in_primary_value);
  const pooledVerified = pooled.reduce((sum, item) => sum + (item.numerator ?? 0), 0);
  const pooledTotal = pooled.reduce((sum, item) => sum + (item.denominator ?? 0), 0);

  const legacyExtra = num(l2, "correctness.reference_output_agreements") - num(l2, "comparison.one_cell.final_pass.reference_output_agreements");
  const legacyCoordination = num(l2, "comparison.level_2_cluster.coordination_operations");
  const legacyCriticalCut = num(l2, "comparison.one_cell.critical_path_per_cell_operations") - num(l2, "comparison.level_2_cluster.critical_path_per_cell_operations");
  const level3Extra = num(l3, "correctness.reference_output_agreements") - num(l3, "comparison.level_1.final_pass.reference_output_agreements");
  const level3Coordination = num(l3, "comparison.level_3.coordination_operations");
  const level3CriticalCut = num(l3, "comparison.level_1.critical_path_operations") - num(l3, "comparison.level_3.critical_path_per_cell_operations");
  const level31Extra = num(adaptiveV2, "continuity.fixed_level_3_1.verified_useful_outcomes") - num(adaptiveV2, "continuity.fixed_level_1.verified_useful_outcomes");
  const level31Coordination = num(adaptiveV2, "continuity.fixed_level_3_1.coordination_operations");
  const level31CriticalCut = num(adaptiveV2, "continuity.fixed_level_1.modeled_parallel_critical_path_operations") - num(adaptiveV2, "continuity.fixed_level_3_1.modeled_parallel_critical_path_operations");

  const coordinationPrimary = measured(
    "adaptive_v3_level2_extra_verified_per_coordination_op",
    "(fixed_level_2.verified_useful_outcomes - fixed_level_1.verified_useful_outcomes) / fixed_level_2.coordination_operations",
    l2Verified - l1Verified,
    l2Coordination,
    "extra verified useful outcomes / coordination operation",
    "Adaptive v3 suite. Extra outcomes are tasks Fixed Level 2 verified and Fixed Level 1 did not. Coordination operations are the Level 2 column only. Software operations, not microseconds.",
    [source(adaptiveV3, "fixed_level_2.verified_useful_outcomes"), source(adaptiveV3, "fixed_level_1.verified_useful_outcomes"), source(adaptiveV3, "fixed_level_2.coordination_operations")],
    true,
  );

  const reuseKeys: string[] = [];
  for (const loaded of [graph, transferV1, transferV2, feature]) findReuseKeys(loaded.json, reuseKeys);

  const ratios: GoverningRatio[] = [
    {
      id: "improvement_per_computation",
      name: "Improvement / computation",
      formula: silicon.formula,
      status: "MEASURED",
      value: silicon.value,
      numerator: silicon.numerator,
      denominator: silicon.denominator,
      unit: silicon.unit,
      caveat: "The parent value is the silicon v0.3 wall-time ratio only. Software operation ratios are separate components and are not added to the microseconds.",
      sources: silicon.sources,
      components: [silicon, softwareGain, softwareEfficiency],
    },
    {
      id: "verified_outcomes_per_total_outcomes",
      name: "Verified outcomes / total outcomes",
      formula: "sum of in-primary numerators / sum of in-primary denominators",
      status: "MEASURED",
      value: divide(pooledVerified, pooledTotal),
      numerator: pooledVerified,
      denominator: pooledTotal,
      unit: "verified outcomes / outcome records",
      caveat: `The parent sum counts each included suite once. Adaptive v3 Fixed Level 1's unverified tasks are the same ${v3Tasks} tasks as the adaptive column, so they stay in a component and are not added again. Discovery abstentions are steps, not cells, and stay in their own component. Robotics rejections are in the parent sum.`,
      sources: pooled.flatMap((item) => item.sources),
      components: outcomeSlices,
    },
    reuseRatio(graph, transferV1, transferV2, feature, adaptiveV2, adaptiveV3, reuseKeys),
    {
      id: "coordination_benefit_per_coordination_cost",
      name: "Coordination benefit / coordination cost",
      formula: coordinationPrimary.formula,
      status: "MEASURED",
      value: coordinationPrimary.value,
      numerator: coordinationPrimary.numerator,
      denominator: coordinationPrimary.denominator,
      unit: coordinationPrimary.unit,
      caveat: "The parent value is extra verified outcomes per Level 2 coordination operation on the Adaptive v3 suite. Critical-path reductions are separate components. They are a software model, not hardware wall time, and they are not microseconds.",
      sources: coordinationPrimary.sources,
      components: [
        coordinationPrimary,
        measured(
          "adaptive_v3_level2_critical_path_reduction_per_coordination_op",
          "(fixed_level_1.modeled_parallel_critical_path_operations - fixed_level_2.modeled_parallel_critical_path_operations) / fixed_level_2.coordination_operations",
          l1Critical - l2Critical,
          l2Coordination,
          "critical-path operations reduced / coordination operation",
          "Modeled parallel critical path on the Adaptive v3 suite. Not hardware wall time and not microseconds.",
          [source(adaptiveV3, "fixed_level_1.modeled_parallel_critical_path_operations"), source(adaptiveV3, "fixed_level_2.modeled_parallel_critical_path_operations"), source(adaptiveV3, "fixed_level_2.coordination_operations")],
        ),
        measured(
          "adaptive_v3_extra_verified_per_adaptive_coordination_op",
          "(adaptive_v3.verified_useful_outcomes - fixed_level_1.verified_useful_outcomes) / adaptive_v3.coordination_operations",
          v3Verified - l1Verified,
          v3Coordination,
          "extra verified useful outcomes / coordination operation",
          "Adaptive v3 coordination spent, against the same Fixed Level 1 baseline. Not microseconds.",
          [source(adaptiveV3, "adaptive_v3.coordination_operations")],
        ),
        measured(
          "adaptive_v3_level3_extra_verified_per_coordination_op",
          "(fixed_level_3.verified_useful_outcomes - fixed_level_1.verified_useful_outcomes) / fixed_level_3.coordination_operations",
          l3VerifiedV3 - l1Verified,
          l3CoordinationV3,
          "extra verified useful outcomes / coordination operation",
          "Fixed Level 3 on the Adaptive v3 suite. Its critical path is a separate software figure and is not used as this component's numerator.",
          [source(adaptiveV3, "fixed_level_3.verified_useful_outcomes"), source(adaptiveV3, "fixed_level_3.coordination_operations")],
        ),
        measured(
          "level2_cluster_extra_verified_per_coordination_op",
          "(level_2 correctness.reference_output_agreements - one_cell final_pass.reference_output_agreements) / level_2_cluster.coordination_operations",
          legacyExtra,
          legacyCoordination,
          "extra verified useful outcomes / coordination operation",
          "The 20-task Level 2 fixture. Both columns already agree on every task, so the extra verified count is the difference of those fields. Not the Adaptive v3 suite and not microseconds.",
          [source(l2, "correctness.reference_output_agreements"), source(l2, "comparison.one_cell.final_pass.reference_output_agreements"), source(l2, "comparison.level_2_cluster.coordination_operations")],
        ),
        measured(
          "level2_critical_path_reduction_per_coordination_op",
          "(one_cell.critical_path_per_cell_operations - level_2_cluster.critical_path_per_cell_operations) / level_2_cluster.coordination_operations",
          legacyCriticalCut,
          legacyCoordination,
          "critical-path operations reduced / coordination operation",
          "Modeled parallel critical path on the 20-task Level 2 fixture. Not hardware wall time.",
          [source(l2, "comparison.one_cell.critical_path_per_cell_operations"), source(l2, "comparison.level_2_cluster.critical_path_per_cell_operations")],
        ),
        measured(
          "level3_extra_verified_per_coordination_op",
          "(Level 3 reference_output_agreements - Level 1 final_pass.reference_output_agreements) / level_3.coordination_operations",
          level3Extra,
          level3Coordination,
          "extra verified useful outcomes / coordination operation",
          "The 20-task Level 3 fixture. Critical-path reduction is the next component and is not hardware wall time.",
          [source(l3, "correctness.reference_output_agreements"), source(l3, "comparison.level_1.final_pass.reference_output_agreements"), source(l3, "comparison.level_3.coordination_operations")],
        ),
        measured(
          "level3_critical_path_reduction_per_coordination_op",
          "(level_1.critical_path_operations - level_3.critical_path_per_cell_operations) / level_3.coordination_operations",
          level3CriticalCut,
          level3Coordination,
          "critical-path operations reduced / coordination operation",
          "This component uses the 20-task Level 3 fixture only. It is not the Adaptive v3 suite.",
          [source(l3, "comparison.level_1.critical_path_operations"), source(l3, "comparison.level_3.critical_path_per_cell_operations")],
        ),
        measured(
          "level31_extra_verified_per_coordination_op",
          "(continuity.fixed_level_3_1.verified_useful_outcomes - continuity.fixed_level_1.verified_useful_outcomes) / continuity.fixed_level_3_1.coordination_operations",
          level31Extra,
          level31Coordination,
          "extra verified useful outcomes / coordination operation",
          "Adaptive v2 continuity column, seeds 53 and 59. Level 3.1 coordination against Fixed Level 1 on that same 20-task list.",
          [source(adaptiveV2, "continuity.fixed_level_3_1.verified_useful_outcomes"), source(adaptiveV2, "continuity.fixed_level_1.verified_useful_outcomes"), source(adaptiveV2, "continuity.fixed_level_3_1.coordination_operations")],
        ),
        measured(
          "level31_critical_path_reduction_per_coordination_op",
          "(continuity.fixed_level_1.modeled_parallel_critical_path_operations - continuity.fixed_level_3_1.modeled_parallel_critical_path_operations) / continuity.fixed_level_3_1.coordination_operations",
          level31CriticalCut,
          level31Coordination,
          "critical-path operations reduced / coordination operation",
          "Modeled parallel critical path. Not hardware wall time.",
          [source(adaptiveV2, "continuity.fixed_level_1.modeled_parallel_critical_path_operations"), source(adaptiveV2, "continuity.fixed_level_3_1.modeled_parallel_critical_path_operations")],
        ),
      ],
    },
    valueRatio(cell, adaptiveV2, adaptiveV3, v3Verified, v3Ops, l1Verified, l1Ops, l2Ops),
  ];
  return ratios;
}

function outcomeComponents(input: {
  v03: Loaded;
  cell: Loaded;
  l2: Loaded;
  l3: Loaded;
  adaptiveV1: Loaded;
  adaptiveV2: Loaded;
  adaptiveV3: Loaded;
  hybrid: Loaded;
  transferV1: Loaded;
  transferV2: Loaded;
  feature: Loaded;
  discovery: Loaded;
  v3Verified: number;
  v3Tasks: number;
  l1Verified: number;
  l2Verified: number;
  l3VerifiedV3: number;
}): RatioComponent[] {
  const selected = countBitExact(list(input.v03, "cells"), true);
  const allStrategies = countBitExact(list(input.v03, "cells"), false);
  const grid = list(input.hybrid, "after_fix.cells_detail");
  let fullVerified = 0;
  let fullTotal = 0;
  let gridVerified = 0;
  let gridTotal = 0;
  for (const cell of grid) {
    if (cell === null || typeof cell !== "object") throw new Error("hybrid cell missing");
    const role = (cell as { role?: unknown }).role;
    const exact = countBitExact([cell], false);
    const cellExact = exact.verified === exact.total;
    if (role === "addrw12-full") {
      fullTotal += 1;
      if (cellExact) fullVerified += 1;
    } else if (role === "v03-grid") {
      gridTotal += 1;
      if (cellExact) gridVerified += 1;
    } else {
      throw new Error(`unexpected hybrid role ${String(role)}`);
    }
  }
  const before = list(input.hybrid, "before_fix.cases");
  let beforeVerified = 0;
  for (const row of before) {
    if (row === null || typeof row !== "object" || typeof (row as { bit_exact?: unknown }).bit_exact !== "boolean") {
      throw new Error("hybrid before-fix bit_exact missing");
    }
    if ((row as { bit_exact: boolean }).bit_exact) beforeVerified += 1;
  }
  const transfer = (loaded: Loaded, passes: (row: Record<string, unknown>) => boolean) => {
    const seeds = list(loaded, "seeds");
    let verified = 0;
    for (const seed of seeds) {
      if (seed === null || typeof seed !== "object") throw new Error("seed row missing");
      const row = seedVerified(seed, passes(seed as Record<string, unknown>));
      verified += row.verified;
    }
    return { verified, total: seeds.length };
  };
  const v1Seeds = transfer(input.transferV1, (row) => row.correctness_pass === true && row.performance_beats_baseline === true && row.safety_stop_not_increased === true);
  const v2Seeds = transfer(input.transferV2, (row) => row.correctness_pass === true && row.performance_pass === true && row.safety_not_worse === true);
  const featureSeeds = transfer(input.feature, (row) => row.correctness_pass === true && row.effect_pass === true && row.counts_not_higher === true);
  const discoveryCells = list(input.discovery, "cells");
  let abstentions = 0;
  let steps = 0;
  for (const cell of discoveryCells) {
    if (cell === null || typeof cell !== "object") throw new Error("discovery cell missing");
    const learned = (cell as { learned_selector?: unknown }).learned_selector;
    if (learned === null || typeof learned !== "object") throw new Error("learned selector missing");
    const row = learned as Record<string, unknown>;
    if (typeof row.abstentions !== "number" || typeof row.greedy_steps !== "number" || typeof row.lookback_steps !== "number") {
      throw new Error("discovery step counts missing");
    }
    abstentions += row.abstentions;
    steps += row.greedy_steps + row.lookback_steps;
  }
  const storedRate = num(input.discovery, "abstention_rate");
  const rounded = Math.round((abstentions / steps) * 1e6) / 1e6;
  if (rounded !== storedRate) throw new Error(`discovery abstention_rate ${storedRate} is not the 6-decimal rounding of ${abstentions}/${steps}`);

  const slice = (id: string, verified: number, total: number, unit: string, caveat: string, sources: readonly SourceRef[], inPrimary: boolean) =>
    measured(id, `${verified} verified / ${total} ${unit}`, verified, total, unit, caveat, sources, inPrimary);

  return [
    slice("silicon_v03_selected_cells", selected.verified, selected.total, "held-out cells", "Selected strategy bit-exact on the v0.3 held-out cells. One record per cell.", [source(input.v03, "cells")], true),
    slice("adaptive_v2_fresh", num(input.adaptiveV2, "fresh.adaptive_v2.verified_useful_outcomes"), num(input.adaptiveV2, "fresh.tasks"), "fresh tasks", "Adaptive v2 fresh seeds. Fixed depths on this same list are separate history and are not added here.", [source(input.adaptiveV2, "fresh.adaptive_v2.verified_useful_outcomes"), source(input.adaptiveV2, "fresh.tasks")], true),
    slice("adaptive_v3", input.v3Verified, input.v3Tasks, "suite tasks", "Adaptive v3 headline column. Fixed Level 1 on this same suite is reported beside this row and is not added to it.", [source(input.adaptiveV3, "adaptive_v3.verified_useful_outcomes"), source(input.adaptiveV3, "adaptive_v3.tasks")], true),
    slice("hybrid_before_fix", beforeVerified, before.length, "reproduced failure cases", "PR #62 pre-fix hybrid cases. A case counts as verified only when bit_exact is true.", [source(input.hybrid, "before_fix.cases")], true),
    slice("hybrid_addrw12_full", fullVerified, fullTotal, "ADDR_W 12 full-replacement cells", "Post-fix cells whose role is addrw12-full. A cell counts as verified only when every strategy is bit-exact. These rows are not the v0.3 held-out grid.", [source(input.hybrid, "after_fix.cells_detail")], true),
    slice("transfer_v1_seeds", v1Seeds.verified, v1Seeds.total, "fresh seeds", "A seed is verified when correctness_pass, performance_beats_baseline, and safety_stop_not_increased are all true. The fixture verdict is a separate label.", [source(input.transferV1, "seeds"), source(input.transferV1, "verdict")], true),
    slice("transfer_v2_seeds", v2Seeds.verified, v2Seeds.total, "fresh seeds", "A seed is verified when correctness_pass, performance_pass, and safety_not_worse are all true. Rejected seeds stay in the denominator.", [source(input.transferV2, "seeds"), source(input.transferV2, "verdict")], true),
    slice("feature_selected_seeds", featureSeeds.verified, featureSeeds.total, "fresh seeds", "A seed is verified when correctness_pass, effect_pass, and counts_not_higher are all true. Rejected seeds stay in the denominator.", [source(input.feature, "seeds"), source(input.feature, "verdict")], true),
    slice("discovery_cells", 0, discoveryCells.length, "rollout cells", `Fixture verdict is ${str(input.discovery, "verdict")}. No cell is counted as a verified useful outcome. Abstentions are the step component below, not this denominator.`, [source(input.discovery, "verdict"), source(input.discovery, "cells")], true),
    slice("adaptive_v3_fixed_level_1", input.l1Verified, input.v3Tasks, "suite tasks", "Same tasks as the adaptive column. Not in the parent sum. Fixed Level 1 leaves the tasks it does not verify in this denominator.", [source(input.adaptiveV3, "fixed_level_1.verified_useful_outcomes"), source(input.adaptiveV3, "fixed_level_1.tasks")], false),
    slice("adaptive_v3_fixed_level_2", input.l2Verified, input.v3Tasks, "suite tasks", "Same tasks as the adaptive column. Not in the parent sum.", [source(input.adaptiveV3, "fixed_level_2.verified_useful_outcomes")], false),
    slice("adaptive_v3_fixed_level_3", input.l3VerifiedV3, input.v3Tasks, "suite tasks", "Same tasks as the adaptive column. Not in the parent sum.", [source(input.adaptiveV3, "fixed_level_3.verified_useful_outcomes")], false),
    slice("adaptive_v1", num(input.adaptiveV1, "experiment.verified_useful_outcomes"), num(input.adaptiveV1, "experiment.tasks"), "tasks", "Same 20 v0.3 cells as the silicon row. The misses stay visible here and are not added to the parent sum.", [source(input.adaptiveV1, "experiment.verified_useful_outcomes"), source(input.adaptiveV1, "experiment.tasks")], false),
    slice("level_1_cell", num(input.cell, "correctness.reference_output_agreements"), num(input.cell, "correctness.tasks"), "tasks", "Level 1 reference agreements on the 20 v0.3 cells. Not added to the silicon row.", [source(input.cell, "correctness.reference_output_agreements"), source(input.cell, "correctness.tasks")], false),
    slice("level_2_cluster", num(input.l2, "correctness.reference_output_agreements"), num(input.l2, "correctness.tasks"), "tasks", "Level 2 on the same 20 tasks. Not in the parent sum.", [source(input.l2, "correctness.reference_output_agreements")], false),
    slice("level_3_cluster", num(input.l3, "correctness.reference_output_agreements"), num(input.l3, "correctness.tasks"), "tasks", "Level 3 on the same 20 tasks. Not in the parent sum.", [source(input.l3, "correctness.reference_output_agreements")], false),
    slice("adaptive_v2_continuity", num(input.adaptiveV2, "continuity.adaptive_v2.verified_useful_outcomes"), num(input.adaptiveV2, "continuity.tasks"), "tasks", "Continuity seeds 53 and 59. Same cells as silicon v0.3. Not in the parent sum.", [source(input.adaptiveV2, "continuity.adaptive_v2.verified_useful_outcomes")], false),
    slice("silicon_v03_all_strategy_checks", allStrategies.verified, allStrategies.total, "strategy checks", "Three strategies on each held-out cell. Not in the parent sum, because the selected-strategy row already counts those cells.", [source(input.v03, "cells")], false),
    slice("hybrid_v03_grid", gridVerified, gridTotal, "v0.3-grid cells", "Post-fix v03-grid cells. They overlap the held-out and training grid, so they are not in the parent sum.", [source(input.hybrid, "after_fix.v03_grid_cells")], false),
    measured(
      "discovery_abstentions",
      "sum of learned_selector.abstentions / sum of greedy_steps + lookback_steps",
      abstentions,
      steps,
      "abstentions / steps",
      "This is an abstention rate, not a verified-outcome rate. The non-abstaining steps are look-back steps and are not labeled verified useful outcomes, so they are not moved into a verified numerator. Steps are not added to the cell denominator.",
      [source(input.discovery, "abstention_rate"), source(input.discovery, "cells")],
      false,
    ),
  ];
}

function reuseRatio(graph: Loaded, transferV1: Loaded, transferV2: Loaded, feature: Loaded, adaptiveV2: Loaded, adaptiveV3: Loaded, found: readonly string[]): GoverningRatio {
  const searched = [source(graph, "experience"), source(transferV1, "verdict"), source(transferV2, "verdict"), source(feature, "verdict")];
  const skippedV3 = `Adaptive v3 weight_snapshots_skipped is adaptive ${num(adaptiveV3, "weight_snapshots_skipped.adaptive")}, fixed level 2 ${num(adaptiveV3, "weight_snapshots_skipped.fixed_level_2")}, fixed level 3 ${num(adaptiveV3, "weight_snapshots_skipped.fixed_level_3")}.`;
  const skippedV2 = `Adaptive v2 coordination_reduction.after.weight_messages_skipped is ${num(adaptiveV2, "coordination_reduction.after.weight_messages_skipped")} and weight_messages sent is ${num(adaptiveV2, "coordination_reduction.after.weight_messages")}.`;
  return {
    id: "reused_experience_per_new_work",
    name: "Reused experience / new work",
    formula: "reused experience / new work",
    status: "INSUFFICIENT_EVIDENCE",
    value: null,
    numerator: null,
    denominator: null,
    unit: "reused experience / new work",
    caveat: `No committed ExperienceGraph, transfer, or snapshot field counts reused experience against new work. Keys sought: ${REUSE_KEYS.join(", ")}. Numeric hits: ${found.length === 0 ? "none" : found.join(", ")}. ${skippedV2} ${skippedV3} Those counts are skipped coordination snapshots, not reused experience, and they are not this ratio.`,
    sources: [...searched, source(adaptiveV2, "coordination_reduction.after.weight_messages_skipped"), source(adaptiveV3, "weight_snapshots_skipped")],
    components: [
      insufficient(
        "experience_graph_search",
        "numeric reused-experience field / numeric new-work field",
        "reused experience / new work",
        "The search covered the experience snapshot and the three transfer result fixtures. reusable_when is prose, not a count.",
        searched,
      ),
    ],
  };
}

function valueRatio(cell: Loaded, adaptiveV2: Loaded, adaptiveV3: Loaded, v3Verified: number, v3Ops: number, l1Verified: number, l1Ops: number, l2Ops: number): GoverningRatio {
  const gateMet = num(cell, "acquisition_gate.met_count");
  const gateCount = num(cell, "acquisition_gate.condition_count");
  const gateLine = str(cell, "acquisition_gate.status_line");
  if (gateMet !== 0 || gateCount !== 5 || gateLine !== "LOCKED") throw new Error("acquisition gate drifted");
  const proxy = (id: string, verified: number, ops: number, pointerVerified: string, pointerOps: string, loaded: Loaded, caveat: string) =>
    measured(id, `${pointerVerified} / ${pointerOps}`, verified, ops, "verified useful outcomes / sequential operation", caveat, [source(loaded, pointerVerified), source(loaded, pointerOps)]);
  return {
    id: "value_created_per_resources_consumed",
    name: "Value created / resources consumed",
    formula: "economic or production value / resources consumed",
    status: "INSUFFICIENT_EVIDENCE",
    value: null,
    numerator: null,
    denominator: null,
    unit: "economic value / resources",
    caveat: `No committed fixture records dollars, revenue, or production value. The acquisition gate is ${gateLine}, ${gateMet} of ${gateCount}. 4D-SCP stays unwired. The components below are software proxies. They are not economic value and they are not hardware-simulation microseconds.`,
    sources: [source(cell, "acquisition_gate")],
    components: [
      insufficient(
        "economic_or_production_value",
        "economic or production value / resources consumed",
        "economic value / resources",
        "Insufficient evidence. The acquisition gate remains locked. No dollar figure is invented.",
        [source(cell, "acquisition_gate.status_line"), source(cell, "acquisition_gate.met_count"), source(cell, "acquisition_gate.condition_count")],
      ),
      proxy("software_proxy_adaptive_v3", v3Verified, v3Ops, "adaptive_v3.verified_useful_outcomes", "adaptive_v3.sequential_total_operations", adaptiveV3, "Software proxy only. Not economic or production value."),
      proxy("software_proxy_adaptive_v3_fixed_level_1", l1Verified, l1Ops, "fixed_level_1.verified_useful_outcomes", "fixed_level_1.sequential_total_operations", adaptiveV3, "Software proxy only. Not economic or production value."),
      proxy("software_proxy_adaptive_v3_fixed_level_2", num(adaptiveV3, "fixed_level_2.verified_useful_outcomes"), l2Ops, "fixed_level_2.verified_useful_outcomes", "fixed_level_2.sequential_total_operations", adaptiveV3, "Software proxy only. Not economic or production value."),
      proxy("software_proxy_adaptive_v2_fresh", num(adaptiveV2, "fresh.adaptive_v2.verified_useful_outcomes"), num(adaptiveV2, "fresh.adaptive_v2.sequential_total_operations"), "fresh.adaptive_v2.verified_useful_outcomes", "fresh.adaptive_v2.sequential_total_operations", adaptiveV2, "Software proxy on the Adaptive v2 fresh seeds. Not economic value and not microseconds."),
    ],
  };
}
