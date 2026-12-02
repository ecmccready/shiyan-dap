import type { Metadata } from "next";
import Link from "next/link";
import { TetrahedralClusterSection } from "@/components/capability/TetrahedralClusterSection";
import { GoverningRatiosSection } from "@/components/capability/GoverningRatiosSection";
import { BarrierNodeV1Section } from "@/components/capability/BarrierNodeV1Section";
import { TetrahedralAdaptiveV4Section } from "@/components/capability/TetrahedralAdaptiveV4Section";
import { TetrahedralAdaptiveSection } from "@/components/capability/TetrahedralAdaptiveSection";
import { TetrahedralLevel3Section } from "@/components/capability/TetrahedralLevel3Section";
import { TetrahedralCellSection } from "@/components/TetrahedralCellSection";
import { ImprovementMechanism } from "@/components/capability/ImprovementMechanism";
import SiteHeader from "@/components/SiteHeader";
import { AdaptiveModelDiscovery } from "@/components/AdaptiveModelDiscovery";
import { FeatureSelectedTransfer } from "@/components/FeatureSelectedTransfer";
import { SiliconRoboticsTransfer } from "@/components/SiliconRoboticsTransfer";
import { SiliconRoboticsTransferV2 } from "@/components/SiliconRoboticsTransferV2";

