/**
 * One tetrahedral cell. Four directional channels share a central state.
 * Read-only with respect to the Level 4 plant: nothing here writes that plant,
 * and this module does not import it. Evidence is checked before a Do action commits.
 *
 * Operation accounting: ops.add(n) records n arithmetic operations or comparisons
 * in that expression. ops.verify(n) records evidence checks and is not part of
 * the base count. The objective scalar and the overhead percentage are applied
 * after C_computation is read and are not added back into it.
 */
import {
  NORMALIZED,
  type OpCounter,
  OpCounter as Counter,
  type Vec3,
  cosine,
  dot,
  norm,
  projectOnto,
  sum3,
} from "./geometry";

export const LAMBDA = 1;
export const MU = 1;
export const LEARNING_PASSES = 8;

export const OBJECTIVE_FORMULA = "min_θ [ E_prediction + λ E_verification + μ C_computation ]";

export const OBJECTIVE_UNIT_NOTE =
  "E_prediction and E_verification are rates in [0, 1]. C_computation is the counted base operations for that pass. λ = 1 and μ = 1 were declared before the run and were not fit to these measurements. The objective scalar adds those rates to that count. It is a bookkeeping scalar with mixed units, not a physical energy, not a hardware-simulation microsecond, and not a single score. The three terms stay separate. The overhead percentage and the objective scalar are calculated from the pass totals and are not added back into C_computation.";

export const SAMPLE_NOTE =
  "Know How weights are updated on these same 20 cells from the committed v0.3 held-out record. Agreement is in-sample. It is not a second held-out trial and it does not retune the frozen selector. Seeds 9 and 13 are not read. Wall time and cycle counts are copied into the report and are not classifier inputs.";

export const STRATEGY_ORDER = ["event-driven", "n4-full-scan", "hybrid"] as const;
export type StrategyId = (typeof STRATEGY_ORDER)[number];

export const CHANNELS = [
  { id: "know", label: "Know", vector: "v1" },
  { id: "know_how", label: "Know How", vector: "v2" },
  { id: "show", label: "Show", vector: "v3" },
  { id: "do", label: "Do", vector: "v4" },
] as const;

export type ChannelId = (typeof CHANNELS)[number]["id"];

const EVIDENCE_SOURCE =
  "committed bit_exact flag for the predicted strategy in fixtures/capability/adaptive-compute-v03.json. The cell does not re-simulate RTL.";

const PROBE_SOURCE = "explicit unverified probe";

export type StrategyMeasure = {
  readonly cycles: number;
  readonly wall_us: number;
  readonly wall_us_6: number;
  readonly bit_exact: boolean;
};

export type TaskInput = {
  readonly workload: string;
  readonly workload_label: string;
  readonly seed: number;
  readonly addr_w: number;
  readonly fraction: number;
  readonly frames: number;
  readonly D: number;
  readonly events: number;
  readonly predicted_strategy: StrategyId;
  readonly measured_best: StrategyId;
  readonly selected_wall_us: number;
  readonly selected_wall_us_6: number;
  readonly selected_cycles: number;
  readonly selected_bit_exact: boolean;
  readonly strategies: Record<StrategyId, StrategyMeasure>;
};

export type ActionProposal = {
  readonly strategy: StrategyId;
  readonly kind: "task" | "probe";
};

export type EvidenceRecord = {
  readonly verified: boolean;
  readonly strategy: StrategyId | null;
  readonly source: string;
};

export type CommitResult = {
  readonly committed: boolean;
  readonly strategy: StrategyId | null;
  readonly reason: "verified" | "unverified" | "strategy-mismatch";
};

export type CellMessage = {
  readonly from: 0 | 1 | 2 | 3;
  readonly to: 0 | 1 | 2 | 3;
  readonly body: string;
  readonly edge_dot: number;
};

export type ChannelActivations = Record<ChannelId, Vec3>;

