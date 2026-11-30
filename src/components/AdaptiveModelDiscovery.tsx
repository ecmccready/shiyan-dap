import report from "../../fixtures/capability/adaptive-model-discovery-v1.json";
import registry from "../../fixtures/capability/candidate-model-registry.json";

function show(value: number | null): string {
  if (value === null) return "null";
  return String(value);
}

const conditions = [
  ["C", report.conditions.C],
  ["P", report.conditions.P],
  ["R", report.conditions.R],
  ["G", report.conditions.G],
] as const;

export function AdaptiveModelDiscovery({ tone, variant }: { tone: "dark" | "light"; variant: "full" | "note" }) {
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "scroll-mt-8 space-y-4 rounded-xl border border-zinc-800 p-5"
    : "mb-6 scroll-mt-8 space-y-4 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  if (variant === "note") {
    return (
      <p className="text-sm text-zinc-300" data-adaptive-model-discovery={report.verdict}>
        Adaptive model discovery is the current comparison. One process, separate chip and robotics models. Virtual chip candidate {registry.models[0]?.verdict}, model hash {registry.models[0]?.model_hash}. Robotics milestone {report.verdict}, abstention rate {report.abstention_rate}. Registry {registry.registry_sha256}. {report.label}{" "}
        Replay: <span className="font-mono">{report.replay.command}</span>.
      </p>
    );
  }
  return (
    <section className={shell} data-adaptive-model-discovery={report.verdict} id="adaptive-model-discovery">
      <p className="text-xs uppercase tracking-widest text-emerald-700">Current approach</p>
      <h2 className="text-xl font-medium">Adaptive model discovery</h2>
      <p className={`text-sm ${muted}`}>
        Shared steps: {registry.steps.join(" → ")}. {registry.state_note} Chip label: {registry.models[0]?.label} Robotics label: {registry.models[1]?.label}
      </p>
      <div className="space-y-3">
        {registry.models.map((model) => (
          <article key={model.id} className="space-y-2 rounded border border-current/10 p-3">
            <h3 className="text-base font-medium">{model.domain} · {model.id} · {model.verdict}</h3>
            <p className={`text-sm ${muted}`}>{model.applicable_conditions}</p>
            <p className={`text-sm ${muted}`}>
              Predicted action: {model.predicted_outcome.action}. Predicted numeric outcome: {model.predicted_outcome.numeric === null ? "absent" : String(model.predicted_outcome.numeric)}. {model.uncertainty}
            </p>
            <p className={`text-sm ${muted}`}>
              Strongest baseline: {model.strongest_baseline}. Model hash {model.model_hash}. {model.model_hash_note}
            </p>
            <ul className={`list-disc space-y-1 pl-5 text-sm ${muted}`}>
              {model.relationships.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className={`text-sm ${muted}`}>Registry SHA-256 {registry.registry_sha256}.</p>
      <h3 className="text-lg font-medium">Robotics milestone experiment</h3>
      <p className={`text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{report.label}</p>
      <p className={`text-sm ${muted}`}>{report.page_statement}</p>
      <p className={`text-sm ${muted}`}>
        Measured training relationships, recomputed from the committed plant and checked against the committed Φ. Predicted values are not in this table.
      </p>
      <ul className={`list-disc space-y-2 pl-5 text-sm ${muted}`}>
        {report.relationships.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className={`text-sm ${muted}`}>
        Abstain signal: a step with no history, or a residual bin whose decision is abstain, returns look-back and is counted. Abstention rate on the fresh rollout: {report.abstention_rate}. Fallback: {report.abstain_fallback}. {report.degeneracy_note}
      </p>
      <p className={`text-sm ${muted}`}>
        Targeted uncertainty: {report.targeted_uncertainty}
      </p>
      <p className={`text-sm font-medium ${tone === "dark" ? "text-amber-100" : "text-amber-900"}`}>
        {report.settles} {report.does_not_settle} Remaining uncertainty: {report.remaining_uncertainty}
      </p>
      <p className={`text-sm ${muted}`}>
        Fresh rollout, measured. Seeds {report.seeds.join(", ")}. Profiles {report.profiles.join(", ")}. Verdict {report.verdict} under {report.promote}. The acquisition gate stays {report.gate.status_line}, {report.gate.met_count} of {report.gate.condition_count}.
      </p>
      {report.cells.map((cell) => (
        <div key={`${cell.seed}-${cell.family}`} className="space-y-2">
          <h3 className="text-base font-medium">
            Seed {cell.seed} · {cell.disturbance_profile}
          </h3>
          <p className={`text-sm ${muted}`}>
            Abstentions {cell.learned_selector.abstentions} of {cell.learned_selector.greedy_steps + cell.learned_selector.lookback_steps}. Depth-8 look-back evaluations {cell.learned_selector.lookback_depth8_evaluations} versus always-look-back {cell.always_look_back.lookback_depth8_evaluations} (reduction {cell.learned_selector.compute_reduction_vs_look_back}). Joint additions {cell.learned_selector.lookback_joint_additions} versus {cell.always_look_back.lookback_joint_additions}. Action hash ties always-look-back: {String(cell.learned_selector.ties_always_look_back)}. Ties always-greedy: {String(cell.learned_selector.ties_always_greedy)}.
          </p>
          <ul className="space-y-2 text-sm">
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">learned selector</p>
              <p className="break-words font-mono text-xs">final {show(cell.learned_selector.final_error_m)} m · Φ {show(cell.learned_selector.phi)} · ΔΦ vs greedy {show(cell.learned_selector.delta_phi_vs_greedy)} · ΔΦ vs look-back {show(cell.learned_selector.delta_phi_vs_look_back)} · interventions {cell.learned_selector.interventions} · safety_stops {cell.learned_selector.safety_stops} · MTBI {show(cell.learned_selector.mtbi_seconds)} s · greedy steps {cell.learned_selector.greedy_steps} · look-back steps {cell.learned_selector.lookback_steps}</p>
            </li>
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">always-greedy</p>
              <p className="break-words font-mono text-xs">final {show(cell.always_greedy.final_error_m)} m · Φ {show(cell.always_greedy.phi)} · interventions {cell.always_greedy.interventions} · safety_stops {cell.always_greedy.safety_stops} · MTBI {show(cell.always_greedy.mtbi_seconds)} s · depth-8 evaluations {cell.always_greedy.lookback_depth8_evaluations}</p>
            </li>
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">always-look-back</p>
              <p className="break-words font-mono text-xs">final {show(cell.always_look_back.final_error_m)} m · Φ {show(cell.always_look_back.phi)} · interventions {cell.always_look_back.interventions} · safety_stops {cell.always_look_back.safety_stops} · MTBI {show(cell.always_look_back.mtbi_seconds)} s · depth-8 evaluations {cell.always_look_back.lookback_depth8_evaluations}</p>
            </li>
          </ul>
        </div>
      ))}
      <dl className="space-y-2 text-sm">
        {conditions.map(([name, condition]) => (
          <div key={name}>
            <dt className="font-medium">{name} {condition.pass ? "pass" : "fail"}</dt>
            <dd className={muted}>{condition.reason}</dd>
          </div>
        ))}
      </dl>
      <dl className={`space-y-2 text-xs ${muted}`}>
        <div>
          <dt>Frozen plan SHA-256</dt>
          <dd className="break-all font-mono">{report.plan_sha256}</dd>
        </div>
        <div>
          <dt>Plan commit</dt>
          <dd className="break-all font-mono">{report.plan_commit}</dd>
        </div>
        <div>
          <dt>Model SHA-256</dt>
          <dd className="break-all font-mono">{report.model_sha256}</dd>
        </div>
        <div>
          <dt>Fixture SHA-256</dt>
          <dd className="break-all font-mono">{report.fixture_sha256}</dd>
        </div>
        <div>
          <dt>Replay</dt>
          <dd className="font-mono">{report.replay.command}</dd>
        </div>
      </dl>
      <p className={`text-sm ${muted}`}>
        Power: needs real board. Not yet physically validated. No PHI. No clinical claims. Clinical validation and privacy safeguards are essential. This section does not write into Level 4. The acquisition gate stays LOCKED, 0 of 5. No automatic charging. The results above stay separate and are not combined into a single score.
      </p>
    </section>
  );
}
