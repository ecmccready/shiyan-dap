/**
 * Shared adaptive model discovery.
 * One process, separate domain models. Chip state and robot state are not interchangeable.
 * Read-only: this module does not write files and does not write into Level 4.
 */
import type { Evidence } from "./evidence";
import type { SystemModelResult } from "./system-model";
import { discoverSilicon, type SiliconDiscovery } from "./adapters/silicon-adapter";
import { fitAdaptiveModel, type FittedModel } from "./adapters/robotics-adapter";

export {
  CHECK_COMMAND,
  COMPUTE_REDUCTION_MIN,
  CORRECTNESS_MAX_M,
  FIXTURE_PATH,
  INTERVENTION_RATE_GAP,
  LABEL,
  LOOKBACK_DEPTH,
  MIN_BIN_SAMPLES,
  PHI_EFFECT_MIN,
  PHI_NONINFERIORITY_MARGIN,
  PLAN_PATH,
  REPLAY_COMMAND,
  TAU_MAX_NM,
  countLookbackCompute,
  fitAdaptiveModel,
  hashParameters,
  projectPlant,
  reductionFraction,
  sealFixture,
  selectAdaptiveRecovery,
} from "./adapters/robotics-adapter";

export type {
  BinChoice,
  BinId,
  Family,
  FittedModel,
  ModelParameters,
  ObservedStep,
  ResidualBin,
  StepDecision,
  TrainingEpisode,
} from "./adapters/robotics-adapter";

export type ObservedSplit = {
  readonly silicon_ids: readonly string[];
  readonly robotics_ids: readonly string[];
  readonly note: string;
};

export type PredictionSplit = {
  readonly silicon: {
    readonly channel: "predicted";
    readonly numeric: null;
    readonly action: string;
    readonly uncertainty: string;
  };
  readonly robotics: {
    readonly channel: "predicted";
    readonly numeric: null;
    readonly action: string;
    readonly uncertainty: string;
  };
};

export type ExperimentSplit = {
  readonly silicon: {
    readonly held_out_ids: readonly string[];
    readonly measured_improvement_us_6: number;
    readonly baseline: "always-hybrid";
    readonly channel: "measured";
  };
  readonly robotics: {
    readonly present: boolean;
    readonly verdict: Evidence["discovery"]["verdict"];
    readonly degenerate: boolean | null;
    readonly baseline: "always-look-back";
    readonly channel: "measured";
    readonly cells: Evidence["discovery"]["cells"];
  };
};

export type RetainedSplit = {
  readonly silicon: "PROMOTED" | "REJECTED";
  readonly robotics: "PROMOTED" | "REJECTED" | "INSUFFICIENT_EVIDENCE";
};

export type DiscoveryRun = {
  readonly steps: readonly ["observe", "discover", "predict", "experiment", "retain-or-reject"];
  readonly observed: ObservedSplit;
  readonly silicon: SiliconDiscovery;
  readonly robotics: FittedModel;
  readonly predicted: PredictionSplit;
  readonly experimented: ExperimentSplit;
  readonly retained: RetainedSplit;
};

export function observe(model: SystemModelResult): ObservedSplit {
  const silicon_ids: string[] = [];
  const robotics_ids: string[] = [];
  for (const record of model.records) {
    if (record.domain === "silicon") {
      if (record.x_t.domain !== "silicon") throw new Error(`${record.id} mixes domains`);
      silicon_ids.push(record.id);
    } else if (record.domain === "robotics") {
      if (record.x_t.domain !== "robotics") throw new Error(`${record.id} mixes domains`);
      robotics_ids.push(record.id);
    } else {
      throw new Error(`${record.id} has an unknown domain`);
    }
  }
  if (silicon_ids.length === 0 || robotics_ids.length === 0) throw new Error("discovery needs both domains observed separately");
  return {
    silicon_ids,
    robotics_ids,
    note: "S_t = (x_t, u_t, y_t, c_t, e_t) in each domain. The lists are separate. A chip record is not a robot record.",
  };
}

