import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import MaterialZFrontiersCard from "@/components/material-z-frontiers/MaterialZFrontiersCard";

/**
 * M620 - Dedicated Post-L_2 Frontiers Studio route.
 * Route: /frontiers
 * Pass 3, PR 3 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Static route. Exports only dynamic, metadata, and the default component (Next.js 16 rule).
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Frontiers | Material Z | Shiyan DAP",
  description:
    "Post-L2 frontiers on CPU_LIVE: verified L3 recursive meta-learning, open-ended primitive induction and transfer, the sealed Merkle ledger, and the independent external validation protocol, under full construction-cost accounting.",
};

export default function FrontiersStudioPage() {
  return (
    <main data-frontiers-route="M620" className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <ComputeStudioNavBar activeRoute="/frontiers" />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">Aethel Node · Material Z · Frontiers</p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>
          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              What comes after L2, and what an outside evaluator can check today.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              The next frontiers ask whether L2 can construct L3, whether the same learning architecture can enter new
              environments without manually defined primitives, and whether outside evaluators can validate economically
              meaningful outcomes. This studio shows the verified L3 recursive meta-learning, open-ended primitive
              induction and transfer, the sealed Merkle ledger, and the independent validation protocol, and keeps each
              remaining honesty boundary visible.
            </p>
          </div>
          <nav aria-label="Frontiers Studio links" className="flex flex-wrap items-center gap-3">
            {[
              { href: "/e3-intelligence", label: "E3 Intelligence (/e3-intelligence)" },
              { href: "/material-z", label: "Material Z (/material-z)" },
              { href: "/convergence", label: "Multi-Generation Convergence (/convergence)" },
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

        <MaterialZFrontiersCard />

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
