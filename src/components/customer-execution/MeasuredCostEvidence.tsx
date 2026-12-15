"use client";
/**
 * Customer Execution v1, Phase 5 — "Measured cost of verified runs" for the existing Paid conversion step (/workbench/convert)
 * of the customer pipeline (Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A).
 * Added evidence only: the route layout appends it after the unchanged page; nothing on the page is removed, moved or reordered.
 *
 * Security model (same as Phase 4): workload data is tenant-scoped behind authenticateTenant. The customer types their workload
 * id and their own tenant API key. The key lives only in this component's React state (never written to any browser storage,
 * cookie, URL, log or analytics) and is sent only as an Authorization: Bearer header to the existing same-origin
 * GET /api/v1/workloads/{id} (cache no-store, credentials omitted). Clear wipes it. Inputs carry no name attribute and the form
 * never submits natively. An optional ?workload=wl-… in the page URL prefills the id only. The CPU rate is server config,
 * served on that same authenticated GET (cost_rate). Every figure comes from src/lib/customer-execution/cost.ts.
 * No payment, invoice, billing record or database write is made; conversion stays a human decision.
 */
import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  COST_BOUNDARY_LINES, COST_PANEL_ID, MEASURED_COST_LABEL, NO_RATE_CONFIGURED, costViewOf, differenceSentence, formatUsd, type CostView,
} from "@/lib/customer-execution/cost";
import {
  NOT_RECORDED, PIPELINE_LINKS, WORKLOAD_ID_INPUT_PATTERN, checkInputs, errorMessage, evidenceRequest, proofPanelHref, type BestArmStatusView,
} from "@/lib/customer-execution/evidence-view";

const fmt = (v: number | null, unit = "") => (v === null ? NOT_RECORDED : String(v) + unit);
const noSubscribe = () => () => {};
const useLocationValue = (read: () => string): string => useSyncExternalStore(noSubscribe, read, () => "");

