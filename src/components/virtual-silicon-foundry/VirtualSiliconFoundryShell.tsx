import Link from "next/link";
import FoundryProfileBoundaryCard from "@/components/virtual-silicon-foundry/FoundryProfileBoundaryCard";
import RecursiveArchitectureExplorer from "@/components/virtual-silicon-foundry/RecursiveArchitectureExplorer";

/**
 * M528 - Shiyan Virtual Silicon Foundry Studio Shell.
 * Pass 4, PR 3 of 5 in the M511-M530 Shiyan Virtual Silicon Foundry -
 * Blackwell Reference Architecture & Recursive Architecture Builder sequence.
 *
 * Composes M526 (FoundryProfileBoundaryCard) and M527 (RecursiveArchitectureExplorer)
 * into the calm, premium /foundry surface, with cross-route navigation across the
 * Compute / Silicon commercial routes and strict evidence boundary framing.
 */

export const M528_MILESTONE = "M528" as const;

export const FOUNDRY_HERO_TITLE =
  "Design virtual architectures against evidence, not hardware claims." as const;

export const FOUNDRY_EVIDENCE_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (canOverrideCpuGate: false) · Blackwell reference envelopes REFERENCE_ENVELOPE_SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Out-of-range extrapolation NOT_PROMOTED · Physical board remains "needs real board".' as const;

export interface FoundryNavDestination {
  readonly href: string;
  readonly label: string;
  readonly emphasis: "primary" | "secondary";
}

export const FOUNDRY_CROSS_ROUTE_NAV: readonly FoundryNavDestination[] = Object.freeze([
  { href: "/asset", label: "Asset Studio (/asset)", emphasis: "primary" },
  { href: "/evaluate", label: "Pilot Evaluation (/evaluate)", emphasis: "secondary" },
  { href: "/launch", label: "Commercial Launch (/launch)", emphasis: "secondary" },
  { href: "/workbench", label: "Workbench B (/workbench)", emphasis: "secondary" },
  {
    href: "/workbench/equivalent-linear",
    label: "Equivalent-Linear Studio",
    emphasis: "secondary",
  },
  { href: "/", label: "Front Page (/)", emphasis: "secondary" },
]);

export function VirtualSiliconFoundryShell() {
  return (
    <div
      data-virtual-silicon-foundry-studio={M528_MILESTONE}
      className="mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:py-16"
    >
      <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
            Aethel Node · Shiyan Virtual Silicon Foundry
          </p>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
          </span>
        </div>

        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
            {FOUNDRY_HERO_TITLE}
          </h1>
          <p className="text-base leading-relaxed text-[#b6c0ce]">
            The Blackwell Reference Architecture is a modeling reference, held in{" "}
            <span className="font-mono text-sm text-[#f3f5f8]">SIMULATION_ONLY</span>. Live results
            stay on <span className="font-mono text-sm text-[#f3f5f8]">CPU_LIVE</span>, and the
            recursive builder keeps a change only when it is verified.
          </p>
        </div>

        <nav aria-label="Compute / Silicon Foundry Navigation" className="flex flex-wrap items-center gap-3 pt-1">
          {FOUNDRY_CROSS_ROUTE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                item.emphasis === "primary"
                  ? "rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25"
                  : "rounded-xl border border-white/[0.12] bg-[#161c25] px-4 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
              }
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <FoundryProfileBoundaryCard />

      <RecursiveArchitectureExplorer />

      <details className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-6 py-4 sm:px-8">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View how the foundry supports the Compute / Silicon pipeline
        </summary>
        <p className="mt-3 border-t border-white/[0.06] pt-3 text-sm leading-relaxed text-[#b6c0ce]">
          The customer path stays Assessment, Proof Pilot, Acceptance Gate, and Commercial License on{" "}
          <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span>. Foundry modeling can
          appear only as added evidence inside proof and acceptance. It does not replace any stage,
          and it does not change customer execution.
        </p>
      </details>

      <footer
        aria-label="Evidence boundaries"
        className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
          {FOUNDRY_EVIDENCE_FOOTER}
        </p>
      </footer>
    </div>
  );
}

export default VirtualSiliconFoundryShell;
