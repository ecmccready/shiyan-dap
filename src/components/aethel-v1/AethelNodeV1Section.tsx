"use client";
/**
 * Aethel Node — Autonomous Compute-to-Silicon v1.0 (ACV-1) on the existing Workspace control plane, rendered after the
 * TRC-1 Protocol Clarification section. Added evidence only: nothing of the route's content is removed or moved, and
 * every link leads back into the customer pipeline (Commercial Entry → Workspace A → Workbench B → Proof → Acceptance →
 * Paid conversion → Workspace A). The hand-off panel issues a real Workspace A objective contract in the browser, sends
 * it to Workbench B (/api/aethel-v1/handoff) and verifies the returned result contract here. Numbers in the acceptance
 * and economics panels come from src/components/aethel-v1/acv1-data.ts, generated from the sealed held-out drive.
 */
import Link from "next/link";
import { useState } from "react";
import { SUBSTRATE_IDS, SUBSTRATES } from "@/lib/aethel-v1/compute-abstraction";
import { acceptAtWorkspaceA, issueObjectiveContract, serializeContract, type ObjectiveContract } from "@/lib/aethel-v1/handoff";
import { NON_CERTIFICATION_NOTICE, PATHWAY_LIMITATIONS } from "@/lib/aethel-v1/pathway";
import { ACV1_NAME, ACV1_PRODUCT } from "@/lib/aethel-v1/acv1-protocol";
import type { CustomerObjective } from "@/lib/aethel-v1/types";
import { ACV1_DATA as D } from "./acv1-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const badge = (v: string) => (v === "MET" || v === "PASS" || v === "LIVE_EXECUTABLE" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" || v === "FAIL" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-zinc-600 bg-zinc-900 text-zinc-300");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
const cell = "border-b border-zinc-800 px-2 py-1 align-top";

const PIPELINE: readonly { readonly label: string; readonly href: string }[] = [
  { label: "Commercial Entry", href: "/" },
  { label: "Workspace A", href: "/workspace" },
  { label: "Workbench B", href: "/workbench" },
  { label: "Proof", href: "/workbench/proof" },
  { label: "Acceptance", href: "/workbench/acceptance" },
  { label: "Paid conversion", href: "/workbench/convert" },
  { label: "back to Workspace A", href: "/workspace" },
];
const STAGES = ["Customer objective", "Agent characterization", "Autonomous execution", "Verified optimization", "Economic evidence", "Customer conversion (human decision)"] as const;
const FAMILY_CHOICES = [
  { id: "int-matmul", label: "Integer matrix multiply", size: 48 },
  { id: "int-sort", label: "Integer sort", size: 20000 },
  { id: "modp-convolution", label: "Mod-p convolution", size: 512 },
  { id: "int-gram", label: "Integer Gram matrix (transfer)", size: 48 },
  { id: "modp-poly-square", label: "Mod-p polynomial square (transfer)", size: 512 },
] as const;
const TARGETS = ["cpu", "gpu", "tpu", "virtual-silicon", "4d-scp", "physical-chip"] as const;

type HandoffResponse = {
  readonly ok: boolean;
  readonly error: string | null;
  readonly resultContract: string | null;
  readonly trace: readonly { readonly hop: number; readonly agent: string; readonly action: string; readonly traceId: string }[];
  readonly executions: readonly { readonly leafId: string; readonly mode: string; readonly deliveredArm: string; readonly substrate: string; readonly verified: boolean; readonly fallback: boolean }[];
  readonly refusals: readonly { readonly substrate: string; readonly code: string; readonly timingMs: null; readonly message: string }[];
  readonly experiments: readonly { readonly substrate: string; readonly executed: boolean; readonly evidenceClass: string; readonly bitExactVsCpu: boolean | null }[];
  readonly proposals: readonly { readonly proposalId: string; readonly action: string; readonly allowed: boolean; readonly status: string }[];
  readonly ledgerMs: Readonly<Record<string, number>>;
};