export const metadata: Metadata = {
  title: "Universal Improvement Engine | Shiyan DAP",
  description:
    "Aethel Node is an Adaptive Intelligence and Optimization Engine. Five stages, one state model, and five modules. The five modules have minimal read-only research implementations. This page does not write into Level 4.",
};

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export default function UniversalImprovementPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="Universal Improvement Engine" />
      <main className="mx-auto max-w-3xl min-w-0 space-y-14 px-6 py-10" data-universal-improvement>
        <header className="space-y-4">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-400">Aethel Node · proposed standard</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Universal Improvement Engine</h1>
          <p className="text-zinc-200">
            Aethel Node is an Adaptive Intelligence and Optimization Engine: a platform that can take an unfamiliar system, understand its state, identify where value is being lost, propose interventions, measure their consequences, and retain improvements that survive independent verification.
          </p>
          <p className="text-sm text-zinc-300">
            The moat is the ability to discover, validate, and deploy improvements across different kinds of systems, not the chip optimization itself.
          </p>
          <p className="text-sm text-zinc-400">
            One common engine. The four test environments below are independent tests of that engine. Five stages operate across domains with the same underlying intelligence: Know · Know How · Show · Do · Learn.
          </p>
          <p className="text-sm text-amber-200">
            The five modules have minimal read-only research implementations. They read committed fixtures. They do not write into Level 4.
          </p>
        </header>

        <section className="space-y-4" id="stages" aria-labelledby="stages-heading">
          <h2 id="stages-heading" className="text-xl font-semibold">Five stages</h2>
          <p className="text-sm text-zinc-400">
            Know · Know How · Show · Do · Learn. This is the proposed operating cycle. It is not a claim that an automatic cycle is running.
          </p>
          <ol className="list-none space-y-3 p-0">
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-emerald-400">1</span>
                Know
              </h3>
              <p className="mt-1 text-sm text-zinc-300">Understand the current state of an unfamiliar system.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-emerald-400">2</span>
                Know How
              </h3>
              <p className="mt-1 text-sm text-zinc-300">Identify where value is being lost and which interventions are plausible.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-emerald-400">3</span>
                Show
              </h3>
              <p className="mt-1 text-sm text-zinc-300">Compare interventions and present the consequence, including uncertainty.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-emerald-400">4</span>
                Do
              </h3>
              <p className="mt-1 text-sm text-zinc-300">Carry out the selected intervention inside the stated constraints.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-emerald-400">5</span>
                Learn
              </h3>
              <p className="mt-1 text-sm text-zinc-300">Retain a result only when the promotion rule passes, then return to Know.</p>
            </li>
          </ol>
        </section>

        <section className="space-y-4" id="state" aria-labelledby="state-heading">
          <h2 id="state-heading" className="text-xl font-semibold">Common state model</h2>
          <p className="break-words font-mono text-sm text-emerald-300">S_t = (x_t, u_t, y_t, c_t, e_t)</p>
          <dl className="space-y-2 text-sm text-zinc-300">
            <div>
              <dt className="inline font-mono text-emerald-400">x_t</dt>
              <dd className="inline"> — observed state.</dd>
            </div>
            <div>
              <dt className="inline font-mono text-emerald-400">u_t</dt>
              <dd className="inline"> — action or intervention.</dd>
            </div>
            <div>
              <dt className="inline font-mono text-emerald-400">y_t</dt>
              <dd className="inline"> — measured outcome.</dd>
            </div>
            <div>
              <dt className="inline font-mono text-emerald-400">c_t</dt>
              <dd className="inline"> — constraints.</dd>
            </div>
            <div>
              <dt className="inline font-mono text-emerald-400">e_t</dt>
              <dd className="inline"> — evidence and uncertainty.</dd>
            </div>
          </dl>
          <p className="text-sm text-zinc-400">
            Every test environment is meant to translate its native data into this representation. The representation is part of the proposed standard. It is not a production write.
          </p>
        </section>

        <section className="space-y-4" id="modules" aria-labelledby="modules-heading">
          <h2 id="modules-heading" className="text-xl font-semibold">Five modules</h2>
          <p className="text-sm text-zinc-400">
            Each module is a minimal read-only research implementation. It reads committed fixtures. None writes into Level 4 production memory. None makes automatic changes to M1–M5. None integrates 4D-SCP into a production route. The type declarations live in src/lib/capability/universal-interfaces.ts and are not imported by a production route. The measured outputs are in the mechanism section below.
          </p>
          <ol className="list-none space-y-3 p-0">
            <li className="min-w-0 rounded-xl border border-amber-900/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-sm text-zinc-100">SystemModel</h3>
                <p className="text-xs font-medium uppercase tracking-widest text-amber-300">MINIMAL READ-ONLY RESEARCH IMPLEMENTATION</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">Converts silicon and robotics observations into the common state representation, with provenance and a measured or predicted channel.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-amber-900/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-sm text-zinc-100">CounterfactualEngine</h3>
                <p className="text-xs font-medium uppercase tracking-widest text-amber-300">MINIMAL READ-ONLY RESEARCH IMPLEMENTATION</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">
                Compares interventions by ΔV_i = V(intervention_i) − V(baseline). Predicted numbers and measured numbers stay in separate columns.
              </p>
            </li>
            <li className="min-w-0 rounded-xl border border-amber-900/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-sm text-zinc-100">ExperimentPlanner</h3>
                <p className="text-xs font-medium uppercase tracking-widest text-amber-300">MINIMAL READ-ONLY RESEARCH IMPLEMENTATION</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">Ranks a next experiment from declared heuristic estimates of information gain, cost, risk, and uncertainty. It does not launch an experiment.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-amber-900/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-sm text-zinc-100">ExperienceGraph</h3>
                <p className="text-xs font-medium uppercase tracking-widest text-amber-300">MINIMAL READ-ONLY RESEARCH IMPLEMENTATION</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">Connects retained and rejected results with principles. A result is distinct from a transferable principle.</p>
            </li>
            <li className="min-w-0 rounded-xl border border-amber-900/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-sm text-zinc-100">TransferEvaluator</h3>
                <p className="text-xs font-medium uppercase tracking-widest text-amber-300">MINIMAL READ-ONLY RESEARCH IMPLEMENTATION</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">Tests whether an improvement discovered in one domain works in another. v1 is one simulation test. v2 is the feature-based reading in the mechanism section. Neither is a production write.</p>
            </li>
          </ol>
        </section>

        <section className="space-y-4" id="improvement-mechanism" aria-labelledby="mechanism-heading">
          <h2 id="mechanism-heading" className="text-xl font-semibold">Mechanism with current evidence</h2>
          <p className="text-sm text-zinc-400">
            This view is rendered on the server from the committed snapshot. It does not re-run a simulator and it does not write into Level 4.
          </p>
          <ImprovementMechanism />
        </section>

        <section className="space-y-4" id="promotion" aria-labelledby="promotion-heading">
          <h2 id="promotion-heading" className="text-xl font-semibold">Promotion rule</h2>
          <p className="break-words font-mono text-sm text-emerald-300">Promote(r) = C ∧ P ∧ R ∧ G</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
            <li>C = correctness holds</li>
            <li>P = performance improvement demonstrated</li>
            <li>R = reproducibility met</li>
            <li>G = governance/safety pass</li>
          </ul>
          <p className="text-sm text-zinc-400">
            If any condition fails, the result does not become trusted experience. The rule is proposed. It does not promote a result by itself, and it does not write into Level 4.
          </p>
        </section>

        <section className="space-y-4" id="flywheel" aria-labelledby="flywheel-heading">
          <h2 id="flywheel-heading" className="text-xl font-semibold">Learning flywheel</h2>
          <p className="text-sm text-zinc-200">
            Know → Know How → Show → Do → Learn → back
          </p>
          <p className="text-sm text-zinc-300">
            The cycle returns from Learn to Know. Only promoted results become trusted experience. A result that fails correctness, performance, reproducibility, or governance does not become trusted experience.
          </p>
        </section>

        <section className="space-y-4" id="environments" aria-labelledby="environments-heading">
          <h2 id="environments-heading" className="text-xl font-semibold">Four test environments</h2>
          <p className="text-sm text-zinc-400">
            Independent tests of the same engine. They are not separate products. Citations below quote committed fixture fields. This page adds no new measurement.
          </p>
          <ol className="list-none space-y-3 p-0">
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">1. Silicon</h3>
              <p className="mt-1 text-sm text-zinc-300">Adaptive architecture, timing, and compute efficiency.</p>
              <p className="mt-2 text-sm text-zinc-400">
                The committed record <span className="font-mono">fixtures/capability/adaptive-compute-v03.json</span> has verdict RETAINED for the v0.3 selector. The same file records v0.2 history verdict REJECTED. The v0.3 label in that file is simulation / place-and-route evidence only. Power: needs real board. Not yet physically validated. No physical FPGA validation is claimed.
              </p>
              <p className="mt-2 text-sm">
                <Link href="/workbench/compute-proof#adaptive-compute-v03" className={linkClass}>Computational Improvement Proof</Link>
              </p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">2. Physical AI</h3>
              <p className="mt-1 text-sm text-zinc-300">Control policies, trajectory optimization, and disturbances.</p>
              <p className="mt-2 text-sm text-zinc-400">
                The depth-8 pack, the depth-4 follow-up, and the torque-aware controller pack stay REJECTED, and the acquisition gate stays LOCKED, 0 of 5. <span className="font-mono">fixtures/trajectory/isaaclab-evidence.json</span> records transfer verdict REJECTED, gate status_line LOCKED, met_count 0, and condition_count 5. <span className="font-mono">fixtures/trajectory/isaaclab-followup-evidence.json</span> and <span className="font-mono">fixtures/trajectory/isaaclab-controller-evidence.json</span> each record verdict REJECTED with the same LOCKED gate, 0 of 5. Those records are synthetic fixtures. Real robot control remains outside the engine. Adaptive model discovery is the current robotics comparison and is shown below. The v1 silicon-to-robotics test, the v2 result, and the feature-selected log stay after it as history.
              </p>
              <p className="mt-2 text-sm">
                <Link href="/workbench/robotics" className={linkClass}>Long-horizon robotics policies</Link>
              </p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">3. Infrastructure</h3>
              <p className="mt-1 text-sm text-zinc-300">Resource allocation, latency, throughput, and cost.</p>
              <p className="mt-2 text-sm text-zinc-400">
                No committed infrastructure result is cited here. This environment is an independent test of the same engine. This page does not invent a measurement for it.
              </p>
            </li>
            <li className="min-w-0 rounded-xl border border-zinc-800 p-4">
              <h3 className="font-semibold">4. Diagnostics</h3>
              <p className="mt-1 text-sm text-zinc-300">Evidence integration, uncertainty, and decision support. Decision-supportive only. No autonomous clinical claims.</p>
              <p className="mt-2 text-sm text-zinc-400">
                Clinical validation and privacy safeguards are essential. No PHI. The existing diagnostics pages, including Global Misdiagnosis, are not modified by this standard.
              </p>
              <p className="mt-2 text-sm">
                <Link href="/workbench/diagnostic" className={linkClass}>Diagnostics</Link>
              </p>
            </li>
          </ol>
          <AdaptiveModelDiscovery tone="dark" variant="full" />
          <h3 className="text-lg font-semibold">History: silicon-class transfer attempts</h3>
          <p className="text-sm text-zinc-400">
            v1 retained a narrow ΔΦ of +0.0001 versus always-look-back. v2 is REJECTED. The feature-selected log is REJECTED. Adaptive model discovery, above, is the current comparison.
          </p>
          <SiliconRoboticsTransfer tone="dark" variant="full" />
          <SiliconRoboticsTransferV2 tone="dark" variant="full" />
          <FeatureSelectedTransfer tone="dark" variant="full" />
        </section>

        <TetrahedralCellSection />
        <TetrahedralClusterSection variant="summary" />
        <TetrahedralLevel3Section variant="summary" />
        <TetrahedralAdaptiveSection variant="summary" />
        <GoverningRatiosSection />
        <TetrahedralAdaptiveV4Section />
        <BarrierNodeV1Section />

        <footer className="space-y-2 border-t border-zinc-800 pt-6 text-sm text-zinc-400">
          <h2 className="text-base font-semibold text-zinc-200">Boundaries</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>The Universal Improvement Engine does not write into Level 4.</li>
            <li>No direct writes into Level 4 production memory. The Level 4 plant is not modified. The ROE is not modified.</li>
            <li>No automatic changes to M1–M5. 4D-SCP stays unwired from production routes. No automatic 4D-SCP production integration.</li>
            <li>No PHI. No autonomous clinical claims. Clinical validation and privacy safeguards are essential.</li>
            <li>Power: needs real board. Not yet physically validated. No physical FPGA validation is claimed.</li>
            <li>The acquisition gate stays LOCKED.</li>
            <li>No automatic charging.</li>
            <li>The five stages stay separate. Separate results are not folded into one number.</li>
          </ul>
          <p className="pt-2">
            <Link href="/workbench/capability-standard" className={linkClass}>Capability & Evidence Standard</Link>
            {" · "}
            <Link href="/workbench/compute-proof" className={linkClass}>Computational Improvement Proof</Link>
            {" · "}
            <Link href="/" className={linkClass}>Compute / Silicon</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
