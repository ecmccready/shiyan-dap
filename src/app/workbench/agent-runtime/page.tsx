import type { Metadata } from "next";
import Link from "next/link";
import { AgentRuntimeSection } from "@/components/capability/AgentRuntimeSection";
import { AgentRuntimeAR2Section } from "@/components/capability/AgentRuntimeAR2Section";
import { AgentRuntimeAR3Section } from "@/components/capability/AgentRuntimeAR3Section";
import { AgentRuntimeAR3aSection } from "@/components/capability/AgentRuntimeAR3aSection";
import { AgentRuntimeAR4Section } from "@/components/capability/AgentRuntimeAR4Section";
import { AgentRuntimeAR5Section } from "@/components/capability/AgentRuntimeAR5Section";
import { AgentRuntimeAR5aSection } from "@/components/capability/AgentRuntimeAR5aSection";
import { AgentRuntimeAR6Section } from "@/components/capability/AgentRuntimeAR6Section";
import { AgentRuntimeAR61Section } from "@/components/capability/AgentRuntimeAR61Section";
import LicensingNotice from "@/components/LicensingNotice";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Agent Runtime and Multiscale Dispatch Interface (AR-1) | Shiyan DAP",
  description:
    "Agent Runtime milestone (AR-1), the software milestone after V1.4: typed dispatch with permissions, scale choice from the frozen V1.4 policy, coordination through the tetrahedral interface, and verified outcomes returned to memory. Software simulation only. Not a customer-facing agent product.",
};

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export default function AgentRuntimePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Agent Runtime" />
      <main className="mx-auto max-w-5xl min-w-0 space-y-10 px-6 py-8" data-agent-runtime>
        <header className="space-y-4">
          <p className="inline-flex rounded-full border border-sky-600 bg-sky-950 px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] text-sky-100" data-ar1-status-badge>
            AR-1: CURRENT — SOFTWARE SIMULATION
          </p>
          <h1 className="text-4xl font-bold tracking-tight">Agent Runtime and Multiscale Dispatch Interface</h1>
          <p className="text-lg text-zinc-200">Agent Runtime milestone (AR-1), the software milestone after V1.4.</p>
          <p className="max-w-3xl text-zinc-300">
            This milestone makes multiscale selection an operational step of the agent runtime: a Workspace A plan dispatches tasks to agents with explicit permissions, each agent picks its computational scale from the frozen V1.4 policy, executes within those permissions, and returns a verifiable outcome whose cost is fully counted. Verified outcomes go back to the existing memory, and the next agent action reads them.
          </p>
          <p className="text-sm font-medium text-amber-200" data-ar1-not-product>
            Customer acquisition is not claimed. This is not yet a customer-facing agent product. V1.5 Hardware correspondence stays PROPOSED.
          </p>
          <p className="text-sm text-sky-200" data-ar2-header-link>
            Next milestone on this page: <Link href="#ar2" className={linkClass}>AR-2 — Autonomous Agent Intelligence</Link> (pre-registered comparison with fixed execution on unseen workloads). AR-1 below is unchanged history.
          </p>
          <p className="text-sm text-sky-200" data-ar3-header-link>
            Latest milestone on this page: <Link href="#ar3" className={linkClass}>AR-3 — Multi-Agent Autonomous Optimization</Link> (pre-registered multi-agent vs single-agent comparison on a repeated sequence). AR-1 and AR-2 below are unchanged history.
          </p>
          <p className="text-sm text-sky-200" data-ar3a-header-link>
            Amendment below AR-3: <Link href="#ar3a" className={linkClass}>AR-3 Amendment A — bounded warm-memory pricing</Link> (fresh preregistration; AR-3&apos;s NOT MET stays recorded unchanged).
          </p>
          <p className="text-sm text-sky-200" data-ar4-header-link>
            Latest milestone below AR-3a: <Link href="#ar4" className={linkClass}>AR-4 — Autonomous Agent Deployment and Verified Learning</Link> (pre-registered; learning from verified outcomes vs the same runtime with learning disabled and every fixed baseline; hardware correspondence is a separate proposed track).
          </p>
          <p className="text-sm text-sky-200" data-ar5-header-link>
            Latest milestone below AR-4: <Link href="#ar5" className={linkClass}>AR-5 — Real Resource Dispatch</Link> (pre-registered; real bounded jobs on this machine&apos;s CPU, adaptive selection vs every fixed allocation; no GPU present; hardware correspondence is a separate proposed track).
          </p>
          <p className="text-sm text-sky-200" data-ar5a-header-link>
            Amendment below AR-5 (which stays NOT MET): <Link href="#ar5a" className={linkClass}>AR-5 Amendment A — calibration repayment over a longer deployment</Link> (separately pre-registered; round count derived from the AR-5 rounds; fresh calibration charged in full; CPU only, no GPU).
          </p>
          <p className="text-sm text-sky-200" data-ar6-header-link>
            Next milestone below AR-5a: <Link href="#ar6" className={linkClass}>AR-6 — Recursive Autonomous Platform</Link> (A1/A2/A3 as a declared mapping onto Workspace A code, AR-5a CPU dispatch, ROE as the retain/reject gate, durable .self() memory across a real process restart; separately pre-registered; CPU only, no GPU).
          </p>
          <p className="text-sm text-zinc-400">
            <Link href="#verdict" className={linkClass}>Verdict</Link>{" · "}
            <Link href="#loop" className={linkClass}>Loop</Link>{" · "}
            <Link href="#dispatch" className={linkClass}>Dispatch</Link>{" · "}
            <Link href="#outcomes" className={linkClass}>Outcomes</Link>{" · "}
            <Link href="#coordination" className={linkClass}>Coordination</Link>{" · "}
            <Link href="#memory" className={linkClass}>Memory</Link>{" · "}
            <Link href="#ledger" className={linkClass}>Ledger</Link>{" · "}
            <Link href="#criteria" className={linkClass}>Success condition</Link>{" · "}
            <Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>
          </p>
        </header>

        <AgentRuntimeSection />

        <AgentRuntimeAR2Section />

        <AgentRuntimeAR3Section />

        <AgentRuntimeAR3aSection />

        <AgentRuntimeAR4Section />

        <AgentRuntimeAR5Section />

        <AgentRuntimeAR5aSection />

        <AgentRuntimeAR6Section />
        <AgentRuntimeAR61Section />

        <LicensingNotice />

        <footer className="text-xs text-zinc-500">
          Boundaries: software simulation only · not a physical chip · power needs real board · acquisition gate LOCKED (0 of 5) · 4D-SCP STUB, not called · no PHI · no clinical claims · Level 4 plant unmodified · not a customer-facing agent product.
        </footer>
      </main>
    </div>
  );
}
