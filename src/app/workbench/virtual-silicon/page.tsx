import type { Metadata } from "next";
import Link from "next/link";
import { CustomerSavingsSection } from "@/components/capability/CustomerSavingsSection";
import { VirtualSiliconProposal } from "@/components/capability/VirtualSiliconProposal";
import { VirtualSiliconV09Section } from "@/components/capability/VirtualSiliconV09Section";
import { VirtualSiliconPipelineNote, VirtualSiliconV10Section } from "@/components/capability/VirtualSiliconV10Section";
import { VirtualSiliconV11Section } from "@/components/capability/VirtualSiliconV11Section";
import { VirtualSiliconV12Section } from "@/components/capability/VirtualSiliconV12Section";
import { VirtualSiliconV13Section } from "@/components/capability/VirtualSiliconV13Section";
import { VirtualSiliconV14Section } from "@/components/capability/VirtualSiliconV14Section";
import { ScpShadowAdvisoryPanel } from "@/components/virtual-silicon/ScpShadowAdvisoryPanel";
import LicensingNotice from "@/components/LicensingNotice";
import { WiringStatus } from "@/components/ProofToPilot";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "AETHEL VIRTUAL SILICON | Shiyan DAP",
  description:
    "Proposed tetrahedral multiscale computational architecture for Shiyan DAP. The architecture is not yet implemented. Milestone V0 is a software simulation of one cell. Not a physical chip. NVIDIA Blackwell is an organizational-principles reference only.",
};

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const BLACKWELL =
  "NVIDIA Blackwell is an architectural reference for organizational principles only: dual-die coordination, specialized engines, high-speed interconnect, and reliability. This proposal is not a copy of the physical layout. It is not a physical chip. It does not compete with or replace NVIDIA Blackwell or Google's TPU.";

