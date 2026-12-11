/**
 * TRC-1 + ACVR-2 (TRC-1 Amendment A, expanded) — added evidence on the existing Workspace control plane, rendered after
 * TRC-1's section. TRC-1's original NOT MET result is shown first and unchanged. Workspace (decides, supervises) and
 * Workbench (executes, produces evidence) are shown separately. Nothing of the route's existing content is removed or
 * moved; links lead back into the pipeline. Every number comes from trc1-acvr2-data.ts, generated from the committed
 * fixtures; npm run check:trc1-acvr2 regenerates and compares it.
 */
import Link from "next/link";
import { ACVR2_VIEW } from "./trc1-acvr2-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null | undefined, d = 4) => (x === null || x === undefined || !Number.isFinite(x) ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
type Cmp = { readonly Cprimary: number; readonly Cbaseline: number; readonly dC: number; readonly relative: number; readonly ci: { readonly lo: number; readonly hi: number }; readonly ciAboveZero: boolean; readonly marginMet: boolean };
const CmpLine = ({ label, c }: { label: string; c: Cmp }) => (
  <li>{label}: C {fmt(c.Cprimary, 6)} vs {fmt(c.Cbaseline, 6)}, ΔC {fmt(c.dC, 6)} ({fmt(c.relative * 100, 1)}%), 95% CI [{fmt(c.ci.lo, 6)}, {fmt(c.ci.hi, 6)}]{c.ciAboveZero ? " entirely above zero" : " not entirely above zero"}; 5% margin {c.marginMet ? "met" : "not met"}</li>
);

