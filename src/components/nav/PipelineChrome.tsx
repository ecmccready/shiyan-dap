"use client";

import { usePathname } from "next/navigation";
import SiteHeader from "../SiteHeader";
import CustomerPathStrip, { type PathStep } from "./CustomerPathStrip";

/**
 * Route chrome for the customer pipeline pages (UI/UX PR 2), mounted once in the root layout.
 * It renders only on these exact paths and adds presentation only; the pages, their layouts and the runner are unchanged:
 * - /workbench: the customer path strip above the page (Workbench B keeps its own layout until PR 3).
 * - /workbench/proof, /workbench/acceptance, /workbench/convert: the shared header and the strip, because these pages had no header.
 * Proof and acceptance also carry the Virtual Silicon note: simulation results are added evidence only.
 */
const ROUTES: Record<string, { step: PathStep; header?: string; addedEvidence?: boolean }> = {
  "/workbench": { step: "workbench" },
  "/workbench/proof": { step: "proof", header: "Proof", addedEvidence: true },
  "/workbench/acceptance": { step: "acceptance", header: "Acceptance", addedEvidence: true },
  "/workbench/convert": { step: "convert", header: "Paid conversion" },
};

export default function PipelineChrome() {
  const pathname = usePathname();
  const route = ROUTES[pathname];
  if (!route) return null;
  return (
    <div data-pipeline-chrome={route.step} className="bg-black text-white">
      {route.header ? <SiteHeader section={route.header} /> : null}
      <div className="mx-auto max-w-6xl space-y-2 border-b border-zinc-900 px-4 py-3 sm:px-6">
        <CustomerPathStrip current={route.step} />
        {route.addedEvidence ? (
          <p className="text-xs text-zinc-500" data-added-evidence-note>
            Virtual Silicon results appear here only as added evidence. They are simulation only (SIMULATION_ONLY); the measured result
            is the verified run on CPU.
          </p>
        ) : null}
      </div>
    </div>
  );
}
