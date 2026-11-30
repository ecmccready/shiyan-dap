import { IsaacFixtureCard } from "@/components/IsaacFixtureCard";
import { loadIsaacFollowup } from "@/lib/trajectory/isaaclab-followup-load";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";

function show(value: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "null";
  return String(value);
}

export function IsaacFollowupSection({ tone }: { tone: "dark" | "light" }) {
  const pack = loadIsaacFollowup();
  const muted = tone === "dark" ? "text-zinc-400" : "text-neutral-600";
  const shell = tone === "dark"
    ? "mb-10 rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-100"
    : "mb-6 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  return (
    <section className={shell} data-isaac-followup={pack.verdict}>
      <p className="text-xs uppercase tracking-widest text-amber-700">Depth-4 follow-up</p>
      <h2 className="mt-2 text-xl font-medium">Pre-registered mean look-back, depth 4</h2>
      <p className={`mt-3 text-sm ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>{ISAACLAB_FIXTURE_LABEL}</p>
      <p className={`mt-2 text-sm ${muted}`}>
        Candidate {pack.candidate_name}. Overall verdict {pack.verdict}. Retention requires every seed. The depth-8 rejection above stays the historical record. A zero-zero intervention tie is not a loss under this prereg. Positive ΔΦ still does not retain the candidate when the final distance is outside 0.05 m.
      </p>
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
      </dl>
      {pack.seeds.map((seed) => (
        <div key={seed.seed} className="mt-6" data-followup-seed={seed.seed} data-followup-role={seed.role}>
          <h3 className="text-lg font-medium">Seed {seed.seed}, {seed.role}</h3>
          <p className={`mt-1 text-sm ${muted}`}>{seed.disturbance_profile}. Decision {seed.decision.passes ? "pass" : "fail"}{seed.decision.passes ? "" : `: ${seed.decision.reasons.join("; ")}`}.</p>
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
              <dt className={muted}>Active seconds</dt>
              <dd>{show(seed.look_back.active_seconds)} / {show(seed.greedy.active_seconds)}</dd>
            </div>
            <div>
              <dt className={muted}>Cumulative reward look-back / greedy</dt>
              <dd>{show(seed.look_back.cumulative_reward)} / {show(seed.greedy.cumulative_reward)}</dd>
            </div>
          </dl>
          <IsaacFixtureCard view={seed.view} tone={tone} />
        </div>
      ))}
    </section>
  );
}
