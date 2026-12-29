import Link from "next/link";
import CommercialValueFlowBar from "@/components/commercial-launch/CommercialValueFlowBar";
import VerifiedValueSummaryCard from "@/components/commercial-launch/VerifiedValueSummaryCard";
import VirtualGpuEvidenceDrawer from "@/components/commercial-launch/VirtualGpuEvidenceDrawer";
import HonestBoundariesAndDossierPanel from "@/components/commercial-launch/HonestBoundariesAndDossierPanel";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import { ProvenResultsSection } from "@/components/commercial/ProvenResultsSection";

/**
 * M462 - Unified Commercial Launch Studio Shell (Compute / Silicon First Vertical).
 * Pass 3, PR 5 of 5 in the M448-M467 Commercial Launch Readiness sequence.
 *
 * Composes M458-M461 into the calm, cohesive /launch surface with executive hero framing,
 * progressive disclosure, and strict evidence boundaries.
 */

export const M462_MILESTONE = "M462" as const;

export const LAUNCH_HERO_TITLE = "Solving the compute cost problem with verified evidence." as const;

export const LAUNCH_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const LAUNCH_EVIDENCE_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (canOverrideCpuGate: false) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export function CommercialLaunchStudioShell() {
  return (
    <div
      data-commercial-launch-studio={M462_MILESTONE}
      className="mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:py-16"
    >
      <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
            Shiyan DAP · Compute / Silicon Commercial Launch
          </p>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            CPU_LIVE · VERIFICATION-FIRST
          </span>
        </div>

        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
            {LAUNCH_HERO_TITLE}
          </h1>
          <p className="text-base leading-relaxed text-[#b6c0ce]">
            Shiyan DAP pairs deterministic <span className="font-mono text-sm text-[#f3f5f8]">CPU_LIVE</span>{" "}
            execution with piecewise equivalent-linear modeling and fail-closed verification. Every
            claim is tied to reproducible replay, every rollback is disclosed, and simulation
            evidence never overrides the live CPU gate.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#090b0e]/80 px-4 py-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Core Compute Economics
          </p>
          <p className="mt-1 font-mono text-xs leading-relaxed text-[#f3f5f8] sm:text-sm">
            {LAUNCH_VALUE_EQUATION}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/assess"
            className="rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25"
          >
            Start Assessment
          </Link>
          <Link
            href="/workbench"
            className="rounded-xl border border-white/[0.12] bg-[#161c25] px-5 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
          >
            Open Workbench B
          </Link>
          <Link
            href="/workbench/equivalent-linear"
            className="rounded-xl border border-white/[0.08] bg-transparent px-4 py-2.5 text-sm text-[#b6c0ce] transition-colors hover:border-white/[0.16] hover:text-[#f3f5f8]"
          >
            Equivalent-Linear Studio &rarr;
          </Link>
        </div>
      </header>

      <CommercialValueFlowBar activeStage="assessment" />

      <ProvenResultsSection />

      <CalmDisclosure
        title="Research and technical detail"
        meta="Launch dossier, virtual silicon annex, and boundary audit"
        defaultOpen={false}
      >
        <div className="space-y-8">
          <VerifiedValueSummaryCard />

          <VirtualGpuEvidenceDrawer />

          <HonestBoundariesAndDossierPanel />
        </div>
      </CalmDisclosure>

      <footer
        aria-label="Evidence boundaries"
        className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
          {LAUNCH_EVIDENCE_FOOTER}
        </p>
      </footer>
    </div>
  );
}

export default CommercialLaunchStudioShell;
