import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import MultiGenConvergenceCard from "@/components/multigen-successor/MultiGenConvergenceCard";
import UnseenTransferLedgerPanel from "@/components/multigen-successor/UnseenTransferLedgerPanel";

/**
 * M575 - Dedicated Multi-Generation Unseen-Workload Convergence Studio route.
 * Route: /convergence
 * Pass 3, PR 3 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 * Static route. Renders the shared ComputeStudioNavBar, the M573 Multi-Generation
 * Convergence Card, and the M574 Unseen Transfer Ledger Panel, with progressive
 * disclosure and links to /successor, /foundry, /evaluate, /launch, and /workbench.
 * Purely additive; frozen src/app/page.tsx and /successor are untouched.
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Multi-Generation Successor Convergence | Shiyan DAP",
  description:
    "Gen-1 seed, Gen-2 unseen, and Gen-3 compositional unseen successor construction on CPU_LIVE, with full construction-cost accounting, break-even N* compression, preserved non-wins, and a sealed ledger an independent reviewer can replay.",
};

export default function MultiGenConvergenceStudioPage() {
  return (
    <main data-convergence-route="M575">
      <ComputeStudioNavBar />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Multi-Generation Successor Convergence
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              See whether sealed experience lowers the cost of building the next successor.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              Gen-1 learns verified motifs on seed workloads. Gen-2 carries them to unseen inputs and seals what it
              newly verifies. Gen-3 meets fresh compositional inputs as a cold start, guided by Gen-1, and guided by
              Gen-2. Construction cost is charged in full, single-run non-wins stay visible, and every step is
              replayable from a sealed ledger.
            </p>
          </div>

          <nav aria-label="Convergence Studio links" className="flex flex-wrap items-center gap-3">
            {[
              { href: "/successor", label: "Successor Proof (/successor)" },
              { href: "/foundry", label: "Virtual Silicon Foundry (/foundry)" },
              { href: "/evaluate", label: "Pilot Evaluation (/evaluate)" },
              { href: "/launch", label: "Commercial Launch (/launch)" },
              { href: "/workbench", label: "Workbench (/workbench)" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl border border-white/[0.12] bg-[#161c25] px-4 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>

        <MultiGenConvergenceCard />

        <UnseenTransferLedgerPanel />

        <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
          <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
            View evidence boundaries and how to read this convergence proof
          </summary>
          <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3 text-sm leading-relaxed text-[#b6c0ce]">
            <p>
              Profile A <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> is the sole live execution
              substrate: every candidate, baseline, and oracle check runs on CPU_LIVE and is counted only when its
              output SHA-256 matches the independent oracle. Profile B{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">SIMULATION_ONLY</span> covers Virtual Silicon and
              cannot override the CPU gate. Profile C <span className="font-mono text-xs text-[#f3f5f8]">NOT_ESTABLISHED</span>{" "}
              covers physical silicon.
            </p>
            <p>
              Guided construction tries the sealed motif first and re-verifies it on the unseen input; a prior miss
              falls back to cold search, and the lookup itself is charged. Single-run full-cost advantage charges
              C_construct once. The break-even N* is the number of runs the successor must serve before its full-cost
              Value exceeds the baseline. The already-optimal out-of-distribution control stays NOT_PROMOTED.
            </p>
          </div>
        </details>

        <footer aria-label="Evidence boundaries" className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4">
          <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
            CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY
            (canOverrideCpuGate: false) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings
            UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains &quot;needs real
            board&quot;.
          </p>
        </footer>
      </div>
    </main>
  );
}
