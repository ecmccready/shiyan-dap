import snapshot from "../../../fixtures/capability/experience-graph-snapshot.json";

type Trace = {
  value: number | null;
  channel: string;
  unit: string | null;
  formula: string;
  note: string;
};

type Row = {
  id: string;
  domain: string;
  intervention: string;
  baseline: string;
  predicted: Trace;
  measured: Trace;
  predicted_strategy: string | null;
  measured_note: string;
};

type Condition = { id: string; evaluated: boolean; pass: boolean | null; reason: string };

type Verdict = {
  id: string;
  scope: string;
  verdict: string;
  evaluated: boolean;
  conditions: Condition[];
  promote_satisfied: boolean | null;
  summary: string;
  missing_experiment_id: string | null;
};

type ResultNode = {
  id: string;
  title: string;
  domain: string;
  disposition: string;
  fixture_path: string;
  reusable_when: string;
  promote_satisfied: boolean;
  conditions: Condition[];
};

type Principle = {
  id: string;
  claim: string;
  applicability: string;
  status: string;
  backing_result_ids: string[];
};

const view = snapshot as {
  snapshot_sha256: string;
  research_status: string;
  labels: { silicon: string; robotics: string };
  boundaries: { general_transfer: string; clinical_note: string; power: string; physical_validation: string };
  counts: Record<string, Trace>;
  counterfactuals: Row[];
  planner: {
    formula: string;
    input_note: string;
    frozen_plan_path: string;
    frozen_plan_sha256: string;
    chosen_id: string;
    hypothesis: string;
    execution: {
      marked_executed: boolean;
      frozen_file_executed: boolean;
      plan_id: string;
      results_path: string;
      supplement_path: string;
      plan_commit: string;
      supplement_commit: string;
      note: string;
    };
    ranked: {
      id: string;
      rank_label: string;
      input_kind: string;
      summary: string;
      information_gain: Trace;
      execution_cost: Trace;
      risk: Trace;
      uncertainty: Trace;
      score: Trace;
    }[];
  };
  experience: {
    results: ResultNode[];
    principles: Principle[];
    gate: { status_line: string; note: string; met_count: Trace; condition_count: Trace };
    v2: { present: boolean; note: string; verdict: string | null };
  };
  verdicts: Verdict[];
  features: { id: string; disturbance_profile: string; policy: string; experiment: string }[];
};

function showTrace(trace: Trace): string {
  if (trace.formula === "absent" || trace.value === null) return "absent";
  const unit = trace.unit === "us" ? " µs" : trace.unit === "phi" ? " Φ" : trace.unit ? ` ${trace.unit}` : "";
  return `${trace.value}${unit}`;
}

function channelLabel(trace: Trace): string {
  if (trace.formula === "absent" || trace.channel === "predicted") return "PREDICTED";
  if (trace.channel === "heuristic") return "HEURISTIC ESTIMATE";
  if (trace.formula === "baseline-minus-intervention" || trace.formula === "log-extract") return "MEASURED, recomputed";
  return "MEASURED";
}

function conditionText(condition: Condition): string {
  if (!condition.evaluated || condition.pass === null) return `${condition.id} not scored`;
  return `${condition.id} ${condition.pass ? "pass" : "fail"}`;
}

const countLabels: Record<string, string> = {
  silicon_measured: "Silicon measured",
  silicon_predicted: "Silicon predicted",
  robotics_measured: "Robotics measured",
  robotics_predicted: "Robotics predicted",
};

