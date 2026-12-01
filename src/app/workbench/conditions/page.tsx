"use client";

import React from "react";
import Link from "next/link";
import { evaluateAcquisitionGate } from "@/lib/trajectory/acquisition-gate";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";

export default function ConditionsPage() {
  const gate = evaluateAcquisitionGate();
  const CONDITIONS = gate.conditions;
  const metCount = gate.met_count;
  const progress = (metCount / CONDITIONS.length) * 100;

  return (
    <div className="min-h-screen bg-black text-white">
      <main className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-xs uppercase tracking-widest text-emerald-400 mb-4">
          Aethel Node · Acquisition Gate
        </p>

        <h1 className="text-4xl font-semibold mb-6">Five evidence conditions</h1>

        <p className="text-zinc-300 mb-10">
          Acquisition remains locked until these conditions are met. The eventual acquisition agent consumes the evidence the product generates. The metamorphic proof pack is available as candidate evidence. Verified experience feeds the next cycle.
        </p>

        <div className="mb-6">
          <div className="text-sm text-zinc-400 mb-2">
            {metCount} of {CONDITIONS.length} conditions met
          </div>
          <div className="w-full bg-zinc-800 rounded-full h-2">
            <div
              className="bg-emerald-500 h-2 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="space-y-4">
          {CONDITIONS.map((c) => (
            <div key={c.id} className="border border-zinc-800 rounded-xl p-5 bg-zinc-950">
              <div className="flex justify-between items-center gap-4">
                <div className="font-semibold">{c.id}. {c.label}</div>
                <div className={`text-sm ${c.met ? "text-emerald-400" : "text-zinc-400"}`}>
                  {c.met ? "Met" : "Not met"}
                </div>
              </div>
              <p className="mt-2 text-sm text-zinc-400">{c.telemetryNote}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex gap-4 flex-wrap">
          <Link
            href="/workbench/proof"
            className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded"
          >
            Inspect metamorphic proof pack
          </Link>
          <Link
            href="/workbench/flywheel"
            className="inline-block border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Founder Reference Flywheel (Live)
          </Link>
          <Link
            href="/workbench/loop"
            className="inline-block border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Recursive improvement
          </Link>
          <Link
            href="/workbench/engine"
            className="inline-block border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Engine overview
          </Link>
          <Link
            href="/workbench/journey"
            className="inline-block border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Back to front door
          </Link>
        </div>

        <p className="text-sm text-amber-200 mt-8">{ISAACLAB_FIXTURE_LABEL}</p>
        <p className="text-xs text-zinc-500 mt-4">
          Prove the outcome. Then decide. Acquisition stays gated until the evidence is authoritative. The gate stays locked.
        </p>

        <div className="mt-10 border-t border-zinc-800 pt-6">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Platform contract</div>
          <div className="text-sm text-zinc-400">
            Aethel Node Extension Architecture v1.1. A third-party Workbench produces ExperienceRecord, VerificationResult, MetamorphicResult, and NextActionProposal without modifying the core engine.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Live telemetry</div>
          <div className="text-sm text-zinc-400">
            POST /api/v1/telemetry with predicted and observed values. The metamorphic engine evaluates Φ under drift. POST /api/v1/proof hashes and stores the result as an experience record.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Drift review</div>
          <div className="text-sm text-zinc-400">
            When Φ does not converge, the telemetry response includes review_flag: &quot;DRIFT_EXCEEDED&quot;. Flag the runtime for human review.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Automated proof</div>
          <div className="text-sm text-zinc-400">
            POST /api/v1/proof hashes the telemetry result and stores it as an experience record. The proof is content-hashed and available for inspection.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Live middleware</div>
          <div className="text-sm text-zinc-400">
            /api/v1/telemetry accepts predicted and observed values. The metamorphic engine evaluates Φ under drift. Non-converged runs return review_flag: &quot;DRIFT_EXCEEDED&quot;. /api/v1/proof hashes and stores the result as an experience record.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Auto proof</div>
          <div className="text-sm text-zinc-400">
            Include auto_proof: true in the telemetry POST. The route hashes and stores the result as an experience record and returns experience_id and hash.
          </div>
        </div>

        <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Stream harness</div>
          <div className="text-sm text-zinc-400">
            scripts/stream-test-telemetry.ts posts two frames to /api/v1/telemetry. Start the dev server, then run npx tsx scripts/stream-test-telemetry.ts.
          </div>
        </div>
      </main>
    </div>
  );
}