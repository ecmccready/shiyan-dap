/**
 * Cross-Family Generalization v2 Engine (M175 — aethel.generalization-v2/1).
 *
 * Trains a sealed CrossFamilyTransferModel exclusively on TRAIN families, then freezes the model
 * (verifying identical SHA-256 seal before and after evaluation) and evaluates zero-shot strategy
 * transfer on strictly disjoint HELD_OUT unseen families and shapes.
 */
import { round6 } from "../execution-protocol/contract";
import {
  STRATEGY_ARCHETYPES,
  TRANSFER_MODEL_SCHEMA,
  deepFreeze,
  sealTransferModel,
  verifyTransferModelSeal,
  type CouplingStructure,
  type CrossFamilyTransferModel,
  type HeldOutEvaluationRecord,
  type HeldOutFamilyId,
  type StrategyArchetype,
  type StrategyPrototype,
  type TrainFamilyId,
  type TransferPrediction,
  type TransferSimilarityEntry,
  type WorkloadStructuralSignature,
} from "./contract";
import { verifyAgainstIndependentOracle } from "./oracles";
import { executeWorkloadStrategy, type MaterializedWorkload } from "./workloads";

const COUPLING_STRUCTURES: readonly CouplingStructure[] = Object.freeze([
  "linear_reduction",
  "spatial_stencil",
  "associative_key",
  "graph_frontier",
]);

interface PrototypeAccumulator {
  count: number;
  sparsitySum: number;
  localitySum: number;
  irregularitySum: number;
  efficiencyRatioSum: number;
  couplingCounts: Record<CouplingStructure, number>;
}

function emptyAccumulator(): PrototypeAccumulator {
  return {
    count: 0,
    sparsitySum: 0,
    localitySum: 0,
    irregularitySum: 0,
    efficiencyRatioSum: 0,
    couplingCounts: {
      linear_reduction: 0,
      spatial_stencil: 0,
      associative_key: 0,
      graph_frontier: 0,
    },
  };
}

export function trainCrossFamilyTransferModel(
  trainingWorkloads: readonly MaterializedWorkload[],
): CrossFamilyTransferModel {
  const accumulators: Record<StrategyArchetype, PrototypeAccumulator> = {
    baseline_scalar_scan: emptyAccumulator(),
    sparse_compressed_index: emptyAccumulator(),
    cache_tiled_blocked: emptyAccumulator(),
    partitioned_streaming_chunk: emptyAccumulator(),
  };

  const trainedFamilySet = new Set<TrainFamilyId>();
  const trainedShapeSet = new Set<string>();

  for (const w of trainingWorkloads) {
    if (w.instance.split !== "TRAIN") {
      throw new Error("Cross-family training refuses non-TRAIN workload: " + w.instance.instanceId);
    }
    trainedFamilySet.add(w.instance.familyId as TrainFamilyId);
    trainedShapeSet.add(w.instance.shape.shapeTag);

    const outcomes = STRATEGY_ARCHETYPES.map((s) => executeWorkloadStrategy(w, s));
    const baseline = outcomes.find((o) => o.strategy === "baseline_scalar_scan");
    if (!baseline) throw new Error("Missing baseline_scalar_scan outcome");

    for (const o of outcomes) {
      const verdict = verifyAgainstIndependentOracle({
        instanceId: w.instance.instanceId,
        familyId: w.instance.familyId,
        strategy: o.strategy,
        oracleInput: w.oracleInput,
        candidateOutput: o.output,
        candidateOutputSha256: o.outputSha256,
      });
      if (!verdict.passed) {
        throw new Error(
          "Training oracle verification failed for " + w.instance.instanceId + " strategy=" + o.strategy,
        );
      }
    }

    let best = outcomes[0];
    for (let i = 1; i < outcomes.length; i += 1) {
      if (outcomes[i].outcomesPerComputeCost > best.outcomesPerComputeCost) {
        best = outcomes[i];
      }
    }

    const ratio = best.outcomesPerComputeCost / Math.max(1e-9, baseline.outcomesPerComputeCost);
    const sig = w.instance.structuralSignature;
    const acc = accumulators[best.strategy];
    acc.count += 1;
    acc.sparsitySum += sig.sparsityRatio;
    acc.localitySum += sig.localityScore;
    acc.irregularitySum += sig.branchIrregularity;
    acc.efficiencyRatioSum += ratio;
    acc.couplingCounts[sig.couplingStructure] += 1;
  }

  const prototypes: StrategyPrototype[] = [];
  for (const strategy of STRATEGY_ARCHETYPES) {
    const acc = accumulators[strategy];
    if (acc.count === 0) continue;
    const couplingAffinities: Record<CouplingStructure, number> = {
      linear_reduction: 0,
      spatial_stencil: 0,
      associative_key: 0,
      graph_frontier: 0,
    };
    for (const c of COUPLING_STRUCTURES) {
      couplingAffinities[c] = round6(acc.couplingCounts[c] / acc.count);
    }
    prototypes.push(
      deepFreeze({
        strategy,
        sampleCount: acc.count,
        meanSparsityRatio: round6(acc.sparsitySum / acc.count),
        meanLocalityScore: round6(acc.localitySum / acc.count),
        meanBranchIrregularity: round6(acc.irregularitySum / acc.count),
        couplingAffinities: deepFreeze(couplingAffinities),
        meanEfficiencyRatioVsBaseline: round6(acc.efficiencyRatioSum / acc.count),
      }),
    );
  }

  return sealTransferModel({
    schema: TRANSFER_MODEL_SCHEMA,
    trainedOnFamilyIds: Object.freeze([...trainedFamilySet].sort()),
    trainedOnShapeTags: Object.freeze([...trainedShapeSet].sort()),
    trainingInstanceCount: trainingWorkloads.length,
    fallbackStrategy: "baseline_scalar_scan",
    minConfidenceThreshold: 0.55,
    prototypes: Object.freeze(prototypes),
  });
}