function useWorkloadCost() {
  // Optional ?workload=wl-… in the page URL prefills the workload id only (never a key).
  const urlId = useLocationValue(() => new URLSearchParams(window.location.search).get("workload") ?? "");
  const [typedId, setWorkloadId] = useState<string | null>(null);
  const workloadId = typedId ?? (WORKLOAD_ID_INPUT_PATTERN.test(urlId) ? urlId : "");
  const [tenantKey, setTenantKey] = useState("");
  const [view, setView] = useState<CostView | null>(null);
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
      const mapped = costViewOf(await res.json());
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

function StatusBadge({ status }: { status: BestArmStatusView }) {
  const cls = status === "settled" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : status === "provisional" ? "border-amber-600 bg-amber-950 text-amber-100" : "border-zinc-600 bg-zinc-900 text-zinc-300";
  return <span className={"inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase " + cls}>{status}</span>;
}

function CostDetails({ v }: { v: CostView }) {
  const cell = "border-b border-zinc-800 px-2 py-1 text-right font-mono";
  const priced = v.rate.usdPerCpuSecond !== null;
  const money = (x: number | null) => (priced ? formatUsd(x) : NO_RATE_CONFIGURED);
  const a = v.arms;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div><div className="text-zinc-400">Workload</div><div className="font-mono break-all">{v.workloadId}</div></div>
        <div><div className="text-zinc-400">Spec</div><div className="font-mono">{v.spec}</div></div>
        <div><div className="text-zinc-400">Configured CPU rate</div><div data-rate-status={v.rate.status}>{v.rate.label}</div></div>
        <div><div className="text-zinc-400">Runs</div><div>{v.runCount} recorded · {v.verifiedRuns} verified · chain {v.chain.verified ? "verified" : "not verified"} ({v.chain.length})</div></div>
      </div>
      {!priced ? <p className="text-xs text-amber-300">{NO_RATE_CONFIGURED}: no cost is shown. Measured CPU time is listed below; the operator sets the rate in server config.</p> : null}

      <div className="rounded border border-zinc-800 p-3 text-xs space-y-1">
        <div className="text-zinc-400">Total measured cost of verified runs recorded</div>
        <div className="text-base">{v.total.meteredCpuMsTotal === null ? NOT_RECORDED : money(v.total.costUsd)}</div>
        <div className="text-zinc-400">{fmt(v.total.verifiedRunsMetered)} verified runs · metered CPU total {fmt(v.total.meteredCpuMsTotal, " ms")}</div>
      </div>

      {v.latest ? (
        <div className="rounded border border-zinc-800 p-3 text-xs space-y-1">
          <div className="text-zinc-400">Latest run {fmt(v.latest.runIndex)} · {v.latest.state}{v.latest.mode ? " · mode " + v.latest.mode : ""}</div>
          <div>Arm <span className="font-mono">{v.latest.arm}</span> · metered CPU {fmt(v.latest.meteredCpuMs, " ms")} · cost {v.latest.excludedReason ?? money(v.latest.costUsd)}</div>
        </div>
      ) : <p className="text-xs text-zinc-400">No run recorded yet for this workload, so there is no measured cost.</p>}

      {a ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>Best arm <span className="font-mono">{a.bestArm ?? NOT_RECORDED}</span></span>
            <StatusBadge status={a.bestArmStatus} />
            <span className="text-zinc-400">reference <span className="font-mono">{a.referenceArm ?? NOT_RECORDED}</span> · policy {a.policy}{a.armCohortKey ? " · cohort " + a.armCohortKey : ""}</span>
          </div>
          {a.bestVsReference && a.bestArm && a.referenceArm ? (
            <div className="rounded border border-zinc-800 p-3 text-xs space-y-1" data-best-vs-reference>
              <div>Median per-run cost: best <span className="font-mono">{a.bestArm}</span> {money(a.bestVsReference.bestMedianCostUsd)} ({a.bestVsReference.bestMedianCpuMs} ms CPU) vs reference <span className="font-mono">{a.referenceArm}</span> {money(a.bestVsReference.referenceMedianCostUsd)} ({a.bestVsReference.referenceMedianCpuMs} ms CPU)</div>
              <div>{differenceSentence(a.bestVsReference, a.bestArm, a.referenceArm)}</div>
            </div>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="text-zinc-400">
                <tr>
                  <th className="px-2 py-1 text-left">Arm</th><th className="px-2 py-1 text-right">Verified samples</th>
                  <th className="px-2 py-1 text-right">Median CPU ms</th><th className="px-2 py-1 text-right">Median cost per run</th>
                </tr>
              </thead>
              <tbody>
                {a.rows.map((r) => (
                  <tr key={r.arm}>
                    <td className="border-b border-zinc-800 px-2 py-1 font-mono">{r.arm}{r.role === "reference" ? " (reference)" : ""}{r.eligible === false ? " (excluded)" : ""}</td>
                    <td className={cell}>{fmt(r.verifiedSamples)}</td><td className={cell}>{fmt(r.medianCpuMs)}</td>
                    <td className={cell}>{r.verifiedSamples ? money(r.medianCostUsd) : NOT_RECORDED}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-zinc-500">Arm medians come from verified samples of this arm cohort (same tenant, family and size) only. The best arm is chosen by median execution time; its status is shown as recorded.</p>
        </div>
      ) : v.runCount > 0 ? <p className="text-xs text-zinc-400">This workload&apos;s runs predate per-arm comparison, so per-arm costs are not recorded.</p> : null}
    </div>
  );
}

/** Measured cost panel for the Paid conversion step (/workbench/convert). */
export function MeasuredCostEvidencePanel() {
  const ev = useWorkloadCost();
  return (
    <section id={COST_PANEL_ID} aria-label="Measured cost of verified runs" className="mt-10 space-y-4 rounded-xl border border-emerald-900 bg-zinc-950 p-5 text-white">
      <div>
        <div className="text-xs uppercase tracking-widest text-emerald-400">Measured cost of verified runs</div>
        <p className="mt-1 text-xs text-zinc-400">Added evidence for the Paid conversion step: what your workload&apos;s verified CPU runs cost, {MEASURED_COST_LABEL}. No projection, no forecast; unverified runs are excluded. No payment or invoice is created here.</p>
      </div>
      <form onSubmit={ev.load} className="space-y-2" autoComplete="off">
        <label className="block text-xs">
          Workload id
          <input className="w-full rounded border border-zinc-700 bg-black px-2 py-1 font-mono text-xs text-white" value={ev.workloadId} onChange={(e) => ev.setWorkloadId(e.target.value)} placeholder="wl-…" autoComplete="off" spellCheck={false} />
        </label>
        <label className="block text-xs">
          Tenant API key (kept in this page only; sent only as an Authorization header)
          <input className="w-full rounded border border-zinc-700 bg-black px-2 py-1 font-mono text-xs text-white" type="password" value={ev.tenantKey} onChange={(e) => ev.setTenantKey(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={ev.loading} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white hover:bg-emerald-500 disabled:opacity-50">{ev.loading ? "Loading…" : "Show measured cost"}</button>
          <button type="button" onClick={ev.clear} className="rounded border border-zinc-600 px-3 py-1 text-xs">Clear</button>
        </div>
        {ev.error ? <p role="alert" className="text-xs text-rose-400">{ev.error}</p> : null}
      </form>
      {ev.view ? <CostDetails v={ev.view} /> : null}
      <p className="text-[11px] text-zinc-500">All costs: {MEASURED_COST_LABEL} (metered_cpu_ms / 1000 × USD per CPU-second).</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 rounded border border-zinc-800 p-2 text-[11px] text-zinc-400" data-boundary-strip>
        {COST_BOUNDARY_LINES.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <p className="text-xs">
        <Link className="text-emerald-400 underline underline-offset-2" href={proofPanelHref(ev.workloadId.trim())}>Full measured evidence on the proof step</Link>
        {" · "}Conversion is a human decision. Next in the pipeline:{" "}
        <Link className="text-emerald-400 underline underline-offset-2" href="/workspace">back to Workspace A</Link>
      </p>
      <p className="text-xs">
        Customer pipeline:{" "}
        {PIPELINE_LINKS.map((p, i) => (
          <span key={p.label}>{i > 0 ? " → " : ""}<Link className="text-emerald-400 underline underline-offset-2" href={p.href}>{p.label}</Link></span>
        ))}
      </p>
    </section>
  );
}
