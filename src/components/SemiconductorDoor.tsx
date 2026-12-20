import Link from "next/link";
import { BusinessArchitecture, CustomerJourney } from "@/components/ProofToPilot";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import summary from "../../fixtures/scp/versa-bitstream/summary.json";

const MAP = [
  ["Can my workload be improved?", "Workload characterization"],
  ["What is my current performance?", "Baseline measurement"],
  ["What can be optimized?", "4D-SCP exploration"],
  ["Can it map to FPGA?", "Synthesis and place-and-route workflow"],
  ["Does the implementation work?", "Bit-exact and hardware validation"],
  ["Can I reproduce the result?", "Versioned evidence and artifacts"],
] as const;

const STEPS = [
  "Bring a workload",
  "Establish baseline",
  "Run optimization",
  "Generate implementation evidence",
  "Validate on hardware",
  "Deliver the proof package",
] as const;

const combUsed = summary.seeds[0]?.trellis_comb.used ?? 0;
const combAvail = summary.seeds[0]?.trellis_comb.available ?? 0;
const combRatio = combAvail > 0 ? (combUsed / combAvail) * 100 : 0;
const shownPct = combAvail > 0 ? combRatio.toFixed(1) : "";
const routes = summary.seeds.filter((s) => s.exit_code === 0).length;
const exactFmax = summary.fmax_mhz_median;
const shownFmax = exactFmax.toFixed(2);

const stageCard = "min-w-0 break-words rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5";

/**
 * Front page hero (Commercial Entry).
 * Explicitly separates CPU_LIVE commercial execution from SIMULATION_ONLY virtual silicon design.
 */
