/**
 * AR-3 — Multi-Agent Autonomous Optimization, building on AR-2: the pre-registered comparison of the two AR-2 agents
 * coordinated by Workspace A with the best single-agent run of the sealed AR-2 policy on a repeated sequence, the
 * per-repeat and cumulative costs, the overhead breakdown, repayment, learning, faults, probes, and the verdict.
 * Every number comes from src/components/capability/agent-runtime-ar3-data.ts, generated from fixtures/capability/ar-3.json
 * and fixtures/capability/ar-3-prereg.json; npm run check:agent-runtime-ar3 regenerates and compares it.
 * Software simulation only. Not a physical chip. Not a customer-facing agent product.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR3_VIEW } from "./agent-runtime-ar3-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const num = (value: number) => value.toLocaleString("en-US");
const signed = (value: number) => (value > 0 ? `+${num(value)}` : num(value));
const scaleShort = (action: string) => action.replace("L0-recompute", "L0").replace("L1-reuse", "L1").replace("L2-reuse", "L2");

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR3Section() {
  const v = AR3_VIEW;
  const r = v.repayment;
  const revisions = v.learning.revisions as readonly { repeat: number; slot: number; priorChoice: string; chosen: string; reason: string }[];
  const maxGap = Math.max(...v.perRepeat.map((row) => Math.abs(row.cumulativeGap)), 1);
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar3" data-agent-runtime-ar3={v.verdict}>
      <section className="space-y-3" id="ar3-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-3 — Multi-Agent Autonomous Optimization, building on AR-2</p>
        <h2 className="text-3xl font-bold tracking-tight">Does multi-agent coordination repay its cost?</h2>
        <p className="text-zinc-300">{v.question}</p>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar3-verdict-badge>
          AR-3 verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar3-statement>
          Over {v.repeats} repeats of a five-slot batch, the multi-agent system&apos;s total proxy numerator was {num(v.primary.multiTotal)}, against {num(v.primary.baseline.total)} for the best single-agent run of the sealed AR-2 policy ({v.primary.baseline.agent} alone, scales {v.primary.baseline.allowedActions.map(scaleShort).join("/")}): {v.primary.test} does not hold; the multi-agent system cost {num(-v.primary.difference)} more. Coordination saved {num(r.savings)} on decisions, execution, and the other work components, but added {num(r.extraOverhead)} of overhead (learning, delegation, allocation, receipts, shared memory): {r.repaidPercent}% of the overhead was repaid. Break-even repeat: {String(r.breakEvenRepeat)}. Bit-exact on every task: {v.criteria.C2 ? "yes" : "no"}; every probe refused: {v.criteria.C3 ? "yes" : "no"}; every ledger reconciled: {v.criteria.C4 ? "yes" : "no"}; faults handled: {v.criteria.C5 ? "yes" : "no"}; two identical full runs: {v.repeatability.identical ? "yes" : "no"}.
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar3-caveat>{v.caveat}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any AR-3 run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-3.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Seal commit / run commit</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.run}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds / repeats</dt><dd className="font-mono">{v.seeds.count} seeds ({v.seeds.first}…{v.seeds.last}); R = {v.repeats}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar3-comparison" data-ar3-comparison>
        <h3 className="text-xl font-semibold">Per-repeat and aggregate comparison</h3>
        <p className="text-sm text-zinc-400">Cost booked to each repeat (proxy numerator). B1 = agent-1 alone (L0/L1/L2), B2 = agent-2 alone (L0/L1), both the sealed AR-2 policy unchanged; fixed arms and the hindsight oracle are secondary. Difference = best single agent ({r.baseline}) minus multi-agent (positive: multi-agent cheaper).</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Repeat</th><th className={cell}>Multi-agent</th><th className={cell}>B1</th><th className={cell}>B2</th><th className={cell}>Difference</th><th className={cell}>Fixed L0</th><th className={cell}>Fixed L1</th><th className={cell}>Fixed L2</th><th className={cell}>Oracle</th></tr></thead>
            <tbody>
              {v.perRepeat.map((row) => (
                <tr key={row.repeat}><td className={cell}>{row.repeat}</td><td className={cell}>{num(row.multi)}</td><td className={cell}>{num(row.single["agent-1"])}</td><td className={cell}>{num(row.single["agent-2"])}</td><td className={cell}>{signed(row.difference)}</td>
                  <td className={cell}>{num(row.fixed["L0-recompute"])}</td><td className={cell}>{num(row.fixed["L1-reuse"])}</td><td className={cell}>{num(row.fixed["L2-reuse"])}</td><td className={cell}>{num(row.oracle)}</td></tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Total</td><td className={cell}>{num(v.aggregate.multi)}</td><td className={cell}>{num(v.aggregate.single["agent-1"])}</td><td className={cell}>{num(v.aggregate.single["agent-2"])}</td><td className={cell}>{signed(v.primary.difference)}</td>
                <td className={cell}>{num(v.aggregate.fixed["L0-recompute"])}</td><td className={cell}>{num(v.aggregate.fixed["L1-reuse"])}</td><td className={cell}>{num(v.aggregate.fixed["L2-reuse"])}</td><td className={cell}>{num(v.aggregate.oracle)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Totals include each system&apos;s unscoped costs (one-time evidence verification: multi-agent {num(r.unscoped.multi)} including the probes, baseline {num(r.unscoped.baseline)}), which are not booked to a repeat. Execution only: multi-agent {num(v.secondary.executionOnly.multi)}, B1 {num(v.secondary.executionOnly.single["agent-1"])}, B2 {num(v.secondary.executionOnly.single["agent-2"])}. Multi-agent without the probes: {num(v.secondary.withoutProbes)}.</p>
      </section>

      <section className="space-y-3" id="ar3-repayment" data-ar3-repayment>
        <h3 className="text-xl font-semibold">Repayment curve and break-even</h3>
        <p className="text-sm text-zinc-400">Cumulative cost through each repeat (unscoped costs counted in repeat 1). Gap = baseline minus multi-agent; the multi-agent system breaks even at the first repeat from which the gap stays positive.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Through repeat</th><th className={cell}>Multi-agent</th><th className={cell}>Baseline ({r.baseline})</th><th className={cell}>Gap</th><th className={cell}></th></tr></thead>
            <tbody>
              {v.perRepeat.map((row) => (
                <tr key={row.repeat}><td className={cell}>{row.repeat}</td><td className={cell}>{num(row.cumulativeMulti)}</td><td className={cell}>{num(row.cumulativeBaseline)}</td><td className={cell}>{signed(row.cumulativeGap)}</td>
                  <td className={`${cell} w-1/3`}><div className={`h-2 rounded ${row.cumulativeGap >= 0 ? "bg-emerald-500" : "bg-rose-500"}`} style={{ width: `${Math.round((Math.abs(row.cumulativeGap) / maxGap) * 100)}%` }} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-200">Break-even repeat: <span className="font-mono">{String(r.breakEvenRepeat)}</span>. Extra overhead {num(r.extraOverhead)}; savings {num(r.savings)}; net {signed(r.net)}; repaid {r.repaidPercent}% ({r.repaid ? "repaid" : "not repaid"}). Repeats 2-4 were each cheaper for the multi-agent system than for the baseline, but not by enough to recover repeat 1; from repeat 5 the growing cost of pricing the held-memory chains made each repeat dearer again.</p>
        <p className="text-sm text-zinc-400">Warm-candidate pricing per repeat (the policy re-simulates the whole held chain plus the new repeat every repeat): {v.warmPricingByRepeat.map((value, k) => `repeat ${k + 1}: ${num(value)}`).join(" · ")}. Warm continuation itself saved {num(r.warm.saved)} of execution against the cold plans&apos; predictions over {r.warm.blocks} blocks.</p>
      </section>

      <section className="space-y-3" id="ar3-overhead" data-ar3-overhead>
        <h3 className="text-xl font-semibold">Full ledger and overhead breakdown</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Component</th><th className={cell}>Overhead?</th><th className={cell}>Multi-agent</th><th className={cell}>Baseline ({r.baseline})</th><th className={cell}>Multi minus baseline</th></tr></thead>
            <tbody>{r.breakdown.map((row) => <tr key={row.component}><td className={cell}>{row.component}</td><td className={cell}>{row.overhead ? "overhead" : "work"}</td><td className={cell}>{num(row.multi)}</td><td className={cell}>{num(row.baseline)}</td><td className={cell}>{signed(row.difference)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Ledger: {num(v.ledger.entries)} entries; tally {num(v.ledger.tally.numerator)} = total {num(v.ledger.total.numerator)} ({num(v.ledger.total.totalOps)} ops, {num(v.ledger.total.memoryOps)} memory ops). Numerator = ops + 2 × memory ops.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-zinc-200">Decision component, by charge (multi-agent; baseline {num(v.baselineDecision)})</p>
            <ul className="text-xs text-zinc-300">{v.decisionSplit.map((item) => <li key={item.label}>{item.label}: {num(item.numerator)}</li>)}</ul>
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-200">Overhead components, by mechanism (multi-agent)</p>
            <ul className="text-xs text-zinc-300">{v.overheadSplit.map((item) => <li key={item.label}>{item.label}: {num(item.numerator)}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="space-y-3" id="ar3-sequence" data-ar3-sequence>
        <h3 className="text-xl font-semibold">Repeated sequence and what each system ran</h3>
        <p className="text-sm text-zinc-400">{v.repeatsRule}</p>
        {v.slots.map((slot) => (
          <details key={slot.id} className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-300">
            <summary className="cursor-pointer text-zinc-200">{slot.position}. {slot.id} — {slot.kind}, {slot.profile}, {slot.shape} ({slot.tasks} tasks per repeat), seeds: {slot.seedPolicy} (sets {slot.seedSets})</summary>
            <p className="mt-2">{slot.reason}</p>
            <p className="mt-1 text-zinc-400">Prediction before the run: {slot.prediction}</p>
            <p className="mt-1 text-zinc-400">Baselines: {slot.baselineActions.map((item) => `${item.agent} ${item.actions.split(" + ").map(scaleShort).join(" + ")}`).join("; ")} every repeat.</p>
            <table className="mt-2 w-full text-left">
              <thead><tr className="text-zinc-500"><th className={cell}>Repeat</th><th className={cell}>Plan</th><th className={cell}>Ran</th><th className={cell}>By</th><th className={cell}>Belief</th><th className={cell}>Predicted</th><th className={cell}>Measured</th><th className={cell}>Cold plan</th><th className={cell}>Measured transition</th></tr></thead>
              <tbody>{slot.perRepeat.map((row) => <tr key={row.repeat}><td className={cell}>{row.repeat}</td><td className={cell}>{row.source}</td><td className={cell}>{scaleShort(row.actions)}</td><td className={cell}>{row.executedBy}</td><td className={cell}>{row.belief ?? "-"}</td><td className={cell}>{num(row.predicted)}</td><td className={cell}>{num(row.measured)}</td><td className={cell}>{num(row.coldCost)}</td><td className={cell}>{row.transition ?? "-"}</td></tr>)}</tbody>
            </table>
          </details>
        ))}
      </section>

      <section className="space-y-3" id="ar3-learning" data-ar3-learning>
        <h3 className="text-xl font-semibold">Learning revisions</h3>
        <p className="text-sm text-zinc-300">{v.learning.rule.learnable}</p>
        <p className="text-sm text-zinc-200">
          Decisions changed by learning, relative to the prior (belief &quot;unknown&quot;, no correction): {revisions.length === 0 ? "none. The learned beliefs changed the predicted cost of the warm candidates (and made them exact from the next repeat) but never reversed a choice: on every slot whose memory was held, the warm candidate was cheaper than the cold plan under the prior and under the learned belief alike. The slot pre-declared as the expected reversal (same-wide-cycle) was planned at L0 by the AR-2 policy, so no memory was ever held for it." : revisions.map((item) => `repeat ${item.repeat}, slot ${item.slot}: ${item.priorChoice} → ${item.chosen} (${item.reason})`).join("; ")}
        </p>
        <ul className="text-xs text-zinc-300">
          {v.learning.mispredictions.map((item) => <li key={item.block}>{item.block}: predicted {num(item.predicted)}, measured {num(item.measured)} (measured transition: {item.transition})</li>)}
        </ul>
        <p className="text-xs text-zinc-400">Measured transitions: {v.learning.observations.map((item) => `r${item.repeat}/slot ${item.slot}: ${item.transition} (${item.hits}/${item.served})`).join(" · ")}. Warm corrections admitted: {v.learning.warmUpdates.length} (Mw = Pw on both memory scales, so the correction factor stayed 1).</p>
      </section>

      <section className="space-y-3" id="ar3-policy" data-ar3-policy>
        <h3 className="text-xl font-semibold">Policy, budget, delegation, and namespaces</h3>
        <p className="text-sm text-zinc-300">{v.policy}</p>
        <p className="text-sm text-zinc-300"><span className="text-zinc-500">Budget rule:</span> {v.budgetRule}</p>
        <p className="text-sm text-zinc-300"><span className="text-zinc-500">Delegation rule:</span> {v.delegationRule}</p>
        <table className="w-full text-left text-xs text-zinc-300" data-ar3-namespaces>
          <thead><tr className="text-zinc-500"><th className={cell}>Namespace</th><th className={cell}>Writers</th><th className={cell}>Readers</th></tr></thead>
          <tbody>{v.namespaces.map((item) => <tr key={item.pattern}><td className={`${cell} font-mono`}>{item.pattern}</td><td className={cell}>{item.writers}</td><td className={cell}>{item.readers}</td></tr>)}</tbody>
        </table>
        <p className="text-xs text-zinc-400">Allocation per repeat: {v.allocations.map((item) => `r${item.repeat}: envelope ${num(item.envelope)}, ${item.transfers} transfer(s), ${item.refusedToL0} refused to L0, ${item.overruns} overrun(s)`).join(" · ")}.</p>
        <p className="text-xs text-zinc-400">{v.rules.baseline}</p>
        <p className="text-xs text-zinc-400">{v.rules.symmetry}</p>
      </section>

      <section className="space-y-3" id="ar3-faults" data-ar3-faults>
        <h3 className="text-xl font-semibold">Faults and probes</h3>
        <ul className="text-sm text-zinc-300">
          {v.faults.f1Multi.map((item) => <li key={item.block}>F1 (multi-agent): {item.failedAgent} failed in {item.block}; {item.lostTasks} completed tasks lost ({num(item.lostNumerator)}), reassigned to {item.reassignedTo}, redo identical: {item.redoIdentical ? "yes" : "no"}.</li>)}
          {v.faults.f1Single.map((item) => <li key={item.agent}>F1 ({item.agent} alone): {item.blocks.map((b) => `${b.block}, ${b.lostTasks} tasks lost, restarted on the same agent, redo identical: ${b.redoIdentical ? "yes" : "no"}`).join("; ")}.</li>)}
          <li>F1 (fixed arms): {v.faults.f1Fixed.map((item) => `${scaleShort(item.action)} ${item.lostTasks} tasks lost`).join(", ")}.</li>
          <li>F2 (tampered shared record): {v.faults.f2Probe ? `${v.faults.f2Probe.block}: ${v.faults.f2Probe.transitRejections} rejection(s) at admission; authentic re-read ${v.faults.f2Probe.reread}` : v.faults.f2.injected ? "injected, not reached" : "not applicable"}.</li>
          <li>Fault recovery: multi-agent {num(v.faults.recovery.multi)}, baseline {num(v.faults.recovery.baseline)}.</li>
        </ul>
        <ul className="text-xs text-zinc-300" data-ar3-probes>{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "refused" : "NOT refused"}: {item.reason}</li>)}</ul>
      </section>

      <section className="space-y-3" id="ar3-criteria">
        <h3 className="text-xl font-semibold">Success condition</h3>
        <ul className="space-y-1 text-sm text-zinc-300">{Object.entries(v.criteria).map(([id, held]) => <li key={id}><span className="font-mono">{id}</span>: {held ? "held" : "failed"}</li>)}</ul>
        <div className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar3-notes>
          <p className="text-zinc-300">Post-run notes (no sealed file changed; the committed fixture is reproduced from the seal commit)</p>
          <ul className="mt-1">{v.postRunNotes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> ({item.found}): {item.note}</li>)}</ul>
        </div>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules, smoke-test disclosure, policy code hashes</summary>
          <p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.repayment}</p><p className="mt-2">{v.rules.secondary}</p><p className="mt-2">{v.rules.faults}</p><p className="mt-2">{v.rules.probes}</p><p className="mt-2">{v.rules.verification}</p>
          <p className="mt-2">{v.rules.analytic}</p><p className="mt-2" data-ar3-smoke>{v.rules.smoke}</p>
          <ul className="mt-2 font-mono">{Object.entries(v.policyCode).map(([file, hash]) => <li key={file} className="break-all">{file}: {hash}</li>)}</ul>
        </details>
      </section>

      <section className="space-y-2" id="ar3-constraints" data-ar3-strategic>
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
