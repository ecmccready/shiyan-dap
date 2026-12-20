import Link from "next/link";
import { BusinessArchitecture, CustomerJourney } from "@/components/ProofToPilot";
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

const stage = "min-w-0 break-words rounded-xl border border-zinc-800 p-4";

/**
 * Front page hero (Commercial Entry). The name SemiconductorDoor is kept so existing checks and imports keep working.
 * The Compute / Silicon reference content that used to open the page now renders lower, inside compute stage 2
 * (SiliconReference below). Nothing was removed.
 */
export default function SemiconductorDoor() {
  return (
    <section id="compute-silicon" data-silicon="compute-silicon" data-front-hero className="scroll-mt-8 space-y-6">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-400">Shiyan DAP · Declare, Assets &amp; Proof</p>
      <div className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl">Compute / Silicon</h1>
        <p className="text-xl text-[#f4f1ea] sm:text-2xl" data-hero-line>Measurable computational improvement, with proof you can check.</p>
      </div>
      <p className="max-w-3xl text-zinc-300">
        Bring a workload and its correctness requirements. Shiyan DAP establishes a baseline, evaluates candidate strategies,
        and packages reproducible results for review.
      </p>
      <p className="max-w-3xl text-sm text-zinc-400">
        Aethel Node is a persistent optimization and evidence system: it turns a declared goal into a bounded run, measures the
        result against a baseline, and retains verified experience for possible reuse.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center" data-hero-actions>
        <Link href="/workbench#run-your-workload" className="inline-flex h-11 items-center justify-center rounded-full bg-emerald-500 px-5 text-sm font-medium text-black hover:bg-emerald-400">
          Run a workload
        </Link>
        <Link href="/assess" className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-600 px-5 text-sm font-medium text-white hover:border-zinc-400">
          Start an assessment
        </Link>
        <Link href="/workbench/proof" className="inline-flex h-11 items-center justify-center px-2 text-sm text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
          See the proof
        </Link>
      </div>
    </section>
  );
}

/** The five-stage commercial path (assessment to pilot or license), shown in the customer path section of the front page. */
export function ComputeJourney() {
  return <CustomerJourney />;
}

/**
 * Compute stage 2 content: the Compute / Silicon reference that previously opened the front page, kept in full.
 * Numbers come from the Versa summary fixture.
 */
