import Link from "next/link";
import { MultiscaleComputeHierarchy } from "@/components/capability/MultiscaleComputeHierarchy";
import { TetrahedralClusterSection } from "@/components/capability/TetrahedralClusterSection";
import { GoverningRatiosSection } from "@/components/capability/GoverningRatiosSection";
import { TetrahedralAdaptiveSection } from "@/components/capability/TetrahedralAdaptiveSection";
import { TetrahedralEfficiencySection } from "@/components/capability/TetrahedralEfficiencySection";
import { TetrahedralAdaptiveV3Section } from "@/components/capability/TetrahedralAdaptiveV3Section";
import { BarrierNodeV1Section } from "@/components/capability/BarrierNodeV1Section";
import { TetrahedralAdaptiveV4Section } from "@/components/capability/TetrahedralAdaptiveV4Section";
import { TetrahedralLevel3Section } from "@/components/capability/TetrahedralLevel3Section";
import { CustomerSavingsSection } from "@/components/capability/CustomerSavingsSection";
import { VerifiedComputeWin } from "@/components/capability/VerifiedComputeWin";
import { VirtualSiliconEvidenceEntry } from "@/components/capability/VirtualSiliconEvidenceEntry";
import { AdaptiveComputeProof } from "@/components/AdaptiveComputeProof";
import { TetrahedralCellSection } from "@/components/TetrahedralCellSection";
import { AdaptiveComputeV03Proof } from "@/components/AdaptiveComputeV03Proof";
import { AdaptiveModelDiscovery } from "@/components/AdaptiveModelDiscovery";
import { FeatureSelectedTransfer } from "@/components/FeatureSelectedTransfer";
import { SiliconRoboticsTransfer } from "@/components/SiliconRoboticsTransfer";
import { SiliconRoboticsTransferV2 } from "@/components/SiliconRoboticsTransferV2";
import LicensingNotice from "@/components/LicensingNotice";
import LoopStrip from "@/components/LoopStrip";
import { BusinessArchitecture, CustomerJourney, WiringStatus } from "@/components/ProofToPilot";
import SiteHeader from "@/components/SiteHeader";
import { CustomerSavingsBoundary } from "@/components/capability/CustomerSavingsBoundary";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import { GOVERNS, STANDARD_TITLE } from "@/lib/capability/standard";
import { versaReferenceCard } from "@/lib/commercial/proof-to-pilot";
import selfImprovement from "../../../../fixtures/capability/self-improvement-v1.json";
import summary from "../../../../fixtures/scp/versa-bitstream/summary.json";

export const dynamic = "force-dynamic";

const linkClass =
  "text-[#2dd4bf] hover:text-[#5eead4] underline underline-offset-4 transition-colors";
const subtleLinkClass =
  "text-[#b6c0ce] hover:text-[#f3f5f8] underline underline-offset-4 transition-colors";

const CAPABILITIES: readonly { capability: string; value: string }[] = [
  { capability: "Workload intake & isolation", value: "Customer trust" },
  { capability: "Reproducible baseline", value: "Credibility" },
  { capability: "Automated candidate testing", value: "Engineering efficiency" },
  { capability: "Correctness verification", value: "Risk reduction" },
  { capability: "Performance & resource measurement", value: "Quantifiable value" },
  { capability: "Evidence ledger", value: "Auditability" },
  { capability: "Customer report & export", value: "Deliverable" },
  { capability: "Billing after agreed proof criteria", value: "Commercial conversion" },
];

const card = versaReferenceCard(summary);

