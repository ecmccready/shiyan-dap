import report from "../../fixtures/capability/transfer-silicon-to-robotics-v2.json";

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

export function SiliconRoboticsTransferV2({ tone, variant }: { tone: "dark" | "light"; variant: "full" | "note" }) {
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "scroll-mt-8 space-y-4 rounded-xl border border-zinc-800 p-5"
    : "mb-6 scroll-mt-8 space-y-4 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  if (variant === "note") {
    return (
      <p className="text-sm text-zinc-300" data-silicon-robotics-transfer-v2={report.verdict} data-v1-evidence-relation={report.v1_evidence_relation}>
        {report.v1_evidence_relation_reason}{" "}
        Verdict {report.verdict}. {report.proof_note}{" "}
        Replay: <span className="font-mono">{report.replay.command}</span>.
      </p>
    );
  }
  return (
    <section className={shell} data-silicon-robotics-transfer-v2={report.verdict} data-v1-evidence-relation={report.v1_evidence_relation} id="silicon-robotics-transfer-v2">
      <p className="text-xs uppercase tracking-widest text-amber-700">Second transfer test</p>
      <h2 className="text-xl font-medium">Silicon to robotics, v2</h2>
      <p className={`text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{report.label}</p>
      <p className={`text-sm ${muted}`}>{report.page_statement}</p>
      <p className={`text-sm font-medium ${tone === "dark" ? "text-amber-100" : "text-amber-900"}`}>{report.v1_evidence_relation_reason}</p>
      <p className={`text-sm ${muted}`}>
        v1 stays in the section above as history. Hypothesis: {report.hypothesis} Verdict {report.verdict} under {report.promote}. The declared effect size is ΔΦ ≥ {report.thresholds.phi_effect_min} versus the better fixed policy, or strictly fewer interventions and safety stops than each fixed policy with ΔΦ not below -{report.thresholds.phi_not_worse_tolerance}. Profile {report.profile.family}. The acquisition gate stays {report.gate.status_line}, {report.gate.met_count} of {report.gate.condition_count}. This is simulation evidence, not a non-synthetic source observation.
      </p>
      <p className={`text-sm ${muted}`}>{report.mapping_summary.note}</p>
      <p className={`text-sm ${muted}`}>
        The better fixed policy is the higher Φ arm. Equal Φ then prefers fewer interventions, then fewer safety stops, then always-greedy. That choice uses only the two fixed arms. Selector ΔΦ versus always-greedy and versus always-look-back are both listed on each seed.
      </p>
      {report.seeds.map((seed) => (
        <div key={seed.seed} className="space-y-2">
          <h3 className="text-base font-medium">
            Seed {seed.seed} · {seed.disturbance_profile}
          </h3>
          <p className={`text-sm ${muted}`}>
            Better fixed policy: {seed.better_baseline}. Selector steps: look-back {seed.selector.lookback_steps}, greedy {seed.selector.greedy_steps}. Same policy everywhere: {String(seed.mapping.same_policy_everywhere)}. Action hash ties always-greedy: {String(seed.mapping.ties_always_greedy)}. Action hash ties always-look-back: {String(seed.mapping.ties_always_look_back)}.
          </p>
          <ul className="space-y-2 text-sm">
            <li className="min-w-0 rounded border border-current/10 p-2">
              <p className="font-medium">selector</p>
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
          <dt>Hypothesis SHA-256</dt>
          <dd className="break-all font-mono">{report.hypothesis_sha256}</dd>
        </div>
        <div>
          <dt>Prereg commit</dt>
          <dd className="break-all font-mono">{report.prereg_commit}</dd>
        </div>
        <div>
          <dt>Prereg SHA-256</dt>
          <dd className="break-all font-mono">{report.prereg_sha256}</dd>
        </div>
        <div>
          <dt>Silicon prediction SHA-256</dt>
          <dd className="break-all font-mono">{report.silicon.prediction_sha256}</dd>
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
        TransferEvaluator is a minimal read-only research implementation. SystemModel, CounterfactualEngine, ExperimentPlanner, and ExperienceGraph stay proposed and are not yet implemented. Power: needs real board. Not yet physically validated. No PHI. No clinical claims. Clinical validation and privacy safeguards are essential. This section does not write into Level 4. 4D-SCP stays unwired. No automatic charging. The results above stay separate and are not combined into a single score.
      </p>
    </section>
  );
}
