/**
 * CounterfactualEngine. ΔV_i = V(intervention_i) − V(baseline).
 * Silicon V is negative wall time, so ΔV = baseline wall − intervention wall.
 * Robotics V is Φ, so ΔV = Φ(intervention) − Φ(baseline).
 * Predicted numbers and measured numbers stay on separate traces.
 * A missing prediction is absent. This module does not invent one and does not write into Level 4.
 * The interface literal stays status "proposed" so existing assignments stay valid.
 */
import type { CounterfactualEngine } from "../universal-interfaces";
import type { Evidence, SiliconStrategy, V03Cell } from "./evidence";
import { absentPrediction, identity, recomputedDelta, ref, type NumberTrace, type SourceRef } from "./traces";

export const counterfactualEngine: CounterfactualEngine = {
  kind: "CounterfactualEngine",
  status: "proposed",
};

export const SILICON_VALUE = "V = negative wall time in microseconds. ΔV = V(intervention) − V(baseline) = baseline wall − intervention wall. Positive ΔV is faster.";
export const ROBOTICS_VALUE = "V = Φ. ΔV = Φ(intervention) − Φ(baseline). Positive ΔV is higher terminal progress. The figure is the committed fixture delta, not a new rollout.";

export type CounterfactualRow = {
  readonly id: string;
  readonly domain: "silicon" | "robotics";
  readonly intervention: string;
  readonly baseline: string;
  readonly metric: string;
  readonly value_definition: string;
  readonly predicted: NumberTrace;
  readonly measured: NumberTrace;
  readonly predicted_strategy: string | null;
  readonly measured_note: string;
};

const NO_HELD_OUT_DELTA = "The frozen prediction names a strategy. It does not state a held-out numeric delta. No predicted improvement is filled in.";

function walls(evidence: Evidence, cells: readonly V03Cell[], pick: (cell: V03Cell) => SiliconStrategy): { sum: number; sources: SourceRef[] } {
  const sources: SourceRef[] = [];
  let sum = 0;
  for (const cell of cells) {
    const strategy = pick(cell);
    sum += cell.strategies[strategy].wall_us;
    sources.push(ref(evidence, evidence.v03.path, `cells.${cell.index}.strategies.${strategy}.wall_us`));
  }
  return { sum, sources };
}

function siliconDelta(evidence: Evidence, cells: readonly V03Cell[], id: string, intervention: string, note: string): CounterfactualRow {
  const baseline = walls(evidence, cells, () => "hybrid");
  const selected = walls(evidence, cells, (cell) => cell.predicted_strategy);
  return {
    id,
    domain: "silicon",
    intervention,
    baseline: "always-hybrid",
    metric: "microseconds",
    value_definition: SILICON_VALUE,
    predicted: absentPrediction(evidence, evidence.v03.path, "prediction.held_out_measured_in_this_document", NO_HELD_OUT_DELTA),
    measured: recomputedDelta(baseline.sum - selected.sum, "us", baseline.sources, selected.sources, note),
    predicted_strategy: selected.sources.length === 0 ? null : "class rule from the frozen prediction, applied to measured fraction and frames",
    measured_note: note,
  };
}

