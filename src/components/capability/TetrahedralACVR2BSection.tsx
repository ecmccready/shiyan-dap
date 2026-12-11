/**
 * TRC-1 + ACVR-2 Amendment B — added evidence on the existing Workspace control plane, rendered after Amendment A's
 * section. The prior NOT MET results (TRC-1 and #113) are shown first and unchanged. Nothing of the route's existing
 * content is removed or moved; links lead back into the pipeline. Every number comes from trc1-acvr2b-data.ts, generated
 * from the committed fixtures; npm run check:trc1-acvr2b regenerates and compares it.
 */
import Link from "next/link";
import { B_VIEW } from "./trc1-acvr2b-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null | undefined, d = 4) => (x === null || x === undefined || !Number.isFinite(x) ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
type Cmp = { readonly Cprimary: number; readonly Cbaseline: number; readonly dC: number; readonly relative: number; readonly ci: { readonly lo: number; readonly hi: number }; readonly ciAboveZero: boolean; readonly marginMet: boolean };
const CmpLine = ({ label, c }: { label: string; c: Cmp }) => (
  <li>{label}: C {fmt(c.Cprimary, 6)} vs {fmt(c.Cbaseline, 6)}, ΔC {fmt(c.dC, 6)} ({fmt(c.relative * 100, 1)}%), 95% CI [{fmt(c.ci.lo, 6)}, {fmt(c.ci.hi, 6)}]{c.ciAboveZero ? " entirely above zero" : " not entirely above zero"}; 5% margin {c.marginMet ? "met" : "not met"}</li>
);

