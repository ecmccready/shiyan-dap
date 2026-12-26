import type { Metadata } from "next";
import CommercialLaunchStudioShell from "@/components/commercial-launch/CommercialLaunchStudioShell";

/**
 * M462 - Dedicated Compute / Silicon Commercial Launch route.
 * Route: /launch
 * Purely additive. Composes M458-M461 with strict evidence boundaries.
 */

export const metadata: Metadata = {
  title: "Commercial Launch | Shiyan DAP",
  description:
    "Compute / Silicon commercial launch readiness surface. CPU_LIVE is the sole live substrate. Virtual Silicon and equivalent-linear models are SIMULATION_ONLY and cannot override the CPU gate.",
};

export default function CommercialLaunchPage() {
  return (
    <main data-commercial-launch-route>
      <CommercialLaunchStudioShell />
    </main>
  );
}
