"use client";

import { useState, type FormEvent } from "react";
import { COST_BOUNDARY_LINES } from "@/lib/customer-execution/cost";
import {
  NEAR_CAP_REMAINING, OPERATOR_PANEL_ID, OPERATOR_READ_ONLY_NOTE, OPERATOR_RUN_CAP, formatCost, formatCpuMs,
  type OperatorResult, type OperatorTenantView, type OperatorTotals, type OperatorView,
} from "@/lib/customer-execution-operator/operator-view";
import type { StatementRequestInput, StatementResult } from "@/lib/customer-execution-operator/usage-statement";
import { OperatorUsageStatementPanel } from "./OperatorUsageStatementPanel";

type Props = {
  readonly unlock: (credential: string) => Promise<OperatorResult>;
  /** Phase 8: the usage statement action (re-checks the credential on every call). */
  readonly prepareStatement: (credential: string, request: StatementRequestInput) => Promise<StatementResult>;
};

function TotalsLine({ t }: { readonly t: OperatorTotals }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
      <div><dt className="text-zinc-500">Workloads</dt><dd data-total="workloads">{t.workloads}</dd></div>
      <div><dt className="text-zinc-500">Runs (verified)</dt><dd data-total="runs">{t.runs} ({t.verifiedRuns} verified)</dd></div>
      <div><dt className="text-zinc-500">Measured CPU</dt><dd data-total="cpu">{formatCpuMs(t.meteredCpuMs)}</dd></div>
      <div><dt className="text-zinc-500">Cost at configured rate</dt><dd data-total="cost">{formatCost(t.costUsd)}</dd></div>
      <div><dt className="text-zinc-500">Near cap / at cap</dt><dd data-total="cap">{t.nearCap} / {t.atCap}</dd></div>
      <div><dt className="text-zinc-500">Chain or read problems</dt><dd data-total="problems">{t.chainProblems}</dd></div>
    </dl>
  );
}

function capClass(state: string): string {
  if (state === "at cap") return "text-red-400";
  if (state === "near cap") return "text-amber-300";
  return "text-zinc-300";
}

