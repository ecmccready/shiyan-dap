/**
 * AR-6.1 Autonomous Reasoning and Decision Evaluation. Beneath the unchanged AR-6 section: the four pre-registered
 * conditions (complete, memory-only, adaptation-only, fixed baselines), P1 / P2 / total per condition, the four paired
 * bootstrap CIs, restart survival, the in-round vs fixed split, the Micro / Meso / Macro routing breakdown (a declared
 * mapping onto the unchanged tetrahedral depth chooser), the logged work-unit flow (div X = 0 is a recorded design
 * hypothesis, not a success criterion), probes, noise, the verdict, and caveats. Every number comes from
 * src/components/capability/agent-runtime-ar61-data.ts, generated from the AR-6.1 fixtures; npm run check:agent-runtime-ar6.1
 * regenerates and compares it. No GPU is present; no GPU number is shown. General-purpose CPU dispatch, not 4D-SCP hardware.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR61_VIEW } from "./agent-runtime-ar61-data";
import { AgentRuntimeAR61ASection } from "./AgentRuntimeAR61ASection";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const f4 = (value: number) => value.toFixed(4);
const LABEL: Record<string, string> = {
  complete: "Complete (routing + durable .self() + ROE)",
  "memory-only": "Memory-only (durable .self(), frozen recall, no routing)",
  "adaptation-only": "Adaptation-only (AR-5a adaptive, recalibrates each process)",
  inline: "Fixed inline", w1: "Fixed 1 worker", w4: "Fixed 4 workers", w8: "Fixed 8 workers",
};

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR61Section() {
  const v = AR61_VIEW;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar61" data-agent-runtime-ar61={v.verdict}>
      <section className="space-y-3" id="ar61-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">{v.name}</p>
        <h2 className="text-3xl font-bold tracking-tight">Does the complete system beat memory-only and adaptation-only on unseen workloads, including after a restart?</h2>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar61-verdict={v.verdict}>AR-6.1 verdict: {v.verdict}</p>
        <p className="text-zinc-200">{v.reason}.</p>
        <p className="text-sm text-zinc-300">{v.question}</p>
        <p className="rounded-lg border border-zinc-700 bg-zinc-900/60 p-3 text-sm text-zinc-200">Declared before the run: {v.likely}</p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100">Main risk (declared before the run): {v.mainRisk}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">P0 calibration sha256</dt><dd className="break-all font-mono">{v.calibrationSha256}</dd></div>
          <div><dt className="text-zinc-500">P1 fixture sha256</dt><dd className="break-all font-mono">{v.p1FixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-6.1.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Durable snapshots after P1 (complete / memory-only)</dt><dd className="break-all font-mono">{v.durableSnapshotSha256.complete} / {v.durableSnapshotSha256["memory-only"]}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Seal / calibration / P1 / P2 commits</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.calibration} / {v.commits.p1} / {v.commits.run}</dd></div>
        </dl>
      </section>
      <AgentRuntimeAR61ASection />

      <section className="space-y-3" id="ar61-routing" data-ar61-routing>
        <h3 className="text-xl font-semibold">Micro / Meso / Macro: a declared mapping onto the existing depth chooser</h3>
        <p className="text-sm text-zinc-300">{v.routing.mapping}</p>
        <p className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">adapter</span>: {v.routing.adapter}</p>
        <p className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">combine with AR-6 recursion</span>: {v.routing.combine}</p>
        <p className="text-sm text-zinc-300">Complete-arm scale choices: P1 {Object.entries(v.routing.scales.p1).map(([k, n]) => `${k} ${n}`).join(", ")}; P2 {Object.entries(v.routing.scales.p2).map(([k, n]) => `${k} ${n}`).join(", ")}. Depth adjustments: P1 {Object.entries(v.routing.actions.p1).map(([k, n]) => `${k} ${n}`).join(", ")}; P2 {Object.entries(v.routing.actions.p2).map(([k, n]) => `${k} ${n}`).join(", ")}. Memory-budget fallbacks: {v.routing.memoryFallbacks}.</p>
        <p className="text-xs text-zinc-500" data-ar61-divergence>div X = 0 is a design hypothesis (recorded), not a success criterion. Logged work-unit flow: {v.divergence.cells} (process, round, condition, allocation) cells, {v.divergence.inflowTotal} work units in; inflow minus outflow max |.| = {v.divergence.maxAbs}, non-zero in {v.divergence.nonZero} cells. Complete by scale: {Object.entries(v.divergence.byScale).map(([k, x]) => `${k} in ${x.inflow}, max |div| ${x.maxAbs}`).join("; ")}.</p>
      </section>

      <section className="space-y-3" id="ar61-processes" data-ar61-processes>
        <h3 className="text-xl font-semibold">P1, P2 and total per condition ({v.rounds.perProcess} measured rounds per process, after {v.rounds.warmups} warmup)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61-totals>
            <thead><tr className="text-zinc-500"><th className={cell}>Condition</th><th className={cell}>P1</th><th className={cell}>P2</th><th className={cell}>Total</th><th className={cell}>In-round P1</th><th className={cell}>In-round P2</th></tr></thead>
            <tbody>{v.systems.map((row) => <tr key={row.system} className={row.system === "complete" ? "text-emerald-200" : ""}><td className={cell}>{LABEL[row.system]}</td><td className={cell}>{f4(row.p1)}</td><td className={cell}>{f4(row.p2)}</td><td className={cell}>{f4(row.total)}</td><td className={cell}>{f4(row.roundsP1)}</td><td className={cell}>{f4(row.roundsP2)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Fixed costs inside the totals: P1 {Object.entries(v.fixed.p1).map(([k, x]) => `${k} ${f4(x)}`).join(", ")}; P2 {Object.entries(v.fixed.p2).map(([k, x]) => `${k} ${f4(x)}`).join(", ")}. P0 calibration {f4(v.calibration.p0Cost)} ({v.calibration.p0Trials} trials, verified {v.calibration.p0Verified ? "yes" : "no"}); adaptation-only recalibration P1 {f4(v.calibration.p1AdaptiveCost)}, P2 {f4(v.calibration.p2AdaptiveCost)}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61-ci>
            <thead><tr className="text-zinc-500"><th className={cell}>Rival minus complete</th><th className={cell}>Gap total</th><th className={cell}>Total CI 95%</th><th className={cell}>Gap P2</th><th className={cell}>P2 CI 95%</th><th className={cell}>In-round P1 / P2</th><th className={cell}>Fixed P1 / P2</th></tr></thead>
            <tbody>{v.against.map((row) => <tr key={row.system}><td className={cell}>{LABEL[row.system]}</td><td className={cell}>{f4(row.gapTotal)}</td><td className={cell}>[{f4(row.ciTotal[0])}, {f4(row.ciTotal[1])}]</td><td className={cell}>{f4(row.gapP2)}</td><td className={cell}>[{f4(row.ciP2[0])}, {f4(row.ciP2[1])}]</td><td className={cell}>{f4(row.inRoundP1)} / {f4(row.inRoundP2)}</td><td className={cell}>{f4(row.fixedP1)} / {f4(row.fixedP2)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">A positive gap means the complete system cost less. Fixed baselines are reported, not part of the verdict: best in hindsight on the total {v.baseline.best} (gap {f4(v.baseline.gapTotal)}, CI [{f4(v.baseline.ciTotal[0])}, {f4(v.baseline.ciTotal[1])}]); best on P2 {v.baseline.bestP2} (gap {f4(v.baseline.gapP2)}).</p>
      </section>

      <section className="space-y-3" id="ar61-restart" data-ar61-restart>
        <h3 className="text-xl font-semibold">Restart survival: {v.restart.survival ? "yes" : "no"}</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">
          {v.restart.arms.map((a) => <li key={a.arm}>{LABEL[a.arm]}: P2 file {a.fileAccepted ? "accepted" : "rejected"}, calibration {a.calibrationAccepted ? "accepted" : "rejected"}; {a.admitted} records admitted, {a.rejected} rejected; {a.bytes} bytes, load {a.loadMs} ms; sha256 {a.loadedSha256 === a.p1LastPersistSha256 ? "equals" : "differs from"} P1&apos;s last persist; records {a.recordsAfterP1} after P1, {a.recordsAfterP2} after P2.</li>)}
          <li>P2 complete decisions derived from loaded records: {v.restart.derivedFromLoaded ? "yes" : "no"} ({v.restart.jobsUsingLoaded} jobs in P2&apos;s first round used a loaded id; audit mirror {v.restart.mirrorAll ? "matched on every decision" : "did not match"}).</li>
        </ul>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Process</th><th className={cell}>pid</th><th className={cell}>exit</th><th className={cell}>alive after</th><th className={cell}>TMPDIR removed</th><th className={cell}>environment</th><th className={cell}>spawned / exited</th></tr></thead>
            <tbody>{v.launches.map((l) => <tr key={l.phase}><td className={cell}>{l.phase.toUpperCase()}</td><td className={cell}>{l.pid}</td><td className={cell}>{l.exit}</td><td className={cell}>{l.alive ? "yes" : "no"}</td><td className={cell}>{l.tmpRemoved ? "yes" : "no"}</td><td className={`${cell} font-mono`}>{l.env}</td><td className={`${cell} font-mono`}>{l.spawnedAt} / {l.exitedAt}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">{v.rules.restart}</p>
      </section>

      <section className="space-y-3" id="ar61-verification" data-ar61-probes>
        <h3 className="text-xl font-semibold">Verification, noise, probes</h3>
        <p className="text-sm text-zinc-300">Every measured trial completed: {v.complete ? "yes" : "no"}; every output bit-exact against its independent reference: {v.allVerified ? "yes" : "no"}. Noise rule: mean foreign load {v.noise.mean} cores, max {v.noise.max} ({v.noise.pass ? "pass" : "fail"}). Killed or retried attempts: P1 {v.killedAttempts.p1}, P2 {v.killedAttempts.p2}. Unseen suite verified at seal: {v.unseen.allUnseen && v.unseen.distinct ? "yes" : "no"}.</p>
        <ul className="text-xs text-zinc-300">{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "refused as declared" : "FAILED"}: {item.detail}</li>)}</ul>
        <p className="text-xs text-zinc-500" data-ar61-level4>Level 4 guard: all {v.level4.files} Level 4 files byte-identical to the base (tree sha256 {v.level4.sha256.slice(0, 16)}…). {v.level4.rule}</p>
        <p className="text-xs text-zinc-500">ROE: complete {v.roe.complete.decisions} decisions, {v.roe.complete.retained} retained, {v.roe.complete.written} written; memory-only {v.roe["memory-only"].decisions} decisions, {v.roe["memory-only"].retained} retained, {v.roe["memory-only"].written} written.</p>
      </section>

      <section className="space-y-3" id="ar61-machine">
        <h3 className="text-xl font-semibold">Machine and seeds</h3>
        <p className="text-sm text-zinc-300">CPU: {v.inventory.cpu}; {v.inventory.logical} logical cores, {v.inventory.physical} physical; virtualized: {v.inventory.hypervisor}; RAM {v.inventory.ramGiB} GiB; Node {v.inventory.node}. GPU: {v.inventory.gpuUsable ? "present" : "none usable"}. Seeds: {v.seeds.test} test (from {v.seeds.firstTest}), {v.seeds.calibration} calibration, {v.seeds.smoke} smoke; {v.rounds.resamples} bootstrap resamples. Times (UTC): P0 {v.times.p0.join(" to ")}, P1 {v.times.p1.join(" to ")}, P2 {v.times.p2.join(" to ")}.</p>
      </section>

      <section className="space-y-3" id="ar61-caveats">
        <h3 className="text-xl font-semibold">Caveats and post-run notes</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">{v.caveats.map((x, i) => <li key={i} data-ar61-caveat>{x}</li>)}</ul>
        <ul className="list-disc pl-5 text-sm text-zinc-300" data-ar61-notes>{v.postRunNotes.map((n) => <li key={n.id}><span className="font-mono">{n.id}</span> ({n.found}): {n.note}</li>)}</ul>
        <p className="text-xs text-zinc-500">4D-SCP STUB: neither called nor integrated. V1.5 hardware correspondence is a separate track; power needs real board; acquisition gate LOCKED 0 of 5; customer acquisition is later. {v.strategic}</p>
      </section>

      <section className="space-y-2" id="ar61-rules" data-ar61-rules>
        <h3 className="text-xl font-semibold">Pre-registered rules</h3>
        <p className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">hypothesis</span>: {v.hypothesis}</p>
        {Object.entries(v.rules).filter(([k]) => k !== "smoke" && k !== "restart").map(([k, text]) => <p key={k} className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">{k}</span>: {text}</p>)}
        <p className="text-xs text-zinc-400" data-ar61-smoke><span className="font-mono text-zinc-500">pre-seal smoke tests</span>: {v.rules.smoke}</p>
        <p className="text-xs text-zinc-500">{SCP_STUB_LABEL}. Pipeline: <Link href="/workspace" className={linkClass}>Workspace</Link> · <Link href="/workbench" className={linkClass}>Workbench</Link> · <Link href="/workbench/virtual-silicon" className={linkClass}>Virtual Silicon</Link>.</p>
      </section>
    </div>
  );
}
