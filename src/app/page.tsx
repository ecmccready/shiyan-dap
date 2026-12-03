import type { Metadata } from "next";
import Link from "next/link";
import { VerifiedComputeWin } from "@/components/capability/VerifiedComputeWin";
import SemiconductorDoor from "@/components/SemiconductorDoor";
import { SiliconRoboticsTransfer } from "@/components/SiliconRoboticsTransfer";
import SiteHeader from "@/components/SiteHeader";
import { GOVERNS, STANDARD_TITLE } from "@/lib/capability/standard";
import { ENGINE_LEAD } from "@/lib/commercial/proof-to-pilot";
import { SCOPE } from "@/lib/domains/pipelines";
import { ADVANTAGE_LIMIT, RETENTION_SENTENCE, versa } from "@/lib/semiconductor/loop";

export const metadata: Metadata = {
  title: "Shiyan DAP — Compute / Silicon",
  description: `Compute / Silicon leads Shiyan DAP / Aethel Node. Semiconductor and FPGA are the core: the 4D-SCP hybrid, from software model to virtual chip to an FPGA bitstream awaiting a physical board. The moat is software, virtualware, and hardware. ${ENGINE_LEAD}`,
};

export default function HomePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Compute / Silicon" />
      <main className="mx-auto max-w-5xl min-w-0 space-y-16 px-6 py-8">
        <SemiconductorDoor />

        <VerifiedComputeWin />

        <section id="aethel-virtual-silicon" className="max-w-3xl space-y-3" data-virtual-silicon>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold">Aethel Virtual Silicon</h2>
            <p className="rounded bg-amber-900 px-2 py-1 text-xs font-semibold text-amber-100">PROPOSED / NOT YET IMPLEMENTED</p>
          </div>
          <p className="text-sm text-zinc-300">
            Tetrahedral Multiscale Computational Architecture. A proposed evolutionary development. Not yet implemented. Not a physical chip.
          </p>
          <p className="text-sm">
            <Link href="/workbench/virtual-silicon" className="text-emerald-400 underline">
              Aethel Virtual Silicon
            </Link>
          </p>
        </section>

        <section id="universal-improvement" className="max-w-3xl space-y-3" data-universal-improvement>
          <h2 className="text-xl font-semibold">Universal Improvement Engine</h2>
          <p className="text-sm text-zinc-300">
            Aethel Node is an Adaptive Intelligence and Optimization Engine.
            The moat is the ability to discover, validate, and deploy improvements across different kinds of systems, not the chip optimization itself.
            Five stages, Know, Know How, Show, Do, and Learn, are the proposed cycle.
            The five modules have minimal read-only research implementations.
            They read committed fixtures.
            This standard does not write into Level 4.
          </p>
          <SiliconRoboticsTransfer tone="dark" variant="note" />
          <p className="text-sm">
            <Link href="/workbench/universal-improvement" className="text-emerald-400 underline">
              Universal Improvement Engine
            </Link>
          </p>
        </section>

        <section id="capability-framework" className="max-w-3xl space-y-3" data-capability-framework>
          <h2 className="text-xl font-semibold">Capability framework</h2>
          <p className="text-sm text-zinc-300">{GOVERNS}</p>
          <p className="text-sm text-zinc-400">
            Five capabilities stay separate: Generalization, Self-improvement, Transfer, Autonomy, and Reliability.
            Reliability governs every other capability.{" "}
            <Link href="/workbench/capability-standard" className="text-emerald-400 underline">{STANDARD_TITLE}</Link>
          </p>
        </section>

        <section id="measured-improvement" className="max-w-3xl space-y-3">
          <h2 className="text-xl font-semibold">Measured improvement</h2>
          <p className="text-zinc-200">{RETENTION_SENTENCE}</p>
          <p className="text-sm text-zinc-500">{ADVANTAGE_LIMIT}</p>
          <p className="text-sm text-zinc-400">
            Aethel Node is built to bridge the gap between silicon performance and real-world physical autonomy.
          </p>
          <p className="text-sm text-zinc-400">
            Status: implemented, routed and simulated. Bit-exact. Status: bitstream ready, awaiting physical board. Power: {versa.power}. Not yet physically validated.
            Becoming the next place-and-route baseline is a design rule, not an automatic rewrite.
            Design rule. Nothing writes a bitstream measurement into a robotics policy.
          </p>
          <p data-robotics-note className="text-sm text-zinc-400">
            Status: synthetic. No field metric. Real robot control remains outside the engine.
            Next-run reuse of these fixtures is planned. Next-run reuse is planned.
            Design rule. A synthetic policy result does not open a commercial charge.
          </p>
          <p className="text-sm text-zinc-400">
            Status: implemented for the Level 4 plant. Link only. The plant is not modified.
            Payment follows measured proof. Medicare intelligence is a public-data fixture. No PHI. Not a clinical claim.
          </p>
        </section>

        <p className="max-w-3xl text-sm text-zinc-400">
          <span className="text-zinc-300">Domain selector.</span> Compute / Silicon is first: the semiconductor journey, Computational Improvement Proof, and the Reference Data Ledger. Physical AI / Robotics, Telemetry / Governance, Medicare intelligence, and the other existing workspaces follow in the same menu.
        </p>

        <p className="text-sm text-zinc-400">{SCOPE}</p>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Boundaries</h2>
          <div className="grid gap-3 text-sm text-zinc-400 sm:grid-cols-2">
            <p><span className="text-zinc-200">Core boundary.</span> Semiconductor computation and verification is the measured core of this stack.</p>
            <p><span className="text-zinc-200">Computational boundary.</span> 4D-SCP owns representations and operations. Aethel Node orchestrates. Shiyan DAP records and evaluates. 4D-SCP stays unwired from production routes.</p>
            <p><span className="text-zinc-200">Domain boundary.</span> Global Misdiagnosis, the ACA reference market, and AI pipelines do not redefine the semiconductor core.</p>
            <p><span className="text-zinc-200">Evidence boundary.</span> A result is not promoted to a verified reference until it includes a physical measurement on the ECP5 Versa. No PHI. No clinical claims. The Level 4 plant is linked, not modified.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
