import type { Metadata } from "next";
import Link from "next/link";
import { VerifiedComputeWin } from "@/components/capability/VerifiedComputeWin";
import SemiconductorDoor, { ComputeJourney, SiliconReference } from "@/components/SemiconductorDoor";
import SiteHeader from "@/components/SiteHeader";
import {
  CustomerPath,
  DeclareAssetsProof,
  FrontFooter,
  FrontWhatYouGet,
  LiveCpuProof,
  OtherVerticals,
  StageOne,
  StageThree,
  StageTwoIntro,
} from "@/components/front/FrontSections";
import { GOVERNS, STANDARD_TITLE } from "@/lib/capability/standard";
import { ENGINE_LEAD } from "@/lib/commercial/proof-to-pilot";
import { SCOPE } from "@/lib/domains/pipelines";
import { ADVANTAGE_LIMIT, RETENTION_SENTENCE, versa } from "@/lib/semiconductor/loop";
import CustomerPathStrip from "@/components/nav/CustomerPathStrip";
import NineStageLifecycle from "@/components/presentation/NineStageLifecycle";
import ExecutionSplit from "@/components/presentation/ExecutionSplit";

export const metadata: Metadata = {
  title: "Shiyan DAP — Compute / Silicon",
  description: `Measurable computational improvement, with proof you can check. Bring a workload and its correctness requirements; Shiyan DAP establishes a baseline, evaluates candidate strategies, and packages reproducible results for review. ${ENGINE_LEAD}`,
};

/**
 * Front page (Commercial Entry). Order: hero, live CPU proof, Declare/Assets/Proof, customer path, what you get,
 * the three compute stages (stage 2 keeps the former Compute / Silicon reference content), research standards,
 * other verticals (links only), evidence status kept from the previous front page, footer with the boundary strip.
 */
export default function HomePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Compute / Silicon" />
      <main className="mx-auto max-w-5xl min-w-0 space-y-16 px-4 py-8 sm:px-6">
        <SemiconductorDoor />

        <LiveCpuProof />

        <NineStageLifecycle />

        <ExecutionSplit />

        <DeclareAssetsProof />

        <section id="customer-path" className="scroll-mt-8 space-y-6">
          <CustomerPathStrip current="entry" />
          <CustomerPath />
          <ComputeJourney />
        </section>

        <FrontWhatYouGet />

        <section id="compute-stages" data-front-stages className="scroll-mt-8 space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold">Three compute stages</h2>
            <p className="max-w-3xl text-sm text-zinc-400">
              Compute / Silicon has a hardware trajectory. Today the work is software on existing chips; the later stages are labelled for what they are.
            </p>
          </div>

          <StageOne />

          <div className="space-y-8 rounded-2xl border border-zinc-800 p-5">
            <StageTwoIntro />

            <SiliconReference />

            <VerifiedComputeWin />

            <section id="aethel-virtual-silicon" className="max-w-3xl space-y-3" data-virtual-silicon>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-xl font-semibold">Aethel Virtual Silicon</h3>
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
          </div>

          <StageThree />
        </section>

        <section id="research-standards" className="scroll-mt-8 space-y-10">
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
            <p className="text-sm text-zinc-400">
              The silicon-to-robotics transfer results are on the Universal Improvement Engine page and in the Physical AI / Robotics vertical.
            </p>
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
        </section>

        <OtherVerticals />

        <section id="evidence-status" data-front-evidence-status className="scroll-mt-8 space-y-8 rounded-2xl border border-zinc-800 p-5">
          <div className="space-y-2">
            <h2 className="text-xl font-semibold">Evidence status and boundaries</h2>
            <p className="text-sm text-zinc-500">
              Kept from the previous front page: status lines that span verticals. They stay here, unchanged, until each vertical&apos;s own page carries them.
            </p>
          </div>

          <section id="measured-improvement" className="max-w-3xl space-y-3">
            <h3 className="text-lg font-semibold">Measured improvement</h3>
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
            <span className="text-zinc-300">Verticals menu.</span> Compute / Silicon is first: the semiconductor journey, Computational Improvement Proof, the Reference Data Ledger, the workload offer, the pilot, and the acquisition agent. Physical AI / Robotics, Telematics / Governance, Medicare intelligence, and the other existing workspaces follow in the same menu.
          </p>

          <p className="text-sm text-zinc-400">{SCOPE}</p>

          <section className="space-y-3">
            <h3 className="text-lg font-semibold">Boundaries</h3>
            <div className="grid gap-3 text-sm text-zinc-400 sm:grid-cols-2">
              <p><span className="text-zinc-200">Core boundary.</span> Semiconductor computation and verification is the measured core of this stack.</p>
              <p><span className="text-zinc-200">Computational boundary.</span> 4D-SCP owns representations and operations. Aethel Node orchestrates. Shiyan DAP records and evaluates. 4D-SCP stays unwired from production routes.</p>
              <p><span className="text-zinc-200">Domain boundary.</span> Global Misdiagnosis, the ACA reference market, and AI pipelines do not redefine the semiconductor core.</p>
              <p><span className="text-zinc-200">Evidence boundary.</span> A result is not promoted to a verified reference until it includes a physical measurement on the ECP5 Versa. No PHI. No clinical claims. The Level 4 plant is linked, not modified.</p>
            </div>
          </section>
        </section>

        <section id="outside-verification" data-outside-verification-pointer className="max-w-3xl scroll-mt-8 rounded-2xl border border-zinc-800 p-5 text-sm text-zinc-300">
          <h2 className="text-base font-semibold">What an outside party can verify today</h2>
          <p className="mt-2 text-xs text-zinc-400">
            The full block with this name is on the Workbench home:{" "}
            <Link className="underline" href="/workbench/home#outside-verification">/workbench/home#outside-verification</Link>.
            It lists the claims an outside party can check today and what is not yet confirmed.
          </p>
        </section>

        <FrontFooter />
      </main>
    </div>
  );
}
