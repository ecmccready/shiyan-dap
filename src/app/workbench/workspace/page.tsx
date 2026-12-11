"use client";

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { readRuns, type OutcomeRun } from "@/product/run";
import { useHydrated } from "@/lib/use-hydrated";
import WorkbenchPluginPanels from "@/components/WorkbenchPluginPanels";
import CopyVerificationSummary from "@/components/CopyVerificationSummary";
import ImprovementRuntimeControlPlane from "@/components/capability/ImprovementRuntimeControlPlane";
import ImprovementRuntimeAmendmentA from "@/components/capability/ImprovementRuntimeAmendmentA";
import CrossEnvironmentTransfer from "@/components/capability/CrossEnvironmentTransfer";
import CrossEnvironmentTransferAmendmentA from "@/components/capability/CrossEnvironmentTransferAmendmentA";
import TetrahedralRecursiveCompositionTRC1 from "@/components/capability/TetrahedralRecursiveCompositionTRC1";
import TetrahedralACVR2Section from "@/components/capability/TetrahedralACVR2Section";
import TetrahedralACVR2BSection from "@/components/capability/TetrahedralACVR2BSection";
import TetrahedralACVR2CSection from "@/components/capability/TetrahedralACVR2CSection";
import TetrahedralACVR2DSection from "@/components/capability/TetrahedralACVR2DSection";
import TetrahedralACVR2ESection from "@/components/capability/TetrahedralACVR2ESection";
import TetrahedralACVR2FSection from "@/components/capability/TetrahedralACVR2FSection";
import TetrahedralACVR2GSection from "@/components/capability/TetrahedralACVR2GSection";
import TetrahedralACVR2HSection from "@/components/capability/TetrahedralACVR2HSection";
import TetrahedralACVR2ISection from "@/components/capability/TetrahedralACVR2ISection";
import TetrahedralProtocolClarificationSection from "@/components/capability/TetrahedralProtocolClarificationSection";
import AethelNodeV1Section from "@/components/aethel-v1/AethelNodeV1Section";
import Acv2Section from "@/components/acv2/Acv2Section";
import Acv21Section from "@/components/acv21/Acv21Section";
import Acv22Section from "@/components/acv22/Acv22Section";
import Acv23Section from "@/components/acv23/Acv23Section";
import Acv24Section from "@/components/acv24/Acv24Section";
import Acv25Section from "@/components/acv25/Acv25Section";
import Acv26Section from "@/components/acv26/Acv26Section";
import Acv27Section from "@/components/acv27/Acv27Section";

export default function WorkspacePage() {
  const hydrated = useHydrated();
  const runs: OutcomeRun[] | null = hydrated ? readRuns() : null;

  const org = runs?.[0]?.org ?? "unsigned";
  const workspace = runs?.[0]?.workspace ?? "none";
  const closed = runs?.filter((run) => run.status === "closed").length ?? 0;

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader section="Workspace" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <p className="text-xs uppercase tracking-[0.18em] text-emerald-400">Unsigned</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">No organization owns these Runs.</h1>
        <p className="mt-4 text-sm leading-6 text-zinc-400">
          The proof link can be opened by anyone who has it. There is no sign-in, no workspace membership, and no meter. This count is this browser only.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Tile k="Organization" v={org} />
          <Tile k="Workspace" v={workspace} />
          <Tile k="Closed Runs" v={runs === null ? "…" : String(closed)} />
        </div>
        <section className="mt-8 rounded-3xl border border-dashed border-zinc-700 p-6 text-sm text-zinc-400">
          Billing is not instrumented. A closed Run is not a charge. Authentication is not built.
        </section>
        <WorkbenchPluginPanels workspaceId={workspace} />
        <section data-workspace-external-confirmation className="mt-8 rounded-2xl border border-zinc-800 p-5 text-sm text-zinc-300">
          <p className="text-xs text-emerald-400">External confirmation</p>
          <p className="mt-2">
            The claims an outside party can check today, and what is not yet confirmed, are in the{" "}
            <Link className="underline" href="/#outside-verification">&quot;What an outside party can verify today&quot; block on the homepage</Link>
            {" "}and in <Link className="underline" href="/workbench/offer">/workbench/offer</Link>. The asset map and audit summary above are read-only views of our own test ledger events and a heuristic mock scan, not third-party attestation.
          </p>
          <CopyVerificationSummary />
        </section>
        <ImprovementRuntimeControlPlane />
        <ImprovementRuntimeAmendmentA />
        <CrossEnvironmentTransfer />
        <CrossEnvironmentTransferAmendmentA />
        <TetrahedralRecursiveCompositionTRC1 />
        <TetrahedralACVR2Section />
        <TetrahedralACVR2BSection />
        <TetrahedralACVR2CSection />
        <TetrahedralACVR2DSection />
        <TetrahedralACVR2ESection />
        <TetrahedralACVR2FSection />
        <TetrahedralACVR2GSection />
        <TetrahedralACVR2HSection />
        <TetrahedralACVR2ISection />
        <TetrahedralProtocolClarificationSection />
        <AethelNodeV1Section />
        <Acv2Section />
        <Acv21Section />
        <Acv22Section />
        <Acv23Section />
        <Acv24Section />
        <Acv25Section />
        <Acv26Section />
        <Acv27Section />
        <nav className="mt-8 flex flex-wrap gap-4 text-sm text-zinc-400">
          <Link className="underline" href="/workbench/history">History</Link>
          <Link className="underline" href="/workbench">Workbench</Link>
        </nav>
      </main>
    </div>
  );
}

function Tile({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-3xl border border-zinc-800 p-5">
      <p className="text-xs uppercase tracking-wider text-zinc-500">{k}</p>
      <p className="mt-2 text-2xl font-medium">{v}</p>
    </div>
  );
}