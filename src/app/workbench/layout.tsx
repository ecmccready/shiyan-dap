import { ReactNode, Suspense } from 'react';
import { WorkbenchIndexOnly } from "@/components/commercial/WorkbenchIndexOnly";
import { WorkbenchProductIntro } from "@/components/commercial/WorkbenchProductIntro";
import { ProvenResultsSection } from "@/components/commercial/ProvenResultsSection";
import { M722VerifiedEvidenceCard } from "@/components/commercial/M722VerifiedEvidenceCard";

export default function WorkbenchLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-950">
      <Suspense fallback={<div className="p-8 text-zinc-500">Loading workbench…</div>}>
        <WorkbenchIndexOnly placement="top">
          <div className="pt-8 sm:pt-12">
            <WorkbenchProductIntro />
          </div>
        </WorkbenchIndexOnly>
      </Suspense>
      <Suspense fallback={<div className="p-8 text-zinc-500">Loading workbench…</div>}>
        {children}
      </Suspense>
      <Suspense fallback={<div className="p-8 text-zinc-500">Loading results…</div>}>
        <WorkbenchIndexOnly placement="bottom">
          <div className="space-y-6 pb-10 pt-8">
            <M722VerifiedEvidenceCard />
            <ProvenResultsSection />
            <p className="text-xs leading-relaxed text-[#8b96a6]">
              Engineering telemetry, internal studios, and reference panels for this page are kept
              under &quot;Platform details&quot; above.
            </p>
          </div>
        </WorkbenchIndexOnly>
      </Suspense>
    </div>
  );
}
