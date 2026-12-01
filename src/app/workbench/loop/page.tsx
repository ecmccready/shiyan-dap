"use client";

import React from "react";
import Link from "next/link";

export default function LoopPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <main className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-xs uppercase tracking-widest text-emerald-400 mb-4">
          Aethel Node · Recursive Improvement
        </p>

        <h1 className="text-4xl font-semibold mb-6">The endogenous loop</h1>

        <p className="text-zinc-300 mb-10">
          Verified experience, including identity stability under metamorphic drift, feeds the next development and execution cycle. The system observes itself, evaluates what worked, and retains only what qualifies for reuse.
        </p>

        <div className="space-y-6 border border-zinc-800 rounded-xl p-6 bg-zinc-950 mb-8">
          <div className="text-center">
            <div className="font-semibold">Metamorphic result</div>
            <div className="text-sm text-zinc-400 mt-1">Φ 0.1612 · Converged under high-entropy drift</div>
          </div>
          <div className="text-center text-zinc-500">↓</div>
          <div className="text-center">
            <div className="font-semibold">Verified experience</div>
            <div className="text-sm text-zinc-400 mt-1">Recorded, hashed, independently reviewable</div>
          </div>
          <div className="text-center text-zinc-500">↓</div>
          <div className="text-center">
            <div className="font-semibold">Next cycle</div>
            <div className="text-sm text-zinc-400 mt-1">ROE uses the experience to inform the next action</div>
          </div>
          <div className="text-center text-emerald-400 text-2xl">↻</div>
        </div>

        <div className="flex gap-4">
          <Link
            href="/workbench/proof"
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded"
          >
            Inspect proof pack
          </Link>
          <Link
            href="/workbench/flywheel"
            className="border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Founder Reference Flywheel (Live)
          </Link>
          <Link
            href="/workbench/journey"
            className="border border-zinc-700 hover:border-zinc-500 text-white px-6 py-2 rounded"
          >
            Back to front door
          </Link>
        </div>

        <p className="text-xs text-zinc-500 mt-10">
          Recursive improvement: the metamorphic emergence is part of what the system retains.
        </p>

        <div className="mt-10 border-t border-zinc-800 pt-6">
          <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Platform contract</div>
          <div className="text-sm text-zinc-400">
            Aethel Node Extension Architecture v1.1. Level 4 = authoritative execution and verification. Hugging Face = durable, versioned founder experience archive. ROE = retrieval, qualification and next-action selection. Flywheel = live, inspectable presentation.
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