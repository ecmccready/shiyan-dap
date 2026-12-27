import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import MaterialZConstitutiveCard from "@/components/material-z/MaterialZConstitutiveCard";
import MaterialZLedgerPanel from "@/components/material-z/MaterialZLedgerPanel";

/**
 * M590 - Dedicated Computational Material Z Studio route.
 * Route: /material-z
 * Pass 3, PR 3 of 5 in the M578-M592 Computational Material Z sequence.
 *
 * Static route. Renders the shared ComputeStudioNavBar, the M588 Material Z
 * Constitutive Card, and the M589 Material Z Ledger Panel, with progressive
 * disclosure and links to /convergence, /successor, /foundry, /evaluate, /launch,
 * and /workbench. Purely additive; frozen src/app/page.tsx is untouched.
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Computational Material Z | Shiyan DAP",
  description:
    "The sealed plane between workload and architecture: CPU_LIVE constitutive stiffness and structural memory, the SIMULATION_ONLY black-energy conservation floor across scales, preserved non-wins, and a sealed ledger an independent reviewer can replay.",
};

export default function MaterialZStudioPage() {
  return (
    <main data-material-z-route="M590">
      <ComputeStudioNavBar />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Computational Material Z
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              Measure the missing middle between the workload and the architecture.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              Material Z is computational material, never a physical material. It is the constitutive behavior of the
              recursive, cost-accounted, cryptographically sealed plane between the workload surface (X) and the
              architecture envelope (Y): how stiffly cost responds, how much hidden drag remains, and how much sealed
              experience lowers the cost of building the next successor.
            </p>
          </div>

          <nav aria-label="Material Z Studio links" className="flex flex-wrap items-center gap-3">
            {[
              { href: "/convergence", label: "Multi-Generation Convergence (/convergence)" },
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

        <MaterialZConstitutiveCard />

        <MaterialZLedgerPanel />

        <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
          <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
            View evidence boundaries and how to read Material Z
          </summary>
          <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3 text-sm leading-relaxed text-[#b6c0ce]">
            <p>
              Profile A <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> is the sole live execution
              substrate: constitutive stiffness and structural memory are measured on CPU_LIVE and counted only when
              outputs match the independent SHA-256 oracle. Profile B{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">SIMULATION_ONLY</span> covers the black-energy
              conservation floor and the multiscale virtual-silicon medium, and cannot override the CPU gate. Profile C{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">NOT_ESTABLISHED</span> covers physical silicon.
            </p>
            <p>
              Structural memory charges construction and sealed-prior lookup cost in full. The break-even N* is the
              number of runs a successor must serve before its full-cost Value exceeds the baseline. The single-run
              result and the out-of-distribution controls stay NOT_PROMOTED and remain visible.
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
