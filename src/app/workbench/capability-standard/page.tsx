import type { Metadata } from "next";
import Link from "next/link";
import { AdaptiveComputeProof } from "@/components/AdaptiveComputeProof";
import { AdaptiveComputeV03Proof } from "@/components/AdaptiveComputeV03Proof";
import SiteHeader from "@/components/SiteHeader";
import {
  BOUNDARIES,
  CAPABILITIES,
  CULTURE,
  EVIDENCE_LEVELS,
  EVIDENCE_PLACEMENTS,
  GOVERNS,
  PROPOSED_BADGE,
  PROPOSED_INTERFACES,
  SEPARATE,
  STACK,
  STACK_LABEL,
  STANDARD_TITLE,
  WORKLOAD_INTRO,
  WORKLOAD_MAP,
  WORKLOAD_STAGES,
  type CapabilityStatus,
} from "@/lib/capability/standard";

export const metadata: Metadata = {
  title: `${STANDARD_TITLE} | Shiyan DAP`,
  description: GOVERNS,
};

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const STATUS_CLASS: Record<CapabilityStatus, string> = {
  implemented: "border-emerald-800 text-emerald-300",
  partial: "border-amber-800 text-amber-300",
  "design rule": "border-zinc-600 text-zinc-200",
  planned: "border-zinc-600 text-zinc-300",
};

