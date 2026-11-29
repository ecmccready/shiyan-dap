"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { canonicalJson } from "@/lib/trajectory/canonical";
import type { IsaacView } from "@/lib/trajectory/isaaclab-rule";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function show(value: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "not reported";
  return String(value);
}

export function IsaacFixtureCard({ view, tone = "dark", interactive = false }: { view: IsaacView; tone?: "dark" | "light"; interactive?: boolean }) {
  const [verdict, setVerdict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [copied, setCopied] = useState(false);
  const dark = tone === "dark";
  const arms = useMemo(() => [
    {
      id: "look-back",
      label: "Look-back candidate",
      steps: view.lookback_steps,
      phi: view.lookback_phi,
      interventions: view.lookback_interventions,
      mtbi: view.lookback_mtbi_report,
      reward: view.lookback_cumulative_reward,
      distance: view.lookback_final_distance_m,
      correct: view.lookback_correct,
    },
    {
      id: "greedy",
      label: "Greedy baseline",
      steps: view.greedy_steps,
      phi: view.greedy_phi,
      interventions: view.greedy_interventions,
      mtbi: view.greedy_mtbi_report,
      reward: view.greedy_cumulative_reward,
      distance: view.greedy_final_distance_m,
      correct: view.greedy_correct,
    },
  ], [view]);

  const summary = useMemo(() => JSON.stringify({
    label: view.label,
    seed: view.seed,
    disturbance_profile: view.disturbance_profile,
    verdict: view.verdict,
    delta_phi: view.delta_phi,
    lookback_interventions: view.lookback_interventions,
    greedy_interventions: view.greedy_interventions,
    evidence_sha256: view.evidence_sha256,
  }), [view]);

  const copySummary = useCallback(async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }, [summary]);

  useEffect(() => {
    if (!interactive) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === "j") setFocus((value) => Math.min(value + 1, arms.length - 1));
      if (event.key === "k") setFocus((value) => Math.max(value - 1, 0));
      if (event.key === "Enter") setExpanded(arms[focus]?.id ?? null);
      if (event.key === "g") void copySummary();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [interactive, focus, arms, copySummary]);

  async function recompute() {
    setBusy(true);
    try {
      const observation = await sha256Hex(view.canonical.observation_sequence);
      const actions = await sha256Hex(view.canonical.policy_actions);
      const interventions = await sha256Hex(view.canonical.intervention_events);
      const root = await sha256Hex(canonicalJson({
        intervention_events: interventions,
        observation_sequence: observation,
        policy_actions: actions,
      }));
      const match = observation === view.hashes.observation_sequence
        && actions === view.hashes.policy_actions
        && interventions === view.hashes.intervention_events
        && root === view.hashes.root;
      setVerdict(match ? "Recomputed hashes match the pack." : "Recomputed hashes do not match.");
    } catch (error) {
      setVerdict(error instanceof Error ? error.message : "Recompute failed");
    } finally {
      setBusy(false);
    }
  }

  const shell = dark
    ? "mb-10 min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-100"
    : "mb-6 min-w-0 rounded border border-neutral-300 bg-white p-4 text-neutral-900";
  const muted = dark ? "text-zinc-400" : "text-neutral-600";
  const labelClass = view.label === ISAACLAB_FIXTURE_LABEL ? (dark ? "text-amber-200" : "text-amber-800") : "text-red-500";

  return (
    <section className={shell} data-isaac-fixture={tone}>
      <p className="text-xs uppercase tracking-widest text-amber-700">Measured fixture</p>
      <h2 className="mt-2 text-xl font-medium">Isaac Lab paired rollout</h2>
      <p className={`mt-3 text-sm ${labelClass}`}>{view.label}</p>
      <p className={`mt-2 text-sm ${muted}`}>Seed {view.seed}. Disturbance profile {view.disturbance_profile}. Greedy baseline and look-back candidate on that same seed and profile.</p>

      <dl className="mt-4 space-y-2 text-sm">
        <div>
          <dt className={muted}>Verdict</dt>
          <dd>{view.verdict}</dd>
        </div>
        <div>
          <dt className={muted}>{view.transfer_label}</dt>
          <dd className="break-all">{view.transfer_source_file} · {view.transfer_source_rule}</dd>
        </div>
        <div>
          <dt className={muted}>Correctness held / end-to-end beats baseline / proxy worse</dt>
          <dd>{view.correctness_held ? "yes" : "no"} / {view.end_to_end_beats_baseline ? "yes" : "no"} / {view.proxy_worse ? "yes" : "no"}</dd>
        </div>
        <div>
          <dt className={muted}>Look-back Φ / greedy Φ / ΔΦ</dt>
          <dd>{show(view.lookback_phi)} / {show(view.greedy_phi)} / {show(view.delta_phi)}</dd>
        </div>
        <div>
          <dt className={muted}>Failure-state ΔΦ</dt>
          <dd>{show(view.failure_state_delta_phi)}</dd>
        </div>
        <div>
          <dt className={muted}>Evidence pack SHA-256</dt>
          <dd className="break-all font-mono text-xs">{view.evidence_sha256}</dd>
        </div>
        <div>
          <dt className={muted}>Trajectory root SHA-256</dt>
          <dd className="break-all font-mono text-xs">{view.root_sha256}</dd>
        </div>
      </dl>
      <p className={`mt-3 text-sm ${muted}`}>{view.delta_note}</p>
      <p className={`mt-2 text-sm ${muted}`}>Proxy {view.proxy_metric} is recorded and is not a retention check. Acquisition gate {view.gate_status}, {view.gate_met_count} of {view.gate_condition_count}. The fixture is synthetic, so non-synthetic source observations stays unmet. Reproducible improvement requires a real committed log, so that condition stays unmet. The gate stays locked.</p>
      <p className={`mt-2 text-sm ${muted}`}>{view.verification}</p>

      <div className="mt-4 border-t border-current/10">
        {arms.map((arm, index) => (
          <div key={arm.id} className={interactive && index === focus ? (dark ? "bg-zinc-900" : "bg-amber-50") : ""}>
            <button type="button" className="flex w-full items-start justify-between gap-4 py-3 text-left text-sm" onClick={() => setExpanded(expanded === arm.id ? null : arm.id)}>
              <span>{arm.label}</span>
              <span className="text-right">Φ {show(arm.phi)} · {arm.interventions} interventions · {arm.steps} steps</span>
            </button>
            {expanded === arm.id ? (
              <div className={`pb-3 text-sm ${muted}`}>
                <p>MTBI: {arm.mtbi}</p>
                <p>Cumulative reward {show(arm.reward)}. Final distance {show(arm.distance)} m. Correct: {arm.correct ? "yes" : "no"}.</p>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={recompute} disabled={busy} className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-60">
          {busy ? "Recomputing" : "Recompute evidence pack"}
        </button>
        {interactive ? (
          <button type="button" onClick={() => void copySummary()} className="rounded border px-4 py-2 text-sm">
            {copied ? "Copied" : "Copy summary"}
          </button>
        ) : null}
      </div>
      {verdict ? <p className="mt-3 text-sm text-emerald-600">{verdict}</p> : null}
    </section>
  );
}
