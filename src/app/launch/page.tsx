import type { Metadata } from "next";
import Link from "next/link";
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
      <CommercialLaunchStudioShell />
    </main>
  );
}
