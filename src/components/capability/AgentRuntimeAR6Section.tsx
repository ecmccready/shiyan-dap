/**
 * AR-6 Recursive Autonomous Platform. Beneath the unchanged AR-5a section: the integrated loop (A1/A2/A3 as a declared
 * mapping onto Workspace A code -> Workbench B AR-5a dispatch -> measured outcomes -> ROE -> retain/reject -> durable
 * .self() -> restart -> next plan), P1 vs P2 numbers per system, totals, both paired bootstrap CIs, restart survival, the
 * record ids P2 loaded, the overhead breakdown, the verdict, and caveats. Every number comes from
 * src/components/capability/agent-runtime-ar6-data.ts, generated from the AR-6 fixtures; npm run check:agent-runtime-ar6
 * regenerates and compares it. No GPU is present; no GPU number is shown. General-purpose CPU dispatch, not 4D-SCP hardware.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR6_VIEW } from "./agent-runtime-ar6-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const f4 = (value: number) => value.toFixed(4);
const PHASES = ["decision", "memoryRead", "prepare", "spawn", "dispatch", "compute", "collect", "terminate", "combine", "verify", "memoryWrite", "failedAttempts"] as const;
const LABEL: Record<string, string> = { integrated: "Integrated (A1/A2/A3 + ROE + durable .self())", "adaptive-nm": "AR-5a adaptive, no durable memory", inline: "Fixed inline", w1: "Fixed 1 worker", w4: "Fixed 4 workers", w8: "Fixed 8 workers" };

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

function LoopDiagram() {
  const boxes = [
    { x: 10, y: 20, w: 150, label: "A1 planner", sub: "recall + decideAR5" },
    { x: 190, y: 20, w: 150, label: "A2 executor", sub: "delegation gate" },
    { x: 370, y: 20, w: 170, label: "Workbench B", sub: "AR-5a executeAR5 (real CPU)" },
    { x: 570, y: 20, w: 150, label: "Measured outcome", sub: "phases, cost, sha256" },
    { x: 570, y: 120, w: 150, label: "A3 evaluator + ROE", sub: "verify, gatedImprovement" },
    { x: 370, y: 120, w: 170, label: "Retain / reject", sub: "I_t > 0 and verified" },
    { x: 190, y: 120, w: 150, label: "Durable .self()", sub: "checksummed file" },
    { x: 10, y: 120, w: 150, label: "Restart (P1 -> P2)", sub: "fresh OS process" },
  ];
  const arrows = [[160, 45, 190, 45], [340, 45, 370, 45], [540, 45, 570, 45], [645, 70, 645, 120], [570, 145, 540, 145], [370, 145, 340, 145], [190, 145, 160, 145], [85, 120, 85, 70]];
  return (
    <svg viewBox="0 0 730 190" className="w-full max-w-4xl rounded border border-zinc-800 bg-zinc-950" role="img" aria-label="AR-6 loop: A1 planner, A2 executor, Workbench B AR-5a dispatch, measured outcome, A3 evaluator and ROE, retain or reject, durable self memory, restart, next plan">
      <defs><marker id="ar6-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#a1a1aa" /></marker></defs>
      {boxes.map((b) => (
        <g key={b.label}>
          <rect x={b.x} y={b.y} width={b.w} height={50} rx={6} fill="#18181b" stroke="#52525b" />
          <text x={b.x + b.w / 2} y={b.y + 21} fontSize="11" fill="#e4e4e7" textAnchor="middle">{b.label}</text>
          <text x={b.x + b.w / 2} y={b.y + 37} fontSize="9" fill="#a1a1aa" textAnchor="middle">{b.sub}</text>
        </g>
      ))}
      {arrows.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#a1a1aa" markerEnd="url(#ar6-arrow)" />)}
      <text x={365} y={185} fontSize="9" fill="#71717a" textAnchor="middle">next plan: A1 recalls the admitted records (from the durable file after a restart)</text>
    </svg>
  );
}

export function AgentRuntimeAR6Section() {
  const v = AR6_VIEW;
  const d = v.derivation;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar6" data-agent-runtime-ar6={v.verdict}>
      <section className="space-y-3" id="ar6-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-6 — Recursive Autonomous Platform</p>
        <h2 className="text-3xl font-bold tracking-tight">Does the integrated loop beat the best non-recursive system, including after a restart?</h2>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar6-verdict-badge>AR-6 verdict: {v.verdict}</p>
        <p className="text-zinc-200">{v.reason}.</p>
        <p className="text-sm text-zinc-300">{v.question}</p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar6-structural>{v.structural}</p>
        <p className="rounded-lg border border-zinc-700 bg-zinc-900/60 p-3 text-sm text-zinc-200">{v.honest}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">P0 calibration sha256</dt><dd className="break-all font-mono">{v.calibrationSha256}</dd></div>
          <div><dt className="text-zinc-500">P1 fixture sha256 / durable snapshot sha256</dt><dd className="break-all font-mono">{v.p1FixtureSha256} / {v.durableSnapshotSha256}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-6.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Seal / calibration / P1 / P2 commits</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.calibration} / {v.commits.p1} / {v.commits.run}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar6-loop" data-ar6-loop>
        <h3 className="text-xl font-semibold">The loop</h3>
        <LoopDiagram />
        <p className="text-xs text-zinc-500">{v.rules.integration}</p>
      </section>

      <section className="space-y-3" id="ar6-processes" data-ar6-processes>
        <h3 className="text-xl font-semibold">P1 and P2, per system ({d.perProcess} measured rounds each, after {d.warmups} warmup)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar6-totals>
            <thead><tr className="text-zinc-500"><th className={cell}>System</th><th className={cell}>P1 total</th><th className={cell}>P2 total</th><th className={cell}>P1 + P2</th><th className={cell}>Wall s</th><th className={cell}>Core-seconds</th></tr></thead>
            <tbody>{v.systems.map((row) => <tr key={row.system} className={row.system === "integrated" ? "text-emerald-200" : ""}><td className={cell}>{LABEL[row.system]}</td><td className={cell}>{f4(row.p1)}</td><td className={cell}>{f4(row.p2)}</td><td className={cell}>{f4(row.total)}</td><td className={cell}>{f4(row.wall)}</td><td className={cell}>{f4(row.coreSeconds)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Fixed costs inside the totals: integrated P1 {f4(v.fixed.p1.integrated)} (P0 calibration {f4(v.calibration.p0Cost)} + initial persist + P1 load), P2 {f4(v.fixed.p2.integrated)} (durable load only); adaptive-nm recalibrates in each process: P1 {f4(v.fixed.p1.adaptiveNm)}, P2 {f4(v.fixed.p2.adaptiveNm)}. Per-round persists are inside the integrated rounds.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar6-ci>
            <thead><tr className="text-zinc-500"><th className={cell}>Against</th><th className={cell}>Gap P1</th><th className={cell}>Gap P2</th><th className={cell}>P2 CI 95%</th><th className={cell}>Gap total</th><th className={cell}>Total CI 95%</th></tr></thead>
            <tbody>{v.against.map((row) => <tr key={row.system}><td className={cell}>{LABEL[row.system]}</td><td className={cell}>{f4(row.gapP1)}</td><td className={cell}>{f4(row.gapP2)}</td><td className={cell}>[{f4(row.ciP2[0])}, {f4(row.ciP2[1])}]</td><td className={cell}>{f4(row.gapTotal)}</td><td className={cell}>[{f4(row.ciTotal[0])}, {f4(row.ciTotal[1])}]</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-200">(i) Best non-recursive total: {v.best} {f4(v.bestTotal)}; integrated gap {f4(v.gapTotal)}, CI [{f4(v.ciTotal[0])}, {f4(v.ciTotal[1])}]. (ii) Best non-recursive P2: {v.best2} {f4(v.bestP2Total)}; integrated P2 gap {f4(v.gapP2)}, CI [{f4(v.ciP2[0])}, {f4(v.ciP2[1])}]. Paired stratified bootstrap over rounds, {v.resamples} resamples. A positive gap means the integrated system cost less.</p>
      </section>

      <section className="space-y-3" id="ar6-restart" data-ar6-restart>
        <h3 className="text-xl font-semibold">Restart survival: {v.restart.survival ? "yes" : "no"}</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">
          <li>P2 loaded the durable file: {v.restart.fileAccepted ? "accepted" : "rejected"}; calibration record {v.restart.calibrationAccepted ? "accepted" : "rejected"}; {v.restart.loadedIds.length} records admitted, {v.restart.rejected} rejected; load {v.restart.loadMs.toFixed(2)} ms (cost {f4(v.restart.loadCost)}, charged).</li>
          <li>Loaded file sha256 {v.restart.loadedSha256} {v.restart.loadedSha256 === v.restart.p1LastPersistSha256 ? "equals" : "differs from"} P1&apos;s last persist.</li>
          <li>P2 decisions derived from loaded records: {v.restart.derivedFromLoaded ? "yes" : "no"} ({v.restart.jobsUsingLoaded} of 13 jobs in P2&apos;s first round used a loaded id; {v.restart.loadedIdsUsedInP2} distinct record ids audited in P2; audit mirrors every recall: {v.restart.mirrorAll ? "yes" : "no"}).</li>
          <li>Durable .self(): {v.durable.location} ({v.durable.schema}); {v.durable.recordsAfterP1} records, {v.durable.bytesAfterP1} bytes after P1 (committed as {v.durable.snapshot}); {v.durable.recordsAfterP2} records, {v.durable.bytesAfterP2} bytes after P2.</li>
        </ul>
        <details className="text-xs text-zinc-400" data-ar6-loaded-ids><summary>Record ids P2 loaded ({v.restart.loadedIds.length})</summary><p className="break-all font-mono">{v.restart.loadedIds.join(" ")}</p></details>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Process</th><th className={cell}>pid</th><th className={cell}>exit</th><th className={cell}>alive after</th><th className={cell}>TMPDIR removed</th><th className={cell}>environment</th><th className={cell}>spawned / exited (UTC)</th></tr></thead>
            <tbody>{v.launches.map((l) => <tr key={l.phase}><td className={cell}>{l.phase.toUpperCase()}</td><td className={cell}>{l.pid}</td><td className={cell}>{l.exit}</td><td className={cell}>{l.alive ? "yes" : "no"}</td><td className={cell}>{l.tmpRemoved ? "yes" : "no"}</td><td className={`${cell} font-mono`}>{l.env}</td><td className={`${cell} font-mono`}>{l.spawnedAt} / {l.exitedAt}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">{v.rules.restart}</p>
        <p className="text-xs text-zinc-500">{v.durable.rule}</p>
      </section>

      <section className="space-y-3" id="ar6-roe" data-ar6-roe>
        <h3 className="text-xl font-semibold">ROE decisions</h3>
        <p className="text-sm text-zinc-300">{v.roe.decisions} decisions: {v.roe.retained} retained, {v.roe.rejected} rejected (safety {v.roe.rejectedBy.safety}, budget {v.roe.rejectedBy.budget}, idempotency {v.roe.rejectedBy.idempotency}, zero improvement {v.roe.rejectedBy.zeroImprovement}); mean delta_e {f4(v.roe.meanDeltaE)}; {v.roe.written} outcomes written. {v.roe.retainRule}.</p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-xs text-amber-100" data-ar6-roe-disclosure>{v.roe.disclosure}</p>
        <p className="text-xs text-zinc-500">{v.roe.adapter}</p>
        <p className="text-xs text-zinc-500" data-ar6-level4>Level 4 guard: all {v.level4.files} src/lib/level4 files byte-identical to the base (tree sha256 {v.level4.sha256.slice(0, 16)}…); imported read-only: {v.roe.imported.join(", ")}. {v.level4.rule}</p>
      </section>

      <section className="space-y-3" id="ar6-mapping" data-ar6-mapping>
        <h3 className="text-xl font-semibold">A1 / A2 / A3: declared mapping onto existing Workspace A code</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Agent</th><th className={cell}>Step</th><th className={cell}>Function</th><th className={cell}>Path</th><th className={cell}>Origin</th></tr></thead>
            <tbody>{v.mapping.map((row, i) => <tr key={i}><td className={cell}>{row.agent} {row.role}</td><td className={cell}>{row.step}</td><td className={`${cell} font-mono`}>{row.fn}</td><td className={`${cell} font-mono`}>{row.path}</td><td className={cell}>{row.origin}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Role text: {v.roleSource}. {v.mappingDisclosure}</p>
      </section>

      <section className="space-y-3" id="ar6-overhead" data-ar6-overhead>
        <h3 className="text-xl font-semibold">Overhead breakdown (seconds of wall-clock per phase, both processes)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Phase</th>{v.overhead.map((row) => <th key={row.system} className={cell}>{row.system}</th>)}</tr></thead>
            <tbody>{PHASES.map((phase) => <tr key={phase}><td className={`${cell} font-mono`}>{phase}</td>{v.overhead.map((row) => <td key={row.system} className={cell}>{f4((row as Record<string, number | string>)[phase] as number)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Integrated loop steps: {Object.entries(v.integratedSub).map(([k, x]) => `${k} ${f4(x)} s`).join(", ")}; durable persists {v.persistSeconds.map((x) => `${f4(x)} s`).join(" (P1), ")} (P2). Timer cost {v.timerNs} ns per call. Memory budget {v.memoryBudgetGiB} GiB. Killed and retried attempts (charged): P1 {v.killedAttempts.p1}, P2 {v.killedAttempts.p2}.</p>
      </section>

      <section className="space-y-3" id="ar6-verification" data-ar6-probes>
        <h3 className="text-xl font-semibold">Verification, noise, probes</h3>
        <p className="text-sm text-zinc-300">Every measured trial completed: {v.complete ? "yes" : "no"}; every output bit-exact against the independent reference: {v.allVerified ? "yes" : "no"}. Noise rule: mean foreign load {v.noise.mean} cores, max {v.noise.max}: {v.noise.pass ? "passed" : "FAILED"}.</p>
        <ul className="text-xs text-zinc-300">{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "refused as declared" : "FAILED"}: {item.detail}</li>)}</ul>
      </section>

      <section className="space-y-3" id="ar6-machine">
        <h3 className="text-xl font-semibold">Machine, round count, seeds</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">
          <li>CPU: {v.inventory.cpu}; {v.inventory.logical} logical cores, {v.inventory.physical} physical; virtualized: {v.inventory.hypervisor}; RAM {v.inventory.ramGiB} GiB; Node {v.inventory.node}. GPU: {v.inventory.gpuUsable ? "present" : "none usable"}. {v.gpuDeclaration}</li>
          <li>Rounds: {d.R} total ({d.perProcess} per process), uncapped {d.uncapped}, cap {d.cap} ({d.capBinds ? "binds" : "does not bind"}); C = {f4(d.C)}. Predicted before the run (not a result): total gap {f4(d.predictedGapTotal)} at s, {f4(d.predictedGapTotalLo)} at s_lo; P2 gap {f4(d.predictedGapP2)}. {d.statement}</li>
          <li>Seeds: {v.seeds.test} test (from {v.seeds.firstTest}), {v.seeds.calibration} calibration, {v.seeds.smoke} smoke; order {v.seeds.order}, bootstrap {v.seeds.bootstrapTotal} / {v.seeds.bootstrapP2}, derivation {v.seeds.derivation}; {v.seeds.taken} existing 3208-3211xxxx numbers avoided. {v.seeds.rule}</li>
        </ul>
        <p className="text-xs text-zinc-500">{d.rule}</p>
      </section>

      <section className="space-y-3" id="ar6-caveats">
        <h3 className="text-xl font-semibold">Caveats and post-run notes</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">{v.caveats.map((x, i) => <li key={i} data-ar6-caveat>{x}</li>)}</ul>
        <ul className="list-disc pl-5 text-sm text-zinc-300" data-ar6-notes>{v.postRunNotes.map((n) => <li key={n.id}><span className="font-mono">{n.id}</span> ({n.found}): {n.note}</li>)}</ul>
        <p className="text-xs text-zinc-500">{v.hardware}</p>
        <p className="text-xs text-zinc-500">{v.strategic}</p>
      </section>

      <section className="space-y-2" id="ar6-rules" data-ar6-rules>
        <h3 className="text-xl font-semibold">Pre-registered rules</h3>
        {Object.entries(v.rules).filter(([k]) => k !== "smoke" && k !== "integration" && k !== "restart").map(([k, text]) => <p key={k} className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">{k}</span>: {text}</p>)}
        <p className="text-xs text-zinc-400" data-ar6-smoke><span className="font-mono text-zinc-500">pre-seal smoke tests</span>: {v.rules.smoke}</p>
        <p className="text-xs text-zinc-500">{SCP_STUB_LABEL}. Pipeline: <Link href="/workspace" className={linkClass}>Workspace</Link> · <Link href="/workbench" className={linkClass}>Workbench</Link> · <Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>.</p>
      </section>
    </div>
  );
}