export default function ComputeProofPage() {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <SiteHeader brand="Shiyan DAP" section="04 Prove" />
      <main className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6 sm:py-16">
        {/* Executive summary band */}
        <header className="space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
              Stage 04 · Prove
            </span>
            <span className="rounded-full border border-white/[0.12] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              SIMULATION &amp; P&amp;R EVIDENCE ONLY · NOT PHYSICAL HARDWARE
            </span>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              LIVE CUSTOMER SUBSTRATE: CPU_LIVE
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-5xl">
              Computational Improvement Proof
            </h1>
            <p className="max-w-3xl text-base leading-relaxed text-[#b6c0ce]">
              Workload → measured baseline → alternatives tested → evidence retained only when it is measured and correct.
              Synthetic fixture only. Level 4 plant untouched. This page does not invoke a new 4D-SCP fit.
            </p>
            <p className="max-w-3xl text-sm text-[#8b96a6]">
              Stage 04 Prove of the semiconductor journey. The v0.1.31 Versa image is a reference place-and-route and Icarus simulation artifact; physical board measurement remains pending.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <Link href="/workbench/proof" className={linkClass}>Live CPU Proof</Link>
            <Link href="/journey/prove" className={subtleLinkClass}>Journey · Prove</Link>
            <Link href="/workbench/reference-ledger" className={subtleLinkClass}>Reference Data Ledger</Link>
            <Link href="/" className={subtleLinkClass}>Reference card</Link>
            <Link href="#customer-savings" className={subtleLinkClass}>Customer savings &amp; hardware performance</Link>
          </div>

          {/* Executive summary metric strip */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Median Fmax (P&amp;R)</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]" title={`${card.exactFmax} MHz, the unrounded five-seed median`}>
                {card.shownFmax} MHz
              </dd>
              <dd className="mt-1 font-mono text-[11px] text-[#8b96a6]">{card.device}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Seeds routed</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">
                {card.routes}/{card.seeds}
              </dd>
              <dd className="mt-1 font-mono text-[11px] text-[#8b96a6]">Bit-exact in Icarus</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">TRELLIS_COMB</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{card.shownPct}%</dd>
              <dd className="mt-1 font-mono text-[11px] text-[#8b96a6]">{card.usedLabel}/{card.availLabel}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Evaluator verdict</dt>
              <dd className={`mt-1.5 font-mono text-lg ${selfImprovement.verdict === "RETAINED" ? "text-[#2dd4bf]" : "text-red-400"}`}>
                {selfImprovement.verdict}
              </dd>
              <dd className="mt-1 font-mono text-[11px] text-[#8b96a6]">Power: {card.power}</dd>
            </div>
          </dl>
        </header>

        {/* Status-honest customer savings boundary */}
        <section className="scroll-mt-8 space-y-6 border-t border-white/[0.08] pt-10">
          <CustomerSavingsBoundary>
            <CustomerSavingsSection />
          </CustomerSavingsBoundary>
        </section>

        {/* Reference card summary */}
        <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#11151c] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8b96a6]">Reference implementation</p>
              <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">Reference card · v0.1.31 Versa UART image</h2>
            </div>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#9aa6b8]">
              NOT PHYSICALLY VALIDATED
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            v0.1.31 Versa UART image on {card.device}. Same fixture as the front door,{" "}
            <span className="font-mono text-[#f3f5f8]">{card.source}</span>. Reduced configuration, ADDR_W 8, cfg_D 256.
            Not the full 35,438-COMB loop. This is not a commercial chip claim.
          </p>
          <p className="text-xs text-[#8b96a6]">
            Displayed median is {card.shownFmax} MHz, rounded to two decimal places from the measured {card.exactFmax} MHz in {card.source}.
            Displayed utilization is {card.shownPct}%, rounded to one decimal place from {card.usedLabel}/{card.availLabel} TRELLIS_COMB.
          </p>
          <WiringStatus />
        </section>

        {/* Progressive disclosure drawers for deep simulation & audit tables */}
        <section className="space-y-4 border-t border-white/[0.08] pt-10">
          <div className="space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Progressive disclosure · Full audit trail</p>
            <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Evidence drawers &amp; raw tables</h2>
            <p className="text-sm text-[#8b96a6]">
              Expand any drawer below to inspect the underlying fixtures, seed tables, multiscale studies, and export commands.
            </p>
          </div>

          <CalmDisclosure
            title="Measured result &amp; Self-improvement evaluator"
            meta="fixtures/scp/v0130-heldout.json · 6 held-out rows"
            badge={selfImprovement.verdict}
            tone={selfImprovement.verdict === "RETAINED" ? "verified" : "neutral"}
          >
            <div className="space-y-8">
              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Declared workload</h3>
                <p className="text-sm text-[#b6c0ce]">
                  Fixture: synthetic computational task (cycles / error metric already used by the plant).
                  Same bounded run path as existing proof surfaces.
                </p>
                <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#090b0e] p-3.5 font-mono text-xs text-[#b6c0ce]">
{`workload_id: compute-proof-fixture-v1
metric: cycles_or_error
acceptance: retain only if measured improvement and correctness preserved`}
                </pre>
              </section>

              <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Measured result</h3>
                <p className="text-sm text-[#b6c0ce]">
                  v0.1.30 <span className="font-mono text-[#f3f5f8]">scp4d_hybrid_ff</span> (first-frame-from-own-churn).
                  Verdict PASS (PR #28). Bit-exact on both held-out workloads; uses both engines.
                  Five-seed 45F median Fmax 39.474205017089844 MHz. Wall time is cycles / Fmax.
                  Power needs real board.
                </p>
                <p className="text-sm text-[#b6c0ce]">
                  v0.1.31 Versa image of the same hybrid, reduced to ADDR_W 8 and cfg_D 256.
                  Not the 35,438-COMB loop. Five LFE5UM-45F seeds all routed. Median Fmax{" "}
                  <span className="font-mono text-[#f3f5f8]">53.61930465698242</span> MHz (seed 2), above the
                  pre-registered 35–40 MHz window; no delay was added. TRELLIS_COMB 2447/43848.
                  Median critical path 18.649999879300594 ns. Seed 9 prefix: 6 tokens, 2 records.
                  Seed 13 prefix: 282 tokens, 135 records. Both bit-exact in Icarus. Status:
                  bitstream ready, awaiting physical board. Power needs real board. No PHI.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wider text-[#8b96a6]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Workload</th>
                        <th className="py-2 pr-3 font-medium">ADDR_W</th>
                        <th className="py-2 pr-3 font-medium">Hybrid (µs)</th>
                        <th className="py-2 pr-3 font-medium">Pipelined K1 (µs)</th>
                        <th className="py-2 font-medium">N=4 full scan (µs)</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums text-[#f3f5f8]">
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">Original (seed 9)</td>
                        <td className="py-2 pr-3">8</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">301.79</td>
                        <td className="py-2 pr-3">428.41</td>
                        <td className="py-2">359.98</td>
                      </tr>
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">Original (seed 9)</td>
                        <td className="py-2 pr-3">10</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">1194.20</td>
                        <td className="py-2 pr-3">1702.96</td>
                        <td className="py-2">1427.30</td>
                      </tr>
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">Original (seed 9)</td>
                        <td className="py-2 pr-3">12</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">2398.43</td>
                        <td className="py-2 pr-3">3428.57</td>
                        <td className="py-2">2869.36</td>
                      </tr>
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">High-churn (seed 13)</td>
                        <td className="py-2 pr-3">8</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">608.42</td>
                        <td className="py-2 pr-3">1056.85</td>
                        <td className="py-2">614.95</td>
                      </tr>
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">High-churn (seed 13)</td>
                        <td className="py-2 pr-3">10</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">2410.05</td>
                        <td className="py-2 pr-3">4212.29</td>
                        <td className="py-2">2437.94</td>
                      </tr>
                      <tr className="border-t border-white/[0.06]">
                        <td className="py-2 pr-3 font-sans text-[#b6c0ce]">High-churn (seed 13)</td>
                        <td className="py-2 pr-3">12</td>
                        <td className="py-2 pr-3 text-[#2dd4bf]">4817.60</td>
                        <td className="py-2 pr-3">8426.09</td>
                        <td className="py-2">4876.66</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[#8b96a6]">
                  Original: 31 full-scan frames, 33 K1 frames, 1 switch. High-churn: 44 full-scan frames, 4 K1 frames, 7 switches.
                  Figures are wall time in µs, rounded from committed cycles / median Fmax in{" "}
                  <span className="font-mono">fixtures/scp/v0130-heldout.json</span>.
                </p>
                <p className="text-xs text-[#8b96a6]">
                  Bitstream ready, awaiting physical board: an optional scp4d codec (default off) beside the M3 reader,
                  the Versa UART image checked in Icarus, and a signed receipt route at
                  /api/v1/hw/receipts. Migration 007 is unapplied. The bitstream has not been loaded.
                  Power needs real board. No PHI.
                </p>
              </section>

              <section
                id="self-improvement-evaluator"
                className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5"
                data-self-improvement-evaluator
              >
                <h3 className="text-base font-semibold text-[#f3f5f8]">Self-improvement evaluator</h3>
                <p className="font-mono text-xs text-[#9aa6b8]">
                  simulation / place-and-route evidence only. Power: needs real board. Not yet physically validated.
                </p>
                <p className="text-sm text-[#b6c0ce]">
                  {selfImprovement.capability} on the silicon track. {selfImprovement.wall_definition}{" "}
                  {selfImprovement.acceptance.rule}
                </p>
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs uppercase tracking-wider text-[#8b96a6]">Baseline</dt>
                    {selfImprovement.baselines.map((item) => (
                      <dd key={item.strategy} className="mt-2 break-words text-[#b6c0ce]">
                        <span className="text-[#f3f5f8]">{item.strategy}</span>{" "}
                        <span className="font-mono text-xs text-[#8b96a6]">{item.design}</span>
                        <span className="mt-1 block font-mono text-xs text-[#8b96a6]">
                          cycles {item.cycles_source}
                          <br />
                          median Fmax {item.fmax_mhz_median} MHz from {item.fmax_source}
                        </span>
                      </dd>
                    ))}
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs uppercase tracking-wider text-[#8b96a6]">Candidate</dt>
                    <dd className="mt-2 break-words text-[#b6c0ce]">
                      <span className="font-mono text-[#f3f5f8]">{selfImprovement.candidate.strategy}</span>{" "}
                      <span className="font-mono text-xs text-[#8b96a6]">{selfImprovement.candidate.design}</span>
                      <span className="mt-1 block font-mono text-xs text-[#8b96a6]">
                        {selfImprovement.candidate.source}
                        <br />
                        median Fmax {selfImprovement.candidate.fmax_mhz_median} MHz from {selfImprovement.candidate.fmax_source}
                      </span>
                    </dd>
                  </div>
                </dl>
                <p className="text-sm text-[#b6c0ce]">
                  Run mode: <span className="font-mono text-[#f3f5f8]">{selfImprovement.run_mode}</span>
                </p>
                <p className="text-xs text-[#8b96a6]">{selfImprovement.run_mode_reason}</p>
                <p className="text-xs text-[#8b96a6]">{selfImprovement.held_out.note}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="uppercase tracking-wider text-[#8b96a6]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Workload</th>
                        <th className="py-2 pr-3 font-medium">ADDR_W</th>
                        <th className="py-2 pr-3 font-medium">Candidate cycles</th>
                        <th className="py-2 pr-3 font-medium">Candidate µs</th>
                        <th className="py-2 pr-3 font-medium">Pipelined K1 cycles</th>
                        <th className="py-2 pr-3 font-medium">Pipelined K1 µs</th>
                        <th className="py-2 pr-3 font-medium">N=4 cycles</th>
                        <th className="py-2 pr-3 font-medium">N=4 µs</th>
                        <th className="py-2 pr-3 font-medium">Bit-exact</th>
                        <th className="py-2 font-medium">Under both</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums text-[#f3f5f8]">
                      {selfImprovement.rows.map((row) => (
                        <tr key={`${row.workload}-${row.addr_w}`} className="border-t border-white/[0.06]">
                          <td className="py-2 pr-3 font-sans text-[#b6c0ce]">{row.workload_label}</td>
                          <td className="py-2 pr-3">{row.addr_w}</td>
                          <td className="py-2 pr-3">{row.candidate_cycles}</td>
                          <td className="py-2 pr-3" title={`${row.candidate_wall_us} µs`}>{row.candidate_wall_us_6}</td>
                          <td className="py-2 pr-3">{row.pipelined_k1_cycles}</td>
                          <td className="py-2 pr-3" title={`${row.pipelined_k1_wall_us} µs`}>{row.pipelined_k1_wall_us_6}</td>
                          <td className="py-2 pr-3">{row.n4_full_scan_cycles}</td>
                          <td className="py-2 pr-3" title={`${row.n4_full_scan_wall_us} µs`}>{row.n4_full_scan_wall_us_6}</td>
                          <td className="py-2 pr-3">{row.bit_exact ? "yes" : "no"}</td>
                          <td className="py-2">{row.strictly_under_both ? "yes" : "no"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-sm text-[#b6c0ce]">
                  Correctness: {selfImprovement.correctness.pass ? "pass" : "fail"}. {selfImprovement.correctness.summary}
                </p>
                <p className="text-sm text-[#b6c0ce]">
                  Regression: {selfImprovement.regression.pass ? "pass" : "fail"}. {selfImprovement.regression.summary}
                </p>
                <p className={`font-mono text-base font-semibold ${selfImprovement.verdict === "RETAINED" ? "text-[#2dd4bf]" : "text-red-400"}`}>
                  {selfImprovement.verdict}
                </p>
                <p className="text-sm text-[#b6c0ce]">{selfImprovement.reason}</p>
                <p className="text-xs text-[#8b96a6]">{selfImprovement.ledger.reason}</p>
                <p className="text-xs text-[#b6c0ce]">
                  Replay <span className="font-mono text-[#f3f5f8]">{selfImprovement.replay.command}</span>
                  {" · "}
                  check <span className="font-mono text-[#f3f5f8]">{selfImprovement.replay.check}</span>
                </p>
                <p className="break-all font-mono text-xs text-[#8b96a6]">{selfImprovement.replay.fixture}</p>
              </section>
            </div>
          </CalmDisclosure>

          <CalmDisclosure
            title="Multiscale, Tetrahedral &amp; BarrierNode Architecture Evidence"
            meta="Verified compute win · L1–L3 · Adaptive v1–v4"
            badge="SIMULATION_ONLY"
            tone="simulation"
          >
            <div className="space-y-8">
              <VerifiedComputeWin />
              <MultiscaleComputeHierarchy />
              <TetrahedralClusterSection />
              <TetrahedralLevel3Section />
              <TetrahedralAdaptiveSection />
              <TetrahedralEfficiencySection />
              <TetrahedralAdaptiveV3Section />
              <TetrahedralAdaptiveV4Section variant="note" />
              <BarrierNodeV1Section variant="note" />
            </div>
          </CalmDisclosure>

          <CalmDisclosure
            title="Universal Improvement Engine, Capability Framework &amp; Transfer Notes"
            meta="Read-only research fixtures"
            badge="SIMULATION_ONLY"
            tone="simulation"
          >
            <div className="space-y-8">
              <section className="space-y-2" data-capability-framework>
                <h3 className="text-lg font-semibold text-[#f3f5f8]">Capability framework</h3>
                <p className="text-sm text-[#b6c0ce]">{GOVERNS}</p>
                <p className="text-sm text-[#8b96a6]">
                  Five capabilities stay separate: Generalization, Self-improvement, Transfer, Autonomy, and Reliability.
                  Reliability governs every other capability.{" "}
                  <Link href="/workbench/capability-standard" className={linkClass}>{STANDARD_TITLE}</Link>
                </p>
              </section>

              <section className="space-y-3" data-universal-improvement>
                <h3 className="text-lg font-semibold text-[#f3f5f8]">Universal Improvement Engine</h3>
                <p className="text-sm text-[#b6c0ce]">
                  Silicon evidence on this page is Icarus simulation, not a physical board.
                  This section does not write into Level 4.
                </p>
                <AdaptiveModelDiscovery tone="dark" variant="note" />
                <SiliconRoboticsTransfer tone="dark" variant="note" />
                <SiliconRoboticsTransferV2 tone="dark" variant="note" />
                <FeatureSelectedTransfer tone="dark" variant="note" />
                <p className="text-sm">
                  <Link href="/workbench/universal-improvement#improvement-mechanism" className={linkClass}>Improvement mechanism</Link>
                  {" · "}
                  <Link href="/workbench/universal-improvement" className={linkClass}>Universal Improvement Engine</Link>
                </p>
                <GoverningRatiosSection variant="note" />
              </section>

              <LoopStrip here="silicon" note="The measured proof table on this page is semiconductor and FPGA verification." />
              <BusinessArchitecture />
              <CustomerJourney />
            </div>
          </CalmDisclosure>

          <CalmDisclosure
            title="Adaptive Compute Proofs &amp; Tetrahedral Cell Verification"
            meta="Adaptive v0.2 · v0.3 · Tetrahedral cell"
            badge="SIMULATION_ONLY"
            tone="simulation"
          >
            <div className="space-y-8">
              <AdaptiveComputeProof />
              <AdaptiveComputeV03Proof />
              <TetrahedralCellSection />
            </div>
          </CalmDisclosure>

          <CalmDisclosure
            title="Evidence Pack, Exports, Commercial Pipeline &amp; Capabilities"
            meta="Regeneration commands · Customer artifacts"
          >
            <div className="space-y-8">
              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Evidence pack</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-[#b6c0ce]">
                  <li>Baseline performance recorded</li>
                  <li>Alternative strategies tested under the same acceptance rule</li>
                  <li>Verified improvement retained only when measured and correct</li>
                  <li>Reproducible hashes + exact commands</li>
                </ul>
                <pre className="mt-3 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#090b0e] p-3.5 font-mono text-xs text-[#b6c0ce]">
{`# regenerate
npx tsx scripts/check-scp-all.ts   # hardware track (unwired)
# plant proof path (existing)
# POST /api/level4/verify  or  existing proof export`}
                </pre>
              </section>

              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Customer-specific experiment</h3>
                <p className="text-sm text-[#b6c0ce]">
                  Every engagement keeps its own record. A record is traceable to the workload, the code version,
                  the configuration, the hardware target, and the measurement conditions. The two records on this page
                  are the v0.1.31 reference card above and the v0.1.30 held-out table: seeds 9 and 13,{" "}
                  <span className="font-mono text-[#f3f5f8]">scp4d_hybrid_ff</span>, fixture{" "}
                  <span className="font-mono text-[#f3f5f8]">fixtures/scp/v0130-heldout.json</span>.
                </p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-[#b6c0ce]">
                  <li>Workload and the number the customer asked to improve.</li>
                  <li>Code version and configuration, including which seeds were held out.</li>
                  <li>Hardware target. The current image is {card.device}.</li>
                  <li>Measurement conditions: place-and-route, Icarus bit-exact checks, and wall time as cycles over median Fmax.</li>
                  <li>Power stays {card.power}. A board measurement is not in the record.</li>
                </ul>
              </section>

              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Evidence exports</h3>
                <p className="text-sm text-[#b6c0ce]">
                  The customer can inspect the same artifacts this page cites. This page does not add a checkout or a new export format.
                </p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-[#b6c0ce]">
                  <li>
                    <Link href="/workbench/reference-ledger" className={linkClass}>Reference Data Ledger</Link>
                    {" "}and <span className="font-mono text-[#f3f5f8]">fixtures/virtual-chip/ledger.json</span>
                  </li>
                  <li>
                    Versa summary <span className="font-mono text-[#f3f5f8]">{card.source}</span>
                    {" · "}
                    held-out table <span className="font-mono text-[#f3f5f8]">fixtures/scp/v0130-heldout.json</span>
                  </li>
                  <li>
                    Customer proof inspection at{" "}
                    <Link href="/workbench/customer-proof" className={linkClass}>/workbench/customer-proof</Link>
                    {" "}and the existing read-only export <span className="font-mono text-[#f3f5f8]">GET /api/v1/customer-proof/{"{id}"}</span>
                  </li>
                  <li>
                    Replay of a recorded run at <a href="/api/level4/verify" className={linkClass}>/api/level4/verify</a>
                  </li>
                  <li>
                    Offer and intake:{" "}
                    <Link href="/workbench/offer" className={linkClass}>/workbench/offer</Link>
                    {" · "}
                    <Link href="/workbench/pilot" className={linkClass}>/workbench/pilot</Link>
                  </li>
                </ul>
              </section>

              <section className="space-y-4 rounded-xl border border-[#2dd4bf]/25 bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#2dd4bf]">Commercial pipeline</h3>
                <p className="text-sm text-[#b6c0ce]">
                  Customer pays for measurable computational value. Payment follows proof. The
                  report above is the inspectable artifact. AI agents do the work: they seek out
                  clients, present verifiable opportunities, and conversion happens only after
                  agreed proof criteria are met.
                </p>
                <ol className="list-decimal space-y-2 pl-5 text-sm text-[#b6c0ce]">
                  <li>
                    Acquisition qualifies a semiconductor workload locally and hands it to Discover. Nothing is sent. See{" "}
                    <Link href="/workbench/opportunity" className={linkClass}>Customer opportunity</Link>
                    {" "}and{" "}
                    <Link href="/workbench/acquisition" className={linkClass}>Acquisition agent</Link>.
                  </li>
                  <li>
                    Every engagement gets a customer-specific experiment record traceable to workload, code version,
                    configuration, hardware target, and measurement conditions (<span className="font-mono text-[#f3f5f8]">fixtures/scp/v0130-heldout.json</span>).
                  </li>
                  <li>
                    Independent evidence verification against pre-registered acceptance criteria.
                    Improvement is retained only when it is measured and correctness is preserved.
                  </li>
                  <li>
                    The customer pays after agreed proof criteria (billing after verified improvement). The existing offer surface is{" "}
                    <Link href="/workbench/offer" className={linkClass}>/workbench/offer</Link>, with the proof-to-payment front door at{" "}
                    <Link href="/workbench/journey" className={linkClass}>/workbench/journey</Link>. This page does not add a checkout form or process payments; no live customer billing is claimed here.
                  </li>
                </ol>
              </section>

              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
                <h3 className="text-base font-semibold text-[#f3f5f8]">Capabilities</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wider text-[#8b96a6]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Capability</th>
                        <th className="py-2 font-medium">Commercial value / purpose</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {CAPABILITIES.map((row) => (
                        <tr key={row.capability} className="border-t border-white/[0.06]">
                          <td className="py-2 pr-3 text-[#f3f5f8]">{row.capability}</td>
                          <td className="py-2">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </CalmDisclosure>
        </section>

        {/* Explicitly separated Virtual Silicon simulation section */}
        <section
          className="space-y-3 rounded-2xl border border-dashed border-white/[0.14] bg-[#11151c] p-6"
          data-virtual-silicon
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#f3f5f8]">Aethel Virtual Silicon</h2>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              PROPOSED / SIMULATION_ONLY
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            A proposed tetrahedral multiscale computational architecture. It is not yet implemented, and it is not a physical chip. Adaptive v4, BarrierNode v1, and 4D-SCP RTL simulation on this page stay separate software-simulation evidence.
          </p>
          <p className="text-sm">
            <Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>
          </p>
          <CalmDisclosure
            title="Virtual Silicon simulation citations"
            meta="Adaptive v4 · BarrierNode v1 · 4D-SCP RTL"
            badge="SIMULATION_ONLY"
            tone="simulation"
          >
            <VirtualSiliconEvidenceEntry />
          </CalmDisclosure>
        </section>

        <LicensingNotice showTrajectory />

        <footer className="border-t border-white/[0.08] pt-6 font-mono text-xs text-[#8b96a6]">
          Boundaries: synthetic/fixture data · Level 4 plant authoritative and unmodified ·
          no silicon or board-power claims · no PHI · no clinical claims · no live customer billing on this page.
          Power needs real board.
        </footer>
      </main>
    </div>
  );
}
