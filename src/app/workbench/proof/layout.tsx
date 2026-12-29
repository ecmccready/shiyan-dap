import type { ReactNode } from "react";
import { M683CustomerProofViewer } from "@/components/m683/M683CustomerProofViewer";

/**
 * Proof step. The existing proof page renders unchanged; the M683 customer proof
 * viewer is appended after it. The viewer reads a local proof file in the browser only.
 */
export default function ProofLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <M683CustomerProofViewer />
    </>
  );
}
