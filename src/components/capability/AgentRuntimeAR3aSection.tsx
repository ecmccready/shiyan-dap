/**
 * AR-3a — AR-3 Amendment A: bounded warm-memory pricing. The pre-registered amendment of AR-3 (whose NOT MET section above
 * stays unchanged): per-repeat and total costs against the best single-agent run of the sealed AR-2 policy, the overhead
 * breakdown with warm pricing before vs after, break-even, overhead repaid, the declared bound and its derivation from
 * AR-3 data, learning revisions, faults, probes, and the verdict. Every number comes from
 * src/components/capability/agent-runtime-ar3a-data.ts, generated from fixtures/capability/ar-3a.json and
 * fixtures/capability/ar-3a-prereg.json; npm run check:agent-runtime-ar3a regenerates and compares it.
 * Software simulation only. Not a physical chip. Not a customer-facing agent product.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR3A_VIEW } from "./agent-runtime-ar3a-data";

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

export function AgentRuntimeAR3aSection() {
  const v = AR3A_VIEW;
  const r = v.repayment;
  const pr = v.pricing;
  const revisions = v.learning.revisions as readonly unknown[];
  const maxGap = Math.max(...v.perRepeat.map((row) => Math.abs(row.cumulativeGap)), 1);
  const decision = r.breakdown.find((item) => item.component === "decision")!;
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar3a" data-agent-runtime-ar3a={v.verdict}>
      <section className="space-y-3" id="ar3a-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-3 Amendment A (AR-3a) — bounded warm-memory pricing</p>
        <h2 className="text-3xl font-bold tracking-tight">Does cheaper memory pricing let multi-agent coordination repay its cost?</h2>
        <p className="text-zinc-300">{v.question}</p>
        <p className="text-sm text-zinc-400">AR-3 above stays recorded as NOT MET, unchanged. This amendment was pre-registered afresh (new preregistration, new sequence, fresh seeds) and changes one policy step: warm-candidate pricing.</p>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar3a-verdict-badge>
          AR-3a verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar3a-statement>
          Over {v.repeats} repeats of a five-slot batch, the multi-agent system&apos;s total proxy numerator was {num(v.primary.multiTotal)}, against {num(v.primary.baseline.total)} for the best single-agent run of the sealed AR-2 policy ({v.primary.baseline.agent} alone; the other run, {v.single.filter((s) => s.agent !== v.primary.baseline.agent).map((s) => `${s.agent} ${num(s.total)}`).join(", ")}). Difference {signed(v.primary.difference)}. Pre-registered test ({v.primary.test}): {v.primary.holdsLessOrEqual ? "holds" : "fails"}; strict less-than: {v.primary.holdsStrict ? "also holds" : "does not hold"}.
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar3a-caveat>{v.caveat}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any AR-3a run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-3a.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Seal commit / run commit</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.run}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds / repeats</dt><dd className="font-mono">{v.seeds.count} seeds ({v.seeds.first}…{v.seeds.last}); R = {v.repeats}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar3a-comparison" data-ar3a-comparison>
        <h3 className="text-xl font-semibold">Per-repeat and total comparison</h3>
        <p className="text-sm text-zinc-400">Cost booked to each repeat (proxy numerator). B1 = agent-1 alone (L0/L1/L2), B2 = agent-2 alone (L0/L1), both the sealed AR-2 policy unchanged, re-run on the AR-3a sequence. Difference = best single agent ({r.baseline}) minus multi-agent; positive means the multi-agent system cost less.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Repeat</th><th className={cell}>Multi-agent</th><th className={cell}>B1</th><th className={cell}>B2</th><th className={cell}>Difference</th><th className={cell}>Warm pricing (AR-3a)</th><th className={cell}>Warm pricing (AR-3 rule, counterfactual)</th></tr></thead>
            <tbody>
              {v.perRepeat.map((row) => (
                <tr key={row.repeat}><td className={cell}>{row.repeat}</td><td className={cell}>{num(row.multi)}</td><td className={cell}>{num(row.b1)}</td><td className={cell}>{num(row.b2)}</td><td className={cell}>{signed(row.difference)}</td>
                  <td className={cell}>{num(pr.perRepeat[row.repeat - 1]!.after)}</td><td className={cell}>{num(pr.perRepeat[row.repeat - 1]!.before)}</td></tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Total</td><td className={cell}>{num(v.primary.multiTotal)}</td><td className={cell}>{num(v.primary.singleTotals["agent-1"])}</td><td className={cell}>{num(v.primary.singleTotals["agent-2"])}</td><td className={cell}>{signed(v.primary.difference)}</td><td className={cell}>{num(pr.after.candidates)}</td><td className={cell}>{num(pr.before.fullChainCounterfactual)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Totals include unscoped costs (one-time evidence verification; for the multi-agent system also the probes, {num(v.secondary.probes)}): multi-agent {num(r.unscoped.multi)}, baseline {num(r.unscoped.baseline)}. Secondary: fixed L0 {num(v.secondary.fixedTotals["L0-recompute"])}, fixed L1 {num(v.secondary.fixedTotals["L1-reuse"])}, fixed L2 {num(v.secondary.fixedTotals["L2-reuse"])}, hindsight oracle {num(v.secondary.oracleAggregate)}. Warm-pricing columns exclude summary writes ({num(pr.after.summaryWrites)}, shown below).</p>
      </section>

      <section className="space-y-3" id="ar3a-pricing" data-ar3a-pricing>
        <h3 className="text-xl font-semibold">Warm-memory pricing: before vs after</h3>
        <dl className="grid gap-2 text-sm text-zinc-300 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-800 p-3"><dt className="text-xs text-zinc-500">Before: AR-3 full-chain rule on the same candidates (experimenter counterfactual, never charged)</dt><dd className="font-mono text-lg">{num(pr.before.fullChainCounterfactual)}</dd><dd className="text-xs text-zinc-500">AR-3 measured on its own sequence: {num(pr.before.ar3Measured)} (see N2)</dd></div>
          <div className="rounded-lg border border-zinc-800 p-3"><dt className="text-xs text-zinc-500">After: AR-3a bounded check (charged)</dt><dd className="font-mono text-lg">{num(pr.after.total)}</dd><dd className="text-xs text-zinc-500">candidates {num(pr.after.candidates)} + summary writes {num(pr.after.summaryWrites)}; {pr.sources.window} window, {pr.sources.summary} summary</dd></div>
          <div className="rounded-lg border border-zinc-800 p-3"><dt className="text-xs text-zinc-500">Pricing cost removed</dt><dd className="font-mono text-lg">{num(pr.saved)}</dd><dd className="text-xs text-zinc-500">mispriced choices vs the full-chain rule: {pr.mispricing.choiceDiffers}; largest prediction error {num(pr.mispricing.maxAbsError)}</dd></div>
        </dl>
        <p className="text-sm text-zinc-400" data-ar3a-bound>Declared bound: window K = {v.bound.K} repeat, drift D = {num(v.bound.D)} (recomputed from fixtures/capability/ar-3.json at seal and run: K = {v.bound.derived.K}, D = {num(v.bound.derived.D)}). {v.bound.derivation}</p>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">AR-3 drift pairs behind D, the pricing rule and its declared costs</summary>
          <ul className="mt-2 font-mono">{v.bound.pairs.map((item) => <li key={`${item.slot}-${item.from}`}>{item.slot} r{item.from}→r{item.to} ({item.transition}): |Δ| = {num(item.delta)}</li>)}</ul>
          <p className="mt-2">{v.bound.oneRepeatExact.map((item) => `AR-3 one-repeat window check: ${item.slot} predicted ${num(item.predicted)}, measured ${num(item.execution)} (${item.exact ? "exact" : "not exact"})`).join("; ")}</p>
          <p className="mt-2">{v.bound.rule}</p>
        </details>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Repeat</th><th className={cell}>Slot</th><th className={cell}>Scale</th><th className={cell}>Belief</th><th className={cell}>Priced by</th><th className={cell}>Prediction</th><th className={cell}>Measured</th><th className={cell}>Cost (AR-3a)</th><th className={cell}>Cost (AR-3 rule)</th><th className={cell}>Choice (AR-3a / AR-3 rule)</th></tr></thead>
            <tbody>
              {v.candidates.map((item) => {
                const err = pr.mispricing.predictionError.find((x) => x.repeat === item.repeat && x.slot === item.slot);
                return (
                  <tr key={`${item.repeat}-${item.slot}`}><td className={cell}>{item.repeat}</td><td className={cell}>{item.slot}</td><td className={cell}>{scaleShort(item.scale)}</td><td className={cell}>{item.belief}</td><td className={cell}>{item.source}</td><td className={cell}>{num(item.predicted)}</td><td className={cell}>{err ? num(err.measured) : "-"}</td><td className={cell}>{num(item.cost)}</td><td className={cell}>{num(item.fullCost)}</td><td className={cell}>{item.chosen} / {item.fullChosen}</td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" id="ar3a-repayment" data-ar3a-repayment>
        <h3 className="text-xl font-semibold">Repayment curve, break-even, overhead breakdown</h3>
        <p className="text-sm text-zinc-400">Cumulative cost through each repeat (unscoped costs counted in repeat 1). Gap = baseline minus multi-agent. Break-even repeat: <span className="font-mono">{String(r.breakEvenRepeat)}</span>. Extra overhead {num(r.extraOverhead)}, savings {num(r.savings)}, net {signed(r.net)}; overhead repaid: {r.repaidPercent === null ? "n/a" : `${r.repaidPercent}%`}.</p>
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Component</th><th className={cell}>Overhead?</th><th className={cell}>Multi-agent</th><th className={cell}>Baseline</th><th className={cell}>Multi minus baseline</th></tr></thead>
            <tbody>{r.breakdown.map((item) => <tr key={item.component}><td className={cell}>{item.component}</td><td className={cell}>{item.overhead ? "yes" : "no"}</td><td className={cell}>{num(item.multi)}</td><td className={cell}>{num(item.baseline)}</td><td className={cell}>{signed(item.difference)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Warm pricing is booked to the decision component (multi-agent {num(decision.multi)}, baseline {num(decision.baseline)}); under the AR-3 rule the same candidates would have added {num(pr.before.fullChainCounterfactual - pr.after.candidates)} more. Summary writes ({num(pr.after.summaryWrites)}) are in memory-write; summary reads in memory-read. Warm continuation: {r.warm.blocks} blocks, {num(r.warm.saved)} saved against the cold plans&apos; predictions.</p>
      </section>

      <section className="space-y-3" id="ar3a-sequence">
        <h3 className="text-xl font-semibold">Sequence and learning</h3>
        <p className="text-sm text-zinc-400">{v.rules.whyNew}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Slot</th><th className={cell}>Shape</th><th className={cell}>Tasks</th><th className={cell}>Seeds</th><th className={cell}>Multi-agent choice per repeat</th></tr></thead>
            <tbody>{v.slots.map((s) => <tr key={s.id}><td className={cell}>{s.id}</td><td className={cell}>{s.shape} ({s.profile})</td><td className={cell}>{s.tasks}</td><td className={cell}>{s.seedPolicy} ({s.seedSets})</td><td className={cell}>{s.choices}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-ar3a-revisions>Learning revisions (the learned belief or warm correction changed a choice relative to the prior): {revisions.length}. Transitions measured: {v.learning.observations.length}. See N1: the slot built to give learning a choice to reverse was planned at L0 and never carried memory.</p>
      </section>

      <section className="space-y-3" id="ar3a-faults" data-ar3a-faults>
        <h3 className="text-xl font-semibold">Faults and probes</h3>
        <ul className="text-sm text-zinc-300">
          {v.faults.f1.map((item) => <li key={item.block}>F1 (multi-agent): {item.failedAgent} failed in {item.block}; {item.lostTasks} completed tasks lost ({num(item.lostNumerator)}), reassigned to {item.reassignedTo}, redo identical: {item.redoIdentical ? "yes" : "no"}.</li>)}
          {v.faults.f1Single.map((item) => <li key={item.agent}>F1 ({item.agent} alone): {item.blocks.join(", ")}, restarted on the same agent.</li>)}
          <li>F2 (tampered shared record): injected {v.faults.f2.injected ? "yes" : "no"}, rejected {v.faults.f2.rejected ? "yes" : "no"} at {String(v.faults.f2.site)}.</li>
          <li>F3 (tampered warm summary): injected {v.faults.f3.injected ? "yes" : "no"}, rejected by its check words {v.faults.f3.rejected ? "yes" : "no"} at {String(v.faults.f3.site)}; the authentic record was re-read.</li>
        </ul>
        <ul className="text-xs text-zinc-300" data-ar3a-probes>{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused ? "refused" : "NOT refused"}: {item.reason}</li>)}</ul>
        <p className="text-xs text-zinc-500">Ledger: {num(v.ledger.entries)} entries; total {num(v.ledger.total.numerator)} = tally {num(v.ledger.tally.numerator)}. Two full runs identical: {v.repeatability.identical ? "yes" : "no"}. AR-2 and AR-3 dependencies verified: {v.dependencies.ar2 && v.dependencies.ar3 ? "yes" : "no"}.</p>
      </section>

      <section className="space-y-3" id="ar3a-criteria">
        <h3 className="text-xl font-semibold">Success condition</h3>
        <ul className="space-y-1 text-sm text-zinc-300">{Object.entries(v.criteria).map(([id, held]) => <li key={id}><span className="font-mono">{id}</span>: {held ? "held" : "failed"}</li>)}</ul>
        <div className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar3a-notes>
          <p className="text-zinc-300">Post-run notes (no sealed file changed; the committed fixture is reproduced from the seal commit)</p>
          <ul className="mt-1">{v.postRunNotes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> ({item.found}): {item.note}</li>)}</ul>
        </div>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules, analytic prediction, smoke-test disclosure</summary>
          <p className="mt-2">{v.rules.ar3Cited}</p><p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.pricingReport}</p><p className="mt-2">{v.rules.faults}</p><p className="mt-2">{v.rules.probes}</p>
          <p className="mt-2" data-ar3a-analytic>{v.rules.analytic}</p><p className="mt-2" data-ar3a-smoke>{v.rules.smoke}</p><p className="mt-2">{v.seeds.rule}</p>
        </details>
      </section>

      <section className="space-y-2" id="ar3a-constraints" data-ar3a-strategic>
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
