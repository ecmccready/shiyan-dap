"use client";

import { useState } from "react";
import { canonicalJson } from "@/lib/trajectory/canonical";
import { AWAITING_REAL_LOGS, SYNTHETIC_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import type { EvidenceCard } from "@/lib/trajectory/view";

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function show(value: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "not reported";
  return String(value);
}

export function EvidencePack({ card }: { card: EvidenceCard }) {
  const [verdict, setVerdict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function recompute() {
    setBusy(true);
    try {
      const observation = await sha256Hex(card.canonical.observation_sequence);
      const actions = await sha256Hex(card.canonical.policy_actions);
      const interventions = await sha256Hex(card.canonical.intervention_events);
      const root = await sha256Hex(canonicalJson({
        intervention_events: interventions,
        observation_sequence: observation,
        policy_actions: actions,
      }));
      const match = observation === card.hashes.observation_sequence
        && actions === card.hashes.policy_actions
        && interventions === card.hashes.intervention_events
        && root === card.hashes.root;
      setVerdict(match ? "Recomputed hashes match the pack." : "Recomputed hashes do not match.");
    } catch (error) {
      setVerdict(error instanceof Error ? error.message : "Recompute failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-10 min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 p-5" data-evidence-pack={card.format}>
      <p className="text-xs uppercase tracking-widest text-amber-300">Tamper-evident evidence pack</p>
      <h2 className="mt-2 text-xl font-medium">Trajectory evidence, {card.format}</h2>
      <p className="mt-3 text-sm text-amber-200">{card.synthetic ? SYNTHETIC_FIXTURE_LABEL : "Caller marked this log non-synthetic. It is not committed evidence."}</p>
      <p className="mt-2 text-sm text-zinc-300">{AWAITING_REAL_LOGS}</p>
      <p className="mt-2 text-sm text-zinc-400">Computed from the synthetic schema example. Not a measured robot result.</p>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="min-w-0">
          <dt className="text-zinc-500">MTBI</dt>
          <dd className="break-words text-zinc-100">{card.mtbi_report}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Steps / interventions / active seconds</dt>
          <dd>{card.step_count} / {card.intervention_count} / {show(card.active_seconds)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Look-back Φ / greedy Φ / ΔΦ</dt>
          <dd>{show(card.lookback_phi)} / {show(card.greedy_phi)} / {show(card.delta_phi)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Failure-state ΔΦ</dt>
          <dd>{show(card.failure_state_delta_phi)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Existing look-back comparison</dt>
          <dd>
            {card.roe_paths === 0
              ? "No paired paths in this example."
              : `${card.roe_winner}, Δe gain ${show(card.roe_delta_e_gain)}, ${card.roe_paths} paths`}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-zinc-400">{card.delta_note}</p>

      <ul className="mt-4 space-y-2 font-mono text-xs break-all text-zinc-300">
        <li>observation {card.hashes.observation_sequence}</li>
        <li>policy actions {card.hashes.policy_actions}</li>
        <li>interventions {card.hashes.intervention_events}</li>
        <li>root {card.hashes.root}</li>
      </ul>

      <button
        type="button"
        onClick={recompute}
        disabled={busy}
        className="mt-4 rounded bg-emerald-600 px-4 py-2 text-sm text-white hover:bg-emerald-500 disabled:opacity-60"
      >
        {busy ? "Recomputing" : "Recompute evidence pack"}
      </button>
      {verdict ? <p className="mt-3 text-sm text-emerald-300">{verdict}</p> : null}
    </section>
  );
}