export function ImprovementMechanism() {
  return (
    <div className="space-y-8" data-improvement-mechanism data-snapshot-sha={view.snapshot_sha256} data-plan-sha={view.planner.frozen_plan_sha256}>
      <p className="text-sm text-zinc-300">
        {view.research_status}. The figures below are the committed snapshot. Silicon: {view.labels.silicon} Robotics: {view.labels.robotics}
      </p>
      <p className="text-sm text-zinc-400">{view.boundaries.general_transfer} Power: {view.boundaries.power}. {view.boundaries.physical_validation}. {view.boundaries.clinical_note}</p>

      <section className="space-y-3" id="system-model">
        <h3 className="text-lg font-semibold">SystemModel</h3>
        <p className="text-sm text-zinc-300">
          Reads the committed silicon and robotics fixtures and stores each observation as S_t = (x_t, u_t, y_t, c_t, e_t). Every record has one channel, measured or predicted, plus the fixture path and SHA-256. Predicted records name a strategy and leave the held-out outcome empty.
        </p>
        <dl className="grid gap-3 sm:grid-cols-2">
          {Object.entries(view.counts).map(([key, trace]) => (
            <div key={key} className="rounded-lg border border-zinc-800 p-3">
              <dt className="text-xs uppercase tracking-wide text-zinc-500">{countLabels[key] ?? key}</dt>
              <dd className="mt-1 font-mono text-lg text-zinc-100">{showTrace(trace)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-zinc-400">
          {view.features.length} robotics policy logs were reduced to contact-force, action-quartile, reward, and intervention features. {view.features.filter((feature) => feature.policy === "feature-selected").length} of those logs are the feature-selected arm, chosen from measured residuals at a latency of one step.
        </p>
      </section>

      <section className="space-y-3" id="counterfactual-engine">
        <h3 className="text-lg font-semibold">CounterfactualEngine</h3>
        <p className="text-sm text-zinc-300">
          ΔV = V(intervention) − V(baseline). For silicon, V is negative wall time, so a positive ΔV is faster. For robotics, V is Φ. PREDICTED and MEASURED stay in separate columns. Where the frozen file does not state a numeric prediction, the predicted cell is absent.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
                <th className="py-2 pr-3 font-medium">Comparison</th>
                <th className="py-2 pr-3 font-medium">PREDICTED</th>
                <th className="py-2 pr-3 font-medium">MEASURED</th>
              </tr>
            </thead>
            <tbody>
              {view.counterfactuals.map((row) => (
                <tr key={row.id} className="border-b border-zinc-900 align-top">
                  <td className="py-2 pr-3 text-zinc-200">
                    <span className="font-mono text-xs text-emerald-300">{row.domain}</span>
                    <span className="mt-1 block">{row.intervention} versus {row.baseline}</span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-amber-200">
                    {channelLabel(row.predicted)} {showTrace(row.predicted)}
                  </td>
                  <td className="py-2 pr-3 font-mono text-zinc-100">
                    {channelLabel(row.measured)} {showTrace(row.measured)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-400">
          The published v0.3 suite figure is 25.566089 µs against always-hybrid. Per-seed and per-family rows are recomputed sums of committed cell wall times. sparse, modest, and sustained tie always-hybrid because the selector chooses hybrid there. The burst family is the suite gain. v0.2 measured ΔV is 0 µs. A tie is not an improvement.
        </p>
      </section>

      <section className="space-y-3" id="experiment-planner">
        <h3 className="text-lg font-semibold">ExperimentPlanner</h3>
        <p className="text-sm text-zinc-300">
          {view.planner.formula}. {view.planner.input_note}
        </p>
        <p className="text-sm text-zinc-400">
          Frozen plan <span className="font-mono">{view.planner.frozen_plan_path}</span> SHA-256 <span className="break-all font-mono">{view.planner.frozen_plan_sha256}</span>. The frozen file stays unexecuted ({String(view.planner.execution.frozen_file_executed)}). The planner marks {view.planner.execution.plan_id} executed: {String(view.planner.execution.marked_executed)}. Seeds 9 and 13 stay forbidden.
        </p>
        <p className="text-sm text-zinc-300">{view.planner.execution.note}</p>
        <p className="text-sm text-zinc-300">{view.planner.hypothesis}</p>
        <ol className="list-none space-y-3 p-0">
          {view.planner.ranked.map((item) => (
            <li key={item.id} className="rounded-lg border border-zinc-800 p-3">
              <p className="font-mono text-xs text-emerald-300">{item.rank_label} · {item.input_kind}</p>
              <p className="mt-1 text-sm text-zinc-100">{item.id}</p>
              <p className="mt-1 text-sm text-zinc-400">{item.summary}</p>
              <p className="mt-2 font-mono text-xs text-zinc-400">
                information gain {showTrace(item.information_gain)} · cost {showTrace(item.execution_cost)} · risk {showTrace(item.risk)} · uncertainty {showTrace(item.uncertainty)} · score {showTrace(item.score)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3" id="experience-graph">
        <h3 className="text-lg font-semibold">ExperienceGraph</h3>
        <p className="text-sm text-zinc-300">
          Results are specific measured outcomes. Principles are claims with stated applicability. A principle is supported only with at least two retained Promote results in different domains. The acquisition gate is {view.experience.gate.status_line}, {showTrace(view.experience.gate.met_count)} of {showTrace(view.experience.gate.condition_count)}. {view.experience.v2.note}
        </p>
        <div className="space-y-2">
          {view.experience.results.map((result) => (
            <article key={result.id} className="rounded-lg border border-zinc-800 p-3">
              <p className="text-sm text-zinc-100">{result.title} · {result.disposition}</p>
              <p className="mt-1 font-mono text-xs text-zinc-500">{result.conditions.map(conditionText).join(" · ")} · Promote {result.promote_satisfied ? "pass" : "fail"}</p>
              <p className="mt-1 text-sm text-zinc-400">{result.reusable_when}</p>
            </article>
          ))}
        </div>
        <div className="space-y-2">
          {view.experience.principles.map((principle) => (
            <article key={principle.id} className="rounded-lg border border-zinc-800 p-3">
              <p className="font-mono text-xs uppercase tracking-wide text-amber-200">principle · {principle.status}</p>
              <p className="mt-1 text-sm text-zinc-100">{principle.claim}</p>
              <p className="mt-1 text-sm text-zinc-400">{principle.applicability}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-3" id="transfer-evaluator-v2">
        <h3 className="text-lg font-semibold">TransferEvaluator v2</h3>
        <p className="text-sm text-zinc-300">
          Promote(r) = C ∧ P ∧ R ∧ G. The silicon suite verdict uses measured held-out cells. The feature-selected verdict uses the measured residual log. It does not borrow the v1 schedule result. v1 and v2 stay in the graph as history.
        </p>
        {view.verdicts.map((verdict) => (
          <article key={verdict.id} className="rounded-lg border border-zinc-800 p-3" data-transfer-verdict={verdict.verdict}>
            <p className="font-mono text-xs text-emerald-300">{verdict.verdict}</p>
            <p className="mt-1 text-sm text-zinc-100">{verdict.id}</p>
            <p className="mt-1 text-sm text-zinc-300">{verdict.summary}</p>
            <p className="mt-1 text-sm text-zinc-400">{verdict.scope}</p>
            <p className="mt-1 font-mono text-xs text-zinc-500">{verdict.conditions.map(conditionText).join(" · ")}</p>
            {verdict.missing_experiment_id ? <p className="mt-1 text-sm text-zinc-400">Missing experiment: {verdict.missing_experiment_id}</p> : null}
          </article>
        ))}
      </section>
      <p className="break-all font-mono text-xs text-zinc-500">snapshot SHA-256 {view.snapshot_sha256}</p>
    </div>
  );
}
