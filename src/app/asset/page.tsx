import type { Metadata } from "next";
import AethelAssetStudioShell from "@/components/aethel-asset/AethelAssetStudioShell";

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
      <AethelAssetStudioShell />
    </main>
  );
}