export default function SemiconductorDoor() {
  return (
    <section id="compute-silicon" data-silicon="compute-silicon" data-front-hero className="scroll-mt-8 space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8b96a6]">
          Shiyan DAP · Declare, Assets &amp; Proof
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/12 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2dd4bf]" aria-hidden="true" />
          CPU_LIVE COMMERCIAL SUBSTRATE
        </span>
        <span className="inline-flex items-center rounded-full border border-white/[0.1] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
          VIRTUAL SILICON · SIMULATION_ONLY
        </span>
      </div>

      <div className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight text-[#f3f5f8] sm:text-6xl">
          Compute / Silicon
        </h1>
        <p className="max-w-3xl text-xl font-normal leading-snug text-[#f3f5f8] sm:text-2xl" data-hero-line>
          Measurable computational improvement, with proof you can check.
        </p>
        <p className="max-w-3xl text-base leading-relaxed text-[#b6c0ce]">
          Bring your workload, design your virtual chip, prove your architecture, and improve it recursively around one
          measure: <span className="text-[#f3f5f8]">Verified useful outcomes / Total compute cost</span>.
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-[#9aa6b8]">
          Powered by <span className="text-[#f3f5f8]">Aethel Node</span> — our recursively improving engine across live
          CPU execution, our Virtual Silicon Foundry, and a Reusable Design Network for enterprises, independent
          designers, and researchers. No physical board prerequisite. No manufacturing prerequisite.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center" data-hero-actions>
        <Link
          href="/workbench#run-your-workload"
          className="inline-flex h-11 items-center justify-center rounded-full bg-[#2dd4bf] px-6 text-sm font-medium text-[#061311] transition-colors hover:bg-[#5eead4]"
        >
          Run a workload
        </Link>
        <Link
          href="/assess"
          className="inline-flex h-11 items-center justify-center rounded-full border border-white/[0.14] bg-[#11151c] px-6 text-sm font-medium text-[#f3f5f8] transition-colors hover:border-white/[0.28] hover:bg-[#161c25]"
        >
          Start an assessment
        </Link>
        <Link
          href="/workbench/proof"
          className="inline-flex h-11 items-center justify-center px-3 text-sm text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]"
        >
          See the proof
        </Link>
        <Link
          href="/workbench/compute-proof"
          className="inline-flex h-11 items-center justify-center px-3 text-sm text-[#b6c0ce] underline underline-offset-4 transition-colors hover:text-[#f3f5f8]"
        >
          Compute proof ledger
        </Link>
      </div>

      {/* Executive architecture strip: explicit status honesty at a glance */}
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
        <div className="bg-[#11151c] p-4">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Live execution</dt>
          <dd className="mt-1.5 font-mono text-sm text-[#2dd4bf]">CPU_LIVE</dd>
          <dd className="mt-1 text-xs text-[#8b96a6]">Sole live customer substrate</dd>
        </div>
        <div className="bg-[#11151c] p-4">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Core measure</dt>
          <dd className="mt-1.5 font-mono text-sm text-[#f3f5f8]">Outcomes / Cost</dd>
          <dd className="mt-1 text-xs text-[#8b96a6]">Verified runs per CPU cost</dd>
        </div>
        <div className="bg-[#11151c] p-4">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Virtual silicon</dt>
          <dd className="mt-1.5 font-mono text-sm text-[#b6c0ce]">SIMULATION_ONLY</dd>
          <dd className="mt-1 text-xs text-[#8b96a6]">Zero physical-board prereq</dd>
        </div>
        <div className="bg-[#11151c] p-4">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Physical hardware</dt>
          <dd className="mt-1.5 font-mono text-sm text-[#b6c0ce]">NOT_ESTABLISHED</dd>
          <dd className="mt-1 text-xs text-[#8b96a6]">Board remains needs real board</dd>
        </div>
      </dl>
    </section>
  );
}

/** The five-stage commercial path (assessment to pilot or license), shown in the customer path section of the front page. */
export function ComputeJourney() {
  return <CustomerJourney />;
}

/**
 * Compute stage 2 content: the Compute / Silicon reference kept in full, with progressive disclosure
 * for deep technical details and explicit SIMULATION_ONLY / non-physical-board framing.
 */
export function SiliconReference() {
  return (
    <div id="silicon-reference" data-silicon-reference className="scroll-mt-8 space-y-6">
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
          Semiconductor / FPGA · core · Shiyan DAP · Aethel Node
        </p>
        <p className="text-lg font-medium text-[#f3f5f8]">4D-SCP hybrid (v0.1.30 / v0.1.31 Versa).</p>
        <p className="max-w-3xl text-sm text-[#b6c0ce]" data-moat="software-virtualware-hardware">
          The moat is software → virtualware → hardware.
        </p>
      </div>

      {/* Executive summary of the routed simulation reference */}
      <div data-reference-card className="space-y-5 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8b96a6]">
              Simulation &amp; Place-and-Route Reference
            </p>
            <h4 className="mt-1 text-lg font-semibold text-[#f3f5f8]">v0.1.31 Versa UART image</h4>
          </div>
          <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
            SIMULATION + P&amp;R ONLY · NOT PHYSICALLY VALIDATED
          </span>
        </div>

        <p className="text-sm text-[#b6c0ce]">
          Reduced configuration, ADDR_W 8, cfg_D 256. Not the full 35,438-COMB loop.
          Place-and-route on {summary.device}. This is not a commercial chip claim.
        </p>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
          <div className="bg-[#11151c] p-3.5">
            <dt className="text-[11px] uppercase tracking-wider text-[#8b96a6]">Median Fmax</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]" title={`${exactFmax} MHz, the unrounded five-seed median`}>
              {shownFmax} MHz
            </dd>
          </div>
          <div className="bg-[#11151c] p-3.5">
            <dt className="text-[11px] uppercase tracking-wider text-[#8b96a6]">Routing</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{routes}/{summary.seeds.length} seeds routed</dd>
          </div>
          <div className="bg-[#11151c] p-3.5">
            <dt className="text-[11px] uppercase tracking-wider text-[#8b96a6]">TRELLIS_COMB</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]" title={combAvail > 0 ? `${combUsed}/${combAvail} = ${combRatio}%` : undefined}>
              {combAvail > 0
                ? `${shownPct}% (${combUsed.toLocaleString("en-US")}/${combAvail.toLocaleString("en-US")})`
                : "—"}
            </dd>
          </div>
          <div className="bg-[#11151c] p-3.5">
            <dt className="text-[11px] uppercase tracking-wider text-[#8b96a6]">Packaged formats</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">.bit, .spi.bit, .svf</dd>
          </div>
        </dl>

        <p className="text-sm text-[#b6c0ce]">
          Not yet physically validated. Place-and-route results. Icarus checks on this image are bit-exact. Status: bitstream ready, awaiting physical board. Power: {summary.power}.
        </p>

        <CalmDisclosure
          title="Reference fixture notes, toolchain provenance & architecture breakdown"
          meta="fixtures/scp/versa-bitstream/summary.json"
          badge="SIMULATION_ONLY"
          tone="simulation"
        >
          <div className="space-y-6">
            <BusinessArchitecture />

            <div className="space-y-2 text-xs text-[#8b96a6]">
              <p>
                Displayed median is {shownFmax} MHz, rounded to two decimal places from the measured {exactFmax} MHz in fixtures/scp/versa-bitstream/summary.json. Displayed utilization is {shownPct}%, rounded to one decimal place from {combUsed.toLocaleString("en-US")}/{combAvail.toLocaleString("en-US")} TRELLIS_COMB. The exact values are also on the ledger.
              </p>
              <p className="text-[#b6c0ce]">
                Status: reference (routed + simulated), physical verification pending. Measurement merge{" "}
                <a className="text-[#2dd4bf] underline underline-offset-4" href="https://github.com/ecmccready/shiyan-dap/pull/31">PR #31</a>
                {" "}and route{" "}
                <a className="text-[#2dd4bf] underline underline-offset-4" href="https://github.com/ecmccready/shiyan-dap/pull/30">PR #30</a>.
                Ledger: <Link className="text-[#2dd4bf] underline underline-offset-4" href="/workbench/reference-ledger">Reference Data Ledger</Link>.
              </p>
            </div>

            <ol aria-label="Software, virtualware, and hardware" className="grid list-none gap-3 p-0 sm:grid-cols-3">
              <li className={stageCard}>
                <p className="font-mono text-xs text-[#2dd4bf]">Software</p>
                <p className="mt-2 text-sm text-[#b6c0ce]">
                  The 4D-SCP hybrid v0.1.30 software model is in this repository (<span className="font-mono text-[#f3f5f8]">scp4d_hybrid_ff</span>).
                  Its measured table is on Computational Improvement Proof. 4D-SCP stays unwired from production routes.
                </p>
              </li>
              <li className={stageCard}>
                <p className="font-mono text-xs text-[#b6c0ce]">Virtualware</p>
                <p className="mt-2 text-sm text-[#b6c0ce]">
                  The virtual chip is bit-exact simulated RTL plus a routed place-and-route on the pinned toolchain.
                  The extract is <span className="font-mono text-[#f3f5f8]">fixtures/<wbr />virtual-chip/<wbr />ledger.json</span>.
                  That record is not a physical board measurement.
                </p>
              </li>
              <li className={stageCard}>
                <p className="font-mono text-xs text-[#8b96a6]">Hardware</p>
                <p className="mt-2 text-sm text-[#b6c0ce]">
                  The v0.1.31 Versa image is an FPGA bitstream for {summary.device}. Status: bitstream ready, awaiting physical board.
                  Not yet physically validated. There is no path from an arbitrary RTL upload to an optimized-chip promise.
                </p>
              </li>
            </ol>

            <div className="space-y-4 border-t border-white/[0.08] pt-5">
              <div>
                <h4 className="text-sm font-semibold text-[#f3f5f8]">Engineering problem mapping</h4>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wider text-[#8b96a6]">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Question</th>
                        <th className="py-2 font-medium">Work</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {MAP.map(([q, a]) => (
                        <tr key={q} className="border-t border-white/[0.06]">
                          <td className="py-2 pr-4 text-[#f3f5f8]">{q}</td>
                          <td className="py-2">{a}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[#f3f5f8]">From workload to proof package</h4>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[#b6c0ce]">
                  {STEPS.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </div>
            </div>
          </div>
        </CalmDisclosure>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Link
          href="/assess"
          className="inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 text-sm font-medium text-[#061311] transition-colors hover:bg-[#5eead4]"
        >
          Run a workload assessment
        </Link>
        <Link href="/workbench/compute-proof" className="text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
          Computational Improvement Proof
        </Link>
        <Link href="/workbench/offer" className="text-[#b6c0ce] underline underline-offset-4 hover:text-[#f3f5f8]">
          Workload offer
        </Link>
        <Link href="/workbench/pilot" className="text-[#b6c0ce] underline underline-offset-4 hover:text-[#f3f5f8]">
          30-day Proof-to-Pilot
        </Link>
      </div>

      <p className="text-xs text-[#8b96a6]">
        4D-SCP owns representations and operations. Aethel Node orchestrates. Shiyan DAP records and evaluates. 4D-SCP stays unwired from production routes.{" "}
        <a className="text-[#b6c0ce] underline underline-offset-4 hover:text-[#f3f5f8]" href="#measured-improvement">Measured improvement</a>.
        Measured silicon evidence feeds robotics policy evaluation. That feed is a design rule.
      </p>
    </div>
  );
}
