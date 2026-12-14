"use client";
/**
 * Customer Execution v1, Phase 4 — "Measured execution evidence" for the existing proof and acceptance steps of the
 * customer pipeline (Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A).
 * Added evidence only: it is appended to the existing pages and nothing on them is removed, moved or reordered.
 *
 * Security model: workload evidence is tenant-scoped behind authenticateTenant. The customer types their workload id and
 * their own tenant API key. The key lives only in this component's React state (never written to any browser storage,
 * cookie, URL, log or analytics) and is sent only as an Authorization: Bearer header to the existing same-origin
 * GET /api/v1/workloads/{id}. Clear wipes it. Inputs carry no name attribute and the form never submits natively, so
 * the key can never land in a query string. An optional ?workload=wl-… in the page URL prefills the id only.
 * Every number shown comes from that GET response via src/lib/customer-execution/evidence-view.ts.
 */
import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  BOUNDARY_LINES, EVIDENCE_PANEL_ID, MEASURED_LABEL, NOT_RECORDED, PIPELINE_LINKS, WORKLOAD_ID_INPUT_PATTERN,
  acceptanceSummaryOf, checkInputs, curlTemplate, errorMessage, evidenceRequest, evidenceViewOf, proofPanelHref,
  type BestArmStatusView, type EvidenceView,
} from "@/lib/customer-execution/evidence-view";

type Tone = "dark" | "light";
const fmt = (v: number | null, unit = "") => (v === null ? NOT_RECORDED : String(v) + unit);
const noSubscribe = () => () => {};
/** A value read from the current page location on the client ("" while rendering on the server). */
const useLocationValue = (read: () => string): string => useSyncExternalStore(noSubscribe, read, () => "");

function useWorkloadEvidence() {
  // Optional ?workload=wl-… in the page URL prefills the workload id only (never a key).
  const urlId = useLocationValue(() => new URLSearchParams(window.location.search).get("workload") ?? "");
  const [typedId, setWorkloadId] = useState<string | null>(null);
  const workloadId = typedId ?? (WORKLOAD_ID_INPUT_PATTERN.test(urlId) ? urlId : "");
  const [tenantKey, setTenantKey] = useState("");
  const [view, setView] = useState<EvidenceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const problem = checkInputs(workloadId, tenantKey);
    if (problem) { setError(problem); return; }
    const req = evidenceRequest(workloadId, tenantKey);
    setLoading(true);
    try {
      const res = await fetch(req.url, req.init);
      if (!res.ok) { setView(null); setError(errorMessage(res.status)); return; }
      const mapped = evidenceViewOf(await res.json());
      if (mapped.ok) setView(mapped.view); else { setView(null); setError(mapped.message); }
    } catch {
      setView(null);
      setError(errorMessage("network"));
    } finally {
      setLoading(false);
    }
  }

  function clear() {
    setTenantKey("");
    setView(null);
    setError(null);
  }

  return { workloadId, setWorkloadId, tenantKey, setTenantKey, view, error, loading, load, clear };
}

type Evidence = ReturnType<typeof useWorkloadEvidence>;

function StatusBadge({ status }: { status: BestArmStatusView }) {
  const cls = status === "settled" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : status === "provisional" ? "border-amber-600 bg-amber-950 text-amber-100" : "border-zinc-600 bg-zinc-900 text-zinc-300";
  return <span className={"inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase " + cls}>{status}</span>;
}

