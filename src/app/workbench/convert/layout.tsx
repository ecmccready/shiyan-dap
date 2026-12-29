import type { ReactNode } from "react";
import { MeasuredCostEvidencePanel } from "@/components/customer-execution/MeasuredCostEvidence";
import { M683ConvertState } from "@/components/m683/M683ConvertState";

/**
 * Paid conversion step. The original page renders byte for byte unchanged inside a labeled example.
 * The measured cost of the customer's verified runs is appended after it as added evidence
 * (Customer Execution v1, Phase 5). Conversion stays a human decision.
 */
export default function ConvertLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <M683ConvertState>{children}</M683ConvertState>
      <div className="bg-black pb-16">
        <div className="mx-auto max-w-3xl px-6">
          <MeasuredCostEvidencePanel />
        </div>
      </div>
    </>
  );
}
