import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import SuccessorAdvantageCard from "@/components/successor-machine/SuccessorAdvantageCard";
import SealedLedgerReplayPanel from "@/components/successor-machine/SealedLedgerReplayPanel";

/**
 * M559 - Dedicated Autonomous Successor Machine Proof Studio route.
 * Route: /successor
 * Pass 3, PR 3 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 * Static route. Renders the shared ComputeStudioNavBar, the M557 Successor
 * Advantage Card, and the M558 Sealed Ledger Replay Panel, with progressive
 * disclosure and links back to /foundry, /evaluate, /launch, and /workbench.
 * Purely additive; frozen src/app/page.tsx is untouched.
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Autonomous Successor Machine Proof | Shiyan DAP",
  description:
    "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0), with full construction and execution cost, single-run versus amortized break-even honesty, and a sealed ledger an independent reviewer can replay. CPU_LIVE is the sole live substrate; Virtual Silicon is SIMULATION_ONLY.",
};

const SUCCESSOR_HERO_TITLE = "See whether the successor machine pays for the cost of building it." as const;

const SUCCESSOR_EVIDENCE_FOOTER =
  'CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY (canOverrideCpuGate: false) \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 Physical board remains "needs real board".' as const;

interface SuccessorStudioLink {
  readonly href: string;
  readonly label: string;
}

const SUCCESSOR_STUDIO_LINKS: readonly SuccessorStudioLink[] = Object.freeze([
  { href: "/foundry", label: "Virtual Silicon Foundry (/foundry)" },
  { href: "/evaluate", label: "Pilot Evaluation (/evaluate)" },
  { href: "/launch", label: "Commercial Launch (/launch)" },
  { href: "/workbench", label: "Workbench (/workbench)" },
]);

export default function SuccessorMachineProofPage() {
  return (
    <main data-successor-route="M559">
      <ComputeStudioNavBar />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Autonomous Successor Machine Proof
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE REFERENCE
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">{SUCCESSOR_HERO_TITLE}</h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              A machine that builds the machine only counts as progress when the successor improves total
              Value after the full cost of constructing it. This page shows M_0 and M_1 on the same
              workload, charges construction in full, and keeps the result replayable from a sealed ledger.
            </p>
          </div>

          <nav aria-label="Successor Studio links" className="flex flex-wrap items-center gap-3">
            {SUCCESSOR_STUDIO_LINKS.map((item) => (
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

        <SuccessorAdvantageCard />

        <SealedLedgerReplayPanel />

        <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
          <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
            View evidence boundaries and how to read this proof
          </summary>
          <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3 text-sm leading-relaxed text-[#b6c0ce]">
            <p>
              Profile A <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> supplies the cost
              reference: the piecewise-linear curve over every exact CPU_LIVE probe. Profile B{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">SIMULATION_ONLY</span> is the recursive
              architecture builder that proposes and verifies successor architectures; it cannot override the
              CPU gate. Profile C <span className="font-mono text-xs text-[#f3f5f8]">NOT_ESTABLISHED</span>{" "}
              covers physical silicon.
            </p>
            <p>
              Execution-only advantage compares M_1 with M_0 before construction cost. Single-run full-cost
              advantage charges C_construct once. The break-even N* is the number of workload runs M_1 must
              serve before its full-cost Value exceeds V(M_0). A single-run non-win stays visible.
            </p>
          </div>
        </details>

        <footer
          aria-label="Evidence boundaries"
          className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
        >
          <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{SUCCESSOR_EVIDENCE_FOOTER}</p>
        </footer>
      </div>
    </main>
  );
}
