"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function ConvertPage() {
  const [exampleAccepted, setExampleAccepted] = useState(false);

  return (
    <div className="min-h-screen bg-black text-white">
      <main className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-xs uppercase tracking-widest text-emerald-400 mb-4">
          Aethel Node · Conversion
        </p>

        <h1 className="text-4xl font-semibold mb-6">Prove the outcome. Then decide.</h1>

        <section className="border border-zinc-800 rounded-xl p-6 bg-zinc-950 mb-8">
          <h2 className="text-xl font-semibold mb-3">No accepted result yet</h2>
          <p className="text-zinc-300 mb-5">
            This page shows a purchase step only after you have run your own workload and accepted its verified result.
            Nothing has been accepted in this visit, so there is nothing to purchase here.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/workbench#run-your-workload"
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded"
            >
              Run a workload
            </Link>
            <Link
              href="/workbench/proof#customer-proof-file"
              className="border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
            >
              Open a customer proof file
            </Link>
            <Link
              href="/workbench/acceptance"
              className="border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
            >
              Go to acceptance
            </Link>
          </div>
        </section>

        <section className="border border-zinc-800 rounded-xl p-6 bg-zinc-950 mb-8 space-y-4">
          <p className="text-xs uppercase tracking-widest text-zinc-400">
            Example only · Robotics vertical · not your result
          </p>
          <p className="text-sm text-zinc-400">
            The figures below are a fixed illustration from the Robotics vertical. They are not a verified or accepted result for you, and they are not a Compute/Silicon result.
          </p>
          <div>
            <div className="text-sm text-zinc-400">Opportunity</div>
            <div>Robotics lead · Long-horizon task reliability</div>
          </div>
          <div>
            <div className="text-sm text-zinc-400">Evidence</div>
            <div className="font-mono">ev_demo_1 · example record</div>
          </div>
          <div>
            <div className="text-sm text-zinc-400">Measured improvement</div>
            <div>Δe −0.05 · Φ 0.87 · Full reproducibility</div>
          </div>
          <div>
            <div className="text-sm text-zinc-400">Metamorphic check</div>
            <div>Predicted 0.88 → emergent 0.847 · Φ 0.1612 · Converged</div>
          </div>
          {!exampleAccepted ? (
            <button
              onClick={() => setExampleAccepted(true)}
              className="border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
            >
              Preview the example acceptance step
            </button>
          ) : (
            <div className="text-zinc-300 text-sm">
              Example only. No result was accepted and no purchase was started.
            </div>
          )}
        </section>

        <Link
          href="/workbench/flywheel"
          className="inline-block border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded mt-4"
        >
          Founder Reference Flywheel (Live)
        </Link>

        <p className="text-xs text-zinc-500 mt-10">
          Front door: /workbench/journey · Payment follows proof.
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