function KeyForm({ ev, tone }: { ev: Evidence; tone: Tone }) {
  const input = tone === "dark" ? "w-full rounded border border-zinc-700 bg-black px-2 py-1 font-mono text-xs text-white" : "w-full rounded border border-neutral-300 px-2 py-1 font-mono text-xs";
  return (
    <form onSubmit={ev.load} className="space-y-2" autoComplete="off">
      <label className="block text-xs">
        Workload id
        <input className={input} value={ev.workloadId} onChange={(e) => ev.setWorkloadId(e.target.value)} placeholder="wl-…" autoComplete="off" spellCheck={false} />
      </label>
      <label className="block text-xs">
        Tenant API key (kept in this page only; sent only as an Authorization header)
        <input className={input} type="password" value={ev.tenantKey} onChange={(e) => ev.setTenantKey(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={ev.loading} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white hover:bg-emerald-500 disabled:opacity-50">{ev.loading ? "Loading…" : "Show evidence"}</button>
        <button type="button" onClick={ev.clear} className="rounded border border-zinc-600 px-3 py-1 text-xs">Clear</button>
      </div>
      {ev.error ? <p role="alert" className="text-xs text-rose-400">{ev.error}</p> : null}
    </form>
  );
}

function BoundaryStrip({ tone }: { tone: Tone }) {
  return (
    <ul className={"flex flex-wrap gap-x-4 gap-y-1 rounded border p-2 text-[11px] " + (tone === "dark" ? "border-zinc-800 text-zinc-400" : "border-neutral-300 text-neutral-600")} data-boundary-strip>
      {BOUNDARY_LINES.map((l) => <li key={l}>{l}</li>)}
    </ul>
  );
}

function PipelineLinks({ tone }: { tone: Tone }) {
  const link = tone === "dark" ? "text-emerald-400 underline underline-offset-2" : "text-emerald-700 underline underline-offset-2";
  return (
    <p className="text-xs">
      Customer pipeline:{" "}
      {PIPELINE_LINKS.map((p, i) => (
        <span key={p.label}>{i > 0 ? " → " : ""}<Link className={link} href={p.href}>{p.label}</Link></span>
      ))}
    </p>
  );
}

function CopyFull({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="ml-2 rounded border border-zinc-600 px-1 text-[10px]" onClick={() => { void navigator.clipboard.writeText(value).then(() => setCopied(true)); }}>
      {copied ? "copied" : "copy full"}
    </button>
  );
}

function EvidenceDetails({ v }: { v: EvidenceView }) {
  const cell = "border-b border-zinc-800 px-2 py-1 text-right font-mono";
  const c = v.comparison;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div><div className="text-zinc-400">Workload</div><div className="font-mono break-all">{v.workloadId}</div></div>
        <div><div className="text-zinc-400">Spec</div><div className="font-mono">{v.family} · size {fmt(v.size)} · seed {fmt(v.seed)}{v.distribution ? " · " + v.distribution : ""}</div></div>
        <div><div className="text-zinc-400">Runs</div><div>{v.runCount} recorded · {v.verifiedRuns} verified</div></div>
        <div><div className="text-zinc-400">Chain</div><div>{v.chain.verified ? "verified" : "not verified"} · length {v.chain.length}</div></div>
        <div className="col-span-2"><div className="text-zinc-400">record_sha256</div><div className="font-mono break-all text-[11px]">{v.recordSha256}</div></div>
      </div>
      {v.unavailableReason ? <p className="text-xs text-amber-300">{v.unavailableReason}</p> : null}
      {v.latest ? (
        <div className="rounded border border-zinc-800 p-3 text-xs space-y-1">
          <div className="text-zinc-400">Latest run {fmt(v.latest.runIndex)} · {v.latest.state}{v.latest.mode ? " · mode " + v.latest.mode : ""}</div>
          <div>Arm <span className="font-mono">{v.latest.arm}</span> · execution {fmt(v.latest.executionMs, " ms")} · metered CPU {fmt(v.latest.meteredCpuMs, " ms")} · cost {v.latest.costLabel}</div>
          <div>output_sha256 <span className="font-mono">{v.latest.outputShort ?? NOT_RECORDED}</span>{v.latest.outputSha256 ? <CopyFull value={v.latest.outputSha256} /> : null}</div>
          <div className="text-zinc-500">{MEASURED_LABEL}{v.latest.host ? " · recorded host: " + v.latest.host : ""}</div>
        </div>
      ) : v.runCount === 0 && !v.unavailableReason ? <p className="text-xs text-zinc-400">No run recorded yet for this workload.</p> : null}
      {c ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>Best arm <span className="font-mono">{c.bestArm ?? NOT_RECORDED}</span></span>
            <StatusBadge status={c.bestArmStatus} />
            <span className="text-zinc-400">policy {c.policy}</span>
            {c.nextSelection ? <span className="text-zinc-400">next: {c.nextSelection.mode}{c.nextSelection.trigger ? " (" + c.nextSelection.trigger + ")" : ""} → <span className="font-mono">{c.nextSelection.arm}</span></span> : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="text-zinc-400">
                <tr>
                  <th className="px-2 py-1 text-left">Arm</th><th className="px-2 py-1 text-right">Verified samples</th>
                  <th className="px-2 py-1 text-right">Median ms</th><th className="px-2 py-1 text-right">Min ms</th><th className="px-2 py-1 text-right">Max ms</th>
                  <th className="px-2 py-1 text-right">Median CPU ms</th><th className="px-2 py-1 text-right">Min CPU ms</th><th className="px-2 py-1 text-right">Max CPU ms</th>
                  <th className="px-2 py-1 text-right">Overlaps best</th>
                </tr>
              </thead>
              <tbody>
                {c.rows.map((r) => (
                  <tr key={r.arm}>
                    <td className="border-b border-zinc-800 px-2 py-1 font-mono">{r.arm}{r.eligible === false ? " (excluded)" : ""}</td>
                    <td className={cell}>{fmt(r.samples)}</td><td className={cell}>{fmt(r.medianMs)}</td><td className={cell}>{fmt(r.minMs)}</td><td className={cell}>{fmt(r.maxMs)}</td>
                    <td className={cell}>{fmt(r.medianCpuMs)}</td><td className={cell}>{fmt(r.minCpuMs)}</td><td className={cell}>{fmt(r.maxCpuMs)}</td>
                    <td className={cell}>{r.overlapsBest === null ? NOT_RECORDED : r.overlapsBest ? "yes" : "no"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-zinc-500">Min/max are the observed range of verified samples; overlaps best compares observed ranges and is not a significance test.{c.hasSpread ? "" : " This record predates the spread fields, so min/max are not recorded."}</p>
        </div>
      ) : v.runCount > 0 ? <p className="text-xs text-zinc-400">This record predates arm comparison (single reference arm).</p> : null}
    </div>
  );
}

/** Full panel for the proof step (/workbench/proof). */
export function MeasuredExecutionEvidencePanel() {
  const ev = useWorkloadEvidence();
  const origin = useLocationValue(() => window.location.origin) || "https://shiyan-dap.vercel.app";
  return (
    <section id={EVIDENCE_PANEL_ID} aria-label="Measured execution evidence" className="mt-10 space-y-4 rounded-xl border border-zinc-800 bg-zinc-950 p-6 text-white">
      <div className="text-xs uppercase tracking-widest text-emerald-400">Measured execution evidence</div>
      <p className="text-sm text-zinc-300">Added evidence for this proof step: the measured, verified CPU runs of your own workload, read live from your tenant&apos;s records. {MEASURED_LABEL}.</p>
      <KeyForm ev={ev} tone="dark" />
      {ev.view ? <EvidenceDetails v={ev.view} /> : null}
      <BoundaryStrip tone="dark" />
      <details className="text-xs text-zinc-400">
        <summary className="cursor-pointer text-zinc-300">How to verify independently</summary>
        <div className="mt-2 space-y-2">
          <p>Fetch the same record yourself (set TENANT_API_KEY in your shell first; never paste the key into a page URL):</p>
          <pre className="overflow-x-auto rounded bg-black p-2 font-mono text-[11px]">{curlTemplate(origin, ev.workloadId.trim())}</pre>
          <p>record_sha256 is the SHA-256 of the canonical JSON of your submitted record; every run event carries it. Each event also carries the SHA-256 of the previous event (prev_event_sha256), so the history is one hash chain from SELECTED → EXECUTED → VERIFIED; chain.verified means the server re-checked every link. output_sha256 is the SHA-256 of the computed output and must equal the reference arm&apos;s output for the same input.</p>
        </div>
      </details>
      <PipelineLinks tone="dark" />
    </section>
  );
}

/** Compact summary for the acceptance step (/workbench/acceptance). */
export function MeasuredExecutionEvidenceSummary() {
  const ev = useWorkloadEvidence();
  const s = ev.view ? acceptanceSummaryOf(ev.view) : null;
  return (
    <section aria-label="Measured execution evidence summary" className="space-y-3 rounded-xl border border-neutral-300 p-4 text-sm">
      <div className="text-xs uppercase tracking-widest text-emerald-700">Measured execution evidence</div>
      <p className="text-xs text-neutral-600">Added evidence for acceptance: verified runs, the measured best CPU arm and chain status of your workload. {MEASURED_LABEL}.</p>
      <KeyForm ev={ev} tone="light" />
      {s ? (
        <ul className="space-y-1 text-xs">
          <li>Verified runs: {s.verifiedRuns} of {s.runCount}</li>
          <li>Best arm: <span className="font-mono">{s.arm}</span> <StatusBadge status={s.armStatus} /></li>
          <li>Chain: {s.chainVerified ? "verified" : "not verified"} · length {s.chainLength}</li>
        </ul>
      ) : null}
      <BoundaryStrip tone="light" />
      <p className="text-xs">
        <Link className="text-emerald-700 underline underline-offset-2" href={proofPanelHref(ev.workloadId.trim())}>Full evidence on the proof step</Link>
        {" · "}Next in the pipeline: <Link className="text-emerald-700 underline underline-offset-2" href="/workbench/convert">Paid conversion</Link> (a human decision)
        {" → "}<Link className="text-emerald-700 underline underline-offset-2" href="/workspace">back to Workspace A</Link>
      </p>
    </section>
  );
}
