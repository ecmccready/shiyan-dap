"use client";

import { useState, type FormEvent } from "react";
import { COST_BOUNDARY_LINES } from "@/lib/customer-execution/cost";
import { formatCpuMs } from "@/lib/customer-execution-operator/operator-view";
import {
  STATEMENT_ALL_TENANTS, STATEMENT_LABEL, STATEMENT_MAX_DAYS, formatStatementCost, monthToDateUtc,
  type StatementPreview, type StatementRequestInput, type StatementResult, type StatementTotals,
} from "@/lib/customer-execution-operator/usage-statement";

export const STATEMENT_PANEL_ID = "operator-usage-statement" as const;

type Props = {
  readonly prepare: (credential: string, request: StatementRequestInput) => Promise<StatementResult>;
  /** Tenant ids from the unlocked operator view, if any (suggestions only; the server re-validates). */
  readonly knownTenants: readonly string[];
};

type Ready = { readonly preview: StatementPreview; readonly csv: string; readonly filename: string };

/** Builds the CSV file in the browser from the action's text (no API route, no URL with data) and saves it. */
function saveCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function Totals({ t }: { readonly t: StatementTotals }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
      <div><dt className="text-zinc-500">Verified runs charged</dt><dd data-statement-total="verified">{t.verifiedRuns}</dd></div>
      <div><dt className="text-zinc-500">Unverified runs excluded</dt><dd data-statement-total="unverified">{t.unverifiedRuns}</dd></div>
      <div><dt className="text-zinc-500">Measured CPU</dt><dd data-statement-total="cpu" data-exact-ms={t.meteredCpuMs}>{formatCpuMs(Number(t.meteredCpuMs))}</dd></div>
      <div><dt className="text-zinc-500">Cost at configured rate</dt><dd data-statement-total="cost" data-exact-usd={t.costUsd ?? ""}>{formatStatementCost(t.costUsd)}{t.costUsd !== null ? " (exact " + t.costUsd + ")" : ""}</dd></div>
      <div><dt className="text-zinc-500">Workloads charged</dt><dd data-statement-total="workloads">{t.workloadsCharged}{t.readProblems ? " · " + t.readProblems + " excluded by read problems" : ""}</dd></div>
    </dl>
  );
}

/**
 * Customer Execution v1, Phase 8 — usage statement section of the operator page. The operator picks a tenant (or all) and a
 * UTC date range, pastes the existing operator credential and gets a preview plus a CSV download. The credential is held in
 * React state only (password input, autocomplete off, no name attribute) and wiped before the action is awaited; the server
 * action re-checks it on every request. The CSV text lives in React state only until saved; nothing goes to the URL,
 * storage or cookies.
 */
export function OperatorUsageStatementPanel({ prepare, knownTenants }: Props) {
  const [initial] = useState(() => monthToDateUtc(new Date()));
  const [tenant, setTenant] = useState("");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [credential, setCredential] = useState("");
  const [ready, setReady] = useState<Ready | null>(null);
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
      const result = await prepare(given, { tenant, from, to });
      if (result.ok) { setReady({ preview: result.preview, csv: result.csv, filename: result.filename }); saveCsv(result.csv, result.filename); }
      else { setReady(null); setMessage(result.message); }
    } catch {
      setReady(null);
      setMessage("No statement: the request failed.");
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setCredential("");
    setReady(null);
    setMessage(null);
  }

  const p = ready?.preview ?? null;
  return (
    <section id={STATEMENT_PANEL_ID} className="mt-10 rounded border border-zinc-800 p-4" data-statement-state={p ? "ready" : "empty"}>
      <h2 className="text-xl font-semibold">Usage statement (CSV)</h2>
      <p className="mt-1 text-sm text-zinc-400">{STATEMENT_LABEL} One row per verified run in the range, then per-workload subtotals and a tenant total. Unverified runs are excluded from charges and counted.</p>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3" autoComplete="off">
        <label className="text-xs text-zinc-500">Tenant
          <input id="statement-tenant" type="text" list="statement-tenant-options" value={tenant} onChange={(e) => setTenant(e.target.value)} placeholder={STATEMENT_ALL_TENANTS}
            autoComplete="off" spellCheck={false} className="mt-1 block w-48 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100" />
          <datalist id="statement-tenant-options">{knownTenants.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className="text-xs text-zinc-500">From (UTC)
          <input id="statement-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100" />
        </label>
        <label className="text-xs text-zinc-500">To (UTC, inclusive)
          <input id="statement-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100" />
        </label>
        <label className="text-xs text-zinc-500">Operator credential
          <input id="statement-credential" type="password" autoComplete="off" value={credential} onChange={(e) => setCredential(e.target.value)}
            className="mt-1 block w-64 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100" />
        </label>
        <button type="submit" disabled={busy || credential.length === 0} className="rounded bg-zinc-100 px-3 py-1.5 text-sm text-zinc-900 disabled:opacity-40">
          {busy ? "Preparing…" : "Preview and download CSV"}
        </button>
        <button type="button" onClick={clear} className="rounded border border-zinc-700 px-3 py-1.5 text-sm">Clear</button>
      </form>
      <p className="mt-2 text-xs text-zinc-500">Leave the tenant blank for all tenants. Dates are UTC and inclusive; the default is the current month to date; at most {STATEMENT_MAX_DAYS} days. The credential is checked again for every statement and wiped after each attempt.</p>
      {message ? <p className="mt-3 text-sm text-amber-300" role="status" data-statement-message>{message}</p> : null}
      {p && ready ? (
        <div className="mt-5" data-statement-preview>
          <p className="text-sm font-medium">{p.label}</p>
          <p className="mt-1 text-xs text-zinc-500">
            {p.scope} · {p.from} to {p.to} (UTC, inclusive) · rate: {p.rateLabel} · {p.runRows} run row{p.runRows === 1 ? "" : "s"} · generated {p.generatedAt}
          </p>
          <div className="mt-3"><Totals t={p.totals} /></div>
          {p.tenants.length > 1 ? p.tenants.map((t) => (
            <div key={t.tenant} className="mt-3 border-t border-zinc-900 pt-2" data-statement-tenant={t.tenant}>
              <p className="text-xs text-zinc-400">Tenant {t.tenant}{t.storage === "unavailable" ? " · workload storage unavailable; nothing read" : ""}</p>
              <Totals t={t.totals} />
            </div>
          )) : null}
          <button type="button" onClick={() => saveCsv(ready.csv, ready.filename)} className="mt-4 rounded border border-zinc-700 px-3 py-1.5 text-sm" data-statement-download>
            Download {ready.filename} again
          </button>
          <ul className="mt-4 space-y-0.5 text-xs text-zinc-500" data-statement-boundary>
            <li>Read-only: no writes, no billing, no payment or invoice record. Measured CPU time at the configured rate.</li>
            {COST_BOUNDARY_LINES.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