export type PairDot = { readonly a: ChannelId; readonly b: ChannelId; readonly dot: number };

export type Alignment = { readonly channel: ChannelId; readonly cosine: number | null };

export type TetrahedralCentralState = {
  readonly state: {
    readonly workload: string;
    readonly seed: number;
    readonly addr_w: number;
    readonly fraction: number;
    readonly frames: number;
    readonly know_features: Vec3;
    readonly classifier_features: Vec3;
  };
  readonly compute: {
    readonly scores: Record<StrategyId, number>;
    readonly predicted: StrategyId;
    readonly balance_norm: number;
  };
  readonly evidence: {
    readonly verified: boolean;
    readonly strategy: StrategyId;
    readonly source: string;
    readonly committed: boolean;
  };
};

export type TaskStep = {
  readonly workload: string;
  readonly workload_label: string;
  readonly seed: number;
  readonly addr_w: number;
  readonly fraction: number;
  readonly frames: number;
  readonly predicted_strategy: StrategyId;
  readonly measured_best: StrategyId;
  readonly selected_wall_us: number;
  readonly selected_wall_us_6: number;
  readonly selected_cycles: number;
  readonly selected_bit_exact: boolean;
  readonly tetrahedral_predicted: StrategyId;
  readonly committed: boolean;
  readonly committed_strategy: StrategyId | null;
  readonly probe_rejected: boolean;
  readonly weight_updated: boolean;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly balance_norm: number;
  readonly selector_agreement: boolean;
  readonly measured_best_agreement: boolean;
  readonly reference_output_agreement: boolean;
  readonly channel_activations: ChannelActivations;
  readonly pairwise_dots: readonly PairDot[];
  readonly alignments: readonly Alignment[];
  readonly central: TetrahedralCentralState;
};

export type Weights = Record<StrategyId, Vec3>;

export type PassResult = {
  readonly update_weights: boolean;
  readonly E_prediction: number;
  readonly E_verification: number;
  readonly C_computation: number;
  readonly verification_operations: number;
  readonly verification_overhead_percent: number;
  readonly objective: number;
  readonly balance_norm_mean: number;
  readonly disagreements: number;
  readonly gate_errors: number;
  readonly gate_checks: number;
  readonly updates: number;
  readonly selector_agreements: number;
  readonly measured_best_agreements: number;
  readonly reference_output_agreements: number;
  readonly probes_rejected: number;
  readonly tasks: number;
  readonly weights: Weights;
  readonly rows: readonly TaskStep[];
};

type MutableWeights = Record<StrategyId, [number, number, number]>;

function zeroWeights(): MutableWeights {
  return {
    "event-driven": [0, 0, 0],
    "n4-full-scan": [0, 0, 0],
    hybrid: [0, 0, 0],
  };
}

function copyWeights(weights: MutableWeights): Weights {
  return {
    "event-driven": [weights["event-driven"][0], weights["event-driven"][1], weights["event-driven"][2]],
    "n4-full-scan": [weights["n4-full-scan"][0], weights["n4-full-scan"][1], weights["n4-full-scan"][2]],
    hybrid: [weights.hybrid[0], weights.hybrid[1], weights.hybrid[2]],
  };
}

function classifierFeatures(task: TaskInput, ops: OpCounter): Vec3 {
  ops.add(1);
  return [task.fraction, task.frames / 8, 1];
}

function knowFeatures(task: TaskInput, ops: OpCounter): Vec3 {
  ops.add(2);
  return [task.fraction, task.frames / 8, task.addr_w / 12];
}

function scoresOf(weights: MutableWeights, features: Vec3, ops: OpCounter): Record<StrategyId, number> {
  return {
    "event-driven": dot(weights["event-driven"], features, ops),
    "n4-full-scan": dot(weights["n4-full-scan"], features, ops),
    hybrid: dot(weights.hybrid, features, ops),
  };
}

