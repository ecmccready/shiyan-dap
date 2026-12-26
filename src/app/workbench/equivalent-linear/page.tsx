import type { Metadata } from "next";
import EquivalentLinearStudioMount from "@/components/equivalent-linear-material/EquivalentLinearStudioMount";

/**
 * M446 - Dedicated conflict-free Equivalent-Linear Studio route.
 * Route: /workbench/equivalent-linear
 * Purely additive. Does not edit src/app/workbench/page.tsx.
 */

export const metadata: Metadata = {
  title: "Equivalent-Linear Studio | Shiyan DAP",
  description:
    "Read-only Equivalent-Linear and Tangent-Modulus Virtual Material studio. CPU_LIVE is the sole live substrate. The equivalent-linear model is SIMULATION_ONLY and cannot override the CPU gate.",
};

export default function EquivalentLinearStudioPage() {
  return (
    <main data-equivalent-linear-route className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <EquivalentLinearStudioMount />
    </main>
  );
}
