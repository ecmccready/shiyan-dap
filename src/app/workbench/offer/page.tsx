"use client";

import React from "react";
import Link from "next/link";
import LicensingNotice from "@/components/LicensingNotice";
import SiteHeader from "@/components/SiteHeader";
import {
  BusinessArchitecture,
  CommercialModel,
  CustomerJourney,
  OfferFlow,
} from "@/components/ProofToPilot";

export default function OfferPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Offer" />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <p className="mb-4 text-xs uppercase tracking-widest text-emerald-400">
          Compute / Silicon · Commercial offer
        </p>

        <h1 className="mb-6 text-4xl font-semibold">Compute / Silicon workload offer</h1>

        <p className="mb-8 max-w-3xl text-zinc-300">
          The customer declares a computational workload. Aethel Node establishes a baseline.
          The system measures improvement. The customer receives an evidence package.
          Payment follows that package. No PHI. No clinical claims. Power needs real board.
          Not yet physically validated.
        </p>

        <div className="mb-10 max-w-3xl space-y-10">
          <OfferFlow />
          <BusinessArchitecture />
          <CustomerJourney />
          <div id="pilot-proposition">
            <CommercialModel />
          </div>
        </div>

        <div id="evidence-packs" className="mb-8 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-6">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Evidence package</div>
          <p className="text-sm text-zinc-300">
            The package is the reference card on{" "}
            <Link href="/workbench/compute-proof" className="text-emerald-400 underline">
              Computational Improvement Proof
            </Link>
            , the{" "}
            <Link href="/workbench/reference-ledger" className="text-emerald-400 underline">
              Reference Data Ledger
            </Link>
            , and the virtual-chip ledger at{" "}
            <span className="font-mono">fixtures/virtual-chip/ledger.json</span>.
            Figures on those surfaces are read from committed fixtures. This page adds none.
          </p>
        </div>

        <div className="mb-10 flex flex-wrap gap-4">
          <Link
            href="/assess"
            className="rounded bg-emerald-600 px-6 py-2 text-white hover:bg-emerald-500"
          >
            Declare a workload
          </Link>
          <Link
            href="/workbench/compute-proof"
            className="rounded border border-zinc-700 px-6 py-2 text-white hover:border-zinc-500"
          >
            Inspect the evidence
          </Link>
          <Link
            href="/workbench/pilot"
            className="rounded border border-zinc-700 px-6 py-2 text-white hover:border-zinc-500"
          >
            30-day Proof-to-Pilot
          </Link>
        </div>

        <p className="mt-10 text-xs text-zinc-500">
          Payment follows proof. The hypothesis prices above are not a checkout.
          Existing workbench surfaces:{" "}
          <Link href="/workbench/convert" className="underline">conversion</Link>
          {" · "}
          <Link href="/workbench/proof" className="underline">proof pack</Link>
          {" · "}
          <Link href="/workbench/flywheel" className="underline">Founder Reference Flywheel (Live)</Link>
        </p>
        <LicensingNotice />

        <div className="mt-10 max-w-3xl border-t border-zinc-800 pt-6">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Platform contract</div>
          <div className="text-sm text-zinc-400">
            Aethel Node Extension Architecture v1.1. A third-party Workbench produces ExperienceRecord, VerificationResult, MetamorphicResult, and NextActionProposal without modifying the core engine.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Live telemetry</div>
          <div className="text-sm text-zinc-400">
            POST /api/v1/telemetry with predicted and observed values. The metamorphic engine evaluates Φ under drift. POST /api/v1/proof hashes and stores the result as an experience record.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Drift review</div>
          <div className="text-sm text-zinc-400">
            When Φ does not converge, the telemetry response includes review_flag DRIFT_EXCEEDED. Flag the runtime for human review.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Automated proof</div>
          <div className="text-sm text-zinc-400">
            POST /api/v1/proof hashes the telemetry result and stores it as an experience record. The proof is content-hashed and available for inspection.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Live middleware</div>
          <div className="text-sm text-zinc-400">
            /api/v1/telemetry accepts predicted and observed values. The metamorphic engine evaluates Φ under drift. Non-converged runs return review_flag DRIFT_EXCEEDED. /api/v1/proof hashes and stores the result as an experience record.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Auto proof</div>
          <div className="text-sm text-zinc-400">
            Include auto_proof: true in the telemetry POST. The route hashes and stores the result as an experience record and returns experience_id and hash.
          </div>
        </div>

        <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-2 text-xs uppercase tracking-widest text-emerald-400">Stream harness</div>
          <div className="text-sm text-zinc-400">
            scripts/stream-test-telemetry.ts posts two frames to /api/v1/telemetry. Start the dev server, then run npx tsx scripts/stream-test-telemetry.ts.
          </div>
        </div>
      </main>
    </div>
  );
}