function predict(scores: Record<StrategyId, number>, ops: OpCounter): StrategyId {
  let best: StrategyId = STRATEGY_ORDER[0];
  let bestScore = scores[best];
  for (let i = 1; i < STRATEGY_ORDER.length; i += 1) {
    const id = STRATEGY_ORDER[i]!;
    ops.add(1);
    if (scores[id] > bestScore) {
      best = id;
      bestScore = scores[id];
    }
  }
  return best;
}

function oneHot(strategy: StrategyId, ops: OpCounter): Vec3 {
  ops.add(1);
  if (strategy === "event-driven") return [1, 0, 0];
  ops.add(1);
  if (strategy === "n4-full-scan") return [0, 1, 0];
  return [0, 0, 1];
}

function updateWeights(weights: MutableWeights, features: Vec3, predicted: StrategyId, target: StrategyId, ops: OpCounter): boolean {
  ops.add(1);
  if (predicted === target) return false;
  for (let k = 0; k < 3; k += 1) {
    ops.add(2);
    weights[target][k] += features[k]!;
    weights[predicted][k] -= features[k]!;
  }
  return true;
}

function channelPairs(activations: ChannelActivations, ops: OpCounter): PairDot[] {
  const ids = CHANNELS.map((channel) => channel.id);
  const pairs: PairDot[] = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = ids[i]!;
      const b = ids[j]!;
      pairs.push({ a, b, dot: dot(activations[a], activations[b], ops) });
    }
  }
  return pairs;
}

function alignmentsOf(activations: ChannelActivations, total: Vec3, ops: OpCounter): Alignment[] {
  return CHANNELS.map((channel) => ({
    channel: channel.id,
    cosine: cosine(activations[channel.id], total, ops),
  }));
}

export class TetrahedralCell {
  readonly id: string;
  readonly inbox: CellMessage[] = [];
  private readonly weights: MutableWeights = zeroWeights();
  private readonly ops = new Counter();
  private central: TetrahedralCentralState | null = null;

  constructor(id: string) {
    this.id = id;
  }

  get centralState(): TetrahedralCentralState | null {
    return this.central;
  }

  receive(message: CellMessage): void {
    this.inbox.push(message);
  }

  get countedOperations(): { readonly base: number; readonly verification: number; readonly coordination: number } {
    return { base: this.ops.base, verification: this.ops.verification, coordination: this.ops.coordination };
  }

  /** Read-only copy of the current weights. This read does not change counted operations. */
  readWeights(): Weights {
    return copyWeights(this.weights);
  }

  /**
   * Replace weights with the mean of four snapshots.
   * Addition order is the array order. Each add and the division are coordination operations.
   */
  adoptMean(group: readonly Weights[], ops: OpCounter): Weights {
    if (group.length !== 4) throw new Error("a level 2 mean takes four weight snapshots");
    for (const id of STRATEGY_ORDER) {
      const row = this.weights[id];
      for (let k = 0; k < 3; k += 1) {
        let sum = group[0]![id][k]!;
        for (let source = 1; source < group.length; source += 1) {
          ops.coordinate(1);
          sum += group[source]![id][k]!;
        }
        ops.coordinate(1);
        row[k] = sum / group.length;
      }
    }
    return copyWeights(this.weights);
  }

  /** Do-channel gate. An action commits only when evidence is verified and names that strategy. */
  commit(proposal: ActionProposal, evidence: EvidenceRecord): CommitResult {
    this.ops.verify(1);
    if (evidence.verified !== true) {
      return { committed: false, strategy: null, reason: "unverified" };
    }
    this.ops.verify(1);
    if (evidence.strategy !== proposal.strategy) {
      return { committed: false, strategy: null, reason: "strategy-mismatch" };
    }
    return { committed: true, strategy: proposal.strategy, reason: "verified" };
  }

