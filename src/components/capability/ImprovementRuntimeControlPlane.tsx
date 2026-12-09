"use client";
/**
 * AIR-1 — Aethel Node Autonomous Improvement Runtime v1: the Workspace control plane. Added as a section of the
 * existing Workspace route; nothing of the route's existing content is removed or moved. Submission is a REPLAY of
 * committed run records (no server action, no new computation from the page): pick a workload instance and see the
 * contract and every agent decision (Profiler, Strategist, Executor, Verifier, Memory Agent) exactly as recorded, then
 * the report of what improved, what did not and why. Every number comes from improvement-runtime-v1-data.ts, generated
 * from the committed AIR-1 fixtures; npm run check:improvement-runtime-v1 regenerates and compares it.
 */
import { useState } from "react";
import Link from "next/link";
import { AIR1_VIEW } from "./improvement-runtime-v1-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const fmt = (x: number | null, d = 4) => (x === null ? "n/a" : x.toFixed(d));

function badge(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

const GATE_TITLES: Record<string, string> = {
  G1: "Workload: common typed contract",
  G2: "Autonomy: agents plan and execute bounded work",
  G3: "Verification: every outcome checked against an oracle",
  G4: "Learning: verified results reused only inside evidence boundaries",
  G5: "Improvement: J below the strongest fixed baseline on held-out work",
};

export default function ImprovementRuntimeControlPlane() {
  const v = AIR1_VIEW;
  const [selected, setSelected] = useState<string>(v.replay[0]?.instance ?? "");
  const inst = v.replay.find((x) => x.instance === selected) ?? v.replay[0];
  return (
    <section id="control-plane" data-air1-control-plane={v.gates.G5} className="mt-10 space-y-6 rounded-3xl border border-sky-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">AIR-1 · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{v.name}</h2>
        <p>{v.question}</p>
        <p className="text-xs text-zinc-500" data-air1-labels>
          4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, no GPU on this machine · Price is a declared proxy, not a market price · Not a customer-facing product.
        </p>
      </header>

      <div className="grid gap-2 sm:grid-cols-5" data-air1-gates>
        {Object.entries(v.gates).map(([g, verdict]) => (
          <div key={g} className="rounded-xl border border-zinc-800 p-3">
            <p className="text-xs text-zinc-500">{g}</p>
            <p className={`mt-1 inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(verdict)}`} data-air1-gate={g}>{verdict}</p>
            <p className="mt-1 text-xs text-zinc-400">{GATE_TITLES[g]}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-zinc-400">G5: {v.g5Reason}.</p>

      <section className="space-y-2" data-air1-j>
        <h3 className="text-lg font-semibold text-white">Cost per verified outcome on held-out workloads</h3>
        <p className="text-xs text-zinc-500">J = (C_execution + C_planning + C_learning + C_verification + C_memory) / N_verified. {v.j.instances} held-out instances, every arm on every instance. Strongest fixed baseline (lowest held-out J): <span className="font-mono">{v.j.strongest}</span>.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-zinc-500"><th className={cell}>Arm</th><th className={cell}>J</th><th className={cell}>Execution</th><th className={cell}>Planning</th><th className={cell}>Learning</th><th className={cell}>Verification</th><th className={cell}>Memory</th><th className={cell}>Total</th><th className={cell}>N verified</th></tr></thead>
            <tbody>
              {v.j.arms.map((a) => (
                <tr key={a.arm} data-air1-arm={a.arm}><td className={cell}>{a.arm === "adaptive" ? "Adaptive cycle (AIR-1)" : `Always ${a.arm}`}</td><td className={`${cell} font-mono`}>{fmt(a.J, 6)}</td><td className={cell}>{fmt(a.execution)}</td><td className={cell}>{fmt(a.planning, 5)}</td><td className={cell}>{fmt(a.learning)}</td><td className={cell}>{fmt(a.verification, 5)}</td><td className={cell}>{fmt(a.memory, 5)}</td><td className={cell}>{fmt(a.total)}</td><td className={cell}>{a.nVerified} / {a.nOutcomes}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs" data-air1-delta>ΔJ = J({v.j.strongest}) − J(adaptive) = <span className="font-mono">{fmt(v.j.deltaJ, 6)}</span>, paired bootstrap 95% CI <span className="font-mono">[{fmt(v.j.ci[0], 6)}, {fmt(v.j.ci[1], 6)}]</span>. Development learning overhead charged to the adaptive arm: {fmt(v.development.learningOverhead)}. Declared default strategy (lowest development J, chosen before held-out): {v.development.defaultStrategy}.</p>
      </section>

      <section className="space-y-3" data-air1-replay>
        <h3 className="text-lg font-semibold text-white">1. Submit a workload (replay of committed runs)</h3>
        <p className="text-xs text-zinc-500">This page does not start computation. Submitting replays a committed workload instance through the recorded agent decisions; the runs themselves happened in the two measured processes listed below.</p>
        <label className="block text-xs text-zinc-400">Workload instance{" "}
          <select className="ml-2 rounded border border-zinc-700 bg-black px-2 py-1 text-zinc-200" value={inst?.instance} onChange={(e) => setSelected(e.target.value)} data-air1-select>
            {v.replay.map((x) => <option key={x.instance} value={x.instance}>{x.instance}</option>)}
          </select>
        </label>
        {inst && (
          <ol className="space-y-3" data-air1-steps>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">Contract</p>
              <p className="text-xs">Objective: minimize cost per verified outcome · Input: {inst.job} ({inst.segment}, round {inst.round}) · Condition key <span className="font-mono">{inst.contract.conditionKey}</span> · Oracle: SHA-256 bit-exact vs the independent reference <span className="font-mono">{inst.contract.oracle}…</span> · Contract sha256 <span className="font-mono">{inst.contract.sha256.slice(0, 16)}…</span></p></li>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">2. Profiler: baseline</p>
              <p className="text-xs">Baseline strategy {inst.contract.baseline.strategy ?? "none"}; cost from evidence {fmt(inst.contract.baseline.cost, 5)} ({inst.contract.baseline.source}). Features: {Object.entries(inst.contract.features).map(([k, x]) => `${k} ${x}`).join(", ")}.</p></li>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">3. Strategist: candidate improvements</p>
              <p className="text-xs">Transfer evaluator: <span className="font-mono">{inst.strategist.action}</span>{inst.strategist.verdict ? ` (${inst.strategist.verdict})` : ""}: {inst.strategist.reason}.</p>
              <p className="text-xs">Estimates: {inst.strategist.estimates.map((e) => `${e.id} ${e.predictedCost === null ? "no estimate" : e.predictedCost} (n ${e.n}, ${e.state})`).join(" · ")}.</p>
              <p className="text-xs">Decision ({inst.strategist.mode}): <span className="font-mono">{inst.strategist.choice}</span>. {inst.strategist.why}.</p></li>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">4. Executor: bounded run</p>
              <p className="text-xs">Ran on {inst.executor.allocation} within the 60 s bound; attempts {inst.executor.attempts}; completed {String(inst.executor.ok)}. Cost {fmt(inst.costs.total, 5)} (execution {fmt(inst.costs.execution, 5)}, planning {fmt(inst.costs.planning, 6)}, verification {fmt(inst.costs.verification, 6)}, memory {fmt(inst.costs.memory, 6)}). Same instance on the fixed strategies: {inst.fixed.map((f) => `${f.arm} ${f.cost}`).join(", ")}.</p></li>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">5. Verifier</p>
              <p className="text-xs">Verified: {String(inst.verifier.verified)} (output <span className="font-mono">{inst.verifier.output}…</span>).</p></li>
            <li className="rounded-xl border border-zinc-800 p-3"><p className="text-xs text-zinc-500">6. Memory Agent: reuse decision</p>
              <p className="text-xs">Status <span className="font-mono">{inst.memory.status}</span>: {inst.memory.reason}. Durable record {inst.memory.recordId}.</p></li>
          </ol>
        )}
      </section>

      <section className="space-y-2" data-air1-report>
        <h3 className="text-lg font-semibold text-white">7. Report: what improved, what did not, and why</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-zinc-500"><th className={cell}>Held-out workload</th><th className={cell}>Mean cost, adaptive</th><th className={cell}>Mean cost, {v.j.strongest}</th><th className={cell}>Result</th><th className={cell}>Why</th></tr></thead>
            <tbody>
              {v.report.map((r) => (
                <tr key={r.job} data-air1-report-row={r.job}><td className={cell}>{r.job}<br /><span className="text-zinc-500">{r.regime}</span></td><td className={cell}>{r.adaptiveMean}</td><td className={cell}>{r.strongestMean}</td><td className={cell}>{r.improved ? "improved" : "not improved"} ({r.gap >= 0 ? "+" : ""}{r.gap})</td><td className={cell}>{r.why}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2" data-air1-knowledge>
        <h3 className="text-lg font-semibold text-white">Durable .self() knowledge and the restart</h3>
        <p className="text-xs">Frozen after development: {v.knowledge.retained} of {v.knowledge.total} condition cells retained; knowledge sha256 <span className="font-mono">{v.knowledge.sha256.slice(0, 16)}…</span> (replay of the development observations reproduces it: {String(v.knowledge.replayEqualsFrozen)}). Process 2 (fresh OS process, environment keys {v.run.p2.envKeys.join(", ")}) loaded only the durable file: accepted {String(v.restart.accepted)}, {v.restart.records} records, {v.restart.loadMs} ms; decisions not re-deriving from the loaded knowledge: {v.restart.mismatches}. Held-out decisions: reuse {v.decisions.reuse}, recompute {v.decisions.recompute}, abstain {v.decisions.abstain}; every reuse inside its evidence boundary: {String(v.reuseInBoundary)}.</p>
        <ul className="list-disc space-y-1 pl-5 text-xs">
          {v.knowledge.cells.map((c) => <li key={c.key}><span className="font-mono">{c.key}</span>: {c.status}{c.retained ? ` (${c.retained})` : ""}</li>)}
        </ul>
        <p className="text-xs text-zinc-500">Probes: {v.probes.map((p) => `${p.id} ${p.pass ? "pass" : "FAIL"}`).join(" · ")}.</p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-400">{v.probes.map((p) => <li key={p.id}>{p.id}: {p.claim} (observed {p.observed})</li>)}</ul>
        <p className="text-xs text-zinc-500">Noise: mean foreign load {v.noise.meanForeign} cores, max {v.noise.maxForeign} over {v.noise.rounds} measured rounds (rule passed: {String(v.noise.pass)}). Outcomes checked against the oracle: {v.verified.outcomes} ({v.verified.verified} verified; the failed one is the deliberate wrong-reference probe).</p>
      </section>

      <section className="space-y-1 text-xs text-zinc-500" data-air1-provenance>
        <p>Preregistration hash <span className="break-all font-mono">{v.preregistrationHash}</span>. Commits: seal {v.commits.seal.slice(0, 8)}, P1 {v.commits.p1.slice(0, 8)}, P2 {v.commits.p2.slice(0, 8)}. Fixture sha256: P1 {v.fixtures.p1.slice(0, 12)}…, P2 {v.fixtures.p2.slice(0, 12)}…, durable P1 {v.fixtures.durableP1.slice(0, 12)}…, durable final {v.fixtures.durableFinal.slice(0, 12)}…</p>
        {v.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{v.notes.map((n) => <li key={n.id}><span className="text-zinc-300">{n.id} {n.title}.</span> {n.note}</li>)}</ul>}
        <ul className="list-disc space-y-1 pl-5">{v.scope.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <p className="text-xs text-zinc-400" data-air1-pipeline>
        Back into the pipeline: <Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/agent-runtime" className={linkClass}>Agent Runtime</Link>
      </p>
    </section>
  );
}
