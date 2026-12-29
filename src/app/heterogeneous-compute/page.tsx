import type { Metadata } from "next";
import Link from "next/link";
import { HeterogeneousComputeCard } from "@/components/HeterogeneousComputeCard";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Autonomous Compute Optimization Core | Shiyan DAP",
  description:
    "Consolidated full-system five-term CPU_LIVE optimization loop, residual calibration, held-out generalization, sealed Merkle lineage, and SIMULATION_ONLY multiscale framing.",
};

export default function HeterogeneousComputePage() {
  return (
    <main className="min-h-screen bg-[#0b0e14] text-[#f3f5f8]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-8">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Shiyan DAP · Compute / Silicon Core Stack (M645–M664)
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              Autonomous Compute Optimization Core
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
              Unified CPU_LIVE decision-and-execution loop integrating five-term cost instrumentation,
              residual prediction, held-out asset-utility compounding, fail-closed OOD abstention,
              and sealed Merkle auditability. M645–M654 figures on this page are modelled.
              M655–M658 and M660–M663 figures come from committed measured receipts. GPU/TPU remains NOT_AVAILABLE.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-full border border-white/[0.12] px-4 py-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:bg-white/[0.05]"
          >
            Back to Studio
          </Link>
        </div>

        <div className="mt-8">
          <HeterogeneousComputeCard />
        </div>

        <footer className="mt-10 border-t border-white/[0.08] pt-6 font-mono text-[11px] text-[#7b8798]">
          CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon
          SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED
          (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board needs real board
        </footer>
      </div>
    </main>
  );
}