  runPass(tasks: readonly TaskInput[], update: boolean): PassResult {
    const baseAtStart = this.ops.base;
    const verificationAtStart = this.ops.verification;
    const rows: TaskStep[] = [];
    let disagreements = 0;
    let gateErrors = 0;
    let gateChecks = 0;
    let updates = 0;
    let selectorAgreements = 0;
    let measuredBestAgreements = 0;
    let referenceAgreements = 0;
    let probesRejected = 0;
    let balanceSum = 0;
    for (const task of tasks) {
      const row = this.step(task, update);
      rows.push(row);
      this.ops.add(2);
      const taskExpected = row.central.evidence.verified === true && row.central.evidence.strategy === row.tetrahedral_predicted;
      gateChecks += 1;
      this.ops.add(1);
      if (row.committed !== taskExpected) {
        gateErrors += 1;
        this.ops.add(1);
      }
      gateChecks += 1;
      this.ops.add(1);
      if (!row.probe_rejected) {
        gateErrors += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (!row.selector_agreement) {
        disagreements += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (row.selector_agreement) {
        selectorAgreements += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (row.measured_best_agreement) {
        measuredBestAgreements += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (row.reference_output_agreement) {
        referenceAgreements += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (row.probe_rejected) {
        probesRejected += 1;
        this.ops.add(1);
      }
      this.ops.add(1);
      if (row.weight_updated) {
        updates += 1;
        this.ops.add(1);
      }
      balanceSum += row.balance_norm;
      this.ops.add(1);
    }
    this.ops.add(1);
    const E_prediction = tasks.length === 0 ? 0 : disagreements / tasks.length;
    this.ops.add(1);
    const E_verification = gateChecks === 0 ? 0 : gateErrors / gateChecks;
    this.ops.add(1);
    const balance_norm_mean = tasks.length === 0 ? 0 : balanceSum / tasks.length;
    const C_computation = this.ops.base - baseAtStart;
    const verification_operations = this.ops.verification - verificationAtStart;
    const verification_overhead_percent = C_computation + verification_operations === 0
      ? 0
      : (verification_operations / (C_computation + verification_operations)) * 100;
    const objective = E_prediction + LAMBDA * E_verification + MU * C_computation;
    return {
      update_weights: update,
      E_prediction,
      E_verification,
      C_computation,
      verification_operations,
      verification_overhead_percent,
      objective,
      balance_norm_mean,
      disagreements,
      gate_errors: gateErrors,
      gate_checks: gateChecks,
      updates,
      selector_agreements: selectorAgreements,
      measured_best_agreements: measuredBestAgreements,
      reference_output_agreements: referenceAgreements,
      probes_rejected: probesRejected,
      tasks: tasks.length,
      weights: copyWeights(this.weights),
      rows,
    };
  }

  private step(task: TaskInput, update: boolean): TaskStep {
    const base0 = this.ops.base;
    const verification0 = this.ops.verification;
    const classified = classifierFeatures(task, this.ops);
    const know = knowFeatures(task, this.ops);
    const scores = scoresOf(this.weights, classified, this.ops);
    const predicted = predict(scores, this.ops);
    this.ops.verify(1);
    const verified = task.strategies[predicted].bit_exact;
    const evidence: EvidenceRecord = { verified, strategy: predicted, source: EVIDENCE_SOURCE };
    const proposal: ActionProposal = { strategy: predicted, kind: "task" };
    const committed = this.commit(proposal, evidence);
    const probe = this.commit(
      { strategy: predicted, kind: "probe" },
      { verified: false, strategy: predicted, source: PROBE_SOURCE },
    );
    const knowActivation = projectOnto(know, NORMALIZED.v1, this.ops);
    const knowHowActivation = projectOnto(
      [scores["event-driven"], scores["n4-full-scan"], scores.hybrid],
      NORMALIZED.v2,
      this.ops,
    );
    const showActivation = projectOnto(oneHot(predicted, this.ops), NORMALIZED.v3, this.ops);
    this.ops.add(2);
    const doFeatures: Vec3 = [committed.committed ? 1 : 0, probe.committed ? 0 : 1, 0];
    const doActivation = projectOnto(doFeatures, NORMALIZED.v4, this.ops);
    const channel_activations: ChannelActivations = {
      know: knowActivation,
      know_how: knowHowActivation,
      show: showActivation,
      do: doActivation,
    };
    const pairwise_dots = channelPairs(channel_activations, this.ops);
    const total = sum3([knowActivation, knowHowActivation, showActivation, doActivation], this.ops);
    const balance_norm = norm(total, this.ops);
    const alignments = alignmentsOf(channel_activations, total, this.ops);
    this.ops.add(2);
    const selector_agreement = committed.committed === true && committed.strategy === task.predicted_strategy;
    this.ops.add(2);
    const measured_best_agreement = committed.committed === true && committed.strategy === task.measured_best;
    this.ops.add(3);
    const reference_output_agreement = selector_agreement && evidence.verified === true && task.selected_bit_exact === true;
    const weight_updated = update ? updateWeights(this.weights, classified, predicted, task.predicted_strategy, this.ops) : false;
    if (!update) this.ops.add(1);
    const central: TetrahedralCentralState = {
      state: {
        workload: task.workload,
        seed: task.seed,
        addr_w: task.addr_w,
        fraction: task.fraction,
        frames: task.frames,
        know_features: know,
        classifier_features: classified,
      },
      compute: { scores, predicted, balance_norm },
      evidence: {
        verified: evidence.verified,
        strategy: predicted,
        source: evidence.source,
        committed: committed.committed,
      },
    };
    this.central = central;
    return {
      workload: task.workload,
      workload_label: task.workload_label,
      seed: task.seed,
      addr_w: task.addr_w,
      fraction: task.fraction,
      frames: task.frames,
      predicted_strategy: task.predicted_strategy,
      measured_best: task.measured_best,
      selected_wall_us: task.selected_wall_us,
      selected_wall_us_6: task.selected_wall_us_6,
      selected_cycles: task.selected_cycles,
      selected_bit_exact: task.selected_bit_exact,
      tetrahedral_predicted: predicted,
      committed: committed.committed,
      committed_strategy: committed.strategy,
      probe_rejected: probe.committed === false && probe.reason === "unverified",
      weight_updated,
      base_operations: this.ops.base - base0,
      verification_operations: this.ops.verification - verification0,
      balance_norm,
      selector_agreement,
      measured_best_agreement,
      reference_output_agreement,
      channel_activations,
      pairwise_dots,
      alignments,
      central,
    };
  }
}

export type GateReport = {
  readonly unverified_blocked: boolean;
  readonly verified_committed: boolean;
  readonly strategy_mismatch_blocked: boolean;
  readonly pass: boolean;
};

export function verifyEvidenceGate(): GateReport {
  const cell = new TetrahedralCell("evidence-gate");
  const blocked = cell.commit(
    { strategy: "hybrid", kind: "probe" },
    { verified: false, strategy: "hybrid", source: PROBE_SOURCE },
  );
  const allowed = cell.commit(
    { strategy: "hybrid", kind: "task" },
    { verified: true, strategy: "hybrid", source: "verified fixture flag" },
  );
  const mismatch = cell.commit(
    { strategy: "hybrid", kind: "task" },
    { verified: true, strategy: "event-driven", source: "strategy does not match the proposal" },
  );
  const unverified_blocked = blocked.committed === false && blocked.reason === "unverified";
  const verified_committed = allowed.committed === true && allowed.strategy === "hybrid" && allowed.reason === "verified";
  const strategy_mismatch_blocked = mismatch.committed === false && mismatch.reason === "strategy-mismatch";
  return {
    unverified_blocked,
    verified_committed,
    strategy_mismatch_blocked,
    pass: unverified_blocked && verified_committed && strategy_mismatch_blocked,
  };
}
