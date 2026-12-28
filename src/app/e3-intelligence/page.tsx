import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import MaterialZE3IntelligenceCard from "@/components/material-z-e3/MaterialZE3IntelligenceCard";

/**
 * M605 - Dedicated Material Z E3 Generalized Autonomous Intelligence Studio route.
 * Route: /e3-intelligence
 * Pass 3, PR 3 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * Static route. Renders the shared ComputeStudioNavBar and the M604 E3 intelligence card, with
 * progressive disclosure and links to /material-z, /convergence, /successor, /foundry, /evaluate,
 * and /launch. Exports only dynamic, metadata, and the default component (Next.js 16 rule).
 * Purely additive; frozen src/app/page.tsx is untouched.
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "E3 Intelligence | Material Z | Shiyan DAP",
  description:
    "Material Z E3 evidence on CPU_LIVE: cross-domain transfer of sealed structural memory, autonomous strategy discovery, and the endogenous learner L0 to L1 to L2, under full construction-cost accounting.",
};

export default function E3IntelligenceStudioPage() {
  return (
    <main data-e3-intelligence-route="M605" className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <ComputeStudioNavBar activeRoute="/e3-intelligence" />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Material Z · E3 Intelligence
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              See whether sealed learning transfers, discovers, and improves the learner.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              The E3 question asks whether a system can carry its learning across different problem domains, discover new
              strategies, and improve its own learning. This studio shows what the sealed Material Z evidence measures on
              CPU_LIVE today, with construction and lookup cost charged in full, and states plainly what remains
              not established.
            </p>
          </div>

          <nav aria-label="E3 Intelligence Studio links" className="flex flex-wrap items-center gap-3">
            {[
              { href: "/material-z", label: "Material Z (/material-z)" },
              { href: "/convergence", label: "Multi-Generation Convergence (/convergence)" },
              { href: "/successor", label: "Successor Proof (/successor)" },
              { href: "/foundry", label: "Virtual Silicon Foundry (/foundry)" },
              { href: "/evaluate", label: "Pilot Evaluation (/evaluate)" },
              { href: "/launch", label: "Commercial Launch (/launch)" },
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

        <MaterialZE3IntelligenceCard />

        <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
          <summary className="cursor-pointer select-none text-sm font-medium text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
            View evidence boundaries and how to read E3
          </summary>
          <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3 text-sm leading-relaxed text-[#b6c0ce]">
            <p>
              Profile A <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> is the sole live execution
              substrate: transfer, discovery, and learner-state figures are measured on CPU_LIVE and counted only when
              outputs match the independent SHA-256 oracle. Profile B{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">SIMULATION_ONLY</span> covers Virtual Silicon and cannot
              override the CPU gate. Profile C <span className="font-mono text-xs text-[#f3f5f8]">NOT_ESTABLISHED</span>{" "}
              covers physical silicon.
            </p>
            <p>
              The single-run result and the out-of-distribution controls stay NOT_PROMOTED and remain visible. The sealed
              AC-2 verdict stays NOT_MET, and sealed ACV-2 is preserved unchanged. The same evidence is available
              read-only at{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">/api/v1/orchestrator/material-z-e3</span>.
            </p>
          </div>
        </details>

        <footer aria-label="Evidence boundaries" className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4">
          <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
            CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY ·
            4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains
            &quot;needs real board&quot;.
          </p>
        </footer>
      </div>
    </main>
  );
}
