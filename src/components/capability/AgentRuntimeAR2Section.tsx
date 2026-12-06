/**
 * AR-2 — Autonomous Agent Intelligence, building on AR-1: the pre-registered comparison of adaptive agents with the best
 * single fixed-execution baseline on seven unseen workloads, the full ledger, faults and recovery, probes, and the verdict.
 * Every number comes from src/components/capability/agent-runtime-ar2-data.ts, generated from fixtures/capability/ar-2.json
 * and fixtures/capability/ar-2-prereg.json; npm run check:agent-runtime-ar2 regenerates and compares it.
 * Software simulation only. Not a physical chip. Not a customer-facing agent product.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR2_VIEW } from "./agent-runtime-ar2-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const num = (value: number) => value.toLocaleString("en-US");
const scaleShort: Record<string, string> = { "L0-recompute": "L0", "L1-reuse": "L1", "L2-reuse": "L2" };

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR2Section() {
  const v = AR2_VIEW;
  const best = v.primary.bestFixed;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar2" data-agent-runtime-ar2={v.verdict}>
      <section className="space-y-3" id="ar2-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-2 — Autonomous Agent Intelligence, building on AR-1</p>
        <h2 className="text-3xl font-bold tracking-tight">Can autonomous agents improve on fixed execution?</h2>
        <p className="text-zinc-300">{v.question}</p>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar2-verdict-badge>
          AR-2 verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar2-statement>
          On the pre-declared set of seven unseen workloads, the adaptive agents&apos; aggregate total proxy numerator was {num(v.primary.adaptiveTotal)}, against {num(best.total)} for the best single fixed-execution baseline ({v.fixedLabels[best.action as keyof typeof v.fixedLabels]}): {v.primary.test}, a difference of {num(v.primary.difference)}. That total counts execution, decisions, learning, delegation, coordination, verified memory exchange, fault recovery, verification, and the probes. Bit-exact on every task: {v.criteria.C2 ? "yes" : "no"}; every probe refused: {v.criteria.C3 ? "yes" : "no"}; faults handled: {v.criteria.C4 ? "yes" : "no"}; every ledger reconciled: {v.criteria.C5 ? "yes" : "no"}; two identical full repeats: {v.repeatability.identical ? "yes" : "no"}.
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar2-caveat>{v.caveat}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any AR-2 run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-2.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono">{v.seeds.count} seeds, {v.seeds.first} to {v.seeds.last} (step 12, never used before)</dd></div>
          <div><dt className="text-zinc-500">Repeat runs identical (seed-independent costs; shown by the schedules)</dt><dd className="break-all font-mono">{v.repeatability.identical ? "yes" : "no"} · {v.repeatability.sha256}</dd></div>
          <div><dt className="text-zinc-500">Seal commit (preregistration) · run commit (results)</dt><dd className="break-all font-mono">{v.commits.seal.slice(0, 12)} · {v.commits.run.slice(0, 12)}</dd></div>
        </dl>
        <ul className="space-y-1 text-xs text-zinc-400" data-ar2-amendments>
          {v.amendments.map((item) => <li key={item.id}>Post-run amendment {item.id} ({item.file}), reported, not silent: found {item.found}; {item.reason}. The committed fixture is reproduced byte for byte by replaying the sealed tree of the seal commit.</li>)}
        </ul>
      </section>

      <section className="space-y-3" id="ar2-comparison" data-ar2-comparison>
        <h3 className="text-2xl font-semibold">Comparison per workload and in aggregate</h3>
        <p className="text-sm text-zinc-400">Proxy numerator (operations + 2 × memory operations; proxy, not market price). Adaptive = everything booked to that workload: decision, learning, delegation, coordination, memory, execution, verification, fault recovery. Each fixed arm = its execution, the same verification, its order header, and its own recovery from the same fault. Oracle = the cheapest fixed arm on that workload, chosen after the fact (secondary, not part of the verdict).</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-zinc-500">
              <tr><th className={cell}>Workload (unseen)</th><th className={cell}>Agents chose</th><th className={cell}>Adaptive</th>{v.scales.map((scale) => <th key={scale} className={cell}>Fixed {scaleShort[scale]}</th>)}<th className={cell}>Oracle</th></tr>
            </thead>
            <tbody>
              {v.workloads.map((w) => (
                <tr key={w.id}>
                  <td className={cell}><span className="font-mono text-zinc-100">{w.id}</span><br /><span className="text-xs text-zinc-500">{w.kind} · {w.profile} · {w.shape} = {w.tasks} tasks</span></td>
                  <td className={cell}>{w.chosen.map((block) => <span key={block.runs} className="block font-mono text-xs">{scaleShort[block.action]} runs {block.runs} ({block.executedBy})</span>)}</td>
                  <td className={`${cell} font-mono`}>{num(w.adaptive)}</td>
                  {v.scales.map((scale) => <td key={scale} className={`${cell} font-mono`}>{num(w.fixed[scale as keyof typeof w.fixed])}</td>)}
                  <td className={`${cell} font-mono`}>{num(w.oracle)} <span className="text-xs text-zinc-500">({scaleShort[w.oracleScale]})</span></td>
                </tr>
              ))}
              <tr className="font-semibold text-zinc-100">
                <td className={cell}>Aggregate (primary test)</td><td className={cell}>one probe set included</td>
                <td className={`${cell} font-mono`}>{num(v.aggregate.adaptive)}</td>
                {v.scales.map((scale) => <td key={scale} className={`${cell} font-mono`}>{num(v.aggregate.fixed[scale as keyof typeof v.aggregate.fixed])}</td>)}
                <td className={`${cell} font-mono`}>{num(v.aggregate.oracle)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          <li>Execution-only view: adaptive {num(v.secondary.executionOnly.adaptive)} vs fixed {v.scales.map((scale) => `${scaleShort[scale]} ${num(v.secondary.executionOnly.fixed[scale as keyof typeof v.secondary.executionOnly.fixed])}`).join(", ")}.</li>
          <li>Amortized-learning view (without the learning component and the one-time evidence check): {num(v.secondary.amortizedLearning)}. Adaptive total without probes: {num(v.secondary.withoutProbes)}.</li>
          <li>Learning: {v.learning.updates} verified updates; {v.learning.corrected ? "the learned corrections changed later predictions." : "the agents' predictions equalled the measured execution numerators on every block, so learning corrected nothing (reported, as pre-declared)."}</li>
        </ul>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Structural reasons, written before any run</summary>
          <ul className="mt-2 space-y-2">{v.workloads.map((w) => <li key={w.id}><span className="font-mono text-zinc-200">{w.id}</span>: {w.reason} <span className="text-zinc-500">Expected: {w.expectation} Policy work: {w.candidates} candidates, {w.replays} plan replays.</span></li>)}</ul>
        </details>
      </section>

      <section className="space-y-3" id="ar2-policy" data-ar2-policy>
        <h3 className="text-2xl font-semibold">Autonomy, delegation, shared memory, learning</h3>
        <p className="text-sm text-zinc-300">{v.policy}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-zinc-500"><tr><th className={cell}>Block</th><th className={cell}>Scale</th><th className={cell}>Delegated / executed</th><th className={cell}>Predicted</th><th className={cell}>Measured</th><th className={cell}>Verified</th><th className={cell}>Child / composite hits</th><th className={cell}>Peer recall</th><th className={cell}>Learning</th></tr></thead>
            <tbody>
              {v.blocks.map((block) => (
                <tr key={block.id}>
                  <td className={`${cell} font-mono text-xs`}>{block.id}</td><td className={cell}>{scaleShort[block.action]}</td><td className={cell}>{block.assignedTo} / {block.executedBy}</td>
                  <td className={`${cell} font-mono`}>{num(block.predicted)}</td><td className={`${cell} font-mono`}>{num(block.measured)}</td><td className={cell}>{block.verified}{block.bitExact ? " bit-exact" : " NOT bit-exact"}</td>
                  <td className={`${cell} font-mono`}>{block.childHits} / {block.compositeHits}</td><td className={cell}>{block.retained} retained, {block.peerRecall}</td><td className={cell}>{block.learningAdmitted ? "admitted" : "withheld"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Delegation: least-loaded permitted agent (agent-1: L0, L1, L2; agent-2: L0, L1). Final loads (execution numerator): {Object.entries(v.loads).map(([agent, load]) => `${agent} ${num(load)}`).join(", ")}. Shared memory: each block&apos;s executor retains its last task&apos;s four child outcomes in its own <code>.self()</code> namespace; the peer recalls them (witness-chain admission, V0 audit) before the update is admitted. Evidence: V1.4 fixture {v.evidence.v14.slice(0, 12)}… and AR-1 fixture {v.evidence.ar1.slice(0, 12)}… verified; per-block margin {num(v.evidence.margin)}.</p>
      </section>

      <section className="space-y-3" id="ar2-ledger" data-ar2-ledger>
        <h3 className="text-2xl font-semibold">One ledger, every cost charged</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-zinc-500"><tr><th className={cell}>Component (adaptive)</th><th className={cell}>Ops</th><th className={cell}>Memory ops</th><th className={cell}>Proxy numerator</th></tr></thead>
            <tbody>
              {v.ledger.components.map((item) => <tr key={item.component}><td className={cell}>{item.component}</td><td className={`${cell} font-mono`}>{num(item.totalOps)}</td><td className={`${cell} font-mono`}>{num(item.memoryOps)}</td><td className={`${cell} font-mono`}>{num(item.numerator)}</td></tr>)}
              <tr className="font-semibold text-zinc-100"><td className={cell}>Total ({v.ledger.entries} entries; independent tally {num(v.ledger.tally.numerator)})</td><td className={`${cell} font-mono`}>{num(v.ledger.total.totalOps)}</td><td className={`${cell} font-mono`}>{num(v.ledger.total.memoryOps)}</td><td className={`${cell} font-mono`}>{num(v.ledger.total.numerator)}</td></tr>
            </tbody>
          </table>
        </div>
        <ul className="space-y-1 text-sm text-zinc-300">
          {v.ledger.fixed.map((arm) => <li key={arm.action}><span className="font-semibold">{arm.label}</span>: {num(arm.total)} = {arm.components.map((item) => `${item.component} ${num(item.numerator)}`).join(" + ")}</li>)}
        </ul>
        <p className="text-xs text-zinc-500">{v.rules.verification}</p>
      </section>

      <section className="space-y-3" id="ar2-faults" data-ar2-faults>
        <h3 className="text-2xl font-semibold">Faults and recovery</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          {v.faults.f1 ? <li>F1 (every arm): {v.faults.f1.failedAgent} failed in {v.faults.f1.block}; {v.faults.f1.lostTasks} completed tasks lost ({num(v.faults.f1.lostNumerator)}); the block was {v.faults.f1.reassignedTo === v.faults.f1.failedAgent ? `restarted on ${v.faults.f1.failedAgent} (the other agent is not permitted that scale)` : `reassigned to ${v.faults.f1.reassignedTo}`} and recomputed; redo identical: {v.faults.f1.redoIdentical ? "yes" : "no"}. Fixed arms: {v.faults.f1Fixed.map((arm) => `${scaleShort[arm.action]} lost ${arm.lostTasks} tasks, recovery ${num(arm.recovery)}`).join("; ")}.</li> : null}
          {v.faults.f2 ? <li>F2 (adaptive only): a tampered record in transit on {v.faults.f2.block} was rejected at admission ({v.faults.f2.transitRejections} rejection); clean re-recall {v.faults.f2.cleanRecall}; learning update {v.faults.f2.admitted ? "admitted after the clean recall" : "withheld"}.</li> : null}
          <li>Adaptive fault-recovery total: {num(v.faults.adaptiveRecovery)}. Final outputs bit-exact in every arm.</li>
        </ul>
        <p className="text-xs text-zinc-500">{v.rules.faults}</p>
      </section>

      <section className="space-y-3" id="ar2-probes" data-ar2-probes>
        <h3 className="text-2xl font-semibold">Probes and success condition</h3>
        <ul className="space-y-1 text-sm text-zinc-300">{v.probes.map((probe) => <li key={probe.id}><span className="font-mono">{probe.id}</span> {probe.refused ? "refused" : "NOT refused"}: {probe.reason}</li>)}</ul>
        <ul className="space-y-1 text-sm text-zinc-300">{Object.entries(v.criteria).map(([id, held]) => <li key={id}><span className="font-mono">{id}</span>: {held ? "held" : "failed"}</li>)}</ul>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules, smoke-test disclosure, policy code hashes</summary>
          <p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.secondary}</p><p className="mt-2">{v.rules.probes}</p>
          <p className="mt-2">{v.rules.analytic}</p><p className="mt-2" data-ar2-smoke>{v.rules.smoke}</p>
          <ul className="mt-2 font-mono">{Object.entries(v.policyCode).map(([file, hash]) => <li key={file} className="break-all">{file}: {hash}</li>)}</ul>
        </details>
      </section>

      <section className="space-y-2" id="ar2-constraints" data-ar2-strategic>
        <h3 className="text-xl font-semibold">Strategic constraints (unchanged)</h3>
        <ul className="list-disc pl-5 text-sm text-zinc-300">{v.strategic.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="text-xs text-zinc-500">{SCP_STUB_LABEL}</p>
        <p className="text-sm text-zinc-400">
          Back into the pipeline: <Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link>
        </p>
      </section>
    </div>
  );
}
