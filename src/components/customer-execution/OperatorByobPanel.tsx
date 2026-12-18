"use client";

import { useState, type FormEvent } from "react";
import { BYOB_OPERATOR_NOTE, BYOB_OPERATOR_PANEL_ID } from "@/lib/customer-execution-operator/byob-operator-constants";
import type {
  ByobOperatorReadResult,
  ByobOperatorRevokeResult,
} from "@/lib/customer-execution-operator/byob-operator";
import type { ByobOperatorSummary } from "@/lib/customer-execution-byob/store";

type Props = {
  readonly readSummary: (credential: string) => Promise<ByobOperatorReadResult>;
  readonly revokeRunner: (credential: string, tenantId: string, runnerId: string) => Promise<ByobOperatorRevokeResult>;
};

export function OperatorByobPanel({ readSummary, revokeRunner }: Props) {
  const [credential, setCredential] = useState("");
  const [summary, setSummary] = useState<ByobOperatorSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onLoad(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const cred = credential;
    try {
      const res = await readSummary(cred);
      if (!res.ok) {
        setSummary(null);
        setMessage(res.message);
      } else {
        setSummary(res.summary);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(tenantId: string, runnerId: string) {
    if (!credential) {
      setMessage("Enter the operator credential above to revoke a runner.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await revokeRunner(credential, tenantId, runnerId);
      if (!res.ok) {
        setMessage(res.message);
      } else {
        setSummary(res.summary);
        setMessage(`Revoked runner ${res.runner.runner_id} (${res.runner.label}).`);
      }
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setCredential("");
    setSummary(null);
    setMessage(null);
  }

  return (
    <section id={BYOB_OPERATOR_PANEL_ID} className="mt-12 rounded border border-zinc-800 p-5" data-byob-operator-panel>
      <h2 className="text-xl font-semibold">BYOB CPU runners (customer-hosted)</h2>
      <p className="mt-1 text-sm text-zinc-400">{BYOB_OPERATOR_NOTE}</p>
      <form className="mt-4 flex flex-wrap items-center gap-3" onSubmit={onLoad} autoComplete="off">
        <label className="text-sm text-zinc-300" htmlFor="byob-operator-credential">Operator credential</label>
        <input
          id="byob-operator-credential"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={credential}
          onChange={(e) => setCredential(e.target.value)}
          className="w-80 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
        />
        <button type="submit" disabled={busy || credential.length === 0} className="rounded bg-zinc-100 px-3 py-1.5 text-sm text-zinc-900 disabled:opacity-40">
          {busy ? "Loading…" : summary ? "Refresh BYOB" : "Load BYOB summary"}
        </button>
        <button type="button" onClick={clear} className="rounded border border-zinc-700 px-3 py-1.5 text-sm">Clear</button>
      </form>
      {message ? <p className="mt-3 text-sm text-amber-300" role="status">{message}</p> : null}
      {summary ? (
        <div className="mt-6 space-y-6">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-6">
            <div><dt className="text-zinc-500">Active runners</dt><dd>{summary.totals.active_runners}</dd></div>
            <div><dt className="text-zinc-500">Quarantined</dt><dd>{summary.totals.quarantined_runners}</dd></div>
            <div><dt className="text-zinc-500">Revoked</dt><dd>{summary.totals.revoked_runners}</dd></div>
            <div><dt className="text-zinc-500">Verified BYOB runs</dt><dd>{summary.totals.verified_runs}</dd></div>
            <div><dt className="text-zinc-500">Output mismatches</dt><dd>{summary.totals.mismatch_runs}</dd></div>
            <div><dt className="text-zinc-500">Shiyan-hosted CPU ms</dt><dd>0 ms</dd></div>
          </dl>
          {summary.tenants.length === 0 ? (
            <p className="text-sm text-zinc-500">No BYOB runners or results recorded.</p>
          ) : (
            summary.tenants.map((t) => (
              <div key={t.tenant_id} className="rounded border border-zinc-800 p-4" data-byob-tenant={t.tenant_id}>
                <h3 className="text-base font-semibold">Tenant {t.tenant_id}</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Runners: {t.active_runners} active · {t.quarantined_runners} quarantined · {t.revoked_runners} revoked · Verified runs: {t.verified_runs} · Mismatches: {t.mismatch_runs}
                </p>
                {t.runners.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400">
                        <tr>
                          <th className="py-1.5 pr-3">Runner</th>
                          <th className="py-1.5 pr-3">Label</th>
                          <th className="py-1.5 pr-3">Prefix</th>
                          <th className="py-1.5 pr-3">Status</th>
                          <th className="py-1.5 pr-3">Mismatches</th>
                          <th className="py-1.5 pr-3">Last seen</th>
                          <th className="py-1.5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-900">
                        {t.runners.map((r) => (
                          <tr key={r.runner_id}>
                            <td className="py-1.5 pr-3 font-mono">{r.runner_id}</td>
                            <td className="py-1.5 pr-3">{r.label}</td>
                            <td className="py-1.5 pr-3 font-mono">{r.token_prefix}</td>
                            <td className="py-1.5 pr-3">{r.status}</td>
                            <td className="py-1.5 pr-3">{r.mismatch_count}</td>
                            <td className="py-1.5 pr-3">{r.last_seen_at ?? "—"}</td>
                            <td className="py-1.5">
                              <button
                                type="button"
                                disabled={busy || r.status === "REVOKED"}
                                onClick={() => onRevoke(t.tenant_id, r.runner_id)}
                                className="rounded border border-red-800 px-2 py-0.5 text-red-300 disabled:opacity-40"
                              >
                                {r.status === "REVOKED" ? "Revoked" : "Revoke"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}
