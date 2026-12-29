import WhatYouGet from "@/components/WhatYouGet";
import Link from "next/link";
import CustomerPathStrip from "@/components/nav/CustomerPathStrip";
import PilotJourneyProgress from "@/components/PilotJourneyProgress";
import EconomicBenefitForm from "@/components/EconomicBenefitForm";
import PilotReadiness from "@/components/PilotReadiness";
import ExternalConfirmation from "@/components/ExternalConfirmation";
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
<nav aria-label="Customer path on the pilot page" className="border-b border-white/[0.08] bg-[#0c0f14]">
      <div className="mx-auto max-w-6xl px-4 py-3.5 sm:px-6">
        <CustomerPathStrip />
      </div>
    </nav>
    <main className="mx-auto max-w-5xl space-y-6 break-words px-4 py-6 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight">30-day Silicon Proof-to-Pilot</h1>
      <section aria-label="Next step" data-pilot-next-step className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#11151c] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-white">Next step: review your proof</p>
          <p className="mt-1 text-sm text-zinc-400">A paid pilot follows accepted evidence from your own workload.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/workbench/acceptance" className="inline-flex min-h-11 items-center rounded-full bg-[#2dd4bf] px-5 py-2 text-sm font-medium text-[#061311] hover:bg-[#5eead4]">
            Go to Acceptance →
          </Link>
          <Link href="/workbench/proof" className="inline-flex min-h-11 items-center rounded-full border border-white/[0.12] px-5 py-2 text-sm text-white hover:border-white/[0.24]">
            View Proof
          </Link>
        </div>
      </section>
      <BusinessArchitecture />
      <ThirtyDayPath />
      <CustomerJourney />
      <CommercialModel />
      <section className="space-y-2 text-sm">
        <p>Assessment, then a baseline, then measured proof, then a paid pilot or a licensing offer. Payment follows verified improvement.</p>
        <p>What to bring to a <Link className="underline" href="/assess">workload assessment</Link>:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>The workload: what is computed, and the input size.</li>
          <li>The current implementation, or a precise description of it.</li>
          <li>The number you care about: cycles, latency, area, or a correctness check.</li>
          <li>What must stay unchanged: interfaces, golden outputs, and seeds that are not for fitting.</li>
        </ul>
<p>
          Contact <a className="underline" href="https://github.com/ecmccready">Shiyan on GitHub</a> or start at{" "}
          <Link className="underline" href="/assess">workload assessment</Link>.
        </p>
        <p className="text-xs text-neutral-500">
          Not yet physically validated. Power needs real board. No PHI. No clinical claims.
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

      <details className="rounded-xl border border-zinc-800">
        <summary className="cursor-pointer px-4 py-3 text-sm text-zinc-300">Technology status and limitations</summary>
        <div className="border-t border-zinc-800 p-4">
          <WiringStatus />
        </div>
      </details>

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

        <div data-pilot-example className="space-y-3 rounded-xl border border-zinc-800 p-4">
          <p className="text-sm font-medium text-white">Example only · Recorded run, not your result</p>
          <PilotReadiness />
        </div>

        <details className="rounded-xl border border-zinc-800">
          <summary className="cursor-pointer px-4 py-3 text-sm text-zinc-300">Example record and optional personal notes</summary>
          <div className="space-y-4 border-t border-zinc-800 p-4">
            <p className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
              <Link className="underline" href="/workbench/reference-ledger">Reference Data Ledger</Link>
              <Link className="underline" href="/workbench/autonomous/proof">Proof record</Link>
            </p>
            <p className="text-xs text-zinc-400">
              This progress record belongs to Shiyan&apos;s example. If you record an estimated benefit, it is self-reported and remains optional.
            </p>
            <div className="rounded border p-4 space-y-4">
              <PilotJourneyProgress />
              <EconomicBenefitForm tone="dark" />
            </div>
          </div>
        </details>

                <p className="text-xs text-neutral-500">
          Tensor size is not a physical board measurement.{" "}
          <Link href="/workbench/result" className="underline">Check a recorded result</Link>
        </p>

                <WhatYouGet tone="dark" />

        <section className="rounded border p-4 text-sm">
          <p className="font-medium text-white">Request a pilot</p>
          <p className="mt-1 text-zinc-300">
            Declare the computational workload, keep the baseline, and export the run through the client pipeline.
            A paid pilot or a licensing offer follows accepted evidence. No PHI is collected on this page.
          </p>
<div className="mt-3 flex flex-wrap gap-3">
            <a href="https://github.com/ecmccready" className="inline-flex min-h-11 items-center rounded-full bg-[#2dd4bf] px-5 py-2 text-sm font-medium text-[#061311]">
              Contact Shiyan on GitHub
            </a>
            <Link href="/workbench/client" className="inline-flex min-h-11 items-center rounded-full border border-zinc-700 px-5 py-2 text-sm text-white">
              Export a recorded result
            </Link>
          </div>
                    <p className="mt-2 text-xs text-neutral-500">
            The ranges above are a hypothesis, not established rates, and there is no self-serve checkout.
            Evidence first:{" "}
            <Link href="/workbench/compute-proof" className="underline">/workbench/compute-proof</Link>
            {" · "}
            <Link href="/workbench/status" className="underline">/workbench/status</Link>.
          </p>
        </section>

      </section>
    </main>
    </>
  );
}
