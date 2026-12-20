import type { ReactNode } from "react";
import { MeasuredExecutionEvidenceSummary } from "@/components/customer-execution/MeasuredExecutionEvidence";

/**
 * Acceptance step. The page renders byte for byte unchanged; the measured
 * execution evidence summary is appended after it as added evidence.
 */
export default function AcceptanceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <div className="mx-auto max-w-2xl px-6 pb-6">
        <div className="rounded-xl border border-zinc-800 bg-[#12141a] text-[#f4f1ea]">
          <MeasuredExecutionEvidenceSummary />
        </div>
      </div>
    </>
  );
}
