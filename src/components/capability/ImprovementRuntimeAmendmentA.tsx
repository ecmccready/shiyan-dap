/**
 * AIR-1A — AIR-1 Amendment A (Adaptive Cost Intelligence): added evidence on the existing Workspace control plane,
 * rendered after AIR-1's section; AIR-1's section and results are unchanged history and nothing of the route's existing
 * content is removed or moved. Every number comes from improvement-runtime-v1a-data.ts, generated from the committed
 * AIR-1A fixtures; npm run check:improvement-runtime-v1a regenerates and compares it.
 */
import Link from "next/link";
import { AIR1A_VIEW } from "./improvement-runtime-v1a-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null, d = 4) => (x === null ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" || v === "BETTER" || v === "NON-INFERIOR" || v === "true" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" || v === "WORSE" || v === "false" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;

export default function ImprovementRuntimeAmendmentA() {
  const v = AIR1A_VIEW;
  return (
    <section id="air-1a" data-air1a-verdict={v.verdict} className="mt-10 space-y-6 rounded-3xl border border-violet-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-300">AIR-1A · Amendment A · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p>{v.question}</p>
        <p className="text-xs text-zinc-500" data-air1a-labels>
          AIR-1&apos;s own verdict (above) stays unchanged; AIR-1A has its own preregistration and results. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, no GPU on this machine · Price is a declared proxy, not a market price · Not a customer-facing product.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3" data-air1a-headline>
        <Pill v={v.verdict} />
        <span>{v.reason}.</span>
      </div>

      <section className="space-y-2" data-air1a-j>
        <h3 className="text-lg font-semibold text-white">Cost per verified outcome, held-out, all costs</h3>
        <p className="text-xs text-zinc-500">J = (C_execution + C_planning + C_learning + C_exploration + C_verification + C_memory) / N_verified over {v.j.instances} held-out instances. Baseline selected on development data only: <span className="font-mono">{v.baseline}</span>. ΔJ = {fmt(v.j.deltaJ, 6)} ({fmt(v.j.relativePct, 2)}%), 95% CI [{fmt(v.j.ci[0], 6)}, {fmt(v.j.ci[1], 6)}], entirely above zero: {String(v.j.ciEntirelyPositive)}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr>{["arm", "J", "exec", "plan", "learn", "explore", "verify", "memory", "N"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>{v.arms.map((a) => (
              <tr key={a.arm}><td className={cell}>{a.arm}{a.arm === v.baseline ? " (baseline)" : ""}</td><td className={cell}>{fmt(a.J, 6)}</td><td className={cell}>{fmt(a.execution)}</td><td className={cell}>{fmt(a.planning)}</td><td className={cell}>{fmt(a.learning)}</td><td className={cell}>{fmt(a.exploration)}</td><td className={cell}>{fmt(a.verification)}</td><td className={cell}>{fmt(a.memory)}</td><td className={cell}>{a.nVerified}/{a.nOutcomes}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-400">Disclosure: the ex-post strongest fixed arm on held-out was {v.disclosure.strongestHeldOut} (ΔJ {fmt(v.disclosure.deltaJ, 6)}, {fmt(v.disclosure.relativePct, 2)}%, CI [{fmt(v.disclosure.ci[0], 6)}, {fmt(v.disclosure.ci[1], 6)}]). Fixed arms with lower held-out J than adaptive: {v.disclosure.fixedArmsBeatingAdaptive.length ? v.disclosure.fixedArmsBeatingAdaptive.join(", ") : "none"}.</p>
      </section>

      <section className="grid gap-2 sm:grid-cols-3" data-air1a-evidence>
        {Object.entries(v.evidence).map(([k, x]) => (<div key={k} className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">{k}</p><Pill v={String(x)} /></div>))}
        {Object.entries(v.gates).map(([g, x]) => (<div key={g} className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">{g}</p><Pill v={x} /></div>))}
      </section>

      <section className="space-y-2" data-air1a-generalization>
        <h3 className="text-lg font-semibold text-white">Generalization: unseen and out-of-distribution workloads</h3>
        <p className="text-xs">Unseen subset vs {v.baseline} (AIR-1&apos;s global fallback): <Pill v={v.generalization.verdict} /> ΔJ_u {fmt(v.generalization.deltaJ, 6)}, CI [{fmt(v.generalization.ci[0], 6)}, {fmt(v.generalization.ci[1], 6)}]. {Object.entries(v.generalization.byKind).map(([k, g]) => `${k}: ${g.verdict} (ΔJ ${fmt(g.deltaJ, 6)})`).join("; ")}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr>{["workload", "kind", "action", "chosen", "best fixed (ex post)"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>{v.perJob.map((j) => (<tr key={j.job}><td className={cell}>{j.job}</td><td className={cell}>{j.kind}</td><td className={cell}>{j.action}</td><td className={cell}>{j.chosen}</td><td className={cell}>{j.bestFixed}</td></tr>))}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-1 text-xs text-zinc-400" data-air1a-learning>
        <h3 className="text-lg font-semibold text-white">Development, exploration and memory</h3>
        <p>Condition cells after development: {v.conditional.before.cells} ({v.conditional.before.retained} retained, {v.conditional.before.conditional} conditional, {v.conditional.before.rejected} rejected). Targeted exploration: {v.exploration.executions} executions ({v.exploration.verified} verified, cost {fmt(v.exploration.cost)}; {v.exploration.stopped}). At the freeze: {v.conditional.atFreeze.retained} retained, {v.conditional.atFreeze.conditional} conditional ({v.conditional.atFreeze.resolvable} resolvable), {v.conditional.atFreeze.rejected} rejected. Learning overhead {fmt(v.learning)}. Held-out decisions: {Object.entries(v.decisions).map(([k, n]) => `${k} ${n}`).join(", ")}.</p>
        <p>Restart: P2 load accepted {String(v.restart.loadAccepted)}, model reproduced {String(v.restart.modelOk)}, P3 reproduction {String(v.restart.reproduced)}, journal {String(v.restart.journal.ok)} ({v.restart.journal.lines} lines), replay {String(v.restart.replay)}. Noise: mean {fmt(v.noise.meanForeign, 3)}, max {fmt(v.noise.maxForeign, 3)} foreign cores ({v.noise.pass ? "pass" : "fail"}). Probes: {v.probes.filter((p) => p.pass).length}/{v.probes.length} hold.</p>
        <p>Preregistration hash <span className="break-all font-mono">{v.preregistrationHash}</span>. Commits: seal {v.commits.seal.slice(0, 8)}, P1 {v.commits.p1.slice(0, 8)}, P2 {v.commits.p2.slice(0, 8)}. Machine: {v.machine.cpu}, {v.machine.cores} logical cores.</p>
        {v.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{v.notes.map((n) => <li key={n.id}><span className="text-zinc-300">{n.id} {n.title}.</span> {n.note}</li>)}</ul>}
        <ul className="list-disc space-y-1 pl-5">{v.scope.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <p className="text-xs text-zinc-400" data-air1a-pipeline>
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>
      </p>
    </section>
  );
}
