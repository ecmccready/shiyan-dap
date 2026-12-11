/**
 * ACV-2.7 — Verified Low-Overhead Fast Path & Bounded First-Visit Probing, rendered on the Workspace control plane after the ACV-2.6 section. Added
 * evidence only: nothing above is removed or moved, and every link leads back into the customer pipeline (Commercial
 * Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A). Numbers come from
 * src/components/acv27/acv27-data.ts, generated from the sealed held-out drive by scripts/acv27-finalize.ts.
 */
import Link from "next/link";
import { ACV2_SUBSTRATE_STATEMENTS, SUBSTRATE_IDS, SUBSTRATES } from "@/lib/acv2/substrates";
import { ACV27_NAME, GOVERNING_SCOPE, SEEN_FAMILIES, UNSEEN_FAMILIES } from "@/lib/acv27/protocol";
import { ACV27_DATA as D } from "./acv27-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const badge = (v: string) => (v === "MET" || v === "PASS" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" || v === "FAIL" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-zinc-600 bg-zinc-900 text-zinc-300");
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
const ms = (x: number) => `${x.toFixed(1)} ms`;

export default function Acv27Section() {
  const e = D.economics;
  return (
    <section id="aethel-node-acv27" data-acv27 className="mt-10 space-y-5 rounded-3xl border border-sky-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-[10px] uppercase tracking-widest text-sky-400">Aethel Node · ACV-2.7</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{ACV27_NAME}: <Pill v={D.verdict} /> {D.verdict === "SEALED_RESIDUAL_MET" ? "(owner-directed residual outcome; 24-check held-out acceptance not run, seeds unopened)" : `(${D.passed} of 24 PASS)`}</h2>
        <p className="text-xs text-zinc-400">{GOVERNING_SCOPE.statement}</p>
        <p className="text-xs text-zinc-400">
          Workspace governs; Workbench executes. Neither requires an external customer to operate. Earlier sections (above) stay unchanged and keep their own verdicts. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · Virtual Silicon is software simulation research; energy figures are proxies · CPU only, one machine · Not a customer success certificate · A human decides every commitment, spend and production deployment.
        </p>
        <p className="text-xs">
          {PIPELINE.map((p, i) => <span key={p.label}>{i > 0 && "→ "}<Link className={linkClass} href={p.href}>{p.label}</Link> </span>)}
        </p>
      </header>

      <section className="space-y-1 rounded-2xl border border-zinc-800 p-4 text-xs" data-acv27-run>
        <h3 className="font-semibold text-white">Sealed held-out run</h3>
        <p>Pre-registration SHA-256 <span className="font-mono">{D.prereg.sha256 ?? "not sealed yet"}</span>{D.prereg.sealedAtPt ? ` · sealed ${D.prereg.sealedAtPt}` : ""}{D.prereg.sealCommit ? ` · seal commit ${D.prereg.sealCommit.slice(0, 12)}` : ""}</p>
        <p>{D.run.objectives} objectives · seeds {D.run.seeds || "—"} · {D.run.processes ?? "not run"}{D.run.startedPt ? ` · ${D.run.startedPt} → ${D.run.finishedPt}` : ""}</p>
        {D.run.quietBox && <p>Quiet box: {D.run.quietBox}</p>}
        <p>Families seen before the held-out drive: {SEEN_FAMILIES.join(", ")} · held-out unseen families: {UNSEEN_FAMILIES.join(", ")}</p>
      </section>

      {e && (
        <section className="space-y-2 rounded-2xl border border-sky-800 p-4 text-xs" data-acv27-economics>
          <h3 className="font-semibold text-white">Full-cost economics (measured CPU milliseconds; every engine cost charged)</h3>
          <p>All accepted objectives ({e.objectives}): frozen reference {ms(e.baselineMs)} vs engine {ms(e.engineMs)} → net {ms(e.deltaMs)} ({e.relativePct}%), mean saving 95% CI [{e.meanSavingCiMs[0]}, {e.meanSavingCiMs[1]}] ms, relative CI [{e.relativeCiPct[0]}%, {e.relativeCiPct[1]}%]; break-even at objective {e.breakEvenObjective ?? "—"}.</p>
          {e.unseen && <p>Unseen families only ({e.unseen.objectives}): {ms(e.unseen.baselineMs)} vs {ms(e.unseen.engineMs)} → net {ms(e.unseen.deltaMs)} ({e.unseen.relativePct}%), CI [{e.unseen.meanSavingCiMs[0]}, {e.unseen.meanSavingCiMs[1]}] ms.</p>}
          <p>Ledger: {Object.entries(e.ledgerMs).map(([k, v]) => `${k} ${ms(v)}`).join(" · ")}. Worst-family selection regret: {e.worstFamilyRegret ? `${e.worstFamilyRegret.family} ${e.worstFamilyRegret.pct}%` : "—"}.</p>
          <table className="w-full border-collapse">
            <thead><tr className="text-left text-zinc-400"><th className={cell}>Family</th><th className={cell}>Objectives</th><th className={cell}>Reference</th><th className={cell}>Engine</th><th className={cell}>Net</th><th className={cell}>Regret</th></tr></thead>
            <tbody>{e.families.map((f) => <tr key={f.family}><td className={cell}>{f.family}</td><td className={cell}>{f.objectives}</td><td className={cell}>{ms(f.baselineMs)}</td><td className={cell}>{ms(f.engineMs)}</td><td className={cell}>{f.netPct}%</td><td className={cell}>{f.regretPct === null ? "—" : `${f.regretPct}%`}</td></tr>)}</tbody>
          </table>
          <p className="text-zinc-500">Savings are CPU time measured on this box against the frozen reference strategy; they are not dollar savings and not customer results.</p>
        </section>
      )}

      <section className="space-y-2 rounded-2xl border border-zinc-800 p-4 text-xs" data-acv27-substrates>
        <h3 className="font-semibold text-white">Compute substrates (hardware boundary)</h3>
        <ul className="space-y-1">{SUBSTRATE_IDS.map((id) => <li key={id}><span className="font-mono">{id}</span> <Pill v={SUBSTRATES[id].status} /> {ACV2_SUBSTRATE_STATEMENTS[id]}</li>)}</ul>
      </section>

      {D.checks.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-zinc-800 p-4 text-xs" data-acv27-checks>
          <h3 className="font-semibold text-white">The 24 pre-registered checks</h3>
          <table className="w-full border-collapse">
            <thead><tr className="text-left text-zinc-400"><th className={cell}>Check</th><th className={cell}>Deliverable</th><th className={cell}>Status</th><th className={cell}>Measured</th></tr></thead>
            <tbody>{D.checks.map((c) => <tr key={c.id}><td className={cell}><span className="font-mono">{c.id}</span> {c.title}</td><td className={cell}>{c.deliverable}</td><td className={cell}><Pill v={c.status} /></td><td className={cell}>{c.metric}</td></tr>)}</tbody>
          </table>
        </section>
      )}
      {D.disclosures.length > 0 && (
        <section className="space-y-1 rounded-2xl border border-zinc-800 p-4 text-xs" data-acv27-disclosures>
          <h3 className="font-semibold text-white">Disclosures</h3>
          <ul className="list-disc pl-5">{D.disclosures.map((d) => <li key={d}>{d}</li>)}</ul>
        </section>
      )}
    </section>
  );
}
