/**
 * TRC-1 + ACVR-2 Amendment I — added evidence on the existing Workspace control plane, rendered after Amendment H's
 * section. The prior NOT MET results (TRC-1, #113, #114, #115, #116, #117, #118, #119 and #120) are shown first and unchanged.
 * Nothing of the route's existing content is removed or moved; links lead back into the pipeline. Every number comes from
 * trc1-acvr2i-data.ts, generated from the committed fixtures; npm run check:trc1-acvr2i regenerates and compares it.
 */
import Link from "next/link";
import { I_VIEW } from "./trc1-acvr2i-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null | undefined, d = 4) => (x === null || x === undefined || !Number.isFinite(x) ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
type Cmp = { readonly Cprimary: number; readonly Cbaseline: number; readonly dC: number; readonly relative: number; readonly ci: { readonly lo: number; readonly hi: number }; readonly ciAboveZero: boolean; readonly marginMet: boolean };
const CmpLine = ({ label, c }: { label: string; c: Cmp }) => (
  <li>{label}: C {fmt(c.Cprimary, 6)} vs {fmt(c.Cbaseline, 6)}, ΔC {fmt(c.dC, 6)} ({fmt(c.relative * 100, 1)}%), 95% CI [{fmt(c.ci.lo, 6)}, {fmt(c.ci.hi, 6)}]{c.ciAboveZero ? " entirely above zero" : " not entirely above zero"}; 5% margin {c.marginMet ? "met" : "not met"}</li>
);