export function predictZeroShotStrategy(
  model: CrossFamilyTransferModel,
  signature: WorkloadStructuralSignature,
): TransferPrediction {
  if (!verifyTransferModelSeal(model)) {
    return deepFreeze({
      predictedStrategy: model.fallbackStrategy,
      confidence: 0,
      usedFallback: true,
      fallbackReason: "REJECTED_TAMPERED_TRANSFER_MODEL_SEAL",
      modelSha256: model.modelSha256,
      decomposition: Object.freeze([]),
    });
  }

  const decomposition: TransferSimilarityEntry[] = model.prototypes.map((proto) => {
    const dSparsity = Math.abs(signature.sparsityRatio - proto.meanSparsityRatio);
    const dLocality = Math.abs(signature.localityScore - proto.meanLocalityScore);
    const dIrreg = Math.abs(signature.branchIrregularity - proto.meanBranchIrregularity);
    const weightedDist = dSparsity * 0.45 + dLocality * 0.35 + dIrreg * 0.2;
    const similarityScore = round6(Math.max(0, 1 - weightedDist));
    const couplingAffinity = proto.couplingAffinities[signature.couplingStructure] ?? 0;
    const efficiencyPrior = round6(Math.min(1, Math.log2(1 + proto.meanEfficiencyRatioVsBaseline) / 4));
    const combinedScore = round6(similarityScore * 0.55 + couplingAffinity * 0.35 + efficiencyPrior * 0.1);
    return deepFreeze({
      strategy: proto.strategy,
      similarityScore,
      couplingAffinity,
      efficiencyPrior,
      combinedScore,
    });
  });

  decomposition.sort((a, b) => {
    if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
    return a.strategy.localeCompare(b.strategy);
  });

  const top = decomposition[0];
  if (!top || top.combinedScore < model.minConfidenceThreshold) {
    return deepFreeze({
      predictedStrategy: model.fallbackStrategy,
      confidence: top ? top.combinedScore : 0,
      usedFallback: true,
      fallbackReason: "CONFIDENCE_BELOW_THRESHOLD",
      modelSha256: model.modelSha256,
      decomposition: Object.freeze(decomposition),
    });
  }

  return deepFreeze({
    predictedStrategy: top.strategy,
    confidence: top.combinedScore,
    usedFallback: false,
    fallbackReason: null,
    modelSha256: model.modelSha256,
    decomposition: Object.freeze(decomposition),
  });
}

export interface HeldOutEvaluationBundle {
  readonly modelSha256Before: string;
  readonly modelSha256After: string;
  readonly modelFrozen: boolean;
  readonly records: readonly HeldOutEvaluationRecord[];
}

