import { FirstCustomerAcceptance } from "@/components/m685/FirstCustomerAcceptance";
import type { ReactNode } from "react";
import { MeasuredExecutionEvidenceSummary } from "@/components/customer-execution/MeasuredExecutionEvidence";

/**
 * Acceptance step. The original page renders inside a labeled demonstration; the measured
 * execution evidence summary is appended after it as added evidence.
 */
export default function AcceptanceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <FirstCustomerAcceptance />
      <details id="acceptance-demonstration" className="mx-auto mb-8 w-full bg-[#090b0e] text-[#f3f5f8]">
        <summary className="mx-auto max-w-5xl cursor-pointer border-y border-white/[0.08] px-4 py-4 text-sm font-medium sm:px-6">
          Shiyan&apos;s own demonstration — not your result · Seven-step acceptance contract
        </summary>
        {children}
      </details>
      <div id="acceptance-measured-evidence" className="mx-auto max-w-2xl px-6 pb-6">
        <div className="rounded-xl border border-zinc-800 bg-[#12141a] text-[#f4f1ea]">
          <MeasuredExecutionEvidenceSummary />
        </div>
      </div>
    </>
  );
}
