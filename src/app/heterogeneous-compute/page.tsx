import type { Metadata } from "next";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";
import HeterogeneousComputeCard from "@/components/HeterogeneousComputeCard";

/**
 * M648 - Autonomous Heterogeneous Compute Intelligence Studio route.
 * Route: /heterogeneous-compute
 *
 * Static route. Exports only dynamic, metadata, and the default component (Next.js 16 rule).
 */

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Heterogeneous Compute Intelligence | Shiyan DAP",
  description:
    "Five-term CPU_LIVE full-system cost instrumentation, closed-loop residual prediction calibration, multiscale SIMULATION_ONLY topology, and canonical Merkle verification.",
};

export default function HeterogeneousComputePage() {
  return (
    <main
      data-heterogeneous-compute-route="M648"
      className="min-h-screen bg-[#090b0e] text-[#f3f5f8]"
    >
      <ComputeStudioNavBar activeRoute="/heterogeneous-compute" />
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:py-12">
        <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Aethel Node · Autonomous Heterogeneous Compute Intelligence
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
              CPU_LIVE MEASURED · GPU/TPU NOT_AVAILABLE
            </span>
          </div>
          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              Full-system cost intelligence, calibrated on live hardware.
            </h1>
            <p className="text-base leading-relaxed text-[#b6c0ce]">
              Peak hardware FLOPs ignore where real compute budgets go. Shiyan instruments all five
              full-system cost terms on live CPU workloads, calibrates prediction residuals online
              with fail-closed rollback, and separates live hardware proof from multiscale simulation
              evidence.
            </p>
          </div>
        </header>

        <HeterogeneousComputeCard />

        <footer className="rounded-2xl border border-white/[0.06] bg-[#0d1117] px-6 py-4 font-mono text-[11px] text-[#7b8798]">
          CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon
          SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings
          UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains
          &quot;needs real board&quot;.
        </footer>
      </div>
    </main>
  );
}
