import type { Metadata } from "next";
import Link from "next/link";
import AethelAssetStudioShell from "@/components/aethel-asset/AethelAssetStudioShell";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";

/**
 * M485 - Dedicated Aethel Node Consolidated Asset & Evaluation Studio route.
 * Route: /asset
 * Purely additive. Composes M483 and M484 with strict evidence boundaries.
 */

export const metadata: Metadata = {
  title: "Aethel Node Asset Studio | Shiyan DAP",
  description:
    "Consolidated Compute / Silicon technology asset, five-term Value accounting, compounding proof, and self-contained evaluation. CPU_LIVE is the sole live substrate; Virtual Silicon is SIMULATION_ONLY and cannot override the CPU gate.",
};

export default function AethelAssetPage() {
  return (
    <main data-aethel-asset-route>
      {/* M544 - surgical additive Compute / Silicon Studio navigation. Existing content and cross-links preserved. */}
      <ComputeStudioNavBar activeRoute="/asset" />
      {/* M508 - surgical additive cross-link to the /evaluate Pilot Evaluation Studio. */}
      <nav
        aria-label="Pilot Evaluation cross-link"
        data-evaluate-cross-link="M508"
        className="mx-auto flex w-full max-w-6xl justify-end px-4 pt-6 sm:px-6"
      >
        <Link
          href="/evaluate"
          className="rounded-full border border-white/[0.12] bg-[#161c25] px-4 py-1.5 text-xs font-medium text-[#b6c0ce] transition-colors hover:border-[#2dd4bf]/40 hover:text-[#f3f5f8]"
        >
          Pilot Evaluation Studio (/evaluate) &rarr;
        </Link>
      </nav>
      <AethelAssetStudioShell />
    </main>
  );
}
