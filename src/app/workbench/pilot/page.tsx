import WhatYouGet from "@/components/WhatYouGet";
import Link from "next/link";
import PilotJourneyProgress from "@/components/PilotJourneyProgress";
import EconomicBenefitForm from "@/components/EconomicBenefitForm";
import PilotReadiness from "@/components/PilotReadiness";
import ExternalConfirmation from "@/components/ExternalConfirmation";
import JourneyNote from "@/components/JourneyNote";
import SiteHeader from "@/components/SiteHeader";
import LicensingNotice from "@/components/LicensingNotice";
import { VirtualSiliconEvidenceEntry } from "@/components/capability/VirtualSiliconEvidenceEntry";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  BusinessArchitecture,
  CommercialModel,
  CustomerJourney,
  ThirtyDayPath,
  WiringStatus,
} from "@/components/ProofToPilot";

export default function PilotPage() {
  return (
    <>
    <div className="bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Pilot" />
    </div>
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-xl font-semibold">30-day Silicon Proof-to-Pilot</h1>
      <BusinessArchitecture />
      <ThirtyDayPath />
      <CustomerJourney />
      <CommercialModel />
      <section className="space-y-2 text-sm">
        <p>Assessment, then a baseline, then measured proof, then a paid pilot or a licensing offer. Payment follows verified improvement.</p>
        <p>What to bring is the list already on <Link className="underline" href="/assess">/assess</Link>:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>The workload: what is computed, and the input size.</li>
          <li>The current implementation, or a precise description of it.</li>
          <li>The number you care about: cycles, latency, area, or a correctness check.</li>
          <li>What must stay unchanged: interfaces, golden outputs, and seeds that are not for fitting.</li>
        </ul>
        <p>
          Contact <a className="underline" href="https://github.com/ecmccready">https://github.com/ecmccready</a>.
          Start at <Link className="underline" href="/assess">/assess</Link>.
          The Reference Data Ledger is at <Link className="underline" href="/workbench/reference-ledger">/workbench/reference-ledger</Link>.
          The virtual-chip evidence ledger is <span className="font-mono">fixtures/virtual-chip/ledger.json</span>.
        </p>
        <p className="text-xs text-neutral-500">
          Not yet physically validated. Power needs real board. No PHI. No clinical claims.
        </p>
        <p className="text-xs text-neutral-500">
          EconomicBenefitForm is already on this page and is unchanged. Saving stores a self-reported amount in this browser.
          Recording on the ledger is optional and POSTs {"{runId, amount, unit, note}"} to /api/v1/ledger/benefit.
          This page adds no new form, no payment, and no data collection.
        </p>
      </section>
      <LicensingNotice />
      <h2 className="text-lg font-semibold">Paid pilot or licensing offer</h2>
      <p className="text-sm text-zinc-300">
        A paid pilot or an enterprise license follows measured proof on the declared computational workload.
        The evidence package is the reference card, the held-out measurement table, and the ledger record.
        Power needs real board. Not yet physically validated.
      </p>
      <CalmDisclosure
        title="Virtual Silicon simulation citations"
        meta="Added simulation evidence · not live CPU execution"
        badge="SIMULATION_ONLY"
        tone="simulation"
      >
        <VirtualSiliconEvidenceEntry />
      </CalmDisclosure>
      <p className="text-sm text-zinc-300">
        Available after the workload has a baseline, the improvement is measured, and the correctness requirements still hold.
      </p>

      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>Price the measured silicon result (cycles, latency, Fmax, area / utilization, or correctness against golden outputs) against a predeclared baseline.</li>
        <li>
          Settlement is verified only after the client exports and accepts the
          proof record.
        </li>
        <li>No charge on ties or regressions.</li>
      </ul>

      <WiringStatus />

      <section className="space-y-6 border-t border-zinc-800 pt-8" aria-labelledby="current-engine-evidence">
        <h2 id="current-engine-evidence" className="text-lg font-semibold">Current engine evidence</h2>
        <p className="text-sm text-zinc-300">
          This is the existing Level 4 engine record, separate from the Compute / Silicon offer.
        </p>

        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded border border-zinc-700 p-3">
            <p className="font-medium text-white">Customer silicon metric</p>
            <p className="mt-1 text-zinc-400">
              Cycles, latency, Fmax, area / utilization, and correctness against golden outputs.
            </p>
          </div>
          <div className="rounded border border-amber-900/60 p-3">
            <p className="font-medium text-amber-200">Internal engine metric, not a customer silicon metric</p>
            <p className="mt-1 text-zinc-400">
              Φ, Self(), e &lt; 0.16, Δe, and cold versus reuse. The record below uses these. They are not the customer&apos;s silicon measurements.
            </p>
          </div>
        </div>

        <ExternalConfirmation tone="dark" />

        <div className="rounded border border-zinc-700 bg-zinc-950 p-4 text-sm text-zinc-200">
          <p className="font-medium text-white">Current status</p>
          <p className="mt-1 text-zinc-400">
            Evidence collection. Pricing and settlement activate after one
            confirmed improved Run under safety constraints.
          </p>
        </div>

        <PilotReadiness />

        <div className="space-y-2">
          <p className="text-xs text-zinc-500">
            The five stages above are the Compute / Silicon customer path. The line below is the existing four-step record on the current engine.
          </p>
          <JourneyNote className="text-zinc-400" />
          <p className="text-xs text-neutral-500">
            Proof-to-pilot journey and the two agent roles (acquisition and evidence, both human-approved):{" "}
            <a href="https://github.com/ecmccready/shiyan-dap/blob/main/docs/agent-roles.md" className="underline">docs/agent-roles.md</a>
          </p>
        </div>

        <div className="rounded border p-4 space-y-4">
          <PilotJourneyProgress />
          <EconomicBenefitForm tone="dark" />
        </div>

        <p className="text-sm font-medium">
          Internal engine metric, not a customer silicon metric. Success metric: the run reaches the goal threshold e &lt; 0.16 with a positive Φ vs cold Self().
        </p>

        <p className="text-sm">
          Evidence you can share, and the proof you can send: a public proof URL (/workbench/result?run_id=…), a downloadable
          ledger, and read-only verify and anchor endpoints (/api/level4/verify, /api/level4/anchor). The anchor root is a
          prepared Merkle root, not on-chain. Anyone can check the URL against /api/level4/verify, along with the copied
          metrics string (run, e, Δe, Φ) or the latest eligible ledger line. Open it at{" "}
          <Link href="/workbench/result" className="underline">/workbench/result</Link>.
        </p>

        <p className="text-xs text-neutral-500">
          Tensor size is not a physical board measurement.{" "}
          <Link href="/workbench/autonomous/proof" className="underline">proof page</Link>
        </p>

        <p className="text-xs text-neutral-500">
          Enterprise surfaces (read-only, off-chain micro-ledger): an asset map and an audit summary with counts by domain,
          signature status and settlement rail, plus the current Merkle root, which is not anchored on-chain. Audit results
          come from a heuristic mock scan, not a third-party attestation. Not settled, not revenue.{" "}
          <Link href="/workbench/workspace" className="underline">Workspace</Link>
          {" · "}
          <a href="/api/v1/ledger/assets" className="underline">Asset map (JSON)</a>
          {" · "}
          <a href="/api/v1/audit/summary" className="underline">Audit summary (JSON)</a>
        </p>

        <WhatYouGet tone="dark" />

        <section className="rounded border p-4 text-sm">
          <p className="font-medium text-white">Request a pilot</p>
          <p className="mt-1 text-zinc-300">
            Declare the computational workload, keep the baseline, and export the run through the client pipeline.
            A paid pilot or a licensing offer follows accepted evidence. No PHI is collected on this page.
          </p>
          <Link
            href="/workbench/client"
            className="mt-3 inline-block rounded bg-neutral-900 px-3 py-1.5 text-white"
          >
            Request a pilot →
          </Link>
          <p className="mt-2 text-xs text-neutral-500">
            The ranges above are a hypothesis, not established rates, and there is no self-serve checkout.
            Evidence first:{" "}
            <Link href="/workbench/compute-proof" className="underline">/workbench/compute-proof</Link>
            {" · "}
            <Link href="/workbench/status" className="underline">/workbench/status</Link>.
          </p>
        </section>

        <p className="text-xs text-neutral-500">
          Client handoff:{" "}
          <Link href="/workbench/client" className="underline">
            /workbench/client
          </Link>
          . Export the JSON from there before any commercial discussion.
        </p>
      </section>
    </main>
    </>
  );
}