export default function TetrahedralACVR2BSection() {
  const v = B_VIEW;
  const be = v.breakEven;
  const cmp = v.comparisons;
  return (
    <section id="trc-1-acvr-2b" data-acvr2b-verdict={v.verdict} className="mt-10 space-y-6 rounded-3xl border border-violet-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-300">TRC-1 + ACVR-2 · Amendment B · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p className="text-xs text-zinc-500" data-acvr2b-labels>
          Earlier sections (above) stay unchanged. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, one virtual machine, no GPU, FPGA or ASIC · Prices are declared proxies · Not a customer-facing product
        </p>
      </header>

      <section className="space-y-2 rounded-2xl border border-rose-800 bg-rose-950/30 p-4 text-xs" data-acvr2b-prior>
        <h3 className="text-lg font-semibold text-white">Prior results (permanent history): TRC-1 <Pill v="NOT MET" /> · Amendment A (#113) <Pill v={v.prior.verdict113} /></h3>
        <p>{v.prior.text}</p>
        <p>Targeted shortfalls: A3 (break-even {v.prior.breakEven113.statement}) and A6 (unseen ΔC {fmt(v.prior.unseen113.dC, 6)}, CI [{fmt(v.prior.unseen113.ci.lo, 6)}, {fmt(v.prior.unseen113.ci.hi, 6)}]).</p>
        <details><summary className="cursor-pointer text-zinc-400">Analysis of #113&apos;s recorded data and the mechanisms (declared before the seal)</summary><p className="mt-1">{v.shortfallAnalysis}</p><p className="mt-1">{v.mechanisms}</p></details>
      </section>

      <section className="space-y-2 text-xs" data-acvr2b-headline>
        <h3 className="text-lg font-semibold text-white">Amendment B result (A1-A10 carried with identical definitions, plus N1-N2): <Pill v={v.verdict} /></h3>
        <p>Measured sequence: {v.n.sequence} fresh held-out workloads in Environment B (S1 {v.n.s1} + S2 {v.n.s2}; {v.n.unseen} from unseen families, raised for statistical power from #113&apos;s {v.thresholds.unseenN113}), one learned policy served across two process restarts.</p>
        <p data-acvr2b-breakeven><b>Measured break-even volume: {be.statement}.</b> Bootstrap 95% interval [{be.ci.lo}, {be.ci.hiIsCensored ? `> ${v.n.sequence}` : be.ci.hi}] workloads. Never extrapolated beyond the measured sequence.</p>
        <ul className="list-disc space-y-1 pl-5">
          <CmpLine label={`Amortized over ${v.n.sequence}, learning charged once, vs development-selected baseline ${v.baseline.devSelected}`} c={cmp.vsDev} />
          <CmpLine label={`Amortized over ${v.n.sequence} vs ex-post strongest baseline ${v.baseline.strongest88}`} c={cmp.vsStrongest} />
          <CmpLine label="After learning (per-workload, loads and coordination included)" c={cmp.afterLearning} />
          <CmpLine label={`Unseen families (${v.n.unseen} workloads, learning and loads apportioned)`} c={cmp.unseen} />
        </ul>
        <p className="text-zinc-500">Preregistration <span className="break-all font-mono">{v.preregistrationHash}</span>, sealed {v.sealedAt}, seal commit <span className="font-mono">{v.sealCommit.slice(0, 8)}</span>.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
        <details><summary className="cursor-pointer text-zinc-400">Gate definitions (preregistered)</summary><ul className="list-disc pl-5 text-zinc-500">{[...v.carriedGateTexts, ...v.newGateTexts].map((t) => <li key={t}>{t}</li>)}</ul></details>
      </section>

      <section className="space-y-2 rounded-2xl border border-amber-800 bg-amber-950/20 p-4 text-xs" data-acvr2b-original-style>
        <h3 className="text-base font-semibold text-white">Secondary: original-style accounting on S1 (TRC-1&apos;s G1-G9, unchanged): <Pill v={v.originalStyle.verdict} /></h3>
        <p>ΔC {fmt(v.originalStyle.primary.dC, 6)}, 95% CI [{fmt(v.originalStyle.primary.ci.lo, 6)}, {fmt(v.originalStyle.primary.ci.hi, 6)}]; learning {fmt(v.originalStyle.learning, 5)}.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.originalStyle.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-sky-800 bg-sky-950/20 p-4 text-xs" data-acvr2b-workspace>
          <h3 className="text-base font-semibold text-white">Workspace: decides and supervises</h3>
          <p>Learning-cost ledger: CREATE {fmt(v.learning.create, 6)} priced s in {v.learning.createEntries} entries (calibration {fmt(v.learning.parts.calibration, 6)}, key passes {fmt(v.learning.parts.keyPasses, 6)}, induced sweep {fmt(v.learning.parts.inducedSweep, 6)}, selection {fmt(v.learning.parts.selection, 6)}, development retention {fmt(v.learning.parts.retention, 6)}); LOAD at process starts {fmt(v.learning.loads, 6)}.</p>
          <p>M1 restart loads (unit journal): P2b {fmt(v.unitLoads.p2b?.priced, 6)} for {v.unitLoads.p2b?.records ?? 0} records, P4 {fmt(v.unitLoads.p4?.priced, 6)} for {v.unitLoads.p4?.records ?? 0} records (#113 per record: P2b {fmt(v.loadPerRecord113.p2b * 1e6, 3)}e-6, P4 {fmt(v.loadPerRecord113.p4 * 1e6, 3)}e-6). Deferred first-admission checks: P2b {v.deferredChecks.p2b}, P4 {v.deferredChecks.p4}. M1 probes {v.m1Probes.filter((p) => p.pass).length}/{v.m1Probes.length}.</p>
          <p>Policy <span className="font-mono">{v.policy.id.slice(0, 12)}</span> (τ = {v.policy.tau}) served {v.policy.servesEnd.SERVE ?? 0} times; relearns {v.policy.relearns}; policy-memory probes {v.policy.probesPassed}/{v.policy.probesTotal}. Predicted vs actual: refined median error {fmt(v.accuracy.refined.medianAbsError * 100, 1)}%.</p>
        </section>
        <section className="space-y-2 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-acvr2b-workbench>
          <h3 className="text-base font-semibold text-white">Workbench: executes and produces evidence</h3>
          <p>ACVR-2 decisions (E″b, all {v.n.sequence} workloads): {Object.entries(v.decisions).map(([k, d]) => `${k} ${d.count}`).join(" · ")}.</p>
          <p>Stopping depth discovered from the persisted policy: regret {fmt(v.depth.regret * 100, 1)}% (limit 10%), equal to the hindsight best on {v.depth.exactMatches}.</p>
          <p>Correct outcomes: {Object.entries(v.correctness.correctCounts).map(([k, c]) => `${k} ${c}`).join(" · ")}. P3 reproduction mismatches {v.reproduction.mismatchCount} of {v.reproduction.compared}. Noise mean {fmt(v.noise.mean, 2)}, max {fmt(v.noise.max, 2)} ({v.noise.pass ? "pass" : "fail"}).</p>
        </section>
      </div>

      <div className="overflow-x-auto" data-acvr2b-curve>
        <h3 className="text-base font-semibold text-white">Cumulative cost curve (measured; learning paid at n = 0)</h3>
        <table className="w-full text-left text-xs">
          <thead><tr>{["workloads served", "sequence", "cumulative E″b (learning incl.)", "cumulative baseline", "E″b per correct", "baseline per correct"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{v.curve.map((p) => <tr key={p.n}><td className={cell}>{p.n}</td><td className={cell}>{p.s}</td><td className={cell}>{fmt(p.cumPrimary)}</td><td className={cell}>{fmt(p.cumBaseline)}</td><td className={cell}>{fmt(p.cpcPrimary, 6)}</td><td className={cell}>{fmt(p.cpcBaseline, 6)}</td></tr>)}</tbody>
        </table>
      </div>

      <details className="text-xs text-zinc-400"><summary className="cursor-pointer">Per-family breakdown, directory mapping, evidence boundary, disclosures</summary>
        <ul className="list-disc pl-5">{v.perFamily.map((f) => <li key={f.family}>{f.family}: n {f.n}, mean baseline − E″b {fmt(f.meanBaselineMinusPrimary, 6)} (sd {fmt(f.sd, 6)})</li>)}</ul>
        <p className="mt-2">{v.directoryMapping}</p>
        <p className="mt-2">{v.evidenceBoundary}</p>
        <p className="mt-2">Smoke disclosure: {v.smokeDisclosure}</p>
        <ul className="mt-2 list-disc pl-5">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </details>

      <p className="text-xs text-zinc-500">
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>{" · "}<a href="#trc-1-acvr-2" className={linkClass}>Amendment A section</a>
      </p>
    </section>
  );
}
