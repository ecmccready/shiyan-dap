/**
 * AIR-2A — Amendment A to AIR-2 (cross-environment transfer, capacity-calibrated): added evidence on the existing
 * Workspace control plane, rendered after AIR-2's section. AIR-2's NOT MET (4.50% < 5%) is shown prominently next to the
 * amendment's result and stays unchanged history, as do AIR-1's and AIR-1A's sections; nothing of the route's existing
 * content is removed or moved. Every number comes from improvement-runtime-air2a-data.ts, generated from the committed
 * AIR-2A fixtures and AIR-2's committed evaluation; npm run check:improvement-runtime-air2a regenerates and compares it.
 */
import Link from "next/link";
import { AIR2A_VIEW } from "./improvement-runtime-air2a-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null, d = 4) => (x === null ? "n/a" : x.toFixed(d));
const badge = (v: string) => (v === "MET" || v === "true" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" || v === "false" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-amber-600 bg-amber-950 text-amber-100");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
type ArmRow = { arm: string; J: number | null; total: number | null; execution: number | null; planning: number | null; verification: number | null; memory: number | null; learning: number | null; transfer: number | null; nVerified: number; nOutcomes: number; throughput: number | null; coreSecondsPerVerified: number | null };
const ArmTable = ({ arms, baseline }: { arms: readonly ArmRow[]; baseline: string }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-xs">
      <thead><tr>{["arm", "J", "exec", "plan", "verify", "memory", "learn", "transfer", "N", "outcomes/s", "core-s/outcome (proxy)"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
      <tbody>{arms.map((a) => (
        <tr key={a.arm}><td className={cell}>{a.arm}{a.arm === baseline ? " (baseline)" : ""}</td><td className={cell}>{fmt(a.J, 6)}</td><td className={cell}>{fmt(a.execution)}</td><td className={cell}>{fmt(a.planning)}</td><td className={cell}>{fmt(a.verification)}</td><td className={cell}>{fmt(a.memory)}</td><td className={cell}>{fmt(a.learning)}</td><td className={cell}>{fmt(a.transfer, 6)}</td><td className={cell}>{a.nVerified}/{a.nOutcomes}</td><td className={cell}>{fmt(a.throughput, 2)}</td><td className={cell}>{fmt(a.coreSecondsPerVerified)}</td></tr>
      ))}</tbody>
    </table>
  </div>
);

export default function CrossEnvironmentTransferAmendmentA() {
  const v = AIR2A_VIEW;
  return (
    <section id="air-2a" data-air2a-verdict={v.verdict} className="mt-10 space-y-6 rounded-3xl border border-sky-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AIR-2A · Amendment A to AIR-2 · Cross-environment transfer · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p>{v.question}</p>
        <p className="text-xs text-zinc-500" data-air2a-labels>
          AIR-2&apos;s NOT MET, AIR-1A&apos;s and AIR-1&apos;s verdicts (above) stay unchanged; AIR-2A has its own preregistration, fresh workloads, fresh seeds and results. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only: both environments are CPU configurations of one virtual machine, no GPU, FPGA or ASIC · Price is a declared proxy, not a market price · Core-seconds are an energy proxy, not measured power · Not a customer-facing product
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2" data-air2a-original-vs-amendment>
        <div className="rounded-xl border border-rose-800 p-3 text-xs" data-air2a-original>
          <p className="font-semibold text-white">AIR-2 (original, sealed, permanent history): <Pill v={v.original.verdict} /></p>
          <p>Transferred strategy vs Environment B&apos;s dev-selected strongest fixed arm ({v.original.baseline}): ΔJ {fmt(v.original.deltaJ, 6)}, relative {fmt(v.original.relativePct, 2)}%, 95% CI [{fmt(v.original.ci[0], 6)}, {fmt(v.original.ci[1], 6)}] (entirely above zero: {String(v.original.ciEntirelyPositive)}). Declared margin {fmt(v.original.marginPct, 0)}%: short by {fmt(v.original.shortfallPctPoints, 2)} percentage points. G1-G4 {Object.entries(v.original.gates).filter(([g]) => g !== "G5").map(([, x]) => x).join(", ")}.</p>
          <p className="text-zinc-500">Preregistration <span className="break-all font-mono">{v.original.preregistrationHash.slice(0, 16)}</span>; no AIR-2 file, threshold or number changed.</p>
        </div>
        <div className="rounded-xl border border-sky-800 p-3 text-xs" data-air2a-headline>
          <p className="font-semibold text-white">AIR-2A (amendment, fresh workloads and seeds): <Pill v={v.verdict} /></p>
          <p>{v.reason}. ΔJ {fmt(v.envB.deltaJ, 6)}, relative {fmt(v.envB.relativePct, 2)}%, 95% CI [{fmt(v.envB.ci[0], 6)}, {fmt(v.envB.ci[1], 6)}] (entirely above zero: {String(v.envB.ciEntirelyPositive)}), same {fmt(v.envB.marginPct, 0)}% margin: {v.envB.marginOk ? "met" : "not met"}.</p>
          <p className="text-zinc-500">One mechanism changed (K: capacity calibration of transferred strategies); every threshold, gate and charging rule is AIR-2&apos;s.</p>
        </div>
      </section>

      <section className="space-y-1 text-xs text-zinc-400" data-air2a-shortfall>
        <h3 className="text-lg font-semibold text-white">Why AIR-2 fell short (from AIR-2&apos;s committed results) and what changed</h3>
        <ul className="list-disc space-y-1 pl-5">{v.shortfall.causes.map((c) => <li key={c}>{c}</li>)}</ul>
        <p>K (capacity calibration): a transfer still requires AIR-2&apos;s conditions C1-C5; Environment A&apos;s evidence is then matched to Environment B by absolute worker count and re-priced with Environment B&apos;s declared price schedule (no Environment B measurement is read). On AIR-2&apos;s Environment B development data the label rule matched the cheapest fixed allocation in {v.shortfall.devEvidence.labelMatches} of {v.shortfall.devEvidence.total} cells, K in {v.shortfall.devEvidence.calibratedMatches} of {v.shortfall.devEvidence.total}. AIR-2A is informed by AIR-2&apos;s held-out results, which is why its workloads and seeds are fresh. In AIR-2A&apos;s transfer table K changed {v.calibration.changed.length} of {v.calibration.transferRows} transfers: {v.calibration.changed.map((c) => `${c.job} ${c.label} → ${c.calibrated} (${c.workers} workers)`).join("; ") || "none"}.</p>
        <p data-air2a-k-provenance>{v.shortfall.kProvenance}</p>
      </section>

      <section className="grid gap-2 sm:grid-cols-2" data-air2a-environments>
        {v.environments.map((e) => (
          <div key={e.env} className="rounded-xl border border-zinc-800 p-3 text-xs">
            <p className="font-semibold text-white">Environment {e.env} · <span className="font-mono">{e.backend}</span></p>
            <p>{e.description}</p>
            <p className="text-zinc-500">Affinity {e.fingerprint.cpusAllowedList} · availableParallelism {e.fingerprint.availableParallelism} · workers {Object.entries(e.workers).map(([s, n]) => `${s}=${n}`).join(", ")} · fingerprint <span className="break-all font-mono">{e.fingerprint.sha256.slice(0, 16)}</span></p>
          </div>
        ))}
      </section>

      <section className="space-y-2" data-air2a-j>
        <h3 className="text-lg font-semibold text-white">Environment B: cost per verified outcome, held-out, all costs</h3>
        <p className="text-xs text-zinc-500">J = (C_execution + C_planning + C_learning + C_exploration + C_verification + C_memory + C_transfer) / N_verified over {v.envB.instances} held-out instances, at Environment B&apos;s own measured costs. Baseline selected on Environment B development data only: <span className="font-mono">{v.baseline}</span>. ΔJ = {fmt(v.envB.deltaJ, 6)} ({fmt(v.envB.relativePct, 2)}%), paired-bootstrap 95% CI [{fmt(v.envB.ci[0], 6)}, {fmt(v.envB.ci[1], 6)}], margin {v.envB.marginPct}%: <Pill v={String(v.envB.marginOk)} />. Transfer cost {fmt(v.envB.transferCost, 6)}.</p>
        <ArmTable arms={v.envB.arms} baseline={v.baseline} />
        <p className="text-xs text-zinc-400">Disclosure: the ex-post strongest fixed arm on held-out was {v.disclosure.strongestHeldOut} (ΔJ {fmt(v.disclosure.deltaJ, 6)}, {fmt(v.disclosure.relativePct, 2)}%, CI [{fmt(v.disclosure.ci[0], 6)}, {fmt(v.disclosure.ci[1], 6)}]). Fixed arms with lower held-out J than the transferred arm: {v.disclosure.fixedArmsBeatingTransfer.length ? v.disclosure.fixedArmsBeatingTransfer.join(", ") : "none"}.</p>
        <p className="text-xs text-zinc-400" data-air2a-control>No-transfer control (Environment B learns from its own development data, AIR-1A&apos;s decision rule, C_learning {fmt(v.control.coldLearning)}): J {fmt(v.control.jCold, 6)} vs transferred {fmt(v.control.jTransfer, 6)}; ΔJ {fmt(v.control.deltaJ, 6)} ({fmt(v.control.relativePct, 2)}%), CI [{fmt(v.control.ci[0], 6)}, {fmt(v.control.ci[1], 6)}]. Reported; no effect on the verdict. Sensitivity with AIR-1A&apos;s acquisition cost added ({fmt(v.sensitivity.acquisitionCost)}, Environment A units): J {fmt(v.sensitivity.jTransferWithAcquisition, 6)}, ΔJ vs baseline {fmt(v.sensitivity.deltaJVsBaseline, 6)}.</p>
      </section>

      <section className="space-y-2" data-air2a-env-a>
        <h3 className="text-lg font-semibold text-white">Environment A on the same held-out instances (descriptive)</h3>
        <ArmTable arms={v.envA.arms} baseline="" />
        <p className="text-xs text-zinc-400">AIR-1A&apos;s runtime with AIR-1A&apos;s knowledge vs Environment A&apos;s strongest fixed arm {v.envA.strongestFixed}: ΔJ {fmt(v.envA.deltaJVsStrongest, 6)}, CI [{fmt(v.envA.ciVsStrongest[0], 6)}, {fmt(v.envA.ciVsStrongest[1], 6)}]. No verdict.</p>
      </section>

      <section className="grid gap-2 sm:grid-cols-5" data-air2a-gates>
        {Object.entries(v.gates).map(([g, x]) => (<div key={g} className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">{g}</p><Pill v={x} /></div>))}
      </section>

      <section className="space-y-2" data-air2a-perjob>
        <h3 className="text-lg font-semibold text-white">Per workload: transfer decisions</h3>
        <p className="text-xs text-zinc-500">Decisions: {v.decisions.transfer} transferred, {v.decisions.refuse} refused (reuse conditions did not match; Environment B&apos;s default ran), {v.decisions.reuse} reused. Probes {v.probes.pass}/{v.probes.total} ({Object.entries(v.probes.byGate).map(([g, p]) => `${g} ${p.pass}/${p.total}`).join(", ")}).</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr>{["workload", "Environment A label", "transferred arm (after K)", "no-transfer control", "AIR-1A in A", "best fixed B (ex post)", "best fixed A (ex post)"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>{v.perJob.map((j) => (<tr key={j.job}><td className={cell}>{j.job}{j.unseen ? " (unseen)" : ""}</td><td className={cell}>{j.label ?? "none"}</td><td className={cell}>{j.transfer}</td><td className={cell}>{j.cold}</td><td className={cell}>{j.air1aInA}</td><td className={cell}>{j.bestFixedB}</td><td className={cell}>{j.bestFixedA}</td></tr>))}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-1 text-xs text-zinc-400" data-air2a-provenance>
        <p>Noise: Environment B mean {fmt(v.noise.B.mean, 3)}, max {fmt(v.noise.B.max, 3)} foreign cores ({String(v.noise.B.pass)}); Environment A mean {fmt(v.noise.A.mean, 3)}, max {fmt(v.noise.A.max, 3)} ({String(v.noise.A.pass)}). Reliability: {Object.entries(v.reliability).map(([k, x]) => `${k} ${String(x)}`).join(", ")}.</p>
        <p>Preregistration hash <span className="break-all font-mono">{v.preregistrationHash}</span>. Commits: seal {v.commits.seal.slice(0, 8)}, P1 {v.commits.p1.slice(0, 8)}, P2 {v.commits.p2.slice(0, 8)}. Machine: {v.machine.cpu}, {v.machine.cores} logical cores.</p>
        {v.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{v.notes.map((n) => <li key={n.id}><span className="text-zinc-300">{n.id} {n.title}.</span> {n.note}</li>)}</ul>}
        <ul className="list-disc space-y-1 pl-5">{v.scope.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <p className="text-xs text-zinc-400" data-air2a-pipeline>
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>
      </p>
    </section>
  );
}
