import type { Metadata } from "next";
import VirtualSiliconFoundryShell from "@/components/virtual-silicon-foundry/VirtualSiliconFoundryShell";

/**
 * M528 - Dedicated Shiyan Virtual Silicon Foundry Studio route.
 * Route: /foundry
 * Purely additive. Composes M526 and M527 with strict evidence boundaries.
 */

export const metadata: Metadata = {
  title: "Shiyan Virtual Silicon Foundry | Shiyan DAP",
  description:
    "Blackwell Reference Architecture as a SIMULATION_ONLY reference envelope, Profile A/B/C separation, and the recursive architecture rule A(n+1) = A(n) + verified delta. CPU_LIVE is the sole live substrate; Virtual Silicon cannot override the CPU gate.",
};

export default function VirtualSiliconFoundryPage() {
  return (
    <main data-foundry-route>
      <VirtualSiliconFoundryShell />
    </main>
  );
}
