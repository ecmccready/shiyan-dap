import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import CustomerPathStrip from "@/components/nav/CustomerPathStrip";
import CoreMetric from "@/components/metric/CoreMetric";
import { BOUNDARY_LINES, COMMERCIAL_PATH } from "@/components/front/FrontSections";

export const metadata: Metadata = {
  title: "Workspace A · Shiyan DAP",
  description: "Workspace A: declare the goal and the workload, keep the run history, and reuse verified experience.",
};

/**
 * Workspace A (UI/UX PR 2). Static copy from the owner's commercial framing; no API calls and no figures.
 * Declare happens here; the bounded run happens on Workbench B; the evidence comes back here.
 */
export default function WorkspaceAPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader section="Workspace A" />
      <main className="mx-auto max-w-5xl space-y-12 px-4 py-12 sm:px-6" data-workspace-a>
        <CustomerPathStrip current="workspace" />

        <section className="space-y-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Shiyan DAP · Declare, Assets &amp; Proof</p>
          <h1 className="text-4xl font-semibold">Workspace A</h1>
          <p className="max-w-3xl text-lg text-zinc-200">Declare the goal. Keep the evidence. Reuse what was verified.</p>
          <p className="max-w-3xl text-sm text-zinc-400">
            Aethel Node is a persistent optimization and evidence system: it turns a declared goal into a bounded run, measures the
            result against a baseline, and retains verified experience for possible reuse. Workspace A is where the goal is declared
            and where the evidence comes back. Workbench B is where the bounded run happens.
          </p>
          <CoreMetric />
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link href="/workbench#run-your-workload" className="inline-flex h-11 items-center justify-center rounded-full bg-emerald-500 px-5 text-sm font-medium text-black hover:bg-emerald-400">
              Run a workload on Workbench B
            </Link>
            <Link href="/workbench/proof" className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-600 px-5 text-sm font-medium text-white hover:border-zinc-400">
              See the proof
            </Link>
            <Link href="/workbench/pilot" className="inline-flex h-11 items-center justify-center px-2 text-sm text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
              Pilot
            </Link>
          </div>
        </section>

        <section id="declare" className="scroll-mt-8 space-y-4" data-workspace-declare>
          <h2 className="text-2xl font-semibold">Declare: the goal and the workload</h2>
          <p className="max-w-3xl text-sm text-zinc-300">
            A customer brings a workload and its correctness requirements. The system establishes a baseline, evaluates candidate
            strategies, and packages reproducible results for review.
          </p>
          <ul className="grid gap-3 sm:grid-cols-3">
            <li className="rounded-xl border border-zinc-800 p-4 text-sm">
              <p className="font-medium text-white">The goal</p>
              <p className="mt-1 text-zinc-400">What should improve, and the bound the run must stay inside.</p>
            </li>
            <li className="rounded-xl border border-zinc-800 p-4 text-sm">
              <p className="font-medium text-white">The workload</p>
              <p className="mt-1 text-zinc-400">The workload, its size and its seed, submitted on Workbench B with a tenant key.</p>
            </li>
            <li className="rounded-xl border border-zinc-800 p-4 text-sm">
              <p className="font-medium text-white">What counts as correct</p>
              <p className="mt-1 text-zinc-400">The reference output every result is checked against before it counts.</p>
            </li>
          </ul>
          <p className="max-w-3xl text-xs text-zinc-500">
            Not sure where to start? <Link href="/assess" className="text-emerald-400 underline underline-offset-2">Start an assessment</Link>.
          </p>
        </section>

        <section id="history" className="scroll-mt-8 space-y-4" data-workspace-history>
          <h2 className="text-2xl font-semibold">Run history and reuse of verified experience</h2>
          <ul className="max-w-3xl list-disc space-y-2 pl-5 text-sm text-zinc-300">
            <li>Each run on the server CPU is checked against the reference output, and every step is appended to a hash-chained event log.</li>
            <li>A verified run carries its measured CPU time and, when a rate is configured, its cost. Unverified runs are never charged.</li>
            <li>Verified experience is retained for possible reuse; only verified results are kept for that.</li>
            <li>Run history and evidence are looked up by workload id on Workbench B and in Proof. This page shows no run figures.</li>
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link href="/workbench#run-your-workload" className="text-emerald-400 underline underline-offset-2">Workbench B: run and look up evidence</Link>
            <Link href="/workbench/proof" className="text-emerald-400 underline underline-offset-2">Proof</Link>
            <Link href="/workbench/acceptance" className="text-emerald-400 underline underline-offset-2">Acceptance</Link>
            <Link href="/workbench/convert" className="text-emerald-400 underline underline-offset-2">Paid conversion</Link>
            <Link href="/workspace/channel" className="text-zinc-400 underline underline-offset-2">Channels</Link>
          </div>
        </section>

        <section className="space-y-3" data-workspace-path>
          <h2 className="text-2xl font-semibold">The intended path</h2>
          <ol className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
            {COMMERCIAL_PATH.map((step, i) => (
              <li key={step.label} className="flex items-center gap-2">
                {i > 0 ? <span aria-hidden className="text-zinc-600">→</span> : null}
                <Link href={step.href} className="underline underline-offset-2 hover:text-white">{step.label}</Link>
              </li>
            ))}
          </ol>
          <p className="max-w-3xl text-sm text-zinc-500">
            Commercial outcomes, including savings, retention and willingness to pay, remain hypotheses until demonstrated with external customers.
          </p>
        </section>

        <footer className="border-t border-zinc-800 pt-6" data-boundary-strip>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
            {BOUNDARY_LINES.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </footer>
      </main>
    </div>
  );
}
