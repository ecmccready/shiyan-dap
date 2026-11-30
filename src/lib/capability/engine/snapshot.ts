/**
 * Deterministic snapshot of the five read-only modules.
 * The snapshot hash covers the body. This module does not write into Level 4.
 */
import type { Evidence } from "./evidence";
import { loadEvidence } from "./evidence";
import { MISSING_LOG_ID, PLAN_PATH, RESEARCH_BADGE, RESEARCH_STATUS, ROBOTICS_LABEL, SILICON_LABEL, SNAPSHOT_PATH } from "./constants";
import { buildCounterfactuals } from "./counterfactual-engine";
import { buildExperienceGraph } from "./experience-graph";
import { readFrozenPlan } from "./experiment-planner";
import { seal } from "./hash";
import { buildSystemModel } from "./system-model";
import { evaluateTransferV2 } from "./transfer-evaluator-v2";
import { ref, verifyTrace, walkTraces, type NumberTrace } from "./traces";

export { SNAPSHOT_PATH };

function countTrace(evidence: Evidence, value: number, note: string): NumberTrace {
  const sources = Object.keys(evidence.files).sort().map((path) => ref(evidence, path, ""));
  return {
    value,
    channel: "recomputed",
    unit: "count",
    formula: "count",
    sources,
    baseline_sources: [],
    intervention_sources: [],
    note,
  };
}

export function bareNumbersOutsideTraces(value: unknown, path: string[] = []): string[] {
  const problems: string[] = [];
  const visit = (current: unknown, parts: string[]): void => {
    if (Array.isArray(current)) {
      current.forEach((item, index) => visit(item, [...parts, String(index)]));
      return;
    }
    if (current !== null && typeof current === "object") {
      const record = current as Record<string, unknown>;
      if (typeof record.formula === "string" && "channel" in record) return;
      if (parts[0] === "plan") return;
      for (const key of Object.keys(record)) visit(record[key], [...parts, key]);
      return;
    }
    if (typeof current === "number") problems.push(parts.join("."));
  };
  visit(value, path);
  return problems;
}

