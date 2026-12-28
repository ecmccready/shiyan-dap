import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import FrontierRedefinitionCard from "@/components/FrontierRedefinitionCard";

/**
 * M643 - Frontier Redefinition Executive Studio route.
 * Route: /frontier-redefinition
 *
 * Static route. Exports only dynamic, metadata, and the default component (Next.js 16 rule).
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Frontier Redefinition | Shiyan DAP",
  description:
    "Shiyan DAP Frontier Redefinition: A_{n+1} = A_n + Delta_frontier, standing development rules, competitive-advantage full-system economics, and canonical Merkle verification.",
};

export default function FrontierRedefinitionPage() {
  return (
    <main
      data-frontier-redefinition-route="M643"
      className="min-h-screen bg-[#090b0e] text-[#f3f5f8]"
    >
      <ComputeStudioNavBar activeRoute="/frontier-redefinition" />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Frontier Redefinition
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>
          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              Competitive advantage, built through verified iteration.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              Shiyan DAP advances Compute/Silicon through recursive optimization, autonomous
              workload adaptation, and full-system economics — keeping AGI/SCI as underlying
              architecture and research trajectory while grounding commercial delivery in verified
              CPU execution.
            </p>
          </div>
          <nav
            aria-label="Frontier Redefinition Studio links"
            className="flex flex-wrap items-center gap-3"
          >
            {[
              { href: "/enterprise", label: "Enterprise Runtime (/enterprise)" },
              { href: "/frontiers", label: "Frontiers (/frontiers)" },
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

        <FrontierRedefinitionCard />

        <footer
          aria-label="Evidence boundaries"
          className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
        >
          <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
            CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual
            Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED ·
            Acquisition gate LOCKED (0 of 5) · Physical board remains &quot;needs real board&quot;.
          </p>
        </footer>
      </div>
    </main>
  );
}
