/**
 * TRC-1 + ACVR-1 — tetrahedral recursive composition with cost-aware verified reuse: added evidence on the existing
 * Workspace control plane, rendered after AIR-2A's section. Earlier sections stay unchanged; nothing of the route's
 * existing content is removed or moved. Every number comes from trc1-acvr1-data.ts, generated from the committed fixture;
 * npm run check:trc1-acvr1 regenerates and compares it.
 */
import Link from "next/link";
import { TRC1_VIEW } from "./trc1-acvr1-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null, d = 4) => (x === null ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;

export default function TetrahedralRecursiveCompositionTRC1() {
  const v = TRC1_VIEW;
  const p = v.primary;
  return (
    <section id="trc-1" data-trc1-verdict={v.verdict} className="mt-10 space-y-6 rounded-3xl border border-violet-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-300">TRC-1 + ACVR-1 · Recursive composition · Verified reuse · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p>Question: does recursive tetrahedral composition with a verified durable store lower the cost per verified outcome below the strongest non-recursive baseline, with learning charged in full? Verdict: <Pill v={v.verdict} /></p>
        <p className="text-xs text-zinc-500" data-trc1-labels>
          Earlier sections (above) stay unchanged. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, one virtual machine, no GPU, FPGA or ASIC · Prices are declared proxies · Not a customer-facing product
        </p>
        <p className="text-xs text-zinc-500">Preregistration <span className="break-all font-mono">{v.preregistrationHash}</span>, sealed {v.sealedAt}, seal commit <span className="font-mono">{v.sealCommit.slice(0, 8)}</span>.</p>
      </header>

      <section className="space-y-2 text-xs" data-trc1-headline>
        <h3 className="text-lg font-semibold text-white">Result</h3>
        <p>Primary arm E vs the development-selected baseline {p.baseline}: C {fmt(p.Cprimary, 6)} vs {fmt(p.Cbaseline, 6)} priced seconds per correct outcome, ΔC {fmt(p.dC, 6)} ({fmt(p.relative * 100, 1)}%), 95% paired bootstrap CI [{fmt(p.ci.lo, 6)}, {fmt(p.ci.hi, 6)}], entirely above zero: {String(p.ciAboveZero)}, 5% margin: {p.marginMet ? "met" : "not met"}. Strongest held-out baseline ex post: {v.vsStrongestHeld.baseline}. Unseen families: ΔC {fmt(v.unseen.dC, 6)}, CI [{fmt(v.unseen.ci.lo, 6)}, {fmt(v.unseen.ci.hi, 6)}].</p>
        <p>Learning charged to D and E: {fmt(v.learning.total, 4)} priced seconds (development E@d sweep {fmt(v.learning.sweepPriced, 4)} + E development pass {fmt(v.learning.ePassPriced, 4)}). {v.descriptiveNoLearning.label}: {fmt(v.descriptiveNoLearning.eCostNoLearning, 4)} vs baseline {fmt(v.descriptiveNoLearning.baselineCost, 4)} ({fmt(v.descriptiveNoLearning.relative * 100, 1)}% lower).</p>
        <div className="flex flex-wrap gap-2">{Object.entries(v.gates).map(([g, s]) => <span key={g} className="text-xs">{g} <Pill v={s} /></span>)}</div>
      </section>

      <div className="overflow-x-auto" data-trc1-arms>
        <table className="w-full text-left text-xs">
          <thead><tr>{["arm", "C (priced s / correct)", "total priced s", "correct", "counted ops"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>
            {v.arms.map((a) => <tr key={a.arm}><td className={cell}>{a.label}{a.arm === v.baseline.devSelected ? " (dev-selected baseline)" : ""}</td><td className={cell}>{fmt(a.C, 6)}</td><td className={cell}>{fmt(a.cost)}</td><td className={cell}>{a.correct}/{v.n.held}</td><td className={cell}>{a.ops}</td></tr>)}
            <tr><td className={cell}>{v.F.label}</td><td className={cell}>{fmt(v.F.C, 6)}</td><td className={cell}>{fmt(v.F.cost)}</td><td className={cell}>reference</td><td className={cell}>—</td></tr>
          </tbody>
        </table>
      </div>

      <section className="space-y-1 text-xs text-zinc-400" data-trc1-depth>
        <h3 className="text-lg font-semibold text-white">Stopping depth (discovered)</h3>
        <p>Learned τ = {v.tau}. On the measured held-out sweep E@d: learned policy {fmt(v.depth.learnedSweep)} vs always-maximum depth {fmt(v.depth.maxSweep)} vs best in hindsight {fmt(v.depth.bestSweep)} (regret {fmt(v.depth.regret * 100, 1)}%); chosen depth equals the hindsight best on {v.depth.exactMatches} of {v.n.held} workloads; below maximum on {v.depth.belowMax}, above zero on {v.depth.aboveZero}; D and E agree: {String(v.depth.dAndEAgree)}.</p>
        <p>E decisions: COMPUTE {v.actionsE.COMPUTE} · REUSE {v.actionsE.REUSE} · TRANSFER {v.actionsE.TRANSFER} · LEARN {v.actionsE.LEARN} · STOP {v.actionsE.STOP} · ABSTAIN {v.actionsE.ABSTAIN} (ABSTAIN is never a success). Noise mean {fmt(v.noise.mean, 2)}, max {fmt(v.noise.max, 2)} ({v.noise.pass ? "pass" : "fail"}). Probes {v.probes.passed}/{v.probes.total}. P3 reproduction identical: {String(v.reproduction.identical)} ({v.reproduction.compared} runs).</p>
      </section>

      <section className="space-y-1 text-xs text-zinc-400" data-trc1-interpretation>
        <h3 className="text-lg font-semibold text-white">Operator interpretation and 4D-SCP interface finding</h3>
        <p>{v.interpretation}</p>
        <p>{v.scp4d}</p>
      </section>

      <section className="space-y-1 text-xs text-zinc-500" data-trc1-notes>
        <h3 className="text-lg font-semibold text-white">Disclosures</h3>
        <ul className="list-disc space-y-1 pl-5">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <p>{v.boundary}</p>
      </section>

      <p className="text-xs" data-trc1-pipeline>
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>
      </p>
    </section>
  );
}