export default function TetrahedralACVR2ISection() {
  const v = I_VIEW;
  const rep = v.replication;
  const be = v.breakEven;
  const cmp = v.comparisons;
  return (
    <section id="trc-1-acvr-2i" data-acvr2i-verdict={v.verdict} data-acvr2i-replication-verdict={rep?.verdict ?? "INSUFFICIENT_EVIDENCE"} className="mt-10 space-y-6 rounded-3xl border border-indigo-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-indigo-300">TRC-1 + ACVR-2 · Amendment I · Workspace control plane · NC2 closure effort · 9th sealed attempt</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p className="text-xs text-zinc-500" data-acvr2i-labels>
          Earlier sections (above) stay unchanged. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, one virtual machine, no GPU, FPGA or ASIC · Prices are declared proxies · Not a customer-facing product
        </p>
      </header>

      <section className="space-y-2 rounded-2xl border border-rose-800 bg-rose-950/30 p-4 text-xs" data-acvr2i-prior>
        <h3 className="text-lg font-semibold text-white">Prior results (permanent history): TRC-1 <Pill v="NOT MET" /> · Amendment A (#113) <Pill v="NOT MET" /> · Amendment B (#114) <Pill v="NOT MET" /> · Amendment C (#115) <Pill v="NOT MET" /> · Amendment D (#116) <Pill v="NOT MET" /> · Amendment E (#117) <Pill v="NOT MET" /> · Amendment F (#118) <Pill v="NOT MET" /> · Amendment G (#119) <Pill v={v.prior.verdict119} /> · Amendment H (#120) <Pill v={v.prior.verdict120} /></h3>
        <p>{v.prior.text}</p>
        <p>{v.frame}</p>
        <p>#120&apos;s sole carried shortfall, the target of this run: {Object.entries(v.prior.gates120).filter(([, g]) => g !== "MET").map(([k]) => k).join(", ")} NOT MET (refined {fmt(v.prior.accuracy120.medianAbsLogErrorRefined, 4)} vs frozen {fmt(v.prior.accuracy120.medianAbsLogErrorFrozen, 4)}, paired CI [{fmt(v.prior.accuracy120.ci[0], 4)}, {fmt(v.prior.accuracy120.ci[1], 4)}]; H1 on a near-zero-bias draw). #120 otherwise: amortized ΔC {fmt(v.prior.vsDev120.dC, 6)} ({fmt(v.prior.vsDev120.relative * 100, 1)}%), CI [{fmt(v.prior.vsDev120.ci.lo, 6)}, {fmt(v.prior.vsDev120.ci.hi, 6)}]; after learning {fmt(v.prior.afterLearning120.relative * 100, 1)}%; EW2 {fmt(v.prior.enterprise120.relative * 100, 1)}%; break-even {v.prior.breakEven120.statement}; replication {v.prior.replicationVerdict120} (RNC2 {v.prior.replicationGates120?.RNC2 ?? "n/a"}).</p>
        <p data-acvr2i-attempt><b>{v.attempt}</b></p>
        <p className="rounded-xl border border-rose-900 p-3" data-acvr2i-t158u><b>Owner assessment (t158u, preserved verbatim):</b> &ldquo;{v.assessmentT158u}&rdquo;</p>
        <details><summary className="cursor-pointer text-zinc-400">NC2 analysis of #115-#120&apos;s recorded data (FINDINGS), I1, the expected pass probabilities and the REPLICATION block (declared before the seal)</summary><p className="mt-1">{v.shortfallAnalysis}</p><p className="mt-1">{v.mechanisms}</p><p className="mt-1">{v.i1Rule}</p><p className="mt-1">Carried unchanged from #119 / #120: {v.g1Rule}</p><p className="mt-1">{v.g2Rule}</p><p className="mt-1">{v.g3Rule}</p><p className="mt-1">{v.ew4Rule}</p><p className="mt-1">{v.replicationRule}</p><p className="mt-1">{v.verdictRule}</p><p className="mt-1">Expected pass probabilities (preregistered; {v.expectedPass.attempt}): NC2 {v.expectedPass.NC2}; every other carried gate jointly {v.expectedPass.otherCarriedJoint}; carried joint {v.expectedPass.carriedJoint}; RNC2 {v.expectedPass.RNC2}. {v.expectedPass.note}</p></details>
      </section>

      <section className="space-y-2 rounded-2xl border border-zinc-700 p-4 text-xs" data-acvr2i-assessment>
        <h3 className="text-base font-semibold text-white">Honest context</h3>
        <ul className="list-disc space-y-1 pl-5">{v.assessment.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>

      <section className="space-y-2 text-xs" data-acvr2i-headline>
        <h3 className="text-lg font-semibold text-white">Amendment I carried result (A1-A10, N1-N2, NC1-NC5, EW1-EW3 recomputed in full with identical definitions, N = 88): <Pill v={v.verdict} /></h3>
        <p>Measured sequence: {v.n.sequence} fresh held-out workloads in Environment B (S1 {v.n.s1} + S2 {v.n.s2}; {v.n.unseen} from unseen families, as in #115-#120), one learned policy served across two process restarts; then the POWER sequence S3 ({v.p5?.workloads ?? 0} more fresh workloads) after a third restart and the REPLICATION sequences R1-R3 ({v.p6?.workloads ?? 0} more fresh workloads) after a fourth, used only by the reported extra gates. G1: memoized residual close in {v.g1.memoizedCloses} of {v.g1.primaryRuns} primary runs ({v.g1.products} products against {v.g1.flatProducts} for the flat close, same values). G3: first-pass τ {v.g3.firstTau}; {v.g3.candidates} F2 candidates tested, {v.g3.flipping} could change τ, {v.g3.remeasured} re-measured; final τ {v.g3.finalTau}. I1 (evidence-gated refinement): fired on {v.i1.primary.fired} of {v.i1.primary.workloads} primary workloads (plain global candidate {v.i1.primary.firedG}, H1 candidate {v.i1.primary.firedH}; frozen exact otherwise) and {v.i1.pooled.fired} of {v.i1.pooled.workloads} pooled; by process {v.i1.primary.byProcess.map((p) => `${p.process} ${p.fired}/${p.workloads}`).join(", ")}. G1 and G3 are #119&apos;s (as in #120), imported unchanged.</p>
        <p data-acvr2i-breakeven><b>Measured break-even volume: {be.statement}.</b> Bootstrap 95% interval [{be.ci.lo}, {be.ci.hiIsCensored ? `> ${v.n.sequence}` : be.ci.hi}] workloads. Never extrapolated beyond the measured sequence.</p>
        <ul className="list-disc space-y-1 pl-5">
          <CmpLine label={`Amortized over ${v.n.sequence}, learning charged once, vs development-selected baseline ${v.baseline.devSelected}`} c={cmp.vsDev} />
          <CmpLine label={`Amortized over ${v.n.sequence} vs ex-post strongest baseline ${v.baseline.strongest88}`} c={cmp.vsStrongest} />
          <CmpLine label="After learning (per-workload, loads and coordination included)" c={cmp.afterLearning} />
          <CmpLine label={`Unseen families (${v.n.unseen} workloads, learning and loads apportioned)`} c={cmp.unseen} />
        </ul>
        <div className="rounded-xl border border-zinc-700 p-3" data-acvr2i-dp1>
          <p><b>Extra gate DP1 (POWER, reported; not part of the verdict): <Pill v={v.extraGates.DP1} /></b> A4&apos;s identical computation over {v.dp1?.n.sequence ?? 0} workloads (S1 + S2 + S3). The carried A4 above uses N = 88, as in #115-#120.</p>
          {v.dp1 ? <ul className="list-disc space-y-1 pl-5"><CmpLine label={`DP1 vs development-selected baseline ${v.dp1.baseline.devSelected}`} c={v.dp1.vsDev} /><CmpLine label={`DP1 vs ex-post strongest baseline ${v.dp1.baseline.strongest88}`} c={v.dp1.vsStrongest} /></ul> : null}
        </div>
        <div className="rounded-xl border border-zinc-700 p-3" data-acvr2i-power>
          <p><b>Extra gates EP1 <Pill v={v.extraGates.EP1} /> and EP2 <Pill v={v.extraGates.EP2} /> (POWER, reported; not part of the verdict):</b> A6&apos;s and A9&apos;s identical computations over {v.power?.n.sequence ?? 0} workloads (S1 + S2 + S3; {v.power?.n.unseen ?? 0} unseen). The carried A6 and A9 above use N = 88 (42 unseen).</p>
          {v.power ? <ul className="list-disc space-y-1 pl-5"><CmpLine label={`EP1 unseen families (${v.power.unseen.n} workloads)`} c={v.power.unseen} /><li>EP2 depth regret {fmt(v.power.depth.regret * 100, 1)}% at τ {v.power.depth.tau} (limit 10%)</li></ul> : null}
        </div>
        <div className="rounded-xl border border-violet-700 p-3" data-acvr2i-replication>
          <p><b>REPLICATION (extra statistical power, fixed before the seal; reported next to the carried verdict, never substituted): <Pill v={rep?.verdict ?? "INSUFFICIENT_EVIDENCE"} /></b> A3&apos;s, A4&apos;s, A6&apos;s, A9&apos;s and NC2&apos;s identical computations over {rep?.n.sequence ?? 0} workloads (S1 + S2 + S3 + R1-R3; {rep?.n.unseen ?? 0} unseen), learning charged once.</p>
          <div className="flex flex-wrap gap-2">{Object.entries(rep?.gates ?? {}).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
          {rep ? <ul className="list-disc space-y-1 pl-5"><li>R3 break-even: {rep.breakEven.statement}</li><CmpLine label={`R4 vs development-selected baseline ${rep.baseline.devSelected}`} c={rep.comparisons.vsDev} /><CmpLine label={`R4 vs ex-post strongest baseline ${rep.baseline.strongest88}`} c={rep.comparisons.vsStrongest} /><CmpLine label={`R6 unseen families (${rep.n.unseen} workloads)`} c={rep.comparisons.unseen} /><li>R9 depth regret {fmt(rep.depth.regret * 100, 1)}% at τ {rep.depth.tau} (limit 10%)</li><li>RNC2 refined vs frozen median |log error| {fmt(rep.accuracy.medianAbsLogErrorRefined, 4)} vs {fmt(rep.accuracy.medianAbsLogErrorFrozen, 4)}, paired CI [{fmt(rep.accuracy.ci[0], 4)}, {fmt(rep.accuracy.ci[1], 4)}]</li></ul> : null}
        </div>
        <p className="text-zinc-500">Preregistration <span className="break-all font-mono">{v.preregistrationHash}</span>, sealed {v.sealedAt}, seal commit <span className="font-mono">{v.sealCommit.slice(0, 8)}</span>.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
        <details><summary className="cursor-pointer text-zinc-400">Gate definitions (preregistered)</summary><ul className="list-disc pl-5 text-zinc-500">{[...v.carriedGateTexts, ...v.newGateTexts, ...v.distinctions].map((t) => <li key={t}>{t}</li>)}</ul></details>
      </section>

      <div className="overflow-x-auto" data-acvr2i-closure>
        <h3 className="text-base font-semibold text-white">Shortfall-closure table (preregistered; status from the sealed run)</h3>
        <table className="w-full text-left text-xs">
          <thead><tr>{["#", "earlier shortfall", "hypothesis", "change", "metric", "gate", "status"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{v.closure.map((c) => <tr key={c.row}><td className={cell}>{c.row}</td><td className={cell}>{c.shortfall}</td><td className={cell}>{c.hypothesis}</td><td className={cell}>{c.change}</td><td className={cell}>{c.metric}</td><td className={cell}>{c.gate}</td><td className={cell}><Pill v={c.status === "CLOSED" ? "MET" : "NOT MET"} /> {c.status}</td></tr>)}</tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-sky-800 bg-sky-950/20 p-4 text-xs" data-acvr2i-refinement>
          <h3 className="text-base font-semibold text-white">Refined vs frozen prediction (NC2) <Pill v={v.gates.NC2} /></h3>
          <p>Over {v.accuracyE.n} primary workloads: median |log(actual/predicted)| refined {fmt(v.accuracyE.medianAbsLogErrorRefined, 3)} vs frozen {fmt(v.accuracyE.medianAbsLogErrorFrozen, 3)}; paired mean difference (frozen − refined) {fmt(v.accuracyE.meanDifference, 3)}, 95% CI [{fmt(v.accuracyE.ci[0], 3)}, {fmt(v.accuracyE.ci[1], 3)}]. Median |actual/predicted − 1|: refined {fmt(v.accuracyE.medianAbsRatioErrorRefined, 3)} vs frozen {fmt(v.accuracyE.medianAbsRatioErrorFrozen, 3)}.</p>
          <p className="text-zinc-500">I1 (evidence-gated refinement): each workload keeps the frozen prediction exactly unless the recorded prequential gains of a candidate correction (H1&apos;s, or a plain global median correction with shrinkage {v.thresholds.i1GlobalShrinkage}) number at least {v.thresholds.i1MinGains} and have a mean above {v.thresholds.i1GainT} standard error; a zero-bias draw like #120&apos;s therefore cannot pass NC2 (the gate stays closed or the gain is not distinguishable). #120 for comparison: refined {fmt(v.prior.accuracy120.medianAbsLogErrorRefined, 4)} vs frozen {fmt(v.prior.accuracy120.medianAbsLogErrorFrozen, 4)}. REPLICATION over 440 (supporting only): refined {fmt(v.replication?.accuracy.medianAbsLogErrorRefined, 4)} vs frozen {fmt(v.replication?.accuracy.medianAbsLogErrorFrozen, 4)} (RNC2 <Pill v={v.replication?.gates.RNC2 ?? "INSUFFICIENT_EVIDENCE"} />; #120: refined {fmt(v.prior.replicationAccuracy120?.medianAbsLogErrorRefined, 4)} vs frozen {fmt(v.prior.replicationAccuracy120?.medianAbsLogErrorFrozen, 4)}, RNC2 {v.prior.replicationGates120?.RNC2 ?? "n/a"}).</p>
        </section>
        <section className="space-y-2 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-acvr2i-enterprise>
          <h3 className="text-base font-semibold text-white">Enterprise track: a repo Workbench task (not a customer or production workload)</h3>
          <p>{v.enterprise.packets} acceptance packets: plain verification {fmt(v.enterprise.C.PLAIN, 6)} vs reuse {fmt(v.enterprise.C.REUSE, 6)} priced s per packet; saving {fmt(v.enterprise.dC, 6)} ({fmt(v.enterprise.relative * 100, 1)}%), 95% CI [{fmt(v.enterprise.ci[0], 6)}, {fmt(v.enterprise.ci[1], 6)}]{v.enterprise.ciAboveZero ? " entirely above zero" : " not entirely above zero"}; 5% margin {v.enterprise.marginMet ? "met" : "not met"}. Reuse hits {v.enterprise.reuseHits}, cold {v.enterprise.cold}, fallbacks {v.enterprise.fallbacks}; outputs identical {v.enterprise.identical ? "yes" : "no"}; tamper probes {v.enterprise.tamper.filter((t) => t.pass).length}/{v.enterprise.tamper.length}; fresh-process reproduction {v.enterprise.reproduced ? "yes" : "no"}.</p>
          <div className="flex flex-wrap gap-2">{Object.entries(v.enterprise.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
          <details><summary className="cursor-pointer text-zinc-400">Track definition (preregistered)</summary><p className="mt-1 text-zinc-500">{v.enterprise.rule}</p></details>
          {v.enterpriseUnseen ? <div className="rounded-xl border border-emerald-900 p-3" data-acvr2i-ew4>
            <p><b>EW4 unseen enterprise workloads (reported; not part of the verdict): <Pill v={v.enterpriseUnseen.gate} /></b> {v.enterpriseUnseen.packets} packets from the final unit journals of #115-#118 (reused from #119, as in #120): plain {fmt(v.enterpriseUnseen.C.PLAIN, 6)} vs reuse {fmt(v.enterpriseUnseen.C.REUSE, 6)}; saving {fmt(v.enterpriseUnseen.dC, 6)} ({fmt(v.enterpriseUnseen.relative * 100, 1)}%), 95% CI [{fmt(v.enterpriseUnseen.ci[0], 6)}, {fmt(v.enterpriseUnseen.ci[1], 6)}]{v.enterpriseUnseen.ciAboveZero ? " entirely above zero" : " not entirely above zero"}; 5% margin {v.enterpriseUnseen.marginMet ? "met" : "not met"}; outputs identical {v.enterpriseUnseen.identical ? "yes" : "no"}; tamper probes refused {v.enterpriseUnseen.tamperOk ? "all" : "not all"}.</p>
            <ul className="list-disc pl-5">{v.enterpriseUnseen.perJournal.map((j) => <li key={j.journal}>{j.journal}: {j.packets} packets, saving {fmt(j.relative * 100, 1)}%</li>)}</ul>
            <details><summary className="cursor-pointer text-zinc-400">EW4 definition (preregistered)</summary><p className="mt-1 text-zinc-500">{v.enterpriseUnseen.rule}</p></details>
          </div> : null}
        </section>
      </div>

      <section className="space-y-2 rounded-2xl border border-amber-800 bg-amber-950/20 p-4 text-xs" data-acvr2i-original-style>
        <h3 className="text-base font-semibold text-white">Secondary: original-style accounting on S1 (TRC-1&apos;s G1-G9, unchanged): <Pill v={v.originalStyle.verdict} /></h3>
        <p>ΔC {fmt(v.originalStyle.primary.dC, 6)}, 95% CI [{fmt(v.originalStyle.primary.ci.lo, 6)}, {fmt(v.originalStyle.primary.ci.hi, 6)}]; learning {fmt(v.originalStyle.learning, 5)}.</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.originalStyle.gates).map(([g, s]) => <span key={g}>{g} <Pill v={s} /></span>)}</div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-sky-800 bg-sky-950/20 p-4 text-xs" data-acvr2i-workspace>
          <h3 className="text-base font-semibold text-white">Workspace: decides and supervises</h3>
          <p>Learning-cost ledger: CREATE {fmt(v.learning.create, 6)} priced s in {v.learning.createEntries} entries (calibration {fmt(v.learning.parts.calibration, 6)}, key passes {fmt(v.learning.parts.keyPasses, 6)}, first measurements {fmt(v.learning.parts.firstMeasurement, 6)}, G3 re-measurements {fmt(v.learning.parts.remeasurement, 6)}, selection {fmt(v.learning.parts.selection, 6)}, development retention {fmt(v.learning.parts.retention, 6)}); LOAD at process starts {fmt(v.learning.loads, 6)}.</p>
          <p>Restart loads (unit journal): P2b {fmt(v.unitLoads.p2b?.priced, 6)} for {v.unitLoads.p2b?.records ?? 0} records, P4 {fmt(v.unitLoads.p4?.priced, 6)} for {v.unitLoads.p4?.records ?? 0} records. Deferred first-admission checks: P2b {v.deferredChecks.p2b}, P4 {v.deferredChecks.p4}.</p>
          <p>Policy <span className="font-mono">{v.policy.id.slice(0, 12)}</span> (τ = {v.policy.tau}, bootstrap-averaged as in #115-#120 after G3; TRC-1 argmin {v.policy.argminTau}) served {v.policy.servesEnd.SERVE ?? 0} times; relearns {v.policy.relearns}; policy-memory probes {v.policy.probesPassed}/{v.policy.probesTotal}. Predicted vs actual: refined median error {fmt(v.accuracy.refined.medianAbsError * 100, 1)}%, frozen {fmt(v.accuracy.frozen.medianAbsError * 100, 1)}%.</p>
        </section>
        <section className="space-y-2 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-acvr2i-workbench>
          <h3 className="text-base font-semibold text-white">Workbench: executes and produces evidence</h3>
          <p>ACVR-2 decisions (E″g, all {v.n.sequence} workloads): {Object.entries(v.decisions).map(([k, d]) => `${k} ${d.count}`).join(" · ")}.</p>
          <p>Stopping depth discovered from the persisted policy: regret {fmt(v.depth.regret * 100, 1)}% (limit 10%), equal to the hindsight best on {v.depth.exactMatches}.</p>
          <p>Correct outcomes: {Object.entries(v.correctness.correctCounts).map(([k, c]) => `${k} ${c}`).join(" · ")}. P3 reproduction mismatches {v.reproduction.mismatchCount} of {v.reproduction.compared}. Noise mean {fmt(v.noise.mean, 2)}, max {fmt(v.noise.max, 2)} ({v.noise.pass ? "pass" : "fail"}).</p>
        </section>
      </div>

      <div className="overflow-x-auto" data-acvr2i-curve>
        <h3 className="text-base font-semibold text-white">Cumulative cost curve (measured; learning paid at n = 0)</h3>
        <table className="w-full text-left text-xs">
          <thead><tr>{["workloads served", "sequence", "cumulative E″g (learning incl.)", "cumulative baseline", "E″g per correct", "baseline per correct"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{v.curve.map((p) => <tr key={p.n}><td className={cell}>{p.n}</td><td className={cell}>{p.s}</td><td className={cell}>{fmt(p.cumPrimary)}</td><td className={cell}>{fmt(p.cumBaseline)}</td><td className={cell}>{fmt(p.cpcPrimary, 6)}</td><td className={cell}>{fmt(p.cpcBaseline, 6)}</td></tr>)}</tbody>
        </table>
      </div>

      <details className="text-xs text-zinc-400"><summary className="cursor-pointer">Per-family breakdown, directory mapping, evidence boundary, disclosures</summary>
        <ul className="list-disc pl-5">{v.perFamily.map((f) => <li key={f.family}>{f.family}: n {f.n}, mean baseline − E″g {fmt(f.meanBaselineMinusPrimary, 6)} (sd {fmt(f.sd, 6)})</li>)}</ul>
        <p className="mt-2">{v.directoryMapping}</p>
        <p className="mt-2">{v.evidenceBoundary}</p>
        <p className="mt-2">Smoke disclosure: {v.smokeDisclosure}</p>
        <ul className="mt-2 list-disc pl-5">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </details>

      <p className="text-xs text-zinc-500">
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>{" · "}<a href="#trc-1-acvr-2" className={linkClass}>Amendment A section</a>{" · "}<a href="#trc-1-acvr-2b" className={linkClass}>Amendment B section</a>{" · "}<a href="#trc-1-acvr-2c" className={linkClass}>Amendment C section</a>{" · "}<a href="#trc-1-acvr-2d" className={linkClass}>Amendment D section</a>{" · "}<a href="#trc-1-acvr-2e" className={linkClass}>Amendment E section</a>{" · "}<a href="#trc-1-acvr-2f" className={linkClass}>Amendment F section</a>{" · "}<a href="#trc-1-acvr-2g" className={linkClass}>Amendment G section</a>{" · "}<a href="#trc-1-acvr-2h" className={linkClass}>Amendment H section</a>
      </p>
    </section>
  );
}