export function evaluateHeldOutZeroShot(
  model: CrossFamilyTransferModel,
  heldOutWorkloads: readonly MaterializedWorkload[],
): HeldOutEvaluationBundle {
  if (!verifyTransferModelSeal(model)) {
    throw new Error("Cannot evaluate held-out suite with invalid transfer model seal");
  }
  const modelSha256Before = model.modelSha256;
  const records: HeldOutEvaluationRecord[] = [];

  for (const w of heldOutWorkloads) {
    if (w.instance.split !== "HELD_OUT") {
      throw new Error("Held-out evaluation received non-HELD_OUT workload: " + w.instance.instanceId);
    }

    const prediction = predictZeroShotStrategy(model, w.instance.structuralSignature);

    const outcomesByStrategy = new Map<StrategyArchetype, ReturnType<typeof executeWorkloadStrategy>>();
    let allCandidateStrategiesVerified = true;
    for (const s of STRATEGY_ARCHETYPES) {
      const outcome = executeWorkloadStrategy(w, s);
      outcomesByStrategy.set(s, outcome);
      const verdict = verifyAgainstIndependentOracle({
        instanceId: w.instance.instanceId,
        familyId: w.instance.familyId,
        strategy: s,
        oracleInput: w.oracleInput,
        candidateOutput: outcome.output,
        candidateOutputSha256: outcome.outputSha256,
      });
      if (!verdict.passed) {
        allCandidateStrategiesVerified = false;
      }
    }

    const baselineOutcome = outcomesByStrategy.get("baseline_scalar_scan");
    const zeroShotOutcome = outcomesByStrategy.get(prediction.predictedStrategy);
    if (!baselineOutcome || !zeroShotOutcome) {
      throw new Error("Missing baseline or zero-shot outcome for " + w.instance.instanceId);
    }

    let oracleBestOutcome = baselineOutcome;
    for (const outcome of outcomesByStrategy.values()) {
      if (outcome.outcomesPerComputeCost > oracleBestOutcome.outcomesPerComputeCost) {
        oracleBestOutcome = outcome;
      }
    }

    const oracleVerdict = verifyAgainstIndependentOracle({
      instanceId: w.instance.instanceId,
      familyId: w.instance.familyId,
      strategy: prediction.predictedStrategy,
      oracleInput: w.oracleInput,
      candidateOutput: zeroShotOutcome.output,
      candidateOutputSha256: zeroShotOutcome.outputSha256,
    });

    const improvementRatioVsBaseline = round6(
      zeroShotOutcome.outcomesPerComputeCost / Math.max(1e-9, baselineOutcome.outcomesPerComputeCost),
    );
    const regretVsOracleBest = round6(
      Math.max(0, 1 - zeroShotOutcome.outcomesPerComputeCost / Math.max(1e-9, oracleBestOutcome.outcomesPerComputeCost)),
    );

    records.push(
      deepFreeze({
        instanceId: w.instance.instanceId,
        familyId: w.instance.familyId as HeldOutFamilyId,
        shapeTag: w.instance.shape.shapeTag,
        structuralSignature: w.instance.structuralSignature,
        prediction,
        baselineStrategy: "baseline_scalar_scan",
        zeroShotStrategy: prediction.predictedStrategy,
        oracleBestStrategy: oracleBestOutcome.strategy,
        baselineOutcomesPerCost: baselineOutcome.outcomesPerComputeCost,
        zeroShotOutcomesPerCost: zeroShotOutcome.outcomesPerComputeCost,
        oracleBestOutcomesPerCost: oracleBestOutcome.outcomesPerComputeCost,
        baselineComputeCost: baselineOutcome.totalComputeCost,
        zeroShotComputeCost: zeroShotOutcome.totalComputeCost,
        oracleBestComputeCost: oracleBestOutcome.totalComputeCost,
        improvementRatioVsBaseline,
        regretVsOracleBest,
        oracleVerdict,
        allCandidateStrategiesVerified,
      }),
    );
  }

  const modelSha256After = model.modelSha256;
  const modelFrozen = modelSha256Before === modelSha256After && verifyTransferModelSeal(model);

  return deepFreeze({
    modelSha256Before,
    modelSha256After,
    modelFrozen,
    records: Object.freeze(records),
  });
}
