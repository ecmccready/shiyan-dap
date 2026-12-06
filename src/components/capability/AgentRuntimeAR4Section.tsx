/**
 * AR-4 — Autonomous Agent Deployment and Verified Learning. The pre-registered AR-4 experiment on the AR-3a runtime: the
 * learning arm against every baseline (per repeat and total), the learning-changed decisions (belief before/after, choice
 * vs the learning-disabled control, block cost vs the control), the overhead breakdown, supervision and reallocation
 * events, faults, probes, the verdict, and caveats. Every number comes from
 * src/components/capability/agent-runtime-ar4-data.ts, generated from fixtures/capability/ar-4.json and
 * fixtures/capability/ar-4-prereg.json; npm run check:agent-runtime-ar4 regenerates and compares it.
 * Software simulation only. Not a physical chip. Not a customer-facing agent product. No hardware is part of AR-4.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR4_VIEW } from "./agent-runtime-ar4-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const num = (value: number) => value.toLocaleString("en-US");
const signed = (value: number) => (value > 0 ? `+${num(value)}` : num(value));
const SYSTEMS = [
  { key: "learning", label: "Learning arm" },
  { key: "control", label: "Control (learning off)" },
  { key: "B1", label: "B1" },
  { key: "B2", label: "B2" },
  { key: "fixed-L0-recompute", label: "Fixed L0" },
  { key: "fixed-L1-reuse", label: "Fixed L1" },
  { key: "fixed-L2-reuse", label: "Fixed L2" },
] as const;

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR4Section() {
  const v = AR4_VIEW;
  const totals: Record<string, number> = { learning: v.primary.learningTotal, ...Object.fromEntries(v.primary.baselines.map((item) => [item.id, item.total])) };
  return (
    <div className="space-y-10 border-t border-zinc-800 pt-10" id="ar4" data-agent-runtime-ar4={v.verdict}>
      <section className="space-y-3" id="ar4-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AR-4 — Autonomous Agent Deployment and Verified Learning</p>
        <h2 className="text-3xl font-bold tracking-tight">Does learning from verified outcomes change a decision, and pay for itself?</h2>
        <p className="text-zinc-300">{v.question}</p>
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar4-verdict-badge>
          AR-4 verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar4-statement>
          Over {v.repeats} repeats of a six-slot batch, the learning arm&apos;s total proxy numerator was {num(v.primary.learningTotal)}, against {num(v.primary.best.total)} for the best fixed or non-learning baseline ({v.primary.best.label}): margin {signed(v.primary.margin)}. Learning changed {v.changes.length} decisions against the learning-disabled control; {v.qualifying} qualify (lower block cost including the learning share).
        </p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar4-honest>{v.honest}</p>
        <p className="text-sm text-zinc-400" data-ar4-hardware-note>Hardware correspondence is a separate proposed track (V1.5 PROPOSED). AR-4 is software simulation only and involves no hardware.</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed and committed before any AR-4 run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-4.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Seal commit / run commit</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.run}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds / repeats</dt><dd className="font-mono">{v.seeds.count} seeds ({v.seeds.first}…{v.seeds.last}); R = {v.repeats}</dd></div>
        </dl>
      </section>

      <section className="space-y-3" id="ar4-comparison" data-ar4-comparison>
        <h3 className="text-xl font-semibold">Learning arm vs every baseline</h3>
        <p className="text-sm text-zinc-400">Cost booked to each repeat (proxy numerator). Control = the same AR-4 runtime with learning disabled. B1 = agent-1 alone, B2 = agent-2 alone (the sealed AR-2 policy). Fixed L0/L1/L2 = the sealed AR-2 fixed arms. B1, B2 and the fixed arms see every true plan (oracle-informed on the streamed slots).</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Repeat</th>{SYSTEMS.map((s) => <th key={s.key} className={cell}>{s.label}</th>)}</tr></thead>
            <tbody>
              {v.perRepeat.map((row) => (
                <tr key={row.repeat}><td className={cell}>{row.repeat}</td>{SYSTEMS.map((s) => <td key={s.key} className={cell}>{num((row as Record<string, number>)[s.key]!)}</td>)}</tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Total</td>{SYSTEMS.map((s) => <td key={s.key} className={cell}>{num(totals[s.key]!)}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Totals include unscoped costs (one-time evidence verification; for the two multi-agent arms also the probes P1-P9): learning arm {num(v.unscoped.learning)}, control {num(v.unscoped.control)}. Best baseline: {v.primary.best.id} ({num(v.primary.best.total)}); test {v.primary.test}.</p>
      </section>

      <section className="space-y-3" id="ar4-changes" data-ar4-changes>
        <h3 className="text-xl font-semibold">Learning-changed decisions</h3>
        <p className="text-sm text-zinc-400">Every (slot, repeat) where the learning arm&apos;s choice differs from the control&apos;s and its belief is an observed plan. Learning block cost = the slot-repeat&apos;s charges plus its share of learning cost (the observation that fed it). Non-learning differences: {v.nonLearningDifferences}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Slot</th><th className={cell}>Repeat</th><th className={cell}>Belief before → after</th><th className={cell}>Learning choice</th><th className={cell}>Control choice</th><th className={cell}>Learning block cost (share)</th><th className={cell}>Control block cost</th><th className={cell}>Difference</th><th className={cell}>Qualifies</th></tr></thead>
            <tbody>
              {v.changes.map((c) => (
                <tr key={`${c.slot}-${c.repeat}`}><td className={cell}>{c.slot}</td><td className={cell}>{c.repeat}</td><td className={cell}>{c.beliefBefore} → {c.beliefAfter}</td><td className={cell}>{c.learning}{c.cut ? ` (bound refusal after epoch ${c.cut.epoch}; redone at L0)` : ""}</td><td className={cell}>{c.control}</td>
                  <td className={cell}>{num(c.learningCost)} ({num(c.share)})</td><td className={cell}>{num(c.controlCost)}</td><td className={cell}>{signed(c.difference)}</td><td className={cell}>{c.qualifies ? "yes" : "no"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" id="ar4-overhead" data-ar4-overhead>
        <h3 className="text-xl font-semibold">Overhead breakdown and supervision</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Component</th><th className={cell}>Learning arm</th><th className={cell}>Control</th><th className={cell}>B1</th><th className={cell}>B2</th></tr></thead>
            <tbody>{v.breakdown.map((item) => <tr key={item.component}><td className={cell}>{item.component}{item.overhead ? " (overhead)" : ""}</td><td className={cell}>{num(item.learning)}</td><td className={cell}>{num(item.control)}</td><td className={cell}>{num(item.B1)}</td><td className={cell}>{num(item.B2)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">Learning cost (learning component plus observation records read and written): {num(v.learningCost)}. Bound refusals: learning arm {v.supervision.boundRefusals.learning}, control {v.supervision.boundRefusals.control}.</p>
        <ul className="text-xs text-zinc-300" data-ar4-supervision>
          {v.supervision.learning.map((item) => <li key={`l-${item.blockId}-${item.kind}`}>Learning arm, {item.kind}: {item.blockId}: {item.detail}</li>)}
          {v.supervision.control.map((item) => <li key={`c-${item.blockId}-${item.kind}`}>Control, {item.kind}: {item.blockId}: {item.detail}</li>)}
        </ul>
      </section>

      <section className="space-y-3" id="ar4-rules" data-ar4-rules>
        <h3 className="text-xl font-semibold">Learning rule, bounds, supervision, sequence</h3>
        <p className="text-sm text-zinc-300">{v.rules.learning}</p>
        <p className="text-xs text-zinc-400">{v.rules.bounds}</p>
        <p className="text-xs text-zinc-400">{v.rules.supervision}</p>
        <p className="text-xs text-zinc-400">{v.rules.retired}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Slot</th><th className={cell}>Kind</th><th className={cell}>Shape (runs x epochs x tasks)</th><th className={cell}>Seeds</th><th className={cell}>Choices per repeat (learning / control)</th><th className={cell}>Structural reason</th></tr></thead>
            <tbody>{v.slots.map((s) => {
              const rows = v.perSlot.find((item) => item.slot === s.id)!.rows;
              return <tr key={s.id}><td className={cell}>{s.id}</td><td className={cell}>{s.kind}{s.streamed ? " (streamed)" : " (planned)"}</td><td className={cell}>{s.shape}</td><td className={cell}>{s.seedPolicy}{s.regime ? `; ${s.regime}` : ""}</td><td className={cell}>{rows.map((r) => `${r.learning}/${r.control}`).join(", ")}</td><td className={cell}>{s.reason}</td></tr>;
            })}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" id="ar4-faults" data-ar4-faults>
        <h3 className="text-xl font-semibold">Faults and probes</h3>
        <ul className="space-y-1 text-sm text-zinc-300">
          {v.faults.f1.flatMap((arm) => arm.blocks.map((item) => <li key={`${arm.arm}-${item.block}`}>F1 ({arm.arm}): {item.failedAgent} failed in {item.block}; {item.lostTasks} tasks lost; reassigned to {item.reassignedTo}; redo identical: {item.redoIdentical ? "yes" : "no"}.</li>))}
          <li>F2 (tampered observation, learning arm): injected {v.faults.f2.injected ? "yes" : "no"}, rejected {v.faults.f2.rejected ? "yes" : "no"} at {String(v.faults.f2.site)}; no belief was formed from it.</li>
          <li>F3 (tampered warm summary): learning arm rejected {v.faults.f3.learning.rejected ? "yes" : "no"} at {String(v.faults.f3.learning.site)}; control rejected {v.faults.f3.control.rejected ? "yes" : "no"} at {String(v.faults.f3.control.site)}.</li>
        </ul>
        <ul className="text-xs text-zinc-300" data-ar4-probes>{v.probes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> {item.refused && item.controlRefused ? "refused (both arms)" : "NOT refused"}: {item.reason}</li>)}</ul>
        <p className="text-xs text-zinc-500">Ledgers: learning arm {num(v.ledger.learning.entries)} entries, total {num(v.ledger.learning.total.numerator)} = tally {num(v.ledger.learning.tally.numerator)}; control total {num(v.ledger.control.total.numerator)} = tally {num(v.ledger.control.tally.numerator)}. Two full runs identical: {v.repeatability.identical ? "yes" : "no"}. AR-2, AR-3, AR-3a dependencies and the template prior verified: {v.dependencies.ar2 && v.dependencies.ar3 && v.dependencies.ar3a && v.dependencies.templates ? "yes" : "no"}.</p>
      </section>

      <section className="space-y-3" id="ar4-criteria">
        <h3 className="text-xl font-semibold">Success condition</h3>
        <ul className="space-y-1 text-sm text-zinc-300">{Object.entries(v.criteria).map(([id, held]) => <li key={id}><span className="font-mono">{id}</span>: {held ? "held" : "failed"}</li>)}</ul>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar4-caveat>{v.caveat}</p>
        <div className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400" data-ar4-notes>
          <p className="text-zinc-300">Post-run notes (no sealed file changed; the committed fixture is reproduced from the seal commit)</p>
          <ul className="mt-1">{v.postRunNotes.map((item) => <li key={item.id}><span className="font-mono">{item.id}</span> ({item.found}): {item.note}</li>)}</ul>
        </div>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Pre-registered rules, analytic prediction, smoke-test disclosure</summary>
          <p className="mt-2">{v.rules.change}</p><p className="mt-2">{v.rules.success}</p><p className="mt-2">{v.rules.verdict}</p><p className="mt-2">{v.rules.control}</p><p className="mt-2">{v.rules.baseline}</p><p className="mt-2">{v.rules.faults}</p><p className="mt-2">{v.rules.probes}</p>
          <p className="mt-2">{v.rules.why}</p><p className="mt-2">{v.rules.repeats}</p>
          <p className="mt-2" data-ar4-analytic>{v.rules.analytic}</p><p className="mt-2" data-ar4-smoke>{v.rules.smoke}</p><p className="mt-2">{v.seeds.rule}</p>
        </details>
      </section>

      <section className="space-y-2" id="ar4-constraints" data-ar4-strategic>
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
