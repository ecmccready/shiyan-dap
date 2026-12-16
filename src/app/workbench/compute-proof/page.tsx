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
import { GOVERNS, STANDARD_TITLE } from "@/lib/capability/standard";
import { versaReferenceCard } from "@/lib/commercial/proof-to-pilot";
import selfImprovement from "../../../../fixtures/capability/self-improvement-v1.json";
import summary from "../../../../fixtures/scp/versa-bitstream/summary.json";

export const dynamic = "force-dynamic";

const linkClass =
  "text-emerald-400 hover:text-emerald-300 underline underline-offset-2";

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
    <div className="min-h-screen bg-black text-white">
      <SiteHeader brand="Shiyan DAP" section="04 Prove" />
    <main className="max-w-5xl mx-auto p-6 space-y-8">
      <header>
        <h1 className="text-3xl font-bold">Computational Improvement Proof</h1>
        <p className="text-zinc-400 mt-2">
          Workload → measured baseline → alternatives tested → evidence retained only when it is measured and correct.
          Synthetic fixture only. Level 4 plant untouched. This page does not invoke a new 4D-SCP fit.
        </p>
        <p className="text-sm text-zinc-400 mt-3">
          Stage 04 Prove of the semiconductor journey. The v0.1.31 Versa image is a reference
          (routed + simulated), physical verification pending. It is not a verified reference.
          Power needs real board. No PHI. No clinical claims.
        </p>
        <p className="text-sm mt-3">
          <Link href="/journey/prove" className={linkClass}>Journey · Prove</Link>
          {" · "}
          <Link href="/workbench/reference-ledger" className={linkClass}>Reference Data Ledger</Link>
          {" · "}
          <Link href="/" className={linkClass}>Reference card</Link>
          {" · "}
          <Link href="#customer-savings" className={linkClass}>Customer savings & hardware performance</Link>
        </p>
      </header>

      <CustomerSavingsBoundary>
      <CustomerSavingsSection />
      </CustomerSavingsBoundary>
      <VerifiedComputeWin />
      <MultiscaleComputeHierarchy />
      <TetrahedralClusterSection />
      <TetrahedralLevel3Section />
      <TetrahedralAdaptiveSection />
      <TetrahedralEfficiencySection />
      <TetrahedralAdaptiveV3Section />
      <TetrahedralAdaptiveV4Section variant="note" />
      <BarrierNodeV1Section variant="note" />

      <section className="space-y-2" data-capability-framework>
        <h2 className="text-xl font-semibold">Capability framework</h2>
        <p className="text-sm text-zinc-300">{GOVERNS}</p>
        <p className="text-sm text-zinc-400">
          Five capabilities stay separate: Generalization, Self-improvement, Transfer, Autonomy, and Reliability.
          Reliability governs every other capability.{" "}
          <Link href="/workbench/capability-standard" className={linkClass}>{STANDARD_TITLE}</Link>
        </p>
      </section>

      <section className="space-y-2" data-universal-improvement>
        <h2 className="text-xl font-semibold">Universal Improvement Engine</h2>
        <p className="text-sm text-zinc-300">
          Silicon is one test environment of one engine.
          The five stages are Know, Know How, Show, Do, and Learn.
          The five modules have minimal read-only research implementations.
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

      <section className="border border-zinc-700 rounded-lg p-5 space-y-4">
        <h2 className="text-xl font-semibold">Reference card</h2>
        <p className="text-sm text-zinc-300">
          v0.1.31 Versa UART image on {card.device}. Same fixture as the front door,{" "}
          <span className="font-mono">{card.source}</span>. Reduced configuration, ADDR_W 8, cfg_D 256.
          Not the full 35,438-COMB loop. This is not a commercial chip claim.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-zinc-500">Median Fmax</dt>
            <dd className="break-words font-mono" title={`${card.exactFmax} MHz, the unrounded five-seed median`}>{card.shownFmax} MHz</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">Routing</dt>
            <dd className="break-words font-mono">{card.routes}/{card.seeds} seeds routed</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">TRELLIS_COMB utilization</dt>
            <dd className="break-words font-mono" title={card.avail > 0 ? `${card.used}/${card.avail}` : undefined}>
              {card.avail > 0
                ? `${card.shownPct}% (${card.usedLabel}/${card.availLabel} TRELLIS_COMB)`
                : "—"}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-zinc-300">
          Icarus checks on this image are bit-exact. Status: bitstream ready, awaiting physical board.
        </p>
        <p className="text-sm text-zinc-300">Not yet physically validated. Power: {card.power}.</p>
        <WiringStatus />
        <p className="text-xs text-zinc-500">
          Displayed median is {card.shownFmax} MHz, rounded to two decimal places from the measured {card.exactFmax} MHz in {card.source}.
          Displayed utilization is {card.shownPct}%, rounded to one decimal place from {card.usedLabel}/{card.availLabel} TRELLIS_COMB.
        </p>
      </section>

      <section className="border border-zinc-700 rounded-lg p-5 space-y-4">
        <h2 className="text-xl font-semibold">Declared workload</h2>
        <p className="text-sm text-zinc-300">
          Fixture: synthetic computational task (cycles / error metric already used by the plant).
          Same bounded run path as existing proof surfaces.
        </p>
        <pre className="bg-zinc-900 p-3 rounded text-xs overflow-x-auto">
{`workload_id: compute-proof-fixture-v1
metric: cycles_or_error
acceptance: retain only if measured improvement and correctness preserved`}
        </pre>
      </section>

      <section className="border border-zinc-700 rounded-lg p-5 space-y-4">
        <h2 className="text-xl font-semibold">Measured result</h2>
        <p className="text-sm text-zinc-300">
          v0.1.30 <span className="font-mono">scp4d_hybrid_ff</span> (first-frame-from-own-churn).
          Verdict PASS (PR #28). Bit-exact on both held-out workloads; uses both engines.
          Five-seed 45F median Fmax 39.474205017089844 MHz. Wall time is cycles / Fmax.
          Power needs real board.
        </p>
        <p className="text-sm text-zinc-300">
          v0.1.31 Versa image of the same hybrid, reduced to ADDR_W 8 and cfg_D 256.
          Not the 35,438-COMB loop. Five LFE5UM-45F seeds all routed. Median Fmax{" "}
          <span className="font-mono">53.61930465698242</span> MHz (seed 2), above the
          pre-registered 35–40 MHz window; no delay was added. TRELLIS_COMB 2447/43848.
          Median critical path 18.649999879300594 ns. Seed 9 prefix: 6 tokens, 2 records.
          Seed 13 prefix: 282 tokens, 135 records. Both bit-exact in Icarus. Status:
          bitstream ready, awaiting physical board. Power needs real board. No PHI.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="pr-3 py-2 font-medium">Workload</th>
                <th className="pr-3 py-2 font-medium">ADDR_W</th>
                <th className="pr-3 py-2 font-medium">Hybrid (µs)</th>
                <th className="pr-3 py-2 font-medium">Pipelined K1 (µs)</th>
                <th className="py-2 font-medium">N=4 full scan (µs)</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">Original (seed 9)</td>
                <td className="pr-3 py-2">8</td>
                <td className="pr-3 py-2">301.79</td>
                <td className="pr-3 py-2">428.41</td>
                <td className="py-2">359.98</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">Original (seed 9)</td>
                <td className="pr-3 py-2">10</td>
                <td className="pr-3 py-2">1194.20</td>
                <td className="pr-3 py-2">1702.96</td>
                <td className="py-2">1427.30</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">Original (seed 9)</td>
                <td className="pr-3 py-2">12</td>
                <td className="pr-3 py-2">2398.43</td>
                <td className="pr-3 py-2">3428.57</td>
                <td className="py-2">2869.36</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">High-churn (seed 13)</td>
                <td className="pr-3 py-2">8</td>
                <td className="pr-3 py-2">608.42</td>
                <td className="pr-3 py-2">1056.85</td>
                <td className="py-2">614.95</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">High-churn (seed 13)</td>
                <td className="pr-3 py-2">10</td>
                <td className="pr-3 py-2">2410.05</td>
                <td className="pr-3 py-2">4212.29</td>
                <td className="py-2">2437.94</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="pr-3 py-2 font-sans text-zinc-300">High-churn (seed 13)</td>
                <td className="pr-3 py-2">12</td>
                <td className="pr-3 py-2">4817.60</td>
                <td className="pr-3 py-2">8426.09</td>
                <td className="py-2">4876.66</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">
          Original: 31 full-scan frames, 33 K1 frames, 1 switch. High-churn: 44 full-scan frames, 4 K1 frames, 7 switches.
          Figures are wall time in µs, rounded from committed cycles / median Fmax in{" "}
          <span className="font-mono">fixtures/scp/v0130-heldout.json</span>.
        </p>
        <p className="text-sm text-zinc-400">
          Values filled by the existing closed-loop run. Hashes and commands below allow independent regeneration.
        </p>
        <p className="text-sm text-zinc-300">
          Bitstream ready, awaiting physical board: an optional scp4d codec (default off) beside the M3 reader,
          the Versa UART image checked in Icarus, and a signed receipt route at
          /api/v1/hw/receipts. Migration 007 is unapplied. The bitstream has not been loaded.
          Power needs real board. No PHI.
        </p>
      </section>

      <section id="self-improvement-evaluator" className="border border-zinc-700 rounded-lg p-5 space-y-4" data-self-improvement-evaluator>
        <h2 className="text-xl font-semibold">Self-improvement evaluator</h2>
        <p className="text-sm text-amber-200">
          simulation / place-and-route evidence only. Power: needs real board. Not yet physically validated.
        </p>
        <p className="text-sm text-zinc-300">
          {selfImprovement.capability} on the silicon track. {selfImprovement.wall_definition}{" "}
          {selfImprovement.acceptance.rule}
        </p>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-zinc-500">Baseline</dt>
            {selfImprovement.baselines.map((item) => (
              <dd key={item.strategy} className="mt-2 break-words text-zinc-200">
                <span className="text-zinc-100">{item.strategy}</span>
                {" "}
                <span className="font-mono text-xs text-zinc-400">{item.design}</span>
                <span className="mt-1 block font-mono text-xs text-zinc-400">
                  cycles {item.cycles_source}
                  <br />
                  median Fmax {item.fmax_mhz_median} MHz from {item.fmax_source}
                </span>
              </dd>
            ))}
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">Candidate</dt>
            <dd className="mt-2 break-words text-zinc-200">
              <span className="font-mono">{selfImprovement.candidate.strategy}</span>
              {" "}
              <span className="font-mono text-xs text-zinc-400">{selfImprovement.candidate.design}</span>
              <span className="mt-1 block font-mono text-xs text-zinc-400">
                {selfImprovement.candidate.source}
                <br />
                median Fmax {selfImprovement.candidate.fmax_mhz_median} MHz from {selfImprovement.candidate.fmax_source}
              </span>
            </dd>
          </div>
        </dl>
        <p className="text-sm text-zinc-300">
          Run mode: <span className="font-mono text-zinc-100">{selfImprovement.run_mode}</span>
        </p>
        <p className="text-sm text-zinc-400">{selfImprovement.run_mode_reason}</p>
        <p className="text-xs text-zinc-500">{selfImprovement.held_out.note}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="pr-3 py-2 font-medium">Workload</th>
                <th className="pr-3 py-2 font-medium">ADDR_W</th>
                <th className="pr-3 py-2 font-medium">Candidate cycles</th>
                <th className="pr-3 py-2 font-medium">Candidate µs</th>
                <th className="pr-3 py-2 font-medium">Pipelined K1 cycles</th>
                <th className="pr-3 py-2 font-medium">Pipelined K1 µs</th>
                <th className="pr-3 py-2 font-medium">N=4 cycles</th>
                <th className="pr-3 py-2 font-medium">N=4 µs</th>
                <th className="pr-3 py-2 font-medium">Bit-exact</th>
                <th className="py-2 font-medium">Under both</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {selfImprovement.rows.map((row) => (
                <tr key={`${row.workload}-${row.addr_w}`} className="border-t border-zinc-800">
                  <td className="pr-3 py-2 font-sans text-zinc-300">{row.workload_label}</td>
                  <td className="pr-3 py-2">{row.addr_w}</td>
                  <td className="pr-3 py-2">{row.candidate_cycles}</td>
                  <td className="pr-3 py-2" title={`${row.candidate_wall_us} µs`}>{row.candidate_wall_us_6}</td>
                  <td className="pr-3 py-2">{row.pipelined_k1_cycles}</td>
                  <td className="pr-3 py-2" title={`${row.pipelined_k1_wall_us} µs`}>{row.pipelined_k1_wall_us_6}</td>
                  <td className="pr-3 py-2">{row.n4_full_scan_cycles}</td>
                  <td className="pr-3 py-2" title={`${row.n4_full_scan_wall_us} µs`}>{row.n4_full_scan_wall_us_6}</td>
                  <td className="pr-3 py-2">{row.bit_exact ? "yes" : "no"}</td>
                  <td className="py-2">{row.strictly_under_both ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300">
          Correctness: {selfImprovement.correctness.pass ? "pass" : "fail"}. {selfImprovement.correctness.summary}
        </p>
        <p className="text-sm text-zinc-300">
          Regression: {selfImprovement.regression.pass ? "pass" : "fail"}. {selfImprovement.regression.summary}
        </p>
        <p className={`text-lg font-semibold ${selfImprovement.verdict === "RETAINED" ? "text-emerald-300" : "text-red-300"}`}>
          {selfImprovement.verdict}
        </p>
        <p className="text-sm text-zinc-200">{selfImprovement.reason}</p>
        <p className="text-sm text-zinc-400">{selfImprovement.ledger.reason}</p>
        <p className="text-sm text-zinc-300">
          Replay <span className="font-mono">{selfImprovement.replay.command}</span>
          {" · "}
          check <span className="font-mono">{selfImprovement.replay.check}</span>
        </p>
        <p className="break-all font-mono text-xs text-zinc-400">{selfImprovement.replay.fixture}</p>
      </section>

      <AdaptiveComputeProof />

      <AdaptiveComputeV03Proof />

      <TetrahedralCellSection />

      <section className="border border-zinc-700 rounded-lg p-5 space-y-3">
        <h2 className="text-xl font-semibold">Evidence pack</h2>
        <ul className="text-sm space-y-1 text-zinc-300">
          <li>Baseline performance recorded</li>
          <li>Alternative strategies tested under the same acceptance rule</li>
          <li>Verified improvement retained only when measured and correct</li>
          <li>Reproducible hashes + exact commands</li>
        </ul>
        <pre className="bg-zinc-900 p-3 rounded text-xs overflow-x-auto mt-3">
{`# regenerate
npx tsx scripts/check-scp-all.ts   # hardware track (unwired)
# plant proof path (existing)
# POST /api/level4/verify  or  existing proof export`}
        </pre>
      </section>

      <section className="border border-zinc-700 rounded-lg p-5 space-y-3">
        <h2 className="text-xl font-semibold">Customer-specific experiment</h2>
        <p className="text-sm text-zinc-300">
          Every engagement keeps its own record. A record is traceable to the workload, the code version,
          the configuration, the hardware target, and the measurement conditions. The two records on this page
          are the v0.1.31 reference card above and the v0.1.30 held-out table: seeds 9 and 13,{" "}
          <span className="font-mono">scp4d_hybrid_ff</span>, fixture{" "}
          <span className="font-mono">fixtures/scp/v0130-heldout.json</span>.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          <li>Workload and the number the customer asked to improve.</li>
          <li>Code version and configuration, including which seeds were held out.</li>
          <li>Hardware target. The current image is {card.device}.</li>
          <li>Measurement conditions: place-and-route, Icarus bit-exact checks, and wall time as cycles over median Fmax.</li>
          <li>Power stays {card.power}. A board measurement is not in the record.</li>
        </ul>
      </section>

      <section className="border border-zinc-700 rounded-lg p-5 space-y-3">
        <h2 className="text-xl font-semibold">Evidence exports</h2>
        <p className="text-sm text-zinc-300">
          The customer can inspect the same artifacts this page cites. This page does not add a checkout or a new export format.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          <li>
            <Link href="/workbench/reference-ledger" className={linkClass}>Reference Data Ledger</Link>
            {" "}and <span className="font-mono">fixtures/virtual-chip/ledger.json</span>
          </li>
          <li>
            Versa summary <span className="font-mono">{card.source}</span>
            {" · "}
            held-out table <span className="font-mono">fixtures/scp/v0130-heldout.json</span>
          </li>
          <li>
            Customer proof inspection at{" "}
            <Link href="/workbench/customer-proof" className={linkClass}>/workbench/customer-proof</Link>
            {" "}and the existing read-only export <span className="font-mono">GET /api/v1/customer-proof/{"{id}"}</span>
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

      <section className="border border-emerald-800/50 bg-emerald-950/20 rounded-lg p-5 space-y-4">
        <h2 className="text-xl font-semibold text-emerald-300">Commercial pipeline</h2>
        <p className="text-sm text-zinc-300">
          Customer pays for measurable computational value. Payment follows proof. The
          report above is the inspectable artifact. AI agents do the work: they seek out
          clients, present verifiable opportunities, and conversion happens only after
          agreed proof criteria are met.
        </p>
        <ol className="list-decimal pl-5 text-sm text-zinc-300 space-y-2">
          <li>
            Acquisition qualifies a semiconductor workload locally and hands it to Discover. Nothing is sent. See{" "}
            <Link href="/workbench/opportunity" className={linkClass}>
              Customer opportunity
            </Link>{" "}
            and{" "}
            <Link href="/workbench/acquisition" className={linkClass}>
              Acquisition agent
            </Link>
            .
          </li>
          <li>
            Every engagement gets a customer-specific experiment record. Each result is
            traceable to workload, code version, configuration, hardware target, and
            measurement conditions. The v0.1.30 table above is one such record: held-out
            seeds 9 and 13, <span className="font-mono">scp4d_hybrid_ff</span>, five-seed
            45F median Fmax, cycles over Fmax, fixture{" "}
            <span className="font-mono">fixtures/scp/v0130-heldout.json</span>.
          </li>
          <li>
            Independent evidence verification against pre-registered acceptance criteria.
            Improvement is retained only when it is measured and correctness is preserved.
          </li>
          <li>
            The customer pays after agreed proof criteria (billing after verified
            improvement). The existing offer surface is{" "}
            <Link href="/workbench/offer" className={linkClass}>
              /workbench/offer
            </Link>
            , with the proof-to-payment front door at{" "}
            <Link href="/workbench/journey" className={linkClass}>
              /workbench/journey
            </Link>
            . This page does not add a checkout form or process payments; no live customer
            billing is claimed here.
          </li>
        </ol>
      </section>

      <section className="border border-zinc-700 rounded-lg p-5 space-y-4">
        <h2 className="text-xl font-semibold">Capabilities</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="pr-3 py-2 font-medium">Capability</th>
                <th className="py-2 font-medium">Commercial value / purpose</th>
              </tr>
            </thead>
            <tbody className="text-zinc-300">
              {CAPABILITIES.map((row) => (
                <tr key={row.capability} className="border-t border-zinc-800">
                  <td className="pr-3 py-2 text-zinc-200">{row.capability}</td>
                  <td className="py-2">{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2 rounded-lg border border-amber-900/70 p-5" data-virtual-silicon>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">Aethel Virtual Silicon</h2>
          <p className="rounded bg-amber-900 px-2 py-1 text-xs font-semibold text-amber-100">PROPOSED / NOT YET IMPLEMENTED</p>
        </div>
        <p className="text-sm text-zinc-300">
          A proposed tetrahedral multiscale computational architecture. It is not yet implemented, and it is not a physical chip. Adaptive v4, BarrierNode v1, and 4D-SCP RTL simulation on this page stay separate software-simulation evidence.
        </p>
        <p className="text-sm">
          <Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>
        </p>
        <VirtualSiliconEvidenceEntry />
      </section>

      <LicensingNotice showTrajectory />

      <footer className="text-xs text-zinc-500">
        Boundaries: synthetic/fixture data · Level 4 plant authoritative and unmodified ·
        no silicon or board-power claims · no PHI · no clinical claims · no live customer billing on this page.
        Power needs real board.
      </footer>
    </main>
    </div>
  );
}