function HandoffPanel() {
  const [family, setFamily] = useState<(typeof FAMILY_CHOICES)[number]["id"]>("int-sort");
  const [size, setSize] = useState(20000);
  const [seed, setSeed] = useState(1);
  const [target, setTarget] = useState<(typeof TARGETS)[number]>("cpu");
  const [contract, setContract] = useState<ObjectiveContract | null>(null);
  const [response, setResponse] = useState<HandoffResponse | null>(null);
  const [verifiedAtA, setVerifiedAtA] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const issue = () => {
    const objective: CustomerObjective = {
      objectiveId: `workspace-a-${family}-${size}-${seed}-${target}`,
      customerRef: "workspace-a-demo",
      workload: family === "int-sort" ? { kind: "leaf", family, size, seed, distribution: "uniform" } : { kind: "leaf", family, size, seed },
      currentApproach: "family-baseline-strategy",
      currentCostBasis: "measured-at-intake",
      constraints: { correctness: "bit-exact", maxCpuMs: 5000, preferredTarget: target, hardwareCharacterization: target === "virtual-silicon" },
      desiredOutcome: "lower-cost-same-output",
      injection: null,
    };
    setContract(issueObjectiveContract(objective));
    setResponse(null);
    setVerifiedAtA(null);
  };
  const send = async () => {
    if (!contract) return;
    setBusy(true);
    try {
      const r = await fetch("/api/aethel-v1/handoff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contract: serializeContract(contract) }) });
      const body = (await r.json()) as HandoffResponse;
      setResponse(body);
      if (body.resultContract) {
        const check = acceptAtWorkspaceA(body.resultContract, contract.contractHash);
        setVerifiedAtA(check.ok ? `verified at Workspace A: result contract ${check.value.contractHash.slice(0, 16)}… answers objective contract ${contract.contractHash.slice(0, 16)}…` : `rejected at Workspace A: ${check.error}`);
      } else setVerifiedAtA(`Workbench B refused the objective: ${body.error ?? "unknown"}`);
    } catch (e) {
      setVerifiedAtA(`hand-off failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-aethel-handoff>
      <h3 className="text-lg font-semibold text-white">Workspace A ⇄ Workbench B hand-off (live, CPU)</h3>
      <p>Workspace A issues a hashed objective contract in this browser; Workbench B verifies it, runs Agents A–D and returns a hashed result contract that is verified here. The server memory is an ephemeral sandbox, not acceptance evidence. Governed actions come back PENDING_HUMAN_APPROVAL.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">Workload
          <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={family} onChange={(e) => { const f = FAMILY_CHOICES.find((c) => c.id === e.target.value) ?? FAMILY_CHOICES[0]; setFamily(f.id); setSize(f.size); }}>
            {FAMILY_CHOICES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">Size<input className="w-28 rounded border border-zinc-700 bg-zinc-900 px-2 py-1" type="number" value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1">Seed<input className="w-24 rounded border border-zinc-700 bg-zinc-900 px-2 py-1" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
        <label className="flex flex-col gap-1">Preferred target
          <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={target} onChange={(e) => setTarget((TARGETS.find((t) => t === e.target.value) ?? "cpu"))}>
            {TARGETS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <button type="button" className="rounded border border-emerald-600 px-3 py-1 text-emerald-200 hover:bg-emerald-900" onClick={issue}>1 · Issue contract at Workspace A</button>
        <button type="button" disabled={!contract || busy} className="rounded border border-sky-600 px-3 py-1 text-sky-200 hover:bg-sky-900 disabled:opacity-40" onClick={send}>{busy ? "Running…" : "2 · Send to Workbench B"}</button>
      </div>
      {contract && <p className="break-all font-mono text-[11px] text-zinc-400">objective contract {contract.contractHash}</p>}
      {verifiedAtA && <p className="font-semibold text-white" data-aethel-verified>{verifiedAtA}</p>}
      {response && (
        <div className="space-y-2">
          <p>Trace: {response.trace.map((h) => `${h.agent}:${h.action}`).join(" → ")}</p>
          <ul className="list-disc pl-5">
            {response.executions.map((x) => <li key={x.leafId}>{x.leafId}: {x.mode}, delivered {x.deliveredArm} on {x.substrate}, verified {String(x.verified)}{x.fallback ? " (fell back to the verified baseline)" : ""}</li>)}
            {response.refusals.map((r, i) => <li key={`r${i}`}>{r.substrate}: {r.code}, timing null — {r.message}</li>)}
            {response.experiments.filter((x) => x.executed).map((x, i) => <li key={`x${i}`}>Virtual Silicon experiment: {x.evidenceClass}, bit-exact vs CPU {String(x.bitExactVsCpu)}</li>)}
            {response.proposals.map((p) => <li key={p.proposalId}>{p.action}: {p.status} (authorized without a human: {String(p.allowed)})</li>)}
          </ul>
          <p>Charged (ms): {Object.entries(response.ledgerMs).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(" · ")}</p>
          <p>Next in the pipeline: <Link className={linkClass} href="/workbench/proof">Proof</Link> → <Link className={linkClass} href="/workbench/acceptance">Acceptance</Link> → <Link className={linkClass} href="/workbench/convert">Paid conversion</Link> (a human decision) → <Link className={linkClass} href="/workspace">Workspace A</Link>.</p>
        </div>
      )}
    </section>
  );
}

export default function AethelNodeV1Section() {
  const e = D.economics;
  return (
    <section id="aethel-node-v1-acv1" data-aethel-v1 className="mt-10 space-y-5 rounded-3xl border border-emerald-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-emerald-300">{ACV1_PRODUCT} · Workspace control plane</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{ACV1_NAME}: <Pill v={D.verdict} /> ({D.passed} of 20 PASS)</h2>
        <p className="text-xs text-zinc-500" data-aethel-labels>
          Earlier sections (above) stay unchanged and keep their own verdicts. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · Virtual Silicon is software simulation research; energy figures are proxies · CPU only, one machine · Not a customer success certificate
        </p>
        {D.prereg.sha256 && <p className="text-xs text-zinc-500">Pre-registered {D.prereg.sealedAtPt} in seal commit {D.prereg.sealCommit}; SHA-256 <span className="break-all font-mono">{D.prereg.sha256}</span>.</p>}
        <nav className="flex flex-wrap gap-2 text-xs" data-aethel-pipeline>
          {PIPELINE.map((p, i) => <span key={p.label}>{i > 0 && "→ "}<Link className={linkClass} href={p.href}>{p.label}</Link></span>)}
        </nav>
      </header>

      <HandoffPanel />

      <section className="space-y-2 rounded-2xl border border-zinc-800 p-4 text-xs" data-aethel-substrates>
        <h3 className="text-lg font-semibold text-white">Compute substrates and their boundaries</h3>
        <table className="w-full text-left">
          <thead><tr>{["Substrate", "Status", "Current position", "Final acceptance", "Boundary"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{SUBSTRATE_IDS.map((id) => { const s = SUBSTRATES[id]; return <tr key={id}><td className={cell}>{s.name}</td><td className={cell}><Pill v={s.status} /></td><td className={cell}>{s.currentPosition}</td><td className={cell}>{s.finalAcceptance}</td><td className={cell}>{s.boundary}</td></tr>; })}</tbody>
        </table>
      </section>

      <section className="space-y-2 rounded-2xl border border-sky-800 p-4 text-xs" data-aethel-economics>
        <h3 className="text-lg font-semibold text-white">Full-cost economics of the held-out drive</h3>
        {e ? (
          <ul className="list-disc space-y-1 pl-5">
            <li>{e.objectives} objectives: current approach {e.currentApproachMs.toFixed(3)} ms vs Aethel Node {e.engineMs.toFixed(3)} ms (learning, coordination, execution, verification and memory all charged); ΔC {e.deltaMs.toFixed(3)} ms ({e.relativePct.toFixed(1)}%)</li>
            <li>Mean saving per objective {e.meanSavingMs.toFixed(3)} ms, 95% CI [{e.meanSavingCiMs[0].toFixed(3)}, {e.meanSavingCiMs[1].toFixed(3)}]; relative CI [{e.relativeCiPct[0].toFixed(1)}%, {e.relativeCiPct[1].toFixed(1)}%]</li>
            <li>Break-even at objective {e.breakEvenObjective ?? "none"}, sustained; worst-case family regret {e.worstFamilyRegretPct.toFixed(2)}%</li>
            <li>Ledger (ms): {Object.entries(e.ledgerMs).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(" · ")}</li>
          </ul>
        ) : <p>The sealed held-out drive has not run in this build.</p>}
        <ul className="list-disc space-y-1 pl-5 text-zinc-400">{PATHWAY_LIMITATIONS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>

      <section className="space-y-2 rounded-2xl border border-zinc-800 p-4 text-xs" data-aethel-checks>
        <h3 className="text-lg font-semibold text-white">The 20 acceptance checks</h3>
        <table className="w-full text-left">
          <thead><tr>{["Check", "Group", "Status", "Measured"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{D.checks.map((c) => <tr key={c.id}><td className={cell} title={c.rule}>{c.id} {c.title}</td><td className={cell}>{c.group}</td><td className={cell}><Pill v={c.status} /></td><td className={cell}>{c.metric}</td></tr>)}</tbody>
        </table>
      </section>

      <section className="space-y-2 rounded-2xl border border-amber-800 bg-amber-950/20 p-4 text-xs" data-aethel-pathway>
        <h3 className="text-base font-semibold text-white">Customer pathway and disclosures</h3>
        <ol className="list-decimal pl-5">{STAGES.map((s) => <li key={s}>{s}</li>)}</ol>
        <p>{NON_CERTIFICATION_NOTICE}</p>
        {D.disclosures.length > 0 && <ul className="list-disc space-y-1 pl-5">{D.disclosures.map((t) => <li key={t}>{t}</li>)}</ul>}
        <p>See the <Link className={linkClass} href="/workbench/proof">proof</Link> and <Link className={linkClass} href="/workbench/acceptance">acceptance</Link> surfaces; paid conversion stays a human decision on <Link className={linkClass} href="/workbench/convert">/workbench/convert</Link>.</p>
      </section>
    </section>
  );
}