export default function VirtualSiliconPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Aethel Virtual Silicon" />
      <main className="mx-auto max-w-5xl min-w-0 space-y-10 px-6 py-8" data-virtual-silicon>
        <header className="space-y-5">
          <p
            className="inline-flex rounded-full border border-amber-600 bg-amber-950 px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] text-amber-100"
            data-status-badge
          >
            PROPOSED / NOT YET IMPLEMENTED
          </p>
          <p
            className="inline-flex rounded-full border border-emerald-700 bg-emerald-950 px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] text-emerald-100"
            data-v0-status-badge
          >
            Milestone V0: IMPLEMENTED — SOFTWARE SIMULATION
          </p>
          <p className="text-sm text-zinc-400">Milestones V1–V4 stay PROPOSED / NOT YET IMPLEMENTED.</p>
          <p className="text-sm text-zinc-400">V0.1 records a software coupling test on the V0 cell. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.2 records a software skip-and-recovery test on the V0 cell. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.3 records that same skip-and-recovery rule on three miss-rate bins. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.4 records that same skip-and-recovery rule when cells interact only through declared edges. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.5 records that same rule on the 4-cell cluster plus four constrained edge nodes. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.6 records where computation runs on that same cluster: inside the cell, on an existing bond, or from verified memory. It leaves milestones V1–V4 proposed.</p>
          <p className="text-sm text-zinc-400">V0.7 records a small-scale Level 1 test: four V0 cells behind one shared interface. Milestone V1 stays proposed. V2 supercluster and V3 virtual chip stay proposed.</p>
          <p className="text-sm text-zinc-400">V0.8 records a Level 2 supercluster: one parent, four Level 1 clusters, and 16 cells. Level 3 stays proposed. The earlier V1–V4 list remains as a superseded proposal.</p>
          <p className="text-sm text-zinc-400">V0.9 records adaptive multiscale execution on that same supercluster: one overhead reduction, a small bounded verified memory, and a parent that picks the next action from measured evidence. No level is added. V1.0 and V1.1 stay proposed.</p>
          <p className="text-sm text-zinc-400">V1.0 records persistent recursive verified memory on that same supercluster: Level 1 records and Level 2 composites that survive three pre-declared runs, reused only through exact gates. V0.9 is RECORDED, V1.0 is CURRENT, and V1.1 Hardware correspondence stays proposed.</p>
          <p className="text-sm text-zinc-400">V1.1 records autonomous multiscale strategy selection on that same supercluster: per workload, the architecture calibrates three strategies, freezes the cheapest bit-exact one by proxy cost, runs it on held-out work, and writes back a verified experience record for the next workload. No level is added. V1.0 is RECORDED, V1.1 is CURRENT, and Hardware correspondence, renumbered from V1.1 to V1.2, stays proposed.</p>
          <p className="text-sm text-zinc-400">V1.2 records probabilistic multiscale autonomy on that same supercluster: each level consults a learned, verification-gated cost table and picks the action with the lowest expected cost, with every learning and policy operation charged. No geometry or level is added. V1.1 and its amendment A are RECORDED, V1.2 is CURRENT, and Hardware correspondence, renumbered from V1.2 to V1.3, stays proposed.</p>
          <p className="text-sm text-zinc-400">V1.3 records a hierarchy advantage test on that same supercluster: two declared cost reductions inside the hierarchy, a frozen scale-selection policy, and seven pre-declared workload families against the optimized Level 0 baseline. No geometry or level is added. V1.2 is RECORDED, V1.3 is CURRENT, and Hardware correspondence, renumbered from V1.3 to V1.4, stays proposed.</p>
          <p className="text-sm text-zinc-400">V1.4 records a scaled Level 1 advantage and a structural Level 2 test on that same supercluster: shared-clusters scaled to 768 tasks, two pre-declared whole-task families whose run shape lets Level 2 composites pay for themselves, a Level 2 control and four other new shapes, chosen by a frozen expected-cost estimator. No geometry, level, or cost reduction is added. V1.3 is RECORDED, V1.4 is CURRENT, and Hardware correspondence, renumbered from V1.4 to V1.5, stays proposed.</p>
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">AETHEL VIRTUAL SILICON</h1>
            <p className="text-lg text-zinc-200">Tetrahedral Multiscale Computational Architecture</p>
            <p className="max-w-3xl text-zinc-300">
              An evolutionary Shiyan DAP development combining autonomous orchestration, bounded computation, specialized state processing and a four-vertex/six-edge computational topology.
            </p>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-zinc-800 p-3">
              <dt className="text-zinc-500">Original architecture</dt>
              <dd className="mt-1 text-zinc-200">BarrierNode v1 + 4D-SCP + tetrahedral topology. The combination is proposed.</dd>
            </div>
            <div className="rounded-lg border border-zinc-800 p-3">
              <dt className="text-zinc-500">Development environment</dt>
              <dd className="mt-1 text-zinc-200">Shiyan DAP</dd>
            </div>
            <div className="rounded-lg border border-zinc-800 p-3">
              <dt className="text-zinc-500">Intelligence and orchestration</dt>
              <dd className="mt-1 text-zinc-200">Aethel Node. Proposed. Not yet implemented.</dd>
            </div>
          </dl>
          <p className="text-sm font-medium text-amber-200" data-architecture-framing>
            This is a proposed architecture, not an established performance theorem.
          </p>
          <section className="space-y-2 rounded-xl border border-amber-900/80 bg-amber-950/30 p-4" data-boundary-notice>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-200">Boundary</h2>
            <p className="text-sm text-zinc-200">
              Experimental software architecture proposal only. Not a physical chip.
              Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5.
              4D-SCP stays unwired. No PHI. No clinical claims.
              Proposed Level 4 on this page is Aethel Node orchestration. It does not replace the Level 4 plant.
              This page does not write into Level 4.
            </p>
          </section>
          <section className="space-y-2 rounded-xl border border-zinc-700 p-4" data-blackwell-disclaimer>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">Architectural reference</h2>
            <p className="text-sm text-zinc-300">{BLACKWELL}</p>
          </section>
          <p className="text-sm">
            <Link href="#proposed-stack" className={linkClass}>Stack</Link>
            {" · "}
            <Link href="#mathematical-framing" className={linkClass}>Framing</Link>
            {" · "}
            <Link href="#four-levels" className={linkClass}>Levels</Link>
            {" · "}
            <Link href="#milestones" className={linkClass}>Milestones</Link>
            {" · "}
            <Link href="#v0-software-simulation" className={linkClass}>V0 simulation</Link>
            {" · "}
            <Link href="#v01-coupling-test" className={linkClass}>V0.1 coupling test</Link>
            {" · "}
            <Link href="#v02-skip-recovery" className={linkClass}>V0.2 skip-and-recovery</Link>
            {" · "}
            <Link href="#v03-robustness" className={linkClass}>V0.3 robustness</Link>
            {" · "}
            <Link href="#v04-multicell" className={linkClass}>V0.4 multi-cell</Link>
            {" · "}
            <Link href="#v05-edge-nodes" className={linkClass}>V0.5 edge nodes</Link>
            {" · "}
            <Link href="#v06-adaptive-edge" className={linkClass}>V0.6 adaptive edge</Link>
            {" · "}
            <Link href="#composition-hierarchy" className={linkClass}>Composition hierarchy</Link>
            {" · "}
            <Link href="#v07-composition" className={linkClass}>V0.7 composition</Link>
            {" · "}
            <Link href="#v08-supercluster" className={linkClass}>V0.8 supercluster</Link>
            {" · "}
            <Link href="#v09-adaptive" className={linkClass}>V0.9 adaptive execution</Link>
            {" · "}
            <Link href="#v10-persistent-memory" className={linkClass}>V1.0 persistent memory</Link>
            {" · "}
            <Link href="#v11-autonomous-selection" className={linkClass}>V1.1 autonomous selection</Link>
            {" · "}
            <Link href="#v12-probabilistic-autonomy" className={linkClass}>V1.2 probabilistic autonomy</Link>
            {" · "}
            <Link href="#v13-hierarchy-advantage" className={linkClass}>V1.3 hierarchy advantage</Link>
            {" · "}
            <Link href="#v14-scaled-l1-genuine-l2" className={linkClass}>V1.4 scaled L1 and genuine L2</Link>
            {" · "}
            <Link href="/workbench/agent-runtime" className={linkClass}>AR-1 Agent Runtime (after V1.4)</Link>
            {" · "}
            <Link href="#customer-savings" className={linkClass}>Customer savings & hardware performance</Link>
            {" · "}
            <Link href="#first-benchmark-plan" className={linkClass}>Benchmark plan</Link>
            {" · "}
            <Link href="/workbench/compute-proof" className={linkClass}>Computational Improvement Proof</Link>
            {" · "}
            <Link href="/workbench/universal-improvement" className={linkClass}>Universal Improvement Engine</Link>
          </p>
        </header>

        <VirtualSiliconPipelineNote />

        <CustomerSavingsSection />

        <VirtualSiliconProposal />

        <VirtualSiliconV09Section />

        <VirtualSiliconV10Section />

        <VirtualSiliconV11Section />

        <VirtualSiliconV12Section />

        <VirtualSiliconV13Section />

        <VirtualSiliconV14Section />

        <ScpShadowAdvisoryPanel />

        <WiringStatus />
        <LicensingNotice />

        <footer className="text-xs text-zinc-500">
          Boundaries: experimental software architecture proposal only · not a physical chip · power needs real board · acquisition gate LOCKED, 0 of 5 · 4D-SCP unwired · no PHI · no clinical claims · Level 4 plant unmodified.
        </footer>
      </main>
    </div>
  );
}