export function SiliconReference() {
  return (
    <div id="silicon-reference" data-silicon-reference className="scroll-mt-8 space-y-8">
      <div className="space-y-3">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-400">Semiconductor / FPGA · core · Shiyan DAP · Aethel Node</p>
        <p className="text-lg text-zinc-200">4D-SCP hybrid (v0.1.30 / v0.1.31 Versa).</p>
        <p className="max-w-3xl text-zinc-300" data-moat="software-virtualware-hardware">
          The moat is software → virtualware → hardware.
        </p>
      </div>

      <BusinessArchitecture />

      <div data-reference-card className="space-y-3 rounded-2xl border border-zinc-700 p-5">
        <p className="text-xs uppercase tracking-widest text-emerald-400">Reference implementation</p>
        <h4 className="text-xl font-semibold">v0.1.31 Versa UART image</h4>
        <p className="text-sm text-zinc-400">
          Reduced configuration, ADDR_W 8, cfg_D 256. Not the full 35,438-COMB loop.
          Place-and-route on {summary.device}. This is not a commercial chip claim.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-zinc-500">Median Fmax</dt>
            <dd className="break-words font-mono" title={`${exactFmax} MHz, the unrounded five-seed median`}>{shownFmax} MHz</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">Routing</dt>
            <dd className="break-words font-mono">{routes}/{summary.seeds.length} seeds routed</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">TRELLIS_COMB utilization</dt>
            <dd className="break-words font-mono" title={combAvail > 0 ? `${combUsed}/${combAvail} = ${combRatio}%` : undefined}>
              {combAvail > 0
                ? `${shownPct}% (${combUsed.toLocaleString("en-US")}/${combAvail.toLocaleString("en-US")} TRELLIS_COMB)`
                : "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-zinc-500">Packaged formats</dt>
            <dd className="break-words font-mono">.bit, .spi.bit, .svf</dd>
          </div>
        </dl>
        <p className="text-sm text-zinc-300">
          Not yet physically validated. Place-and-route results. Icarus checks on this image are bit-exact. Status: bitstream ready, awaiting physical board.
        </p>
        <p className="text-sm text-zinc-300">Power: {summary.power}.</p>
        <p className="text-xs text-zinc-500">
          Displayed median is {shownFmax} MHz, rounded to two decimal places from the measured {exactFmax} MHz in fixtures/scp/versa-bitstream/summary.json. Displayed utilization is {shownPct}%, rounded to one decimal place from {combUsed.toLocaleString("en-US")}/{combAvail.toLocaleString("en-US")} TRELLIS_COMB. The exact values are also on the ledger.
        </p>
        <p className="text-sm text-zinc-400">
          Status: reference (routed + simulated), physical verification pending. Measurement merge{" "}
          <a className="text-emerald-400 underline" href="https://github.com/ecmccready/shiyan-dap/pull/31">PR #31</a>
          {" "}and route{" "}
          <a className="text-emerald-400 underline" href="https://github.com/ecmccready/shiyan-dap/pull/30">PR #30</a>.
          Ledger: <Link className="text-emerald-400 underline" href="/workbench/reference-ledger">Reference Data Ledger</Link>.
        </p>
      </div>

      <ol aria-label="Software, virtualware, and hardware" className="grid list-none gap-3 p-0 sm:grid-cols-3">
        <li className={stage}>
          <p className="font-mono text-xs text-emerald-400">Software</p>
          <p className="mt-2 text-sm text-zinc-300">
            The 4D-SCP hybrid v0.1.30 software model is in this repository (<span className="font-mono">scp4d_hybrid_ff</span>).
            Its measured table is on Computational Improvement Proof. 4D-SCP stays unwired from production routes.
          </p>
        </li>
        <li className={stage}>
          <p className="font-mono text-xs text-emerald-400">Virtualware</p>
          <p className="mt-2 text-sm text-zinc-300">
            The virtual chip is bit-exact simulated RTL plus a routed place-and-route on the pinned toolchain.
            The extract is <span className="font-mono">fixtures/<wbr />virtual-chip/<wbr />ledger.json</span>.
            That record is not a physical board measurement.
          </p>
        </li>
        <li className={stage}>
          <p className="font-mono text-xs text-emerald-400">Hardware</p>
          <p className="mt-2 text-sm text-zinc-300">
            The v0.1.31 Versa image is an FPGA bitstream for {summary.device}. Status: bitstream ready, awaiting physical board.
            Not yet physically validated. There is no path from an arbitrary RTL upload to an optimized-chip promise.
          </p>
        </li>
      </ol>

      <div className="flex flex-wrap items-center gap-4">
        <Link href="/assess" className="inline-flex h-11 items-center rounded-full bg-emerald-500 px-5 text-sm font-medium text-black">
          Run a workload assessment
        </Link>
        <Link href="/workbench/compute-proof" className="text-sm text-emerald-400 underline">
          Computational Improvement Proof
        </Link>
        <p className="text-sm text-zinc-500">Stage 01 Discover starts the engineering journey. The proof page holds the measured table.</p>
        <Link href="/workbench/offer" className="text-sm text-emerald-400 underline">
          Workload offer
        </Link>
        <Link href="/workbench/pilot" className="text-sm text-emerald-400 underline">
          30-day Proof-to-Pilot
        </Link>
      </div>



      <p className="text-sm text-zinc-500">
        4D-SCP owns representations and operations. Aethel Node orchestrates. Shiyan DAP records and evaluates. 4D-SCP stays unwired from production routes.
      </p>
      <p className="text-sm text-zinc-500">
        <a className="text-emerald-400 underline" href="#measured-improvement">Measured improvement</a>
        . Measured silicon evidence feeds robotics policy evaluation. That feed is a design rule.
      </p>

      <div>
        <h4 className="text-lg font-semibold">Engineering problem</h4>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Question</th>
                <th className="py-2 font-medium">Work</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {MAP.map(([q, a]) => (
                <tr key={q} className="border-t border-zinc-800">
                  <td className="py-2 pr-4">{q}</td>
                  <td className="py-2">{a}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h4 className="text-lg font-semibold">From workload to proof package</h4>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
          {STEPS.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>
    </div>
  );
}
