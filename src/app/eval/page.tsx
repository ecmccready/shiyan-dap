import type { Metadata } from "next";
import PortableExperienceEvalStudio from "@/components/aethel-asset/PortableExperienceEvalStudio";

/**
 * M489 - Portable accumulated-experience evaluation route.
 * Route: /eval
 * Dedicated outside-evaluator surface. Does not alter /asset or /launch.
 */

export const metadata: Metadata = {
  title: "Portable Experience Evaluation | Shiyan DAP",
  description:
    "Outside-evaluator CPU_LIVE Cold Start vs Persisted Experience evaluation with a SHA-256 verifiable receipt, full cost accounting, and honest non-win disclosure.",
};

export default function PortableExperienceEvalPage() {
  return (
    <main data-m489-eval-route>
      <PortableExperienceEvalStudio />
    </main>
  );
}
