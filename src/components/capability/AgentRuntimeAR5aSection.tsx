/**
 * AR-5 Amendment A (AR-5a). Beneath the unchanged AR-5 (NOT MET) section: the same adaptive dispatch over a longer,
 * pre-declared deployment (R rounds derived from the AR-5 rounds), a fresh calibration charged in full, the cumulative cost
 * curve and observed break-even round, totals per arm, whether the calibration was repaid, the per-round bootstrap CI, the
 * verdict, and caveats. Every number comes from src/components/capability/agent-runtime-ar5a-data.ts, generated from the
 * AR-5a fixtures; npm run check:agent-runtime-ar5a regenerates and compares it. No GPU is present; no GPU number is shown.
 * General-purpose CPU dispatch, not 4D-SCP hardware.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR5A_VIEW } from "./agent-runtime-ar5a-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const f4 = (value: number) => value.toFixed(4);
const ARMS = [
  { key: "adaptive", label: "Adaptive (Workspace A)", color: "#34d399" },
  { key: "inline", label: "Fixed inline", color: "#a1a1aa" },
  { key: "w1", label: "Fixed 1 worker", color: "#71717a" },
  { key: "w4", label: "Fixed 4 workers", color: "#60a5fa" },
  { key: "w8", label: "Fixed 8 workers", color: "#f472b6" },
] as const;
const PHASES = ["decision", "memoryRead", "prepare", "spawn", "dispatch", "compute", "collect", "terminate", "combine", "verify", "memoryWrite", "failedAttempts"] as const;

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

function CumulativeChart() {
  const v = AR5A_VIEW;
  const width = 640, height = 260, left = 48, bottom = 28, top = 10, right = 10;
  const maxY = Math.max(...v.cumulative.map((row) => Math.max(row.adaptive, row.inline, row.w1, row.w4, row.w8)));
  const x = (round: number) => left + ((width - left - right) * round) / v.rounds;
  const y = (value: number) => top + (height - top - bottom) * (1 - value / maxY);
  const start = (key: string) => (key === "adaptive" ? v.calibration.cost : 0);
  const points = (key: (typeof ARMS)[number]["key"]) => [`${x(0)},${y(start(key))}`, ...v.cumulative.map((row) => `${x(row.round)},${y(row[key])}`)].join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-3xl rounded border border-zinc-800 bg-zinc-950" role="img" aria-label="Cumulative measured cost by round, adaptive including its calibration, and every fixed allocation">
      <line x1={left} y1={y(0)} x2={width - right} y2={y(0)} stroke="#3f3f46" />
      <line x1={left} y1={top} x2={left} y2={y(0)} stroke="#3f3f46" />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => <text key={t} x={left - 4} y={y(maxY * t) + 3} fontSize="9" fill="#a1a1aa" textAnchor="end">{(maxY * t).toFixed(0)}</text>)}
      {[0, Math.round(v.rounds / 2), v.rounds].map((r) => <text key={r} x={x(r)} y={height - 10} fontSize="9" fill="#a1a1aa" textAnchor="middle">{r}</text>)}
      {v.breakEvenRound !== null ? <line x1={x(v.breakEvenRound)} y1={top} x2={x(v.breakEvenRound)} y2={y(0)} stroke="#fbbf24" strokeDasharray="4 3" /> : null}
      {ARMS.map((a) => <polyline key={a.key} points={points(a.key)} fill="none" stroke={a.color} strokeWidth={a.key === "adaptive" || a.key === v.best ? 2 : 1} />)}
    </svg>
  );
}

export function AgentRuntimeAR5aSection() {
  const v = AR5A_VIEW;
  const d = v.derivation;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar5a" data-agent-runtime-ar5a={v.verdict}>
      <section className="space-y-3" id="ar5a-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-5 Amendment A — calibration repayment over a longer deployment</p>
        <h2 className="text-3xl font-bold tracking-tight">Does the AR-5 calibration pay for itself over {v.rounds} repeated rounds?</h2>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar5a-verdict-badge>
          AR-5a verdict: {v.verdict}
        </p>
        <p className="text-sm text-zinc-400" data-ar5a-history>AR-5 above stays {v.amends.verdict} (preregistration {v.amends.preregistrationHash.slice(0, 12)}…, fixture {v.amends.fixture_sha256.slice(0, 12)}…); this amendment is a separate, separately sealed test.</p>
        <p className="text-zinc-200" data-ar5a-statement>
          Over {v.rounds} measured rounds of the {v.suite.length} AR-5 workloads (fresh inputs every round), the adaptive arm&apos;s timed trials cost {f4(v.totals.adaptive)} against the best fixed allocation ({v.best}) {f4(v.bestTotal)}: a timed saving of {f4(v.timedSaving)} ({f4(v.meanRoundSaving)} per round). Its fresh calibration cost {f4(v.calibration.cost)}, charged in full, so its total is {f4(v.adaptiveTotal)}; margin {f4(v.margin)}. Calibration repaid: <span className="font-semibold" data-ar5a-repaid>{v.repaid ? "yes" : "no"}</span>. Observed break-even round: <span className="font-semibold" data-ar5a-break-even>{v.breakEvenRound === null ? "none" : `${v.breakEvenRound}${v.breakEvenHolds ? " (stays below through the last round)" : " (does not stay below)"}`}</span>. {v.reason}.
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar5a-honest>{v.honest}</p>
        <p className="text-sm text-zinc-400" data-ar5a-hardware-note>{v.hardware}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before the calibration or any test trial)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fresh calibration sha256 (committed before any test trial)</dt><dd className="break-all font-mono">{v.calibrationSha256}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-5a.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Seal / calibration / run commits</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.calibration} / {v.commits.run}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar5a-derivation" data-ar5a-derivation>
        <h3 className="text-xl font-semibold">Round count R = {d.R}, derived from the AR-5 rounds before any AR-5a run</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">
          <li>AR-5 per-round timed saving (best fixed w4 - adaptive), rounds 1-10: {d.perRoundSaving.map((x) => x.toFixed(4)).join(", ")}.</li>
          <li>s = {f4(d.s)} per round (sd {f4(d.sd)}); bootstrap 95% interval of the mean [{f4(d.sLo)}, {f4(d.sHi)}], s_lo = {f4(d.sLo)}.</li>
          <li>C (AR-5 calibration) = {f4(d.C)}; break-even C / s = {d.breakEvenAtS.toFixed(1)} rounds, C / s_lo = {d.breakEvenAtSLo.toFixed(1)} rounds.</li>
          <li>R = ceil(f x C / s_lo) with f = {d.f}: {d.uncapped}; wall-clock cap {d.cap} rounds ({d.budget} s budget / {d.predictedRoundWall.toFixed(1)} s predicted per round, minus the warmup); cap binds: {d.capBinds ? "yes" : "no"}.</li>
          <li>Predicted before the run (not a result): gap {f4(d.predictedGapAtS)} at s, {f4(d.predictedGapAtSLo)} at s_lo, approximate CI half-width {f4(d.predictedHalfWidth)}. {d.statement}</li>
        </ul>
        <p className="text-xs text-zinc-500">{d.rule}</p>
        <p className="text-xs text-zinc-500">{d.justification}</p>
        <p className="text-xs text-zinc-500">{v.rules.amortization}</p>
      </section>

      <section className="space-y-3" id="ar5a-machine" data-ar5a-inventory>
        <h3 className="text-xl font-semibold">Machine inventory (fresh)</h3>
        <ul className="space-y-1 text-sm text-zinc-300">
          <li>CPU: {v.inventory.cpu}; {v.inventory.logical} logical cores, {v.inventory.physical} physical; virtualized: {v.inventory.hypervisor}; RAM {v.inventory.ramGiB} GiB; Node {v.inventory.node}.</li>
          <li className="font-semibold text-rose-200" data-ar5a-gpu>GPU: {v.inventory.gpuUsable ? "present" : "none usable"}. {v.inventory.gpuStatement}. Loader libraries only: {v.inventory.gpuLoaders.join(", ") || "none"}. Vulkan ICD directories: {Object.entries(v.inventory.vulkanIcdEntries).map(([dir, entries]) => `${dir} ${entries === null ? "absent" : entries.length === 0 ? "empty" : entries.join(", ")}`).join("; ")}.</li>
          <li>{v.gpuDeclaration}</li>
        </ul>
      </section>

      <section className="space-y-3" id="ar5a-curve" data-ar5a-curve>
        <h3 className="text-xl font-semibold">Cumulative measured cost by round (adaptive starts at its calibration cost)</h3>
        <CumulativeChart />
        <p className="text-xs text-zinc-400">{ARMS.map((a) => <span key={a.key} className="mr-3"><span style={{ color: a.color }}>━</span> {a.label}</span>)}{v.breakEvenRound !== null ? <span className="text-amber-300">┆ break-even round {v.breakEvenRound}</span> : null}</p>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar5a-cumulative-table>
          <summary className="cursor-pointer text-zinc-300">Cumulative cost table (every round)</summary>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-left text-xs text-zinc-300">
              <thead><tr className="text-zinc-500"><th className={cell}>Round</th>{ARMS.map((a) => <th key={a.key} className={cell}>{a.key === "adaptive" ? "Adaptive + calibration" : a.label}</th>)}<th className={cell}>Round gap (best fixed - adaptive)</th></tr></thead>
              <tbody>{v.cumulative.map((row, k) => <tr key={row.round}><td className={cell}>{row.round}</td>{ARMS.map((a) => <td key={a.key} className={cell}>{f4(row[a.key])}</td>)}<td className={cell}>{f4(v.perRoundGap[k]!)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="space-y-3" id="ar5a-comparison" data-ar5a-comparison>
        <h3 className="text-xl font-semibold">Totals per arm over the {v.rounds} measured rounds</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Workload</th>{ARMS.map((a) => <th key={a.key} className={cell}>{a.label}</th>)}<th className={cell}>Adaptive choices (count; first rounds)</th></tr></thead>
            <tbody>
              {v.perJob.map((row) => (
                <tr key={row.job}><td className={`${cell} font-mono`}>{row.job}</td>{ARMS.map((a) => <td key={a.key} className={cell}>{f4(row.totals[a.key])}</td>)}<td className={`${cell} font-mono`}>{Object.entries(row.counts).filter(([, n]) => n > 0).map(([a, n]) => `${a} x${n}`).join(", ")}; {row.first.join(" ")}</td></tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Timed trials</td>{ARMS.map((a) => <td key={a.key} className={cell}>{f4(v.totals[a.key])}</td>)}<td className={cell} /></tr>
              <tr><td className={cell}>Fresh calibration (charged once, in full)</td><td className={cell}>{f4(v.calibration.cost)}</td><td className={cell} colSpan={5}>{v.calibration.trials} calibration trials, warmups included; all verified: {v.calibration.verified ? "yes" : "no"}; secondary: per-round amortized share C / R = {f4(v.calibration.share)}</td></tr>
              <tr className="font-semibold"><td className={cell}>Primary total</td><td className={cell}>{f4(v.adaptiveTotal)}</td>{ARMS.slice(1).map((a) => <td key={a.key} className={cell}>{f4(v.totals[a.key])}</td>)}<td className={cell} /></tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-ar5a-ci>Best fixed: {v.best} ({f4(v.bestTotal)}). Margin (best fixed - adaptive, fresh calibration included): {f4(v.margin)}. Paired bootstrap over the {v.rounds} rounds (unit = round, paired across arms), B = {v.resamples.toLocaleString("en-US")}: 95% CI [{f4(v.ci[0])}, {f4(v.ci[1])}]. Noise rule: mean foreign load {v.noise.mean} cores, max {v.noise.max} ({v.noise.pass ? "passed" : "FAILED"}).</p>
        <p className="text-xs text-zinc-500">Secondary (no verdict). Wall-clock seconds: adaptive {f4(v.wallTotals.adaptive)} (+ calibration = {f4(v.adaptiveWallTotal)}), inline {f4(v.wallTotals.inline)}, w1 {f4(v.wallTotals.w1)}, w4 {f4(v.wallTotals.w4)}, w8 {f4(v.wallTotals.w8)}. Core-seconds: adaptive {f4(v.coreSecondTotals.adaptive)} (+ calibration = {f4(v.adaptiveCoreSecondTotal)}), inline {f4(v.coreSecondTotals.inline)}, w1 {f4(v.coreSecondTotals.w1)}, w4 {f4(v.coreSecondTotals.w4)}, w8 {f4(v.coreSecondTotals.w8)}.</p>
      </section>

      <section className="space-y-3" id="ar5a-overhead" data-ar5a-overhead>
        <h3 className="text-xl font-semibold">Orchestration and measurement overhead (wall-clock seconds, measured trials)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Phase</th>{v.overhead.map((row) => <th key={row.arm} className={cell}>{row.arm}</th>)}</tr></thead>
            <tbody>{PHASES.map((phase) => <tr key={phase}><td className={`${cell} font-mono`}>{phase}</td>{v.overhead.map((row) => <td key={row.arm} className={cell}>{f4((row as Record<string, number | string>)[phase] as number)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Timer cost {v.timerNs} ns per call (inside every wall-clock). Memory budget {v.memoryBudgetGiB} GiB. Preparing fresh inputs and references took {v.preparationSeconds.toFixed(1)} s over all rounds (not charged to any arm, as in AR-5).</p>
      </section>

      <section className="space-y-3" id="ar5a-verification" data-ar5a-probes>
        <h3 className="text-xl font-semibold">Verification, `.self()` memory, probes</h3>
        <p className="text-sm text-zinc-300">Trials recorded {v.verification.trials} (measured {v.verification.measured}); completed and bit-exact against the independent reference {v.verification.okVerified}; every measured trial completed: {v.complete ? "yes" : "no"}; every output verified: {v.allVerified ? "yes" : "no"}.</p>
        <p className="text-sm text-zinc-300">`.self()` memory (adaptive arm): {v.memory.writes} verified outcomes written, {v.memory.writeRefused} writes refused, {v.memory.recalls} recalls, {v.memory.recallRefused} receipts refused at recall ({v.recallRefusedDetails.join("; ")}).</p>
        <ul className="text-xs text-zinc-300">{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "behaved as declared" : "FAILED"}: {item.detail}</li>)}</ul>
      </section>

      <section className="space-y-3" id="ar5a-caveats">
        <h3 className="text-xl font-semibold">Caveats and post-run notes</h3>
        <ul className="list-disc pl-5 text-sm text-amber-100" data-ar5a-caveat>{v.caveats.map((item) => <li key={item}>{item}</li>)}</ul>
        <div className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar5a-notes>
          <p className="text-zinc-300">Post-run notes (written after the run commit; no sealed file changed)</p>
          <ul className="mt-1">{v.postRunNotes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> ({item.found}): {item.note}</li>)}</ul>
        </div>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar5a-rules>
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules and smoke-test disclosure</summary>
          <p className="mt-2">{v.rules.suite}</p><p className="mt-2">{v.rules.policy}</p><p className="mt-2">{v.rules.calibration}</p><p className="mt-2">{v.rules.measurement}</p><p className="mt-2">{v.rules.noise}</p>
          <p className="mt-2">{v.rules.bound}</p><p className="mt-2">{v.rules.price}</p><p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.breakEven}</p><p className="mt-2">{v.rules.probes}</p>
          <p className="mt-2" data-ar5a-smoke>{v.rules.smoke}</p>
        </details>
      </section>

      <section className="space-y-2" id="ar5a-constraints" data-ar5a-strategic>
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
