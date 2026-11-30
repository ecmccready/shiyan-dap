/**
 * Virtual-chip adapter for adaptive model discovery.
 * It reads the committed v0.3 silicon fixtures and the silicon rows of SystemModel.
 * Icarus simulation, not a physical board. This file does not write into Level 4.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SILICON_LABEL } from "../constants";
import type { Evidence, SiliconStrategy } from "../evidence";
import { sha256Text } from "../hash";
import type { SystemModelResult } from "../system-model";

const V03_PATH = "fixtures/capability/adaptive-compute-v03.json";
const PREDICTION_PATH = "fixtures/capability/adaptive-compute-v03-prediction.json";
const STRATEGY_ORDER = ["event-driven", "n4-full-scan", "hybrid"] as const;

export type SiliconDiscovery = {
  readonly domain: "silicon";
  readonly id: "silicon-v03-class-selector";
  readonly version: "v0.3";
  readonly label: typeof SILICON_LABEL;
  readonly model_hash: string;
  readonly applicable_conditions: string;
  readonly input_features: readonly string[];
  readonly provenance: readonly { readonly path: string; readonly sha256: string }[];
  readonly relationships: readonly string[];
  readonly predicted_action: string;
  readonly predicted_numeric: null;
  readonly uncertainty: string;
  readonly training_ids: readonly string[];
  readonly held_out_ids: readonly string[];
  readonly strongest_baseline: "always-hybrid";
  readonly measured_improvement_us_6: number;
  readonly measured_pointer: "suite.improvement_us_6";
  readonly verdict: "RETAINED" | "REJECTED";
  readonly observation_ids: readonly string[];
};

function lowestTrainingStrategy(prior: Record<string, number>): SiliconStrategy {
  let best: SiliconStrategy = STRATEGY_ORDER[0];
  for (const name of STRATEGY_ORDER) {
    const wall = prior[name];
    if (typeof wall !== "number" || !Number.isFinite(wall)) throw new Error(`training wall for ${name} is missing`);
    if (wall < prior[best]!) best = name;
  }
  return best;
}

export function discoverSilicon(root: string, evidence: Evidence, model: SystemModelResult): SiliconDiscovery {
  const observations = model.records.filter((record) => record.domain === "silicon");
  if (observations.length === 0) throw new Error("SystemModel has no silicon observations");
  for (const record of observations) {
    if (record.x_t.domain !== "silicon" || record.u_t.domain !== "silicon" || record.y_t.domain !== "silicon") {
      throw new Error(`silicon observation ${record.id} left the silicon state contract`);
    }
  }
  const predictionText = readFileSync(join(root, PREDICTION_PATH), "utf8");
  const predictionHash = sha256Text(predictionText);
  if (predictionHash !== evidence.v03.prediction_sha256) throw new Error("v0.3 prediction hash drifted");
  const known = evidence.files[PREDICTION_PATH];
  if (known !== undefined && known !== predictionHash) throw new Error("prediction file hash is not the loaded hash");
  const prediction = JSON.parse(predictionText) as {
    tuned_on_seeds?: number[];
    held_out_seeds?: number[];
    held_out_measured_in_this_document?: boolean;
  };
  if (prediction.held_out_measured_in_this_document !== false) {
    throw new Error("the frozen prediction must not contain the held-out measurement");
  }
  const tuned = prediction.tuned_on_seeds ?? [];
  const held = prediction.held_out_seeds ?? [];
  if (tuned.join(",") !== "17,23") throw new Error("v0.3 training seeds drifted");
  if (held.join(",") !== evidence.v03.held_out_seeds.join(",")) throw new Error("held-out seeds drifted");
  if (held.includes(9) || held.includes(13) || tuned.includes(9) || tuned.includes(13)) {
    throw new Error("seeds 9 and 13 stay out of this adapter");
  }
  const relationships: string[] = [];
  for (const item of evidence.v03.classes) {
    const chosen = lowestTrainingStrategy(item.prior_wall_us);
    if (chosen !== item.strategy) {
      throw new Error(`class ${item.name} training minimum is ${chosen} and the frozen strategy is ${item.strategy}`);
    }
    const walls = STRATEGY_ORDER.map((name) => `${name} ${item.prior_wall_us[name]} µs`).join(", ");
    relationships.push(
      `${item.name} (fraction ${item.fraction}, ${item.frames} frames) training walls ${walls}. Lowest training wall is ${chosen}.`,
    );
  }
  relationships.push(
    `Held-out seeds ${held.join(" and ")} are not training inputs. The committed suite improvement versus always-hybrid is ${evidence.v03.suite_improvement_us_6} µs. The frozen prediction states no numeric held-out delta.`,
  );
  if (evidence.files[V03_PATH] !== evidence.v03.sha256) throw new Error("v0.3 fixture hash drifted");
  return {
    domain: "silicon",
    id: "silicon-v03-class-selector",
    version: "v0.3",
    label: SILICON_LABEL,
    model_hash: predictionHash,
    applicable_conditions: "Committed v0.3 activity classes on the Icarus host-cycle grid. Seeds 17 and 23 are the training costs. Seeds 53 and 59 are held out. Not a physical board.",
    input_features: ["fraction", "frames", "addr_w", "training wall_us for event-driven, n4-full-scan, and hybrid"],
    provenance: [
      { path: V03_PATH, sha256: evidence.v03.sha256 },
      { path: PREDICTION_PATH, sha256: predictionHash },
    ],
    relationships,
    predicted_action: evidence.v03.classes.map((item) => `${item.name}=${item.strategy}`).join(", "),
    predicted_numeric: null,
    uncertainty: "The frozen prediction names a strategy per class. It does not state a held-out wall-time number. That numeric gap stays empty.",
    training_ids: tuned.map((seed) => `silicon-train-seed-${seed}`),
    held_out_ids: held.map((seed) => `silicon-held-out-seed-${seed}`),
    strongest_baseline: "always-hybrid",
    measured_improvement_us_6: evidence.v03.suite_improvement_us_6,
    measured_pointer: "suite.improvement_us_6",
    verdict: evidence.v03.verdict,
    observation_ids: observations.map((record) => record.id),
  };
}
