import report from "../../fixtures/capability/transfer-silicon-to-robotics-v1.json";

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

export function SiliconRoboticsTransfer({ tone, variant }: { tone: "dark" | "light"; variant: "full" | "note" }) {
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "space-y-4 rounded-xl border border-zinc-800 p-5"
    : "mb-6 space-y-4 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  if (variant === "note") {
    return (
      <p className="text-sm text-zinc-300" data-silicon-robotics-transfer={report.verdict}>
        {report.proof_note}{" "}
        Replay: <span className="font-mono">{report.replay.command}</span>.
      </p>
    );
  }
  return (
    <section className={shell} data-silicon-robotics-transfer={report.verdict} id="silicon-robotics-transfer">
      <p className="text-xs uppercase tracking-widest text-amber-700">One transfer test</p>
      <h2 className="text-xl font-medium">Silicon to robotics</h2>
      <p className={`text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{report.label}</p>
      <p className={`text-sm ${muted}`}>{report.page_statement}</p>
      <p className={`text-sm ${muted}`}>
        Hypothesis: {report.hypothesis} Verdict {report.verdict} under {report.promote}. The acquisition gate stays {report.gate.status_line}, {report.gate.met_count} of {report.gate.condition_count}. This is simulation evidence, not a non-synthetic source observation.
      </p>
      <p className={`text-sm ${muted}`}>{report.mapping_summary.note}</p>
      <p className={`text-sm ${muted}`}>
        The frozen ranking names the better fixed policy by intervention count before Φ. Selector ΔΦ versus always-greedy and versus always-look-back are both in the table. Promotion uses only the better fixed policy.
      </p>
      {report.seeds.map((seed) => (
        <div key={seed.seed} className="space-y-2">
          <h3 className="text-base font-medium">
            Seed {seed.seed} · {seed.disturbance_profile}
          </h3>
          <p className={`text-sm ${muted}`}>
            Better fixed policy: {seed.better_baseline}. Selector steps: look-back {seed.selector.lookback_steps}, greedy {seed.selector.greedy_steps}. Same policy everywhere: {String(seed.mapping.same_policy_everywhere)}. Action hash ties always-greedy: {String(seed.mapping.ties_always_greedy)}. Action hash ties always-look-back: {String(seed.mapping.ties_always_look_back)}.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
              <thead>
                <tr className={muted}>
                  <th className="py-1 pr-3 font-medium">Arm</th>
                  <th className="py-1 pr-3 font-medium">Final m</th>
                  <th className="py-1 pr-3 font-medium">Φ</th>
                  <th className="py-1 pr-3 font-medium">ΔΦ selector − arm</th>
                  <th className="py-1 pr-3 font-medium">Interventions</th>
                  <th className="py-1 pr-3 font-medium">safety_stops</th>
                  <th className="py-1 pr-3 font-medium">MTBI s</th>
                </tr>
              </thead>
              <tbody className="font-mono text-xs">
                <tr>
                  <td className="py-1 pr-3">selector</td>
                  <td className="py-1 pr-3">{show(seed.selector.final_distance_m)}</td>
                  <td className="py-1 pr-3">{show(seed.selector.phi)}</td>
                  <td className="py-1 pr-3">{show(seed.selector.delta_phi_vs_baseline)} vs {seed.better_baseline}</td>
                  <td className="py-1 pr-3">{seed.selector.intervention_count}</td>
                  <td className="py-1 pr-3">{seed.selector.safety_stop_count}</td>
                  <td className="py-1 pr-3">{show(seed.selector.mtbi_seconds)}</td>
                </tr>
                <tr>
                  <td className="py-1 pr-3">always-greedy</td>
                  <td className="py-1 pr-3">{show(seed.greedy.final_distance_m)}</td>
                  <td className="py-1 pr-3">{show(seed.greedy.phi)}</td>
                  <td className="py-1 pr-3">{show(seed.selector.delta_phi_vs_greedy)}</td>
                  <td className="py-1 pr-3">{seed.greedy.intervention_count}</td>
                  <td className="py-1 pr-3">{seed.greedy.safety_stop_count}</td>
                  <td className="py-1 pr-3">{show(seed.greedy.mtbi_seconds)}</td>
                </tr>
                <tr>
                  <td className="py-1 pr-3">always-look-back</td>
                  <td className="py-1 pr-3">{show(seed.look_back.final_distance_m)}</td>
                  <td className="py-1 pr-3">{show(seed.look_back.phi)}</td>
                  <td className="py-1 pr-3">{show(seed.selector.delta_phi_vs_look_back)}</td>
                  <td className="py-1 pr-3">{seed.look_back.intervention_count}</td>
                  <td className="py-1 pr-3">{seed.look_back.safety_stop_count}</td>
                  <td className="py-1 pr-3">{show(seed.look_back.mtbi_seconds)}</td>
                </tr>
              </tbody>
            </table>
          </div>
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
