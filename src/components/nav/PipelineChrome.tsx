"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import SiteHeader from "../SiteHeader";
import CustomerPathStrip, { type PathStep } from "./CustomerPathStrip";
import CoreMetric from "../metric/CoreMetric";
import WorkbenchBArrange from "./WorkbenchBArrange";
import PipelineNextStep from "./PipelineNextStep";
import NineStageLifecycle from "@/components/presentation/NineStageLifecycle";
import TruthBoundaryStrip from "@/components/presentation/TruthBoundaryStrip";
import ProofAcceptanceArrange from "@/components/presentation/ProofAcceptanceArrange";

const ROUTES: Record<string, { step: PathStep; header?: string; addedEvidence?: boolean; coreMetric?: boolean }> = {
  "/workbench": { step: "workbench", header: "Workbench B" },
  "/workbench/proof": { step: "proof", header: "Proof", addedEvidence: true, coreMetric: true },
  "/workbench/acceptance": { step: "acceptance", header: "Acceptance", addedEvidence: true },
  "/workbench/convert": { step: "convert", header: "Paid conversion" },
};

export default function PipelineChrome() {
  const pathname = usePathname();
  const route = ROUTES[pathname];
  useEffect(() => {
    const active = document.querySelector<HTMLElement>('[data-pipeline-chrome] [data-customer-path-strip] [aria-current="step"]');
    const list = active?.closest("ol");
    if (active && list && list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, active.offsetLeft - list.offsetLeft - 16);
  }, [pathname]);
  if (!route) return null;
  return (
    <div data-pipeline-chrome={route.step} className="bg-[#090b0e] text-[#f3f5f8]">
      {route.header ? <SiteHeader section={route.header} /> : null}
      <div className="border-b border-white/[0.08] bg-[#0c0f14]">
        <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CustomerPathStrip current={route.step} className="sm:w-auto" />
            {route.header && route.step !== "workbench" ? <PipelineNextStep placement="top" /> : null}
          </div>
          {route.coreMetric ? <CoreMetric compact /> : null}
          {route.addedEvidence ? (
            <p className="text-xs text-[#7b8798]" data-added-evidence-note>
              Virtual Silicon results appear here only as added evidence. They are simulation only (SIMULATION_ONLY); the measured result
              is the verified run on CPU.
            </p>
          ) : null}
        </div>
      </div>
      {route.step === "workbench" ? <WorkbenchBArrange /> : null}
      {route.step === "proof" ? <ProofAcceptanceArrange mode="proof" /> : null}
      {route.step === "acceptance" ? <ProofAcceptanceArrange mode="acceptance" /> : null}
    </div>
  );
}
