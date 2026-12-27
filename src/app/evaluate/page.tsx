import type { Metadata } from "next";
import EvaluateStudioShell from "@/components/production-launch/EvaluateStudioShell";
import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar";

/**
 * M508 - Dedicated Compute / Silicon Pilot Evaluation Studio route.
 * Route: /evaluate
 * Purely additive. Composes M506 and M507 with strict evidence boundaries.
 */

export const metadata: Metadata = {
  title: "Pilot Evaluation Studio | Shiyan DAP",
  description:
    "Self-contained Compute / Silicon CPU_LIVE pilot evaluation, portable SHA-256 / Merkle receipts, and honest generalization disclosure. CPU_LIVE is the sole live substrate; Virtual Silicon is SIMULATION_ONLY and cannot override the CPU gate.",
};

export default function EvaluateStudioPage() {
  return (
    <main data-evaluate-route>
      {/* M544 - surgical additive Compute / Silicon Studio navigation. Existing content and cross-links preserved. */}
      <ComputeStudioNavBar activeRoute="/evaluate" />
      <EvaluateStudioShell />
    </main>
  );
}
