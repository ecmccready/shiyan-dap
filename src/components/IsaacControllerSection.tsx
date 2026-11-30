import { IsaacFixtureCard } from "@/components/IsaacFixtureCard";
import { loadIsaacController } from "@/lib/trajectory/isaaclab-controller-load";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";

function show(value: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "null";
  return String(value);
}

function events(label: string, rows: { frame: number; flag: string; contact_force_n: number }[]): string {
  if (!rows.length) return `${label}: none`;
  return `${label}: ${rows.map((row) => `step ${row.frame} ${row.flag}, ${row.contact_force_n} N`).join("; ")}`;
}

export function IsaacControllerSection({ tone }: { tone: "dark" | "light" }) {
  const pack = loadIsaacController();
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "mb-10 rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-100"
    : "mb-6 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  return (
    <section className={shell} data-isaac-controller={pack.verdict}>
      <p className="text-xs uppercase tracking-widest text-amber-700">Controller fix</p>
      <h2 className="mt-2 text-xl font-medium">Pre-registered torque-aware damping</h2>
      <p className={`mt-3 text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{ISAACLAB_FIXTURE_LABEL}</p>
      <p className={`mt-2 text-sm ${muted}`}>
        Candidate {pack.candidate_name}. Overall verdict {pack.verdict}. Applied kp {pack.controller.kp_applied}, applied kd {pack.controller.kd_applied}, torque limit {pack.controller.tau_max_nm} Nm ({pack.controller.tau_max_status}). Look-back depth {pack.controller.lookback_window}. The legacy PD stays selectable. Depth-8 history and the depth-4 follow-up stay on the page. The acquisition gate stays locked.
      </p>
      <p className={`mt-2 text-sm ${muted}`}>{pack.mtbi_note}</p>
      {pack.reasons.length > 0 ? (
        <p className={`mt-2 text-sm ${muted}`}>Rejected because {pack.reasons.join("; ")}.</p>
      ) : null}
      <dl className="mt-4 space-y-2 text-sm">
        <div>
          <dt className={muted}>Prereg SHA-256</dt>
          <dd className="break-all font-mono text-xs">{pack.hashes.prereg_sha256}</dd>
        </div>
        <div>
          <dt className={muted}>Evidence pack SHA-256</dt>
          <dd className="break-all font-mono text-xs">{pack.evidence_sha256}</dd>
        </div>
        <div>
          <dt className={muted}>Acquisition gate</dt>
          <dd>{pack.gate.status_line}, {pack.gate.met_count} of {pack.gate.condition_count}. Synthetic fixture evidence meets none of the conditions.</dd>
        </div>
        <div>
          <dt className={muted}>Undisturbed final distance, look-back / greedy</dt>
          <dd>
            {show(pack.undisturbed.look_back.final_distance_m)} m / {show(pack.undisturbed.greedy.final_distance_m)} m.
            Reached target: {pack.undisturbed.reached ? "yes" : "no"}.
            Profile {pack.undisturbed.disturbance_profile}.
          </dd>
        </div>
      </dl>
      {pack.seeds.map((seed) => (
        <div key={seed.seed} className="mt-6" data-controller-seed={seed.seed} data-controller-role={seed.role}>
          <h3 className="text-lg font-medium">Seed {seed.seed}, {seed.role}</h3>
          <p className={`mt-1 text-sm ${muted}`}>
            {seed.disturbance_profile}. Decision {seed.decision.passes ? "pass" : "fail"}
            {seed.decision.passes ? "" : `: ${seed.decision.reasons.join("; ")}`}.
            Correctness {seed.decision.correctness_held ? "held" : "not held"}.
            End-to-end {seed.decision.end_to_end_beats_baseline ? "beats baseline" : "does not beat baseline"}.
          </p>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className={muted}>Look-back Φ / greedy Φ / ΔΦ</dt>
              <dd>{show(seed.look_back.phi)} / {show(seed.greedy.phi)} / {show(seed.paired.delta_phi)}</dd>
            </div>
            <div>
              <dt className={muted}>Failure-state ΔΦ</dt>
              <dd>{show(seed.paired.failure_state_delta_phi)}</dd>
            </div>
            <div>
              <dt className={muted}>Interventions look-back / greedy</dt>
              <dd>{seed.look_back.intervention_count} / {seed.greedy.intervention_count}</dd>
            </div>
            <div>
              <dt className={muted}>MTBI seconds look-back / greedy</dt>
              <dd>{show(seed.look_back.mtbi_seconds)} / {show(seed.greedy.mtbi_seconds)}</dd>
            </div>
            <div>
              <dt className={muted}>Final distance look-back / greedy</dt>
              <dd>{show(seed.look_back.final_distance_m)} m / {show(seed.greedy.final_distance_m)} m</dd>
            </div>
            <div>
              <dt className={muted}>Correct look-back / greedy</dt>
              <dd>{seed.look_back.correct ? "yes" : "no"} / {seed.greedy.correct ? "yes" : "no"}</dd>
            </div>
            <div>
              <dt className={muted}>Joint 1 rail steps look-back / greedy</dt>
              <dd>{seed.look_back_tail.saturated_joint1_steps} / {seed.greedy_tail.saturated_joint1_steps}</dd>
            </div>
            <div>
              <dt className={muted}>Contact events</dt>
              <dd>{events("look-back", seed.look_back_events)}. {events("greedy", seed.greedy_events)}.</dd>
            </div>
          </dl>
          <p className={`mt-2 text-sm ${muted}`}>{seed.mtbi_note}</p>
          <IsaacFixtureCard view={seed.view} tone={tone} />
        </div>
      ))}
    </section>
  );
}