export function buildCounterfactuals(evidence: Evidence): CounterfactualRow[] {
  const rows: CounterfactualRow[] = [];
  const classMap = evidence.v03.classes.map((item) => `${item.name}=${item.strategy}`).join(", ");
  rows.push({
    id: "silicon-v03-suite-vs-always-hybrid",
    domain: "silicon",
    intervention: "v0.3 class selector",
    baseline: "always-hybrid",
    metric: "microseconds",
    value_definition: SILICON_VALUE,
    predicted: absentPrediction(evidence, evidence.v03.path, "prediction.held_out_measured_in_this_document", NO_HELD_OUT_DELTA),
    measured: identity(
      evidence,
      evidence.v03.path,
      "suite.improvement_us_6",
      evidence.v03.suite_improvement_us_6,
      "us",
      `Published suite figure. Unrounded fixture field suite.improvement_us is ${evidence.v03.suite_improvement_us}. Best fixed strategy is ${evidence.v03.suite_best_fixed_strategy}.`,
    ),
    predicted_strategy: classMap,
    measured_note: "MEASURED suite improvement against always-hybrid, the best fixed baseline in the v0.3 fixture.",
  });
  rows.push({
    id: "silicon-v03-suite-vs-always-hybrid-unrounded",
    domain: "silicon",
    intervention: "v0.3 class selector",
    baseline: "always-hybrid",
    metric: "microseconds",
    value_definition: SILICON_VALUE,
    predicted: absentPrediction(evidence, evidence.v03.path, "prediction.held_out_measured_in_this_document", NO_HELD_OUT_DELTA),
    measured: identity(evidence, evidence.v03.path, "suite.improvement_us", evidence.v03.suite_improvement_us, "us", "Unrounded suite.improvement_us from the v0.3 fixture."),
    predicted_strategy: classMap,
    measured_note: "Same comparison as the published 6-decimal figure. This row is the unrounded fixture field.",
  });

  for (const seed of evidence.v03.held_out_seeds) {
    const cells = evidence.v03.cells.filter((cell) => cell.seed === seed);
    rows.push(siliconDelta(evidence, cells, `silicon-v03-seed-${seed}-vs-always-hybrid`, `v0.3 selector on seed ${seed}`, `Recomputed from held-out cell wall_us on seed ${seed}. Positive means the selector is faster than always-hybrid.`));
  }
  for (const name of ["sparse", "modest", "burst", "sustained"] as const) {
    const cells = evidence.v03.cells.filter((cell) => cell.workload === name);
    rows.push(siliconDelta(
      evidence,
      cells,
      `silicon-v03-${name}-vs-always-hybrid`,
      `v0.3 selector on ${name}`,
      name === "burst"
        ? "Recomputed from burst cell wall_us. The selector chooses n4-full-scan here, so this is the family that can differ from always-hybrid."
        : "Recomputed from cell wall_us. The selector chooses hybrid on this family, so ΔV against always-hybrid is a tie when the sums match. A tie is not an improvement.",
    ));
  }

  rows.push({
    id: "silicon-v02-suite-vs-best-fixed",
    domain: "silicon",
    intervention: "v0.2 selector",
    baseline: evidence.v02.suite_best_fixed_strategy,
    metric: "microseconds",
    value_definition: SILICON_VALUE,
    predicted: absentPrediction(evidence, evidence.v02.path, "prediction.rule", "The v0.2 prediction names hybrid for every class. It does not state a held-out numeric delta."),
    measured: identity(evidence, evidence.v02.path, "suite.improvement_us_6", evidence.v02.suite_improvement_us_6, "us", "Published v0.2 suite figure. Zero is a tie. A tie is not an improvement. The historical evaluation used seeds 9 and 13. This engine does not start a new experiment on those seeds."),
    predicted_strategy: evidence.v02.classes.map((item) => `${item.name}=${item.strategy}`).join(", "),
    measured_note: "MEASURED v0.2 suite improvement. The verdict in that fixture is REJECTED.",
  });

  evidence.transferV1.seeds.forEach((seed, index) => {
    const baselines = [
      ["baseline", seed.better_baseline, seed.delta_phi_vs_baseline, `seeds.${index}.selector.delta_phi_vs_baseline`],
      ["greedy", "greedy", seed.delta_phi_vs_greedy, `seeds.${index}.selector.delta_phi_vs_greedy`],
      ["look-back", "look-back", seed.delta_phi_vs_look_back, `seeds.${index}.selector.delta_phi_vs_look_back`],
    ] as const;
    for (const [name, label, value, pointer] of baselines) {
      rows.push({
        id: `robotics-v1-seed-${seed.seed}-vs-${name}`,
        domain: "robotics",
        intervention: "v1 schedule selector",
        baseline: label,
        metric: "phi",
        value_definition: ROBOTICS_VALUE,
        predicted: absentPrediction(evidence, evidence.transferV1.path, "hypothesis", "The v1 hypothesis does not state a numeric Φ prediction."),
        measured: identity(evidence, evidence.transferV1.path, pointer, value, "phi", "Committed v1 arm delta. This is the schedule-based selector, not a feature-derived policy."),
        predicted_strategy: null,
        measured_note: `MEASURED ΔΦ for seed ${seed.seed} versus ${label}.`,
      });
    }
  });

  if (evidence.v2.present && evidence.v2.sha256) {
    for (const seed of evidence.v2.seeds) {
      const baselines = [
        ["baseline", seed.better_baseline, seed.delta_phi_vs_baseline, `seeds.${seed.index}.selector.delta_phi_vs_baseline`],
        ["greedy", "greedy", seed.delta_phi_vs_greedy, `seeds.${seed.index}.selector.delta_phi_vs_greedy`],
        ["look-back", "look-back", seed.delta_phi_vs_look_back, `seeds.${seed.index}.selector.delta_phi_vs_look_back`],
      ] as const;
      for (const [name, label, value, pointer] of baselines) {
        rows.push({
          id: `robotics-v2-seed-${seed.seed}-vs-${name}`,
          domain: "robotics",
          intervention: "v2 class-window selector",
          baseline: label,
          metric: "phi",
          value_definition: ROBOTICS_VALUE,
          predicted: absentPrediction(evidence, evidence.v2.path, "hypothesis", "The v2 hypothesis does not state a numeric Φ prediction."),
          measured: identity(evidence, evidence.v2.path, pointer, value, "phi", "Committed v2 arm delta. This is the pre-registered class-window selector, not a new rollout."),
          predicted_strategy: null,
          measured_note: `MEASURED ΔΦ for v2 seed ${seed.seed} versus ${label}.`,
        });
      }
    }
  }

  if (evidence.featureSelected.present && evidence.featureSelected.sha256) {
    for (const seed of evidence.featureSelected.seeds) {
      const baselines = [
        ["baseline", seed.better_baseline, seed.delta_phi_vs_baseline, `seeds.${seed.index}.selector.delta_phi_vs_baseline`],
        ["greedy", "greedy", seed.delta_phi_vs_greedy, `seeds.${seed.index}.selector.delta_phi_vs_greedy`],
        ["look-back", "look-back", seed.delta_phi_vs_look_back, `seeds.${seed.index}.selector.delta_phi_vs_look_back`],
      ] as const;
      for (const [name, label, value, pointer] of baselines) {
        rows.push({
          id: `robotics-feature-seed-${seed.seed}-vs-${name}`,
          domain: "robotics",
          intervention: "feature-selected recovery",
          baseline: label,
          metric: "phi",
          value_definition: ROBOTICS_VALUE,
          predicted: absentPrediction(evidence, evidence.featureSelected.path, "hypothesis", "The frozen plan does not state a numeric Φ prediction. The supplement does not add one."),
          measured: identity(evidence, evidence.featureSelected.path, pointer, value, "phi", "Committed feature-selected arm delta. The policy was chosen from measured residuals, not from a window schedule."),
          predicted_strategy: null,
          measured_note: `MEASURED ΔΦ for feature-selected seed ${seed.seed} versus ${label}.`,
        });
      }
    }
  }

  if (evidence.discovery.present && evidence.discovery.sha256) {
    for (const cell of evidence.discovery.cells) {
      const pairs = [
        ["look-back", cell.delta_phi_vs_look_back, `cells.${cell.index}.learned_selector.delta_phi_vs_look_back`],
        ["greedy", cell.delta_phi_vs_greedy, `cells.${cell.index}.learned_selector.delta_phi_vs_greedy`],
      ] as const;
      for (const [label, value, pointer] of pairs) {
        rows.push({
          id: `discovery-robotics-seed-${cell.seed}-${cell.family}-vs-${label}`,
          domain: "robotics",
          intervention: "learned residual-bin selector",
          baseline: label,
          metric: "phi",
          value_definition: ROBOTICS_VALUE,
          predicted: absentPrediction(evidence, evidence.discovery.path, "targeted_uncertainty", "The frozen residual-bin model does not state a numeric Φ prediction for the fresh seeds."),
          measured: identity(evidence, evidence.discovery.path, pointer, value, "phi", "Committed fresh-seed ΔΦ for the learned selector. Measured, and separate from the empty prediction."),
          predicted_strategy: null,
          measured_note: `MEASURED ΔΦ for discovery seed ${cell.seed} ${cell.family} versus ${label}.`,
        });
      }
    }
  }

  for (const pack of evidence.packs) {
    pack.seeds.forEach((seed, index) => {
      const pointer = pack.pr === 48 ? "paired.delta_phi" : `seeds.${index}.paired.delta_phi`;
      rows.push({
        id: `${pack.id}-seed-${seed.seed}-lookback-vs-greedy`,
        domain: "robotics",
        intervention: "look-back",
        baseline: "greedy",
        metric: "phi",
        value_definition: ROBOTICS_VALUE,
        predicted: absentPrediction(evidence, pack.path, "label", "This pack does not contain a numeric prediction of ΔΦ."),
        measured: identity(evidence, pack.path, pointer, seed.delta_phi, "phi", `Committed paired.delta_phi for PR ${pack.pr}, seed ${seed.seed}.`),
        predicted_strategy: null,
        measured_note: `MEASURED look-back minus greedy for ${pack.id}.`,
      });
    });
  }

  for (const row of rows) {
    if (row.predicted.channel === "measured" || row.measured.channel === "predicted") {
      throw new Error(`${row.id} mixes predicted and measured channels`);
    }
    if (row.predicted.value !== null && row.predicted.channel !== "predicted") {
      throw new Error(`${row.id} puts a prediction on the wrong channel`);
    }
  }
  return rows;
}