export default function TetrahedralACVR2Section() {
  const v = ACVR2_VIEW;
  const be = v.breakEven;
  const cmp = v.comparisons;
  return (
    <section id="trc-1-acvr-2" data-acvr2-verdict={v.verdict} className="mt-10 space-y-6 rounded-3xl border border-fuchsia-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-fuchsia-300">TRC-1 + ACVR-2 · TRC-1 Amendment A · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p className="text-xs text-zinc-500" data-acvr2-labels>
          TRC-1&apos;s section (above) stays unchanged. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, one virtual machine, no GPU, FPGA or ASIC · Prices are declared proxies · Not a customer-facing product
        </p>
      </header>

      <section className="space-y-2 rounded-2xl border border-rose-800 bg-rose-950/30 p-4 text-xs" data-acvr2-original>
        <h3 className="text-lg font-semibold text-white">Original TRC-1 result (permanent history): <Pill v={v.original.verdict} /></h3>
        <p>ΔC {fmt(v.original.dC, 6)}, 95% CI [{fmt(v.original.ci.lo, 6)}, {fmt(v.original.ci.hi, 6)}], learning charge {fmt(v.original.learning, 5)} priced seconds. Preregistration <span className="break-all font-mono">{v.original.preregistrationHash}</span>. Unchanged by this amendment.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.original.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
      </section>

      <section className="space-y-2 text-xs" data-acvr2-headline>
        <h3 className="text-lg font-semibold text-white">Amendment result (gates A1-A10): <Pill v={v.verdict} /></h3>
        <p>Measured sequence: {v.n.sequence} independent held-out workloads in Environment B (S1 {v.n.s1} + S2 {v.n.s2}, {v.n.unseen} from unseen families), one learned policy served across two process restarts.</p>
        <p data-acvr2-breakeven><b>Measured break-even volume: {be.statement}.</b> Bootstrap 95% interval [{be.ci.lo}, {be.ci.hiIsCensored ? `> ${v.n.sequence}` : be.ci.hi}] workloads (median {be.ci.median > v.n.sequence ? `> ${v.n.sequence}` : be.ci.median}; not reached in {fmt(be.ci.notReachedFraction * 100, 1)}% of resamples). Never extrapolated beyond the measured sequence.</p>
        <ul className="list-disc space-y-1 pl-5">
          <CmpLine label={`Amortized over ${v.n.sequence}, learning charged once, vs development-selected baseline ${v.baseline.devSelected}`} c={cmp.vsDev} />
          <CmpLine label={`Amortized over ${v.n.sequence} vs ex-post strongest baseline ${v.baseline.strongest88}`} c={cmp.vsStrongest} />
          <CmpLine label="After learning (per-workload, loads and coordination included)" c={cmp.afterLearning} />
          <CmpLine label={`Unseen families (${v.n.unseen} workloads, learning and loads apportioned)`} c={cmp.unseen} />
        </ul>
        <p className="text-zinc-500">Preregistration <span className="break-all font-mono">{v.preregistrationHash}</span>, sealed {v.sealedAt}, seal commit <span className="font-mono">{v.sealCommit.slice(0, 8)}</span>.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
        <details><summary className="cursor-pointer text-zinc-400">Gate definitions (preregistered)</summary><ul className="list-disc pl-5 text-zinc-500">{v.gateTexts.map((t) => <li key={t}>{t}</li>)}</ul></details>
      </section>

      <section className="space-y-2 rounded-2xl border border-amber-800 bg-amber-950/20 p-4 text-xs" data-acvr2-original-style>
        <h3 className="text-base font-semibold text-white">Secondary, disclosed: original-style accounting on S1 (all learning on these {v.n.s1} workloads, TRC-1&apos;s G1-G9 definitions, unchanged): <Pill v={v.originalStyle.verdict} /></h3>
        <p>ΔC {fmt(v.originalStyle.primary.dC, 6)} ({fmt((v.originalStyle.primary.relative ?? Number.NaN) * 100, 1)}%), 95% CI [{fmt(v.originalStyle.primary.ci.lo, 6)}, {fmt(v.originalStyle.primary.ci.hi, 6)}]; unseen ΔC {fmt(v.originalStyle.unseen.dC, 6)}, CI [{fmt(v.originalStyle.unseen.ci.lo, 6)}, {fmt(v.originalStyle.unseen.ci.hi, 6)}]; learning {fmt(v.originalStyle.learning, 5)}.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.originalStyle.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-sky-800 bg-sky-950/20 p-4 text-xs" data-acvr2-workspace>
          <h3 className="text-base font-semibold text-white">Workspace: decides and supervises</h3>
          <p>Learning-cost ledger: CREATE {fmt(v.learning.create, 5)} priced s in {v.learning.createEntries} itemized entries (calibration {fmt(v.learning.parts.calibration, 5)}, key passes {fmt(v.learning.parts.keyPasses, 5)}, induced sweep {fmt(v.learning.parts.inducedSweep, 5)}, selection {fmt(v.learning.parts.selection, 5)}, development retention {fmt(v.learning.parts.retention, 5)}; TRC-1&apos;s original learning charge was {fmt(v.learning.original, 5)}); LOAD at restarts {fmt(v.learning.loads, 5)}; REFRESH {v.learning.byKind.REFRESH.n}; INVALIDATE {v.learning.byKind.INVALIDATE.n}.</p>
          <p>Policy <span className="font-mono">{v.policy.id.slice(0, 12)}</span> (τ = {v.policy.tau}) served {v.policy.servesEnd.SERVE ?? 0} times; relearns avoided {v.policy.relearnAvoided}, relearns {v.policy.relearns}; policy-memory probes {v.policy.probesPassed}/{v.policy.probesTotal}; drift flags {v.policy.driftFlags}; decision-order flips {v.policy.decisionOrderFlips}.</p>
          <p>Predicted vs actual (decision-governed phases, {v.accuracy.workloads} workloads): session-refined model median |actual/predicted − 1| {fmt(v.accuracy.refined.medianAbsError * 100, 1)}%, within 2× on {fmt(v.accuracy.refined.within2x * 100, 1)}%; frozen policy model {fmt(v.accuracy.frozen.medianAbsError * 100, 1)}%, within 2× on {fmt(v.accuracy.frozen.within2x * 100, 1)}%.</p>
        </section>
        <section className="space-y-2 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-acvr2-workbench>
          <h3 className="text-base font-semibold text-white">Workbench: executes and produces evidence</h3>
          <p>ACVR-2 decisions (primary, all {v.n.sequence} workloads): {Object.entries(v.decisions).map(([k, d]) => `${k} ${d.count}`).join(" · ")}.</p>
          <p>Stopping depth discovered from the persisted policy: regret {fmt(v.depth.regret * 100, 1)}% (limit 10%), below max on {v.depth.belowMax}, above zero on {v.depth.aboveZero}, equal to the hindsight best on {v.depth.exactMatches}; D and E″ agree: {String(v.depth.dAndEAgree)}.</p>
          <p>Correct outcomes: {Object.entries(v.correctness.correctCounts).map(([k, c]) => `${k} ${c}`).join(" · ")}; unit checks failed {v.correctness.selfFailed}. P3 reproduction mismatches {v.reproduction.mismatchCount} of {v.reproduction.compared}. Noise mean {fmt(v.noise.mean, 2)}, max {fmt(v.noise.max, 2)} ({v.noise.pass ? "pass" : "fail"}).</p>
        </section>
      </div>

      <div className="overflow-x-auto" data-acvr2-curve>
        <h3 className="text-base font-semibold text-white">Cumulative cost curve (measured; learning paid at n = 0)</h3>
        <table className="w-full text-left text-xs">
          <thead><tr>{["workloads served", "sequence", "cumulative E″ (learning incl.)", "cumulative baseline", "E″ per correct", "baseline per correct"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{v.curve.map((p) => <tr key={p.n}><td className={cell}>{p.n}</td><td className={cell}>{p.s}</td><td className={cell}>{fmt(p.cumPrimary)}</td><td className={cell}>{fmt(p.cumBaseline)}</td><td className={cell}>{fmt(p.cpcPrimary, 6)}</td><td className={cell}>{fmt(p.cpcBaseline, 6)}</td></tr>)}</tbody>
        </table>
      </div>

      <details className="text-xs text-zinc-400"><summary className="cursor-pointer">Phase plan, directory mapping, run recipe, evidence boundary, disclosures</summary>
        <ul className="list-disc pl-5">{v.phasePlan.map((p) => <li key={p.phase}><b>{p.phase}</b> (Environment {p.environment}{p.restartBefore ? ", after a restart" : ""}): {p.serves}; {p.policy}</li>)}</ul>
        <p className="mt-2">{v.directoryMapping}</p>
        <ol className="mt-2 list-decimal pl-5">{v.recipe.map((r) => <li key={r}>{r.replace(/^\d+\. /, "")}</li>)}</ol>
        <p className="mt-2">{v.evidenceBoundary}</p>
        <p className="mt-2">Smoke disclosure: {v.smokeDisclosure}</p>
        <ul className="mt-2 list-disc pl-5">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </details>

      <p className="text-xs text-zinc-500">
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>{" · "}<a href="#trc-1" className={linkClass}>TRC-1 section</a>
      </p>
    </section>
  );
}