export function discover(root: string, evidence: Evidence, model: SystemModelResult): { silicon: SiliconDiscovery; robotics: FittedModel } {
  return {
    silicon: discoverSilicon(root, evidence, model),
    robotics: fitAdaptiveModel(root, evidence, model),
  };
}

export function predict(discovered: { silicon: SiliconDiscovery; robotics: FittedModel }): PredictionSplit {
  const bins = discovered.robotics.parameters.bins.map((bin) => `${bin.id}=${bin.decision}`).join(", ");
  return {
    silicon: {
      channel: "predicted",
      numeric: null,
      action: discovered.silicon.predicted_action,
      uncertainty: discovered.silicon.uncertainty,
    },
    robotics: {
      channel: "predicted",
      numeric: null,
      action: bins,
      uncertainty: "The low residual bin abstains. Abstain uses look-back. This prediction is not a numeric Φ forecast, and it is not a measured fresh-seed result.",
    },
  };
}

export function experiment(evidence: Evidence, discovered: { silicon: SiliconDiscovery }): ExperimentSplit {
  const robotics = evidence.discovery;
  if (robotics.present && robotics.verdict === "INSUFFICIENT_EVIDENCE" && robotics.degenerate !== true) {
    throw new Error("the held-out robotics fixture marks insufficient evidence without degeneracy");
  }
  if (robotics.present && robotics.model_sha256 && discovered.silicon.model_hash === robotics.model_sha256) {
    throw new Error("the chip model hash and the robotics model hash collided");
  }
  return {
    silicon: {
      held_out_ids: discovered.silicon.held_out_ids,
      measured_improvement_us_6: discovered.silicon.measured_improvement_us_6,
      baseline: "always-hybrid",
      channel: "measured",
    },
    robotics: {
      present: robotics.present,
      verdict: robotics.verdict,
      degenerate: robotics.degenerate,
      baseline: "always-look-back",
      channel: "measured",
      cells: robotics.cells,
    },
  };
}

export function retainOrReject(evidence: Evidence, experimented: ExperimentSplit): RetainedSplit {
  const silicon = evidence.v03.verdict === "RETAINED" ? "PROMOTED" : "REJECTED";
  if (silicon === "PROMOTED" && !(experimented.silicon.measured_improvement_us_6 > 0)) {
    throw new Error("a promoted chip model needs a positive measured suite delta");
  }
  let robotics: RetainedSplit["robotics"] = "INSUFFICIENT_EVIDENCE";
  if (!experimented.robotics.present || !experimented.robotics.verdict) {
    robotics = "INSUFFICIENT_EVIDENCE";
  } else if (experimented.robotics.verdict === "RETAINED") {
    robotics = "PROMOTED";
  } else if (experimented.robotics.verdict === "REJECTED") {
    robotics = "REJECTED";
  } else {
    robotics = "INSUFFICIENT_EVIDENCE";
  }
  return { silicon, robotics };
}

export function runDiscovery(root: string, evidence: Evidence, model: SystemModelResult): DiscoveryRun {
  const observed = observe(model);
  const discovered = discover(root, evidence, model);
  const predicted = predict(discovered);
  const experimented = experiment(evidence, discovered);
  const retained = retainOrReject(evidence, experimented);
  if (predicted.silicon.channel !== "predicted" || predicted.robotics.channel !== "predicted") {
    throw new Error("predictions left the predicted channel");
  }
  if (experimented.silicon.channel !== "measured" || experimented.robotics.channel !== "measured") {
    throw new Error("held-out comparisons left the measured channel");
  }
  return {
    steps: ["observe", "discover", "predict", "experiment", "retain-or-reject"],
    observed,
    silicon: discovered.silicon,
    robotics: discovered.robotics,
    predicted,
    experimented,
    retained,
  };
}
