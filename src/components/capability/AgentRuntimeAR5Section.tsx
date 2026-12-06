/**
 * AR-5 — Real Resource Dispatch. The pre-registered AR-5 experiment: real, bounded, verifiable jobs dispatched to CPU
 * allocations on the bot's own machine, adaptive selection (calibration cost included) against every fixed allocation,
 * per-job and total measured cost, orchestration overhead, the bootstrap CI, verification, `.self()` memory and probes,
 * the verdict, and caveats. Every number comes from src/components/capability/agent-runtime-ar5-data.ts, generated from the
 * AR-5 fixtures; npm run check:agent-runtime-ar5 regenerates and compares it. No GPU is present on the machine; no GPU number
 * is shown. General-purpose CPU dispatch, not 4D-SCP hardware.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR5_VIEW } from "./agent-runtime-ar5-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const f4 = (value: number) => value.toFixed(4);
const ARMS = [
  { key: "adaptive", label: "Adaptive (Workspace A)" },
  { key: "inline", label: "Fixed inline" },
  { key: "w1", label: "Fixed 1 worker" },
  { key: "w4", label: "Fixed 4 workers" },
  { key: "w8", label: "Fixed 8 workers" },
] as const;
const PHASES = ["decision", "memoryRead", "prepare", "spawn", "dispatch", "compute", "collect", "terminate", "combine", "verify", "memoryWrite", "failedAttempts"] as const;

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR5Section() {
  const v = AR5_VIEW;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar5" data-agent-runtime-ar5={v.verdict}>
      <section className="space-y-3" id="ar5-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-5 — Real Resource Dispatch</p>
        <h2 className="text-3xl font-bold tracking-tight">Does adaptive resource selection beat the best fixed allocation on real jobs?</h2>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar5-verdict-badge>
          AR-5 verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar5-statement>
          Over {v.rounds} measured rounds of {v.suite.length} real jobs, the adaptive arm&apos;s measured trials cost {f4(v.totals.adaptive)}, below the best fixed allocation ({v.best}, {f4(v.bestTotal)}) by {f4(v.marginBeforeCalibration)}. Its pre-registered calibration cost {f4(v.calibration.cost)} is charged to it, so its total is {f4(v.adaptiveTotal)}: margin {f4(v.margin)}; bootstrap 95% CI [{f4(v.ci[0])}, {f4(v.ci[1])}]. {v.reason}.
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar5-honest>{v.honest}</p>
        <p className="text-sm text-zinc-400" data-ar5-hardware-note>{v.hardware}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before calibration or any test trial)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Calibration sha256 (committed before any test trial)</dt><dd className="break-all font-mono">{v.calibrationSha256}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-5.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Seal / calibration / run commits</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.calibration} / {v.commits.run}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar5-machine" data-ar5-inventory>
        <h3 className="text-xl font-semibold">Machine inventory (the bot&apos;s own machine)</h3>
        <ul className="space-y-1 text-sm text-zinc-300">
          <li>CPU: {v.inventory.cpu}; {v.inventory.logical} logical cores, {v.inventory.physical} physical ({v.inventory.threadsPerCore} thread per core); virtualized: {v.inventory.hypervisor}.</li>
          <li>RAM: {v.inventory.ramGiB} GiB total, {v.inventory.availableGiB} GiB available at the run; OS: {v.inventory.os}; Node {v.inventory.node}.</li>
          <li className="font-semibold text-rose-200" data-ar5-gpu>GPU: {v.inventory.gpuUsable ? "present" : "none usable"}. {v.inventory.gpuStatement}. Loader libraries only: {v.inventory.gpuLoaders.join(", ") || "none"}.</li>
          <li>{v.gpuDeclaration}</li>
        </ul>
      </section>

      <section className="space-y-3" id="ar5-suite" data-ar5-suite>
        <h3 className="text-xl font-semibold">Workload suite and allocations</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Job</th><th className={cell}>Kernel</th><th className={cell}>Size</th><th className={cell}>Regime</th><th className={cell}>Seeds</th></tr></thead>
            <tbody>{v.suite.map((job) => <tr key={job.id}><td className={`${cell} font-mono`}>{job.id}</td><td className={cell}>{job.kind}</td><td className={cell}>{job.size}</td><td className={cell}>{job.regime}</td><td className={`${cell} font-mono`}>{job.seeds.join(", ")}</td></tr>)}</tbody>
          </table>
        </div>
        <ul className="list-disc pl-5 text-sm text-zinc-300">{v.allocations.map((a) => <li key={a.id}><span className="font-mono">{a.id}</span>: {a.label}</li>)}</ul>
        <p className="text-xs text-zinc-500">{v.rules.price}</p>
        <p className="text-xs text-zinc-500">Seeds: {v.seeds.test} test (incl. order seed {v.seeds.order} and bootstrap seed {v.seeds.bootstrap}), {v.seeds.calibration} calibration, {v.seeds.smoke} smoke. {v.seeds.rule}.</p>
      </section>

      <section className="space-y-3" id="ar5-comparison" data-ar5-comparison>
        <h3 className="text-xl font-semibold">Measured cost: adaptive vs every fixed allocation</h3>
        <p className="text-sm text-zinc-400">Sum over the {v.rounds} measured rounds (warmup round excluded) of each trial&apos;s measured cost (wall-clock x price proxy, every phase included). The adaptive column&apos;s choices are listed per round.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Job</th>{ARMS.map((a) => <th key={a.key} className={cell}>{a.label}</th>)}<th className={cell}>Adaptive choice by round</th></tr></thead>
            <tbody>
              {v.perJob.map((row) => (
                <tr key={row.job}><td className={`${cell} font-mono`}>{row.job}</td>{ARMS.map((a) => <td key={a.key} className={cell}>{f4(row.totals[a.key])}</td>)}<td className={`${cell} font-mono`}>{row.choices.join(" ")}</td></tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Measured trials</td>{ARMS.map((a) => <td key={a.key} className={cell}>{f4(v.totals[a.key])}</td>)}<td className={cell} /></tr>
              <tr><td className={cell}>Calibration (learning) cost</td><td className={cell}>{f4(v.calibration.cost)}</td><td className={cell} colSpan={5}>{v.calibration.trials} calibration trials on {v.calibrationJobs} separate jobs, warmups included; all verified: {v.calibration.verified ? "yes" : "no"}</td></tr>
              <tr className="font-semibold"><td className={cell}>Primary total</td><td className={cell}>{f4(v.adaptiveTotal)}</td>{ARMS.slice(1).map((a) => <td key={a.key} className={cell}>{f4(v.totals[a.key])}</td>)}<td className={cell} /></tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-ar5-ci>Best fixed: {v.best} ({f4(v.bestTotal)}). Margin (best fixed - adaptive, calibration included): {f4(v.margin)}. Paired bootstrap over {v.cells} (job, round) cells, B = {v.resamples.toLocaleString("en-US")}: 95% CI [{f4(v.ci[0])}, {f4(v.ci[1])}]. Noise rule: mean foreign load {v.noise.mean} cores, max {v.noise.max}: {v.noise.pass ? "passed" : "failed"}.</p>
        <p className="text-xs text-zinc-500">Secondary (no verdict). Pure wall-clock seconds: adaptive {f4(v.wallTotals.adaptive)} (+ calibration = {f4(v.adaptiveWallTotal)}), inline {f4(v.wallTotals.inline)}, w1 {f4(v.wallTotals.w1)}, w4 {f4(v.wallTotals.w4)}, w8 {f4(v.wallTotals.w8)}. Core-seconds: adaptive {f4(v.coreSecondTotals.adaptive)} (+ calibration = {f4(v.adaptiveCoreSecondTotal)}), inline {f4(v.coreSecondTotals.inline)}, w1 {f4(v.coreSecondTotals.w1)}, w4 {f4(v.coreSecondTotals.w4)}, w8 {f4(v.coreSecondTotals.w8)}.</p>
      </section>

      <section className="space-y-3" id="ar5-overhead" data-ar5-overhead>
        <h3 className="text-xl font-semibold">Orchestration and measurement overhead (wall-clock seconds, measured trials)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Phase</th>{v.overhead.map((row) => <th key={row.arm} className={cell}>{row.arm}</th>)}</tr></thead>
            <tbody>{PHASES.map((phase) => <tr key={phase}><td className={`${cell} font-mono`}>{phase}</td>{v.overhead.map((row) => <td key={row.arm} className={cell}>{f4((row as Record<string, number | string>)[phase] as number)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Timer cost {v.timerNs} ns per process.hrtime.bigint() call (already inside every wall-clock). Memory budget {v.memoryBudgetGiB} GiB; calibrated per-worker memory overhead {v.calibration.workerOverheadMiB} MiB.</p>
      </section>

      <section className="space-y-3" id="ar5-verification" data-ar5-probes>
        <h3 className="text-xl font-semibold">Verification, `.self()` memory, probes</h3>
        <p className="text-sm text-zinc-300">Trials recorded {v.verification.trials} (measured {v.verification.measured}); completed and bit-exact against the independent reference {v.verification.okVerified}; every measured trial completed: {v.complete ? "yes" : "no"}; every output verified: {v.allVerified ? "yes" : "no"}.</p>
        <p className="text-sm text-zinc-300">`.self()` memory (adaptive arm): {v.memory.writes} verified outcomes written, {v.memory.writeRefused} writes refused, {v.memory.recalls} recalls, {v.memory.recallRefused} recalls refused.</p>
        <ul className="text-xs text-zinc-300">{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "behaved as declared" : "FAILED"}: {item.detail}</li>)}</ul>
      </section>

      <section className="space-y-3" id="ar5-caveats">
        <h3 className="text-xl font-semibold">Caveats and post-run notes</h3>
        <ul className="list-disc pl-5 text-sm text-amber-100" data-ar5-caveat>{v.caveats.map((item) => <li key={item}>{item}</li>)}</ul>
        <div className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar5-notes>
          <p className="text-zinc-300">Post-run notes (written after the run commit; no sealed file changed)</p>
          <ul className="mt-1">{v.postRunNotes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> ({item.found}): {item.note}</li>)}</ul>
        </div>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar5-rules>
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules and smoke-test disclosure</summary>
          <p className="mt-2">{v.rules.policy}</p><p className="mt-2">{v.rules.work}</p><p className="mt-2">{v.rules.budget}</p><p className="mt-2">{v.rules.bound}</p><p className="mt-2">{v.rules.measurement}</p>
          <p className="mt-2">{v.rules.noise}</p><p className="mt-2">{v.rules.calibration}</p><p className="mt-2">{v.rules.memory}</p><p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.probes}</p>
          <p className="mt-2" data-ar5-smoke>{v.rules.smoke}</p>
        </details>
      </section>

      <section className="space-y-2" id="ar5-constraints" data-ar5-strategic>
        <h3 className="text-xl font-semibold">Strategic constraints (unchanged)</h3>
        <p className="text-sm text-zinc-300">{v.strategic}</p>
        <p className="text-xs text-zinc-500">{SCP_STUB_LABEL}</p>
        <p className="text-sm text-zinc-400">
          Back into the pipeline: <Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>
        </p>
      </section>
    </div>
  );
}
