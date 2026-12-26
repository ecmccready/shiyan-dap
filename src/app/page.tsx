import type { Metadata } from "next";
import Link from "next/link";
import { VerifiedComputeWin } from "@/components/capability/VerifiedComputeWin";
import SemiconductorDoor, { ComputeJourney, SiliconReference } from "@/components/SemiconductorDoor";
import SiteHeader from "@/components/SiteHeader";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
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
import CommercialProofAcceptancePanel from "@/components/CommercialProofAcceptancePanel";

export const metadata: Metadata = {
  title: "Shiyan DAP — Compute / Silicon",
  description: `Measurable computational improvement, with proof you can check. Bring a workload and its correctness requirements; Shiyan DAP establishes a baseline, evaluates candidate strategies, and packages reproducible results for review. ${ENGINE_LEAD}`,
};

/**
 * Front page (Commercial Entry).
 * Calm dark-charcoal product surface with explicit CPU_LIVE vs SIMULATION_ONLY separation
 * and progressive disclosure for deep reference and audit detail.
 */
export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <SiteHeader brand="Shiyan DAP" section="Compute / Silicon" />
      <main className="mx-auto max-w-6xl min-w-0 space-y-16 px-4 py-12 sm:px-6 sm:py-16">
        <SemiconductorDoor />

        <section
          aria-label="Compute / Silicon commercial launch path"
          data-commercial-launch-strip
          className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
                Compute / Silicon · First Vertical Commercial Path
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#e2e8f0]">
                <span className="rounded-md border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2.5 py-1 font-medium text-[#5eead4]">
                  1. Assessment
                </span>
                <span className="text-[#64748b]">→</span>
                <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2.5 py-1">
                  2. Proof
                </span>
                <span className="text-[#64748b]">→</span>
                <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2.5 py-1">
                  3. Acceptance
                </span>
                <span className="text-[#64748b]">→</span>
                <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2.5 py-1">
                  4. Pilot / License
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href="/launch"
                className="rounded-lg border border-[#2dd4bf]/40 bg-[#2dd4bf]/10 px-3.5 py-2 font-medium text-[#5eead4] transition hover:border-[#2dd4bf]/70 hover:bg-[#2dd4bf]/20"
              >
                Commercial Launch Brief
              </Link>
              <Link
                href="/workbench"
                className="rounded-lg border border-white/[0.12] bg-[#0c0f14] px-3.5 py-2 text-[#f3f5f8] transition hover:border-white/[0.24]"
              >
                Open Workbench
              </Link>
              <Link
                href="/workbench/equivalent-linear"
                className="rounded-lg border border-white/[0.08] bg-[#0c0f14] px-3.5 py-2 text-[#b6c0ce] transition hover:border-[#2dd4bf]/40 hover:text-[#5eead4]"
              >
                Equivalent-Linear Studio
              </Link>
            </div>
          </div>

          <p className="mt-4 border-t border-white/[0.06] pt-3 font-mono text-[11px] leading-relaxed text-[#8b96a6]">
            CPU_LIVE is the sole live customer execution substrate · Virtual Silicon &amp; Virtual
            GPU metrics are SIMULATION_ONLY (evidenceOnly: true, canOverrideCpuGate: false) ·
            customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5)
            · Physical board: needs real board.
          </p>
        </section>

        <LiveCpuProof />

        <CommercialProofAcceptancePanel />

        <NineStageLifecycle />

        <ExecutionSplit />

        <DeclareAssetsProof />

        <section id="customer-path" className="scroll-mt-8 space-y-8 border-t border-white/[0.08] pt-12">
          <CustomerPath showStrip={false} />
          <CustomerPathStrip current="entry" />
          <CalmDisclosure
            title="Five-stage commercial journey breakdown"
            meta="Assessment → Pilot or License"
          >
            <ComputeJourney />
          </CalmDisclosure>
        </section>

        <FrontWhatYouGet />

        <section id="compute-stages" data-front-stages className="scroll-mt-8 space-y-8 border-t border-white/[0.08] pt-12">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Execution &amp; design trajectory</p>
            <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Three compute stages</h2>
            <p className="max-w-3xl text-sm leading-relaxed text-[#8b96a6]">
              Compute / Silicon has a clear status boundary. Stage 1 runs live on server CPU today; Stage 2 is strictly simulation-only virtual silicon and stub work; Stage 3 is planned.
            </p>
          </div>

          <StageOne />

          <div className="space-y-6 rounded-2xl border border-dashed border-white/[0.12] bg-[#11151c] p-6 sm:p-8">
            <StageTwoIntro />

            <SiliconReference />

            <CalmDisclosure
              title="Verified compute win &amp; Aethel Virtual Silicon Foundry"
              meta="Simulation-only research evidence"
              badge="SIMULATION_ONLY"
              tone="simulation"
            >
              <div className="space-y-8">
                <VerifiedComputeWin />

                <section id="aethel-virtual-silicon" className="max-w-3xl space-y-3" data-virtual-silicon>
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-lg font-semibold text-[#f3f5f8]">Aethel Virtual Silicon</h3>
                    <p className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
                      PROPOSED / SIMULATION_ONLY
                    </p>
                  </div>
                  <p className="text-sm leading-relaxed text-[#b6c0ce]">
                    Tetrahedral Multiscale Computational Architecture. Virtual Silicon Foundry &amp; Reusable Design Network. Simulation-only — not a physical chip and zero physical-board prerequisite.
                  </p>
                  <p className="text-sm">
                    <Link href="/workbench/virtual-silicon" className="text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
                      Aethel Virtual Silicon
                    </Link>
                  </p>
                </section>
              </div>
            </CalmDisclosure>
          </div>

          <StageThree />
        </section>

        <section id="research-standards" className="scroll-mt-8 space-y-4 border-t border-white/[0.08] pt-12">
          <div className="space-y-1.5">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Engine &amp; governance</p>
            <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Research standards</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <section
              id="universal-improvement"
              className="space-y-3 rounded-xl border border-white/[0.08] bg-[#11151c] p-6"
              data-universal-improvement
            >
              <h3 className="text-lg font-semibold text-[#f3f5f8]">Universal Improvement Engine</h3>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">
                Aethel Node is an Adaptive Intelligence and Optimization Engine. The moat is the ability to discover, validate,
                and deploy improvements across different kinds of systems, not the chip optimization itself. Five stages — Know,
                Know How, Show, Do, and Learn — have minimal read-only research implementations over committed fixtures and do
                not write into Level 4.
              </p>
              <p className="text-xs text-[#8b96a6]">
                Silicon-to-robotics transfer results are on the Universal Improvement Engine page and in the Physical AI / Robotics vertical.
              </p>
              <p className="pt-1 text-sm">
                <Link href="/workbench/universal-improvement" className="text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
                  Universal Improvement Engine
                </Link>
              </p>
            </section>

            <section
              id="capability-framework"
              className="space-y-3 rounded-xl border border-white/[0.08] bg-[#11151c] p-6"
              data-capability-framework
            >
              <h3 className="text-lg font-semibold text-[#f3f5f8]">Capability framework</h3>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">{GOVERNS}</p>
              <p className="text-sm leading-relaxed text-[#8b96a6]">
                Five capabilities stay separate: Generalization, Self-improvement, Transfer, Autonomy, and Reliability.
                Reliability governs every other capability.
              </p>
              <p className="pt-1 text-sm">
                <Link href="/workbench/capability-standard" className="text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
                  {STANDARD_TITLE}
                </Link>
              </p>
            </section>
          </div>
        </section>

        <OtherVerticals />

        <section id="evidence-status" data-front-evidence-status className="scroll-mt-8 space-y-4 border-t border-white/[0.08] pt-12">
          <CalmDisclosure
            title="Evidence status, cross-vertical boundaries &amp; external verification pointer"
            meta="Fail-closed truth boundaries"
          >
            <div className="space-y-8">
              <section id="measured-improvement" className="max-w-3xl space-y-3">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Measured improvement</h3>
                <p className="text-sm text-[#f3f5f8]">{RETENTION_SENTENCE}</p>
                <p className="text-xs text-[#8b96a6]">{ADVANTAGE_LIMIT}</p>
                <p className="text-sm text-[#b6c0ce]">
                  Aethel Node is built to bridge the gap between silicon performance and real-world physical autonomy.
                </p>
                <p className="text-sm text-[#8b96a6]">
                  Status: implemented, routed and simulated. Bit-exact. Status: bitstream ready, awaiting physical board. Power: {versa.power}. Not yet physically validated.
                  Becoming the next place-and-route baseline is a design rule, not an automatic rewrite.
                  Design rule. Nothing writes a bitstream measurement into a robotics policy.
                </p>
                <p data-robotics-note className="text-sm text-[#8b96a6]">
                  Status: synthetic. No field metric. Real robot control remains outside the engine.
                  Next-run reuse of these fixtures is planned.
                  Design rule. A synthetic policy result does not open a commercial charge.
                </p>
                <p className="text-sm text-[#8b96a6]">
                  Status: implemented for the Level 4 plant. Link only. The plant is not modified.
                  Payment follows measured proof. Medicare intelligence is a public-data fixture. No PHI. Not a clinical claim.
                </p>
              </section>

              <p className="max-w-3xl text-sm text-[#8b96a6]">
                <span className="text-[#f3f5f8]">Verticals menu.</span> Compute / Silicon is first: the semiconductor journey, Computational Improvement Proof, the Reference Data Ledger, the workload offer, the pilot, and the acquisition agent. Physical AI / Robotics, Telematics / Governance, Medicare intelligence, and the other existing workspaces follow in the same menu.
              </p>

              <p className="text-sm text-[#8b96a6]">{SCOPE}</p>

              <section className="space-y-3 border-t border-white/[0.08] pt-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Boundaries</h3>
                <div className="grid gap-4 text-sm text-[#8b96a6] sm:grid-cols-2">
                  <p><span className="text-[#f3f5f8]">Core boundary.</span> Semiconductor computation and verification is the measured core of this stack.</p>
                  <p><span className="text-[#f3f5f8]">Computational boundary.</span> 4D-SCP owns representations and operations. Aethel Node orchestrates. Shiyan DAP records and evaluates. 4D-SCP stays unwired from production routes.</p>
                  <p><span className="text-[#f3f5f8]">Domain boundary.</span> Global health evidence, the ACA reference market, and AI pipelines do not redefine the semiconductor core.</p>
                  <p><span className="text-[#f3f5f8]">Evidence boundary.</span> A result is not promoted to a verified reference until it includes a physical measurement on the ECP5 Versa. No PHI. No clinical claims. The Level 4 plant is linked, not modified.</p>
                </div>
              </section>

              <section
                id="outside-verification"
                data-outside-verification-pointer
                className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4 text-sm text-[#b6c0ce]"
              >
                <h3 className="text-sm font-semibold text-[#f3f5f8]">What an outside party can verify today</h3>
                <p className="mt-1.5 text-xs text-[#8b96a6]">
                  The full block with this name is on the Workbench home:{" "}
                  <Link className="text-[#2dd4bf] underline underline-offset-4" href="/workbench/home#outside-verification">
                    /workbench/home#outside-verification
                  </Link>
                  . It lists the claims an outside party can check today and what is not yet confirmed.
                </p>
              </section>
            </div>
          </CalmDisclosure>
        </section>

        <FrontFooter />
      </main>
    </div>
  );
}
