import report from "../../fixtures/capability/transfer-feature-selected-v1.json";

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

export function FeatureSelectedTransfer({ tone, variant }: { tone: "dark" | "light"; variant: "full" | "note" }) {
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "scroll-mt-8 space-y-4 rounded-xl border border-zinc-800 p-5"
    : "mb-6 scroll-mt-8 space-y-4 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  if (variant === "note") {
    return (
      <p className="text-sm text-zinc-300" data-feature-selected-transfer={report.verdict}>
        {report.settles} {report.does_not_settle} Verdict {report.verdict}. {report.label}{" "}
        Replay: <span className="font-mono">{report.replay.command}</span>.
      </p>
    );
  }
  return (
    <section className={shell} data-feature-selected-transfer={report.verdict} id="feature-selected-transfer">
      <p className="text-xs uppercase tracking-widest text-amber-700">Feature-selected transfer test</p>
      <h2 className="text-xl font-medium">Silicon rule from measured robotics features</h2>
      <p className={`text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{report.label}</p>
      <p className={`text-sm ${muted}`}>{report.page_statement}</p>
      <p className={`text-sm font-medium ${tone === "dark" ? "text-amber-100" : "text-amber-900"}`}>{report.settles} {report.does_not_settle}</p>
      <p className={`text-sm ${muted}`}>
        v1 and v2 stay above as history. This run does not reuse their ΔΦ values. Hypothesis: {report.hypothesis} Verdict {report.verdict} under {report.promote}. The selector is not degenerate: {String(!report.degenerate)}. {report.mapping_summary.note}
      </p>
      <p className={`text-sm ${muted}`}>
        Driving signals: {report.measured_features.driving_signals.join("; ")}. Latency: {report.measured_features.latency} Extracted on every step and not used as the class cut: {report.measured_features.extracted_on_every_step_and_not_the_class_cut.join(", ")}. {report.measured_features.does_not_read}
      </p>
      <p className={`text-sm ${muted}`}>
        Parameters from the frozen plan: {report.parameter_sources.from_the_plan.join("; ")}. Parameters from the supplement: {report.parameter_sources.from_the_supplement.join("; ")}.
      </p>
      <p className={`text-sm ${muted}`}>
        The better fixed policy is the higher Φ arm. Equal Φ then prefers fewer interventions, then fewer safety stops, then always-greedy. That choice uses only the two fixed arms. The acquisition gate stays {report.gate.status_line}, {report.gate.met_count} of {report.gate.condition_count}.
      </p>
      {report.seeds.map((seed) => (
        <div key={seed.seed} className="space-y-2">
          <h3 className="text-base font-medium">
            Seed {seed.seed} · {seed.disturbance_profile}
          </h3>
          <p className={`text-sm ${muted}`}>
            Better fixed policy: {seed.better_baseline}. Selector steps: look-back {seed.mapping.lookback_steps}, greedy {seed.mapping.greedy_steps}. Classes: sparse {seed.mapping.class_steps.sparse}, modest {seed.mapping.class_steps.modest}, burst {seed.mapping.class_steps.burst}, sustained {seed.mapping.class_steps.sustained}. Same policy everywhere: {String(seed.mapping.same_policy_everywhere)}. Action hash ties always-greedy: {String(seed.mapping.ties_always_greedy)}. Action hash ties always-look-back: {String(seed.mapping.ties_always_look_back)}.
          </p>
          <ul className="space-y-2 text-sm">
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">feature-selected</p>
              <p className="break-words font-mono text-xs">final {show(seed.selector.final_error_m)} m · Φ {show(seed.selector.phi)} · ΔΦ vs {seed.better_baseline} {show(seed.selector.delta_phi_vs_baseline)} · ΔΦ vs greedy {show(seed.selector.delta_phi_vs_greedy)} · ΔΦ vs look-back {show(seed.selector.delta_phi_vs_look_back)} · interventions {seed.selector.interventions} · safety_stops {seed.selector.safety_stops} · MTBI {show(seed.selector.mtbi_seconds)} s</p>
            </li>
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">always-greedy</p>
              <p className="break-words font-mono text-xs">final {show(seed.always_greedy.final_error_m)} m · Φ {show(seed.always_greedy.phi)} · ΔΦ selector−arm {show(seed.selector.delta_phi_vs_greedy)} · interventions {seed.always_greedy.interventions} · safety_stops {seed.always_greedy.safety_stops} · MTBI {show(seed.always_greedy.mtbi_seconds)} s</p>
            </li>
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">always-look-back</p>
              <p className="break-words font-mono text-xs">final {show(seed.always_look_back.final_error_m)} m · Φ {show(seed.always_look_back.phi)} · ΔΦ selector−arm {show(seed.selector.delta_phi_vs_look_back)} · interventions {seed.always_look_back.interventions} · safety_stops {seed.always_look_back.safety_stops} · MTBI {show(seed.always_look_back.mtbi_seconds)} s</p>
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
          <dt>Plan SHA-256</dt>
          <dd className="break-all font-mono">{report.plan_sha256}</dd>
        </div>
        <div>
          <dt>Plan commit</dt>
          <dd className="break-all font-mono">{report.plan_commit}</dd>
        </div>
        <div>
          <dt>Supplement SHA-256</dt>
          <dd className="break-all font-mono">{report.supplement_sha256}</dd>
        </div>
        <div>
          <dt>Supplement commit</dt>
          <dd className="break-all font-mono">{report.supplement_commit}</dd>
        </div>
        <div>
          <dt>Hypothesis SHA-256</dt>
          <dd className="break-all font-mono">{report.hypothesis_sha256}</dd>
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