export function buildSnapshot(root: string): { body: Record<string, unknown>; text: string; snapshot_sha256: string } {
  const evidence = loadEvidence(root);
  const model = buildSystemModel(evidence);
  const rows = buildCounterfactuals(evidence);
  const graph = buildExperienceGraph(evidence, rows);
  const frozen = readFrozenPlan(root, evidence, model);
  const verdicts = evaluateTransferV2({ evidence, model, rows, plan: frozen.body, graph });
  const gate = evidence.packs[0]!;
  const ranked = frozen.body.candidates.map((candidate, index) => ({
    id: candidate.id,
    rank_label: `rank ${index + 1}`,
    input_kind: candidate.input_kind,
    summary: candidate.summary,
    information_gain: {
      value: candidate.information_gain,
      channel: "heuristic" as const,
      unit: null,
      formula: "heuristic-literal" as const,
      sources: [{ path: PLAN_PATH, sha256: frozen.file_sha256, pointer: `candidates.${index}.information_gain` }],
      baseline_sources: [],
      intervention_sources: [],
      note: "Heuristic estimate, not a measurement.",
    },
    execution_cost: {
      value: candidate.execution_cost,
      channel: "heuristic" as const,
      unit: null,
      formula: "heuristic-literal" as const,
      sources: [{ path: PLAN_PATH, sha256: frozen.file_sha256, pointer: `candidates.${index}.execution_cost` }],
      baseline_sources: [],
      intervention_sources: [],
      note: "Heuristic estimate, not a measurement.",
    },
    risk: {
      value: candidate.risk,
      channel: "heuristic" as const,
      unit: null,
      formula: "heuristic-literal" as const,
      sources: [{ path: PLAN_PATH, sha256: frozen.file_sha256, pointer: `candidates.${index}.risk` }],
      baseline_sources: [],
      intervention_sources: [],
      note: "Heuristic estimate, not a measurement.",
    },
    uncertainty: {
      value: candidate.uncertainty,
      channel: "heuristic" as const,
      unit: null,
      formula: "heuristic-literal" as const,
      sources: [{ path: PLAN_PATH, sha256: frozen.file_sha256, pointer: `candidates.${index}.uncertainty` }],
      baseline_sources: [],
      intervention_sources: [],
      note: "Heuristic estimate, not a measurement.",
    },
    score: {
      value: candidate.score,
      channel: "heuristic" as const,
      unit: null,
      formula: "heuristic-literal" as const,
      sources: [{ path: PLAN_PATH, sha256: frozen.file_sha256, pointer: `candidates.${index}.score` }],
      baseline_sources: [],
      intervention_sources: [],
      note: "Heuristic score from the declared formula. Not a measurement.",
    },
  }));
  const body: Record<string, unknown> = {
    format: "improvement-engine-snapshot-v1",
    research_status: RESEARCH_STATUS,
    research_badge: RESEARCH_BADGE,
    labels: { silicon: SILICON_LABEL, robotics: ROBOTICS_LABEL },
    boundaries: {
      level4_writes: false,
      production_wiring: false,
      phi: false,
      clinical_claims: false,
      clinical_note: "Clinical validation and privacy safeguards are essential.",
      automatic_charging: false,
      power: "needs real board",
      physical_validation: "not yet physically validated",
      single_score: false,
      scp_unwired: true,
      m1_m5_unchanged: true,
      general_transfer: evidence.discovery.present
        ? "Not claimed. The feature-selected log scores one silicon rule in one simulated robotics setting. Adaptive model discovery is a separate robotics comparison fit on measured robotics fixtures. Neither settles general cross-domain transfer, a live Isaac Lab run, or physical hardware."
        : "Not claimed. The feature-selected log scores one silicon rule in one simulated robotics setting. That does not settle general cross-domain transfer, a live Isaac Lab run, or physical hardware.",
    },
    counts: {
      silicon_measured: countTrace(evidence, model.counts.silicon_measured, "Count of measured silicon state records."),
      silicon_predicted: countTrace(evidence, model.counts.silicon_predicted, "Count of predicted silicon state records. These name a strategy and do not carry a held-out wall time."),
      robotics_measured: countTrace(evidence, model.counts.robotics_measured, "Count of measured robotics state records, including trajectory-feature records."),
      robotics_predicted: countTrace(evidence, model.counts.robotics_predicted, "Count of predicted robotics state records."),
    },
    counterfactuals: rows,
    planner: {
      formula: frozen.body.scoring_formula,
      input_note: frozen.body.scoring_note,
      frozen_plan_path: PLAN_PATH,
      frozen_plan_sha256: frozen.plan_sha256,
      chosen_id: frozen.body.chosen_id,
      hypothesis: frozen.body.hypothesis,
      execution: {
        marked_executed: evidence.featureSelected.present,
        frozen_file_executed: false,
        plan_id: MISSING_LOG_ID,
        results_path: evidence.featureSelected.path,
        supplement_path: evidence.featureSelected.supplement_path ?? "fixtures/capability/transfer-feature-selected-v1-prereg.json",
        plan_commit: evidence.featureSelected.plan_commit ?? "",
        supplement_commit: evidence.featureSelected.supplement_commit ?? "",
        note: evidence.featureSelected.present
          ? `The frozen plan file is unchanged and its executed field stays false. The later fixture ran ${MISSING_LOG_ID}. Verdict ${evidence.featureSelected.verdict}. ${evidence.featureSelected.settles} ${evidence.featureSelected.does_not_settle}`
          : "The chosen test has no committed feature-selected fixture yet.",
      },
      ranked,
    },
    plan: frozen.body,
    experience: {
      results: graph.results,
      principles: graph.principles,
      gate: {
        id: graph.gate.id,
        title: graph.gate.title,
        status_line: graph.gate.status_line,
        fixture_path: graph.gate.fixture_path,
        fixture_sha256: graph.gate.fixture_sha256,
        note: graph.gate.note,
        met_count: {
          value: graph.gate.met_count,
          channel: "measured" as const,
          unit: "count",
          formula: "identity" as const,
          sources: [{ path: gate.path, sha256: gate.sha256, pointer: "gate.met_count" }],
          baseline_sources: [],
          intervention_sources: [],
          note: "Acquisition gate met_count from the depth-8 evidence pack.",
        },
        condition_count: {
          value: graph.gate.condition_count,
          channel: "measured" as const,
          unit: "count",
          formula: "identity" as const,
          sources: [{ path: gate.path, sha256: gate.sha256, pointer: "gate.condition_count" }],
          baseline_sources: [],
          intervention_sources: [],
          note: "Acquisition gate condition_count from the depth-8 evidence pack.",
        },
      },
      v2: graph.v2,
    },
    verdicts,
    features: model.features.map((feature) => ({
      id: feature.id,
      disturbance_profile: feature.disturbance_profile,
      policy: feature.policy,
      experiment: feature.experiment,
      traces: feature.traces,
    })),
    candidate_registry: evidence.registry.present
      ? {
          path: evidence.registry.path,
          sha256: evidence.registry.sha256,
          silicon_verdict: evidence.registry.silicon_verdict,
          robotics_verdict: evidence.registry.robotics_verdict,
          silicon_model_hash: evidence.registry.silicon_model_hash,
          robotics_model_hash: evidence.registry.robotics_model_hash,
          seal_sha256: evidence.registry.seal_sha256,
          note: "Candidate models stay separate by domain. Chip state is not robot state. Hashes are the values frozen before held-out evaluation.",
        }
      : {
          path: evidence.registry.path,
          sha256: null,
          present: false,
          note: "The candidate registry file is not in this tree.",
        },
    provenance_files: Object.keys(evidence.files).sort().map((path) => ({ path, sha256: evidence.files[path] })),
  };
  const traces: NumberTrace[] = [];
  walkTraces(body, traces);
  const cache = new Map<string, unknown>();
  for (const trace of traces) verifyTrace(root, trace, cache);
  const bare = bareNumbersOutsideTraces(body);
  if (bare.length > 0) throw new Error(`numeric values outside traces: ${bare.slice(0, 12).join(", ")}`);
  const sealed = seal(body, "snapshot_sha256");
  return { body, text: sealed.text, snapshot_sha256: sealed.hash };
}
