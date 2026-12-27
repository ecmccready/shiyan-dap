import type { Metadata } from "next";
import Link from "next/link";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import BootstrapPreSeedStudioCard from "@/components/bootstrap-preseed/BootstrapPreSeedStudioCard";

/**
 * M543 - Dedicated Bootstrap -> Pre-Seed Studio route.
 * Route: /pre-seed
 * Pass 3, PR 3 of 5 in the M531-M546 Compute / Silicon First-Vertical Shoring-Up,
 * Bootstrap -> Pre-Seed Commercial Trajectory & README sequence.
 *
 * Static route. Renders the M541 ComputeStudioNavBar (activeRoute="/pre-seed")
 * and the M542 BootstrapPreSeedStudioCard, with progressive disclosure for
 * technical diligence details. Purely additive.
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Bootstrap to Pre-Seed | Shiyan DAP",
  description:
    "Compute / Silicon Bootstrap to Pre-Seed commercial trajectory: asset consolidation, self-contained evaluation, compounding proof, and a read-only IP and licensing foundation. CPU_LIVE is the sole live substrate; Virtual Silicon is SIMULATION_ONLY.",
};

export const PRESEED_HERO_TITLE = "See what is verified now, and what waits for a customer run." as const;

export const PRESEED_EVIDENCE_FOOTER =
  'CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY (canOverrideCpuGate: false) \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 billingWritesEnabled: false \u00b7 Physical board remains "needs real board".' as const;

export interface PreSeedDiligenceLink {
  readonly href: string;
  readonly label: string;
}

export const PRESEED_DILIGENCE_LINKS: readonly PreSeedDiligenceLink[] = Object.freeze([
  { href: "/evaluate", label: "Pilot Evaluation (/evaluate)" },
  { href: "/asset", label: "Asset Studio (/asset)" },
  { href: "/foundry", label: "Virtual Silicon Foundry (/foundry)" },
  { href: "/launch", label: "Commercial Launch (/launch)" },
]);

export default function BootstrapPreSeedPage() {
  return (
    <main data-preseed-route="M543">
      <ComputeStudioNavBar activeRoute="/pre-seed" />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Bootstrap → Pre-Seed
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              {PRESEED_HERO_TITLE}
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              The commercial path from bootstrap to pre-seed is an evidence path: consolidate the
              asset, let an outside party evaluate it, show proof that compounds, and keep licensing
              read-only until a customer run verifies the outcome.
            </p>
          </div>
        </header>

        <BootstrapPreSeedStudioCard />

        <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
          <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
            View technical diligence details
          </summary>
          <div className="mt-3 space-y-4 border-t border-white/[0.06] pt-3">
            <p className="text-sm leading-relaxed text-[#b6c0ce]">
              Diligence starts from the existing Compute / Silicon surfaces. Evaluation receipts are
              measured on <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span>. Foundry
              results are <span className="font-mono text-xs text-[#f3f5f8]">SIMULATION_ONLY</span>{" "}
              added evidence and cannot override the CPU gate. Customer savings stay{" "}
              <span className="font-mono text-xs text-[#f3f5f8]">UNMEASURED_UNTIL_CUSTOMER_RUN</span>.
            </p>
            <nav aria-label="Pre-Seed diligence links" className="flex flex-wrap items-center gap-3">
              {PRESEED_DILIGENCE_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-xl border border-white/[0.12] bg-[#161c25] px-4 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </details>

        <footer
          aria-label="Evidence boundaries"
          className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
        >
          <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{PRESEED_EVIDENCE_FOOTER}</p>
        </footer>
      </div>
    </main>
  );
}