function TenantSection({ v }: { readonly v: OperatorTenantView }) {
  return (
    <section className="mt-8 rounded border border-zinc-800 p-4" data-tenant={v.tenant}>
      <h3 className="text-lg font-semibold">Tenant {v.tenant}</h3>
      {v.storage === "unavailable" ? (
        <p className="mt-2 text-sm text-amber-300">Workload storage unavailable for this tenant; nothing is shown.</p>
      ) : (
        <>
          <div className="mt-3"><TotalsLine t={v.totals} /></div>
          {v.truncated ? <p className="mt-2 text-xs text-zinc-500">Showing the newest {v.rows.length} of {v.totalWorkloads} workloads; totals cover the rows shown.</p> : null}
          {v.rows.length === 0 ? <p className="mt-3 text-sm text-zinc-500">No workloads submitted.</p> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-500">
                  <tr>
                    <th className="py-1 pr-3">Workload</th><th className="pr-3">Family</th><th className="pr-3">Size</th><th className="pr-3">Runs</th>
                    <th className="pr-3">Verified</th><th className="pr-3">Cap ({OPERATOR_RUN_CAP})</th><th className="pr-3">Chain</th><th className="pr-3">Best arm</th>
                    <th className="pr-3">Measured CPU</th><th className="pr-3">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {v.rows.map((r) => (
                    <tr key={r.workloadId} className="border-t border-zinc-900" data-workload-id={r.workloadId} data-run-count={r.runCount ?? ""} data-verified={r.verifiedRuns ?? ""} data-chain-length={r.chainLength ?? ""} data-cap-state={r.capState}>
                      <td className="py-1 pr-3 font-mono">{r.workloadId}</td>
                      <td className="pr-3">{r.family}</td>
                      <td className="pr-3">{r.size}{r.distribution ? " · " + r.distribution : ""}</td>
                      <td className="pr-3">{r.runCount ?? "—"}</td>
                      <td className="pr-3">{r.verifiedRuns ?? "—"}</td>
                      <td className={"pr-3 " + capClass(r.capState)}>{r.remaining === null ? "unknown" : r.remaining + " left"}{r.capState === "near cap" || r.capState === "at cap" ? " · " + r.capState : ""}</td>
                      <td className="pr-3">{r.chain}{r.chainLength !== null ? " · length " + r.chainLength : ""}</td>
                      <td className="pr-3">{r.bestArm ?? "none"}{r.bestArm ? " · " + r.bestArmStatus : ""}</td>
                      <td className="pr-3">{formatCpuMs(r.meteredCpuMs)}</td>
                      <td className="pr-3">{formatCost(r.costUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Customer Execution v1, Phase 7 — read-only operator panel. The credential is held in React state only (password input,
 * autocomplete off, no name attribute), sent once as the server action argument and wiped after every attempt. The view
 * stays in React state only: nothing goes to the URL, storage or cookies, and a reload locks the page again.
 */
export function OperatorWorkloadsPanel({ unlock, prepareStatement }: Props) {
  const [credential, setCredential] = useState("");
  const [view, setView] = useState<OperatorView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const given = credential;
    setCredential("");
    setBusy(true);
    setMessage(null);
    try {
      const result = await unlock(given);
      if (result.ok) setView(result.view);
      else { setView(null); setMessage(result.message); }
    } catch {
      setView(null);
      setMessage("Locked: the request failed.");
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setCredential("");
    setView(null);
    setMessage(null);
  }

  return (
    <div id={OPERATOR_PANEL_ID} data-operator-state={view ? "unlocked" : "locked"}>
      <h1 className="text-2xl font-semibold">Operator view — customer workloads</h1>
      <p className="mt-2 text-sm text-zinc-400">{OPERATOR_READ_ONLY_NOTE}</p>
      <form className="mt-6 flex flex-wrap items-center gap-3" onSubmit={submit} autoComplete="off">
        <label className="text-sm text-zinc-300" htmlFor="operator-credential">Operator credential</label>
        <input
          id="operator-credential"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={credential}
          onChange={(e) => setCredential(e.target.value)}
          className="w-80 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
        />
        <button type="submit" disabled={busy || credential.length === 0} className="rounded bg-zinc-100 px-3 py-1.5 text-sm text-zinc-900 disabled:opacity-40">
          {busy ? "Checking…" : view ? "Refresh" : "Unlock"}
        </button>
        <button type="button" onClick={clear} className="rounded border border-zinc-700 px-3 py-1.5 text-sm">Clear</button>
      </form>
      <p className="mt-2 text-xs text-zinc-500">The credential is the existing operator credential; it is never stored, never put in the address bar and is wiped after each attempt. Reloading locks the page.</p>
      {message ? <p className="mt-4 text-sm text-amber-300" role="status">{message}</p> : null}
      {!view ? (
        <p className="mt-6 text-sm text-zinc-500" data-locked-notice>Locked. No tenant data is shown until the operator credential is accepted.</p>
      ) : (
        <div className="mt-8">
          <h2 className="text-xl font-semibold">All tenants</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Read at {view.generatedAt} · {view.tenants.length} tenant{view.tenants.length === 1 ? "" : "s"} · rate: {view.rate.label} · near cap means {NEAR_CAP_REMAINING} or fewer runs left of {OPERATOR_RUN_CAP}
          </p>
          {!view.tenantAuthConfigured ? <p className="mt-2 text-sm text-amber-300">Tenant authentication is not configured; there are no tenants to show.</p> : null}
          <div className="mt-3" data-overall-totals><TotalsLine t={view.totals} /></div>
          {view.tenants.map((t) => <TenantSection key={t.tenant} v={t} />)}
        </div>
      )}
      <OperatorUsageStatementPanel prepare={prepareStatement} knownTenants={view ? view.tenants.map((t) => t.tenant) : []} />
      <ul className="mt-10 space-y-0.5 border-t border-zinc-800 pt-4 text-xs text-zinc-500" data-boundary>
        {COST_BOUNDARY_LINES.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </div>
  );
}