export default function CapabilityStandardPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Capability standard" />
      <main className="mx-auto max-w-3xl min-w-0 space-y-14 px-6 py-10">
        <header className="space-y-4" data-capability-standard>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-400">Aethel Node · v1.0</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{STANDARD_TITLE}</h1>
          <p className="text-zinc-200">{GOVERNS}</p>
          <p className="text-sm text-zinc-400">{SEPARATE}</p>
          <p className="text-sm text-zinc-400">
            Reliability governs every other capability. The front door still leads with Compute / Silicon.
          </p>
        </header>

        <section className="space-y-4" id="capabilities" aria-labelledby="capabilities-heading">
          <h2 id="capabilities-heading" className="text-xl font-semibold">Five governing capabilities</h2>
          <p className="text-sm text-zinc-400">
            Each capability has its own evidence requirement and its own current status. The status is taken from what this repository already contains.
          </p>
          <ol className="list-none space-y-4 p-0">
            {CAPABILITIES.map((item, index) => (
              <li key={item.name} id={`capability-${item.name.toLowerCase()}`} className="min-w-0 rounded-xl border border-zinc-800 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold">
                    <span className="mr-2 font-mono text-sm text-emerald-400">{index + 1}</span>
                    {item.name}
                  </h3>
                  <p className={`rounded-full border px-2 py-0.5 text-xs uppercase tracking-wide ${STATUS_CLASS[item.status]}`}>
                    Status: {item.status}
                  </p>
                </div>
                <p className="mt-2 text-sm text-zinc-200">{item.aim}</p>
                <p className="mt-2 text-sm text-zinc-400">
                  <span className="text-zinc-300">Evidence. </span>
                  {item.evidence}
                </p>
                <p className="mt-3 text-sm text-zinc-300">{item.statusNote}</p>
                <p className="mt-3 text-xs text-zinc-500">Sources</p>
                <ul className="mt-1 space-y-1">
                  {item.sources.map((source) => (
                    <li key={source} className="break-all font-mono text-xs text-zinc-400">{source}</li>
                  ))}
                </ul>
                {item.links.length > 0 ? (
                  <p className="mt-3 text-sm">
                    {item.links.map((link, linkIndex) => (
                      <span key={link.href}>
                        {linkIndex > 0 ? " · " : null}
                        {link.href.startsWith("/api/") ? (
                          <a href={link.href} className={linkClass}>{link.label}</a>
                        ) : (
                          <Link href={link.href} className={linkClass}>{link.label}</Link>
                        )}
                      </span>
                    ))}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <AdaptiveComputeProof variant="short" />
        <AdaptiveComputeV03Proof variant="short" />

        <section className="space-y-4" id="stack" aria-labelledby="stack-heading">
          <h2 id="stack-heading" className="text-xl font-semibold">Architecture stack</h2>
          <p className="text-sm text-amber-200">{STACK_LABEL}</p>
          <p className="text-sm text-zinc-400">
            Read the tiers from top to bottom. The top tier evaluates and governs the optimization machinery. It does not replace it.
          </p>
          <ol className="mx-auto flex max-w-xl list-none flex-col items-stretch p-0">
            {STACK.map((block, index) => (
              <li key={block.name} className="flex flex-col items-center">
                <article className="w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 p-4">
                  <h3 className="break-words font-mono text-sm text-emerald-300">{block.name}</h3>
                  <p className="mt-2 text-sm text-zinc-300">{block.detail}</p>
                </article>
                {index < STACK.length - 1 ? (
                  <p aria-hidden="true" className="py-2 text-center text-2xl leading-none text-emerald-400">↓</p>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-4" id="culture" aria-labelledby="culture-heading">
          <h2 id="culture-heading" className="text-xl font-semibold">Aethel Node Capability Culture</h2>
          <ol className="list-none space-y-3 p-0">
            {CULTURE.map((item, index) => (
              <li key={item.name} className="min-w-0 rounded-xl border border-zinc-800 p-4">
                <h3 className="font-semibold">
                  <span className="mr-2 font-mono text-sm text-emerald-400">{index + 1}</span>
                  {item.name}
                </h3>
                <p className="mt-1 text-sm text-zinc-300">{item.principle}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-4" id="evidence" aria-labelledby="evidence-heading">
          <h2 id="evidence-heading" className="text-xl font-semibold">Evidence levels</h2>
          <p className="text-sm text-zinc-400">
            An ordered ladder. A higher rung is not implied by a lower one.
          </p>
          <ol className="list-none space-y-3 p-0">
            {EVIDENCE_LEVELS.map((level, index) => (
              <li key={level.name} className="min-w-0 rounded-xl border border-zinc-800 p-4">
                <h3 className="font-semibold">
                  <span className="mr-2 font-mono text-sm text-emerald-400">{index + 1}</span>
                  {level.name}
                </h3>
                <p className="mt-1 text-sm text-zinc-200">{level.definition}</p>
                <p className="mt-2 text-sm text-zinc-400">{level.current}</p>
                {EVIDENCE_PLACEMENTS.filter((row) => row.level === level.name).map((row) => (
                  <div key={row.title} className="mt-3 border-t border-zinc-800 pt-3">
                    <p className="text-sm text-zinc-200">{row.title}</p>
                    <p className="mt-1 text-sm text-zinc-400">{row.note}</p>
                    <ul className="mt-2 space-y-1">
                      {row.sources.map((source) => (
                        <li key={source} className="break-all font-mono text-xs text-zinc-500">{source}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-4" id="interfaces" aria-labelledby="interfaces-heading">
          <h2 id="interfaces-heading" className="text-xl font-semibold">Interfaces</h2>
          <p className="text-xs font-medium uppercase tracking-widest text-amber-300">{PROPOSED_BADGE}</p>
          <p className="text-sm text-zinc-400">
            That badge covers CapabilityRegistry, CapabilityEvidence, TransferGate, AutonomyPolicy, and ReliabilityGate.
            CapabilityEvaluator and ImprovementGate are implemented (Self-improvement only).
            The types file src/lib/capability/proposed-interfaces.ts records all seven.
            It is not imported by any production route or by the Level 4 plant.
          </p>
          <ol className="list-none space-y-3 p-0">
            {PROPOSED_INTERFACES.map((item) => (
              <li key={item.name} className={`min-w-0 rounded-xl border p-4 ${item.status === "proposed" ? "border-amber-900/50" : "border-emerald-900/60"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="break-all font-mono text-sm text-zinc-100">{item.name}</h3>
                  <p className={`text-xs uppercase tracking-wide ${item.status === "proposed" ? "text-amber-300" : "text-emerald-300"}`}>{item.status}</p>
                </div>
                <p className="mt-2 text-sm text-zinc-300">{item.responsibility}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-4" id="workload" aria-labelledby="workload-heading">
          <h2 id="workload-heading" className="text-xl font-semibold">One workload, five capabilities</h2>
          <p className="text-sm text-zinc-300">{WORKLOAD_INTRO}</p>
          <p className="text-sm text-zinc-400">
            The workload is the customer silicon workload on{" "}
            <Link href="/workbench/compute-proof" className={linkClass}>Computational Improvement Proof</Link>.
          </p>
          <ol className="grid list-none gap-3 p-0 sm:grid-cols-2">
            {WORKLOAD_STAGES.map((stage, index) => (
              <li key={stage.href} className="min-w-0 rounded-xl border border-zinc-800 p-4">
                <p className="font-mono text-xs text-emerald-400">0{index + 1}</p>
                <h3 className="mt-1 font-semibold">
                  <Link href={stage.href} className={linkClass}>{stage.name}</Link>
                </h3>
                <p className="mt-2 text-sm text-zinc-400">{stage.note}</p>
              </li>
            ))}
          </ol>
          <ol className="list-none space-y-3 p-0">
            {WORKLOAD_MAP.map((row) => (
              <li key={row.capability} className="min-w-0 rounded-xl border border-zinc-800 p-4">
                <h3 className="font-semibold">{row.capability}</h3>
                <p className="mt-1 text-sm text-zinc-400">
                  Stage: <Link href={row.href} className={linkClass}>{row.stage}</Link>
                </p>
                <p className="mt-2 text-sm text-zinc-300">{row.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="space-y-2 border-t border-zinc-800 pt-6 text-sm text-zinc-400">
          <h2 className="text-base font-semibold text-zinc-200">Boundaries</h2>
          <ul className="list-disc space-y-1 pl-5">
            {BOUNDARIES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </footer>
      </main>
    </div>
  );
}
