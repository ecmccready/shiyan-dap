"use client";
/**
 * Customer Execution v1, Phase 6 — "Run your workload" on Workbench B (/workbench). A customer submits a workload and runs
 * it on the server CPU from the browser instead of curl. Added evidence only: mounted as the last block of the existing page;
 * nothing on the page is removed, moved or reordered, and the results link on into Proof → Acceptance → Paid conversion.
 *
 * Security model (same as Phases 4 and 5): the tenant API key is typed into a password input (autoComplete off, no name
 * attribute) and lives only in this component's React state. It is never written to any browser storage, cookie, URL, log
 * or analytics, and Clear wipes it. It is sent only as an Authorization: Bearer header to the existing same-origin endpoints
 * (POST /api/v1/workloads, POST /api/v1/workloads/{id}/execute, GET /api/v1/workloads/{id}) with cache no-store and
 * credentials omitted. Forms never submit natively. Links carry the workload id only. Buttons are disabled while a request
 * is in flight (plus a ref guard against double clicks). Phase 6.1: after a successful submit (201 or 409 duplicate) and when a
 * valid id is typed, the address bar is updated with window.history.replaceState so it carries ?workload=<id> and a reload keeps
 * the id; only the id is written there, never the key, with no new history entry and no Next.js navigation or refetch. When the
 * id is cleared or invalid, `workload` is removed. While Run is disabled because the id is not valid, a visible hint next to the
 * button says why (aria-describedby). One click runs at most RUNNER_MAX_RUNS_PER_CLICK runs, sequentially, stopping on the first
 * error. No payment, invoice or billing record is created.
 */
import Link from "next/link";
import { FirstCustomerAccess } from "@/components/m685/FirstCustomerAccess";
import { WorkbenchPlatformDetails } from "@/components/nav/WorkbenchBArrange";
import { Fragment, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { COST_BOUNDARY_LINES, MEASURED_COST_LABEL, NO_RATE_CONFIGURED, costViewOf, formatUsd, type CostView } from "@/lib/customer-execution/cost";
import { NOT_RECORDED, PIPELINE_LINKS, TENANT_KEY_INPUT_PATTERN, WORKLOAD_ID_INPUT_PATTERN, errorMessage, evidenceRequest } from "@/lib/customer-execution/evidence-view";
import {
  RUNNER_MAX_RUNS_PER_CLICK, RUNNER_PANEL_ID, buildSubmission, defaultClientRequestId, executeRequest, runSequentially, runSummaryOf,
  runnerErrorMessage, runHintOf, stageLinks, submitOutcomeOf, submitRequest, urlWithWorkloadId, type RunStep, type RunSummary, type SubmitOptions,
} from "@/lib/customer-execution/runner-view";

const fmt = (v: number | null, unit = "") => (v === null ? NOT_RECORDED : String(v) + unit);
const noSubscribe = () => () => {};
const useLocationValue = (read: () => string): string => useSyncExternalStore(noSubscribe, read, () => "");
const KEY_HINT = "Enter your tenant API key (16–256 characters: letters, digits, . _ ~ -). Paste the raw key, not its SHA-256 hash.";
const input = "w-full rounded border border-zinc-700 bg-black px-2 py-1 font-mono text-xs text-white";
const btn = "rounded bg-emerald-600 px-3 py-1 text-xs text-white hover:bg-emerald-500 disabled:opacity-50";

async function readJson(res: Response): Promise<unknown> {
  try { return await res.json(); } catch { return null; }
}

export function CustomerWorkloadRunnerPanel({ options }: { options: SubmitOptions }) {
  const first = options.families.find((f) => f.id === "int-matmul") ?? options.families[0];
  const urlId = useLocationValue(() => new URLSearchParams(window.location.search).get("workload") ?? "");
  const [tenantKey, setTenantKey] = useState("");
  const [family, setFamily] = useState(first ? first.id : "");
  const [size, setSize] = useState(first ? String(Math.min(Math.max(64, first.minSize), first.maxSize)) : "");
  const [seed, setSeed] = useState("7");
  const [distribution, setDistribution] = useState("");
  const [typedRequestId, setTypedRequestId] = useState<string | null>(null);
  const [typedId, setTypedId] = useState<string | null>(null);
  const [runCount, setRunCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<readonly RunSummary[]>([]);
  const [cost, setCost] = useState<CostView | null>(null);

  const fam = options.families.find((f) => f.id === family);
  const requestId = typedRequestId ?? defaultClientRequestId(family, size, seed, distribution);
  const workloadId = typedId ?? (WORKLOAD_ID_INPUT_PATTERN.test(urlId) ? urlId : "");
  const idOk = WORKLOAD_ID_INPUT_PATTERN.test(workloadId.trim());
  const runHint = runHintOf(idOk, tenantKey.length > 0);
  const latest = runs.length ? runs[runs.length - 1] : null;

  async function guarded(task: () => Promise<void>) {
    if (inFlight.current) return;
    setError(null);
    setNotice(null);
    if (!TENANT_KEY_INPUT_PATTERN.test(tenantKey)) { setError(KEY_HINT); return; }
    inFlight.current = true;
    setBusy(true);
    try { await task(); } finally { inFlight.current = false; setBusy(false); }
  }

  /** Phase 6.1: mirror the current workload id into the address bar (id only; replaceState, so no history entry or navigation). */
  function syncUrlWorkload(id: string) {
    const next = urlWithWorkloadId(window.location.href, id);
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (next !== current) window.history.replaceState(window.history.state, "", next);
  }

  /** Typing an id: it becomes the shown id (overriding ?workload=), and the address bar follows it. */
  function changeWorkloadId(value: string) {
    setTypedId(value);
    syncUrlWorkload(value);
  }

  async function refresh(id: string): Promise<void> {
    const req = evidenceRequest(id, tenantKey);
    try {
      const res = await fetch(req.url, req.init);
      if (!res.ok) { setError(errorMessage(res.status)); return; }
      const m = costViewOf(await readJson(res));
      if (m.ok) setCost(m.view); else setError(m.message);
    } catch { setError(errorMessage("network")); }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void guarded(async () => {
      const built = buildSubmission({ family, size, seed, distribution, clientRequestId: requestId }, options);
      if (!built.ok) { setError(built.problems.join(" ")); return; }
      const req = submitRequest(built.json, tenantKey);
      let outcome;
      try {
        const res = await fetch(req.url, req.init);
        outcome = submitOutcomeOf(res.status, await readJson(res));
      } catch { outcome = submitOutcomeOf("network", null); }
      if (outcome.kind === "error") { setError(outcome.message); return; }
      setTypedId(outcome.workloadId);
      syncUrlWorkload(outcome.workloadId);
      setRuns([]);
      setNotice(outcome.message);
      await refresh(outcome.workloadId);
    });
  }

  function run() {
    void guarded(async () => {
      const id = workloadId.trim();
      if (!WORKLOAD_ID_INPUT_PATTERN.test(id)) { setError("Enter a workload id like wl- followed by 32 lowercase hex characters, or submit a workload first."); return; }
      const runOnce = async (): Promise<RunStep> => {
        const req = executeRequest(id, tenantKey);
        try {
          const res = await fetch(req.url, req.init);
          const body = await readJson(res);
          if (res.status !== 201) return { ok: false, message: runnerErrorMessage(res.status, body) };
          const summary = runSummaryOf(body);
          return summary ? { ok: true, summary } : { ok: false, message: "The response is not a run record." };
        } catch { return { ok: false, message: runnerErrorMessage("network", null) }; }
      };
      const result = await runSequentially(runCount, runOnce, (s) => setRuns((prev) => [...prev, s].slice(-20)));
      if (result.stoppedReason) setError("Completed " + result.completed + " of " + result.requested + ". " + result.stoppedReason);
      else setNotice("Completed " + result.completed + " of " + result.requested + " run" + (result.requested === 1 ? "" : "s") + ".");
      await refresh(id);
    });
  }

  function clear() {
    setTenantKey("");
    setRuns([]);
    setCost(null);
    setError(null);
    setNotice(null);
  }

  const priced = cost !== null && cost.rate.usdPerCpuSecond !== null;
  return (
    <Fragment>
    <section id={RUNNER_PANEL_ID} aria-label="Run your workload" className="mt-6 space-y-4 rounded-xl border border-emerald-900 bg-zinc-950 p-5 text-sm text-white">
      <div>
        <div className="text-xs uppercase tracking-widest text-emerald-400">Run your workload</div>
        <p className="mt-1 text-xs text-zinc-400">Submit a workload and run it on the server CPU, then follow its measured evidence through Proof, Acceptance and Paid conversion. Each run is measured and verified against the reference output; results are appended, never replaced.</p>
      </div>

      <FirstCustomerAccess />

      <label className="block text-xs">
        Tenant API key (kept in this page only; sent only as an Authorization header)
        <input className={input} type="password" value={tenantKey} onChange={(e) => setTenantKey(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>

      <form onSubmit={submit} className="space-y-2 rounded border border-zinc-800 p-3" autoComplete="off">
        <div className="text-xs text-zinc-400">1. Submit a workload</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="block text-xs">
            Family
            <select className={input} value={family} onChange={(e) => { setFamily(e.target.value); setDistribution(""); const f = options.families.find((x) => x.id === e.target.value); if (f) setSize(String(Math.min(Math.max(64, f.minSize), f.maxSize))); }}>
              {options.families.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
            </select>
          </label>
          <label className="block text-xs">
            Size{fam ? " (" + fam.minSize + "–" + fam.maxSize + ")" : ""}
            <input className={input} inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <label className="block text-xs">
            Seed (0–{options.maxSeed})
            <input className={input} inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          {fam && fam.distributions.length ? (
            <label className="block text-xs">
              Distribution
              <select className={input} value={distribution} onChange={(e) => setDistribution(e.target.value)}>
                <option value="">(default)</option>
                {fam.distributions.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          ) : null}
        </div>
        <label className="block text-xs">
          Request id (same id again returns the existing workload)
          <input className={input} value={requestId} onChange={(e) => setTypedRequestId(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <button type="submit" disabled={busy} className={btn}>{busy ? "Working…" : "Submit workload"}</button>
      </form>

      <div className="space-y-2 rounded border border-zinc-800 p-3">
        <div className="text-xs text-zinc-400">2. Run it on the server CPU</div>
        <label className="block text-xs">
          Workload id
          <input className={input} value={workloadId} onChange={(e) => changeWorkloadId(e.target.value)} placeholder="wl-…" autoComplete="off" spellCheck={false} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs">
            Runs this click{" "}
            <select data-run-count className="rounded border border-zinc-700 bg-black px-2 py-1 text-xs text-white" value={runCount} onChange={(e) => setRunCount(Number(e.target.value))}>
              {Array.from({ length: RUNNER_MAX_RUNS_PER_CLICK }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button type="button" disabled={busy || !idOk} onClick={run} aria-describedby={runHint ? runHint.id : undefined} className={btn}>{busy ? "Working…" : runCount === 1 ? "Run once" : "Run " + runCount + " times"}</button>
          <button type="button" onClick={clear} disabled={busy} className="rounded border border-zinc-600 px-3 py-1 text-xs disabled:opacity-50">Clear</button>
          {runHint ? <span id={runHint.id} data-run-hint={runHint.kind} className={runHint.kind === "needs-id" ? "text-[11px] text-amber-300" : "text-[11px] text-zinc-500"}>{runHint.text}</span> : null}
        </div>
        <p className="text-[11px] text-zinc-500">At most {RUNNER_MAX_RUNS_PER_CLICK} runs per click, one after another, stopping on the first error. The server also caps the number of runs per workload.</p>
      </div>

      {notice ? <p role="status" className="text-xs text-emerald-300">{notice}</p> : null}
      {error ? <p role="alert" className="text-xs text-rose-400">{error}</p> : null}

      {runs.length ? (
        <div className="overflow-x-auto" data-runner-runs>
          <table className="w-full text-[11px]">
            <thead className="text-zinc-400">
              <tr>
                <th className="px-2 py-1 text-left">Run</th><th className="px-2 py-1 text-left">State</th><th className="px-2 py-1 text-left">Arm</th><th className="px-2 py-1 text-left">Mode</th>
                <th className="px-2 py-1 text-right">Execution ms</th><th className="px-2 py-1 text-right">Metered CPU ms</th><th className="px-2 py-1 text-left">output_sha256</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r, i) => (
                <tr key={i + "-" + String(r.runIndex)}>
                  <td className="border-b border-zinc-800 px-2 py-1 font-mono">{fmt(r.runIndex)}</td>
                  <td className={"border-b border-zinc-800 px-2 py-1 " + (r.verified ? "text-emerald-300" : "text-rose-300")}>{r.state}</td>
                  <td className="border-b border-zinc-800 px-2 py-1 font-mono">{r.arm}</td>
                  <td className="border-b border-zinc-800 px-2 py-1">{r.mode ?? NOT_RECORDED}</td>
                  <td className="border-b border-zinc-800 px-2 py-1 text-right font-mono">{fmt(r.executionMs)}</td>
                  <td className="border-b border-zinc-800 px-2 py-1 text-right font-mono">{fmt(r.meteredCpuMs)}</td>
                  <td className="border-b border-zinc-800 px-2 py-1 font-mono">{r.outputShort ?? NOT_RECORDED}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {cost || latest ? (
        <div className="grid grid-cols-2 gap-3 rounded border border-zinc-800 p-3 text-xs" data-runner-summary>
          <div><div className="text-zinc-400">Verified runs</div><div>{cost ? cost.verifiedRuns + " of " + cost.runCount : latest ? latest.verifiedRuns + " of " + latest.runCount : NOT_RECORDED}</div></div>
          <div><div className="text-zinc-400">Chain</div><div>{cost ? (cost.chain.verified ? "verified" : "not verified") + " · length " + cost.chain.length : latest ? (latest.chainVerified ? "verified" : "not verified") + " · length " + latest.chainLength : NOT_RECORDED}</div></div>
          <div><div className="text-zinc-400">Latest run cost</div><div>{!cost ? NOT_RECORDED : !priced ? NO_RATE_CONFIGURED : cost.latest ? (cost.latest.excludedReason ?? formatUsd(cost.latest.costUsd)) : NOT_RECORDED}</div></div>
          <div><div className="text-zinc-400">Total measured cost of verified runs</div><div>{!cost ? NOT_RECORDED : !priced ? NO_RATE_CONFIGURED : formatUsd(cost.total.costUsd)}</div></div>
          <div className="col-span-2 text-zinc-500">{cost ? "Rate: " + cost.rate.label + ". Costs are " + MEASURED_COST_LABEL + "." : ""}{cost && cost.arms?.bestArm ? " Best arm so far: " + cost.arms.bestArm + " (" + cost.arms.bestArmStatus + ")." : ""}</div>
        </div>
      ) : null}

      {idOk ? (
        <p className="text-xs" data-runner-next>
          Next for this workload:{" "}
          {stageLinks(workloadId).map((s, i) => (
            <span key={s.href}>{i > 0 ? " → " : ""}<Link className="text-emerald-400 underline underline-offset-2" href={s.href}>{s.label}</Link></span>
          ))}
          {" "}(the link carries the workload id only; enter the key again there). Conversion stays a human decision.
        </p>
      ) : null}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 rounded border border-zinc-800 p-2 text-[11px] text-zinc-400" data-boundary-strip>
        {COST_BOUNDARY_LINES.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <p className="text-xs">
        Customer pipeline:{" "}
        {PIPELINE_LINKS.map((p, i) => (
          <span key={p.label}>{i > 0 ? " → " : ""}<Link className="text-emerald-400 underline underline-offset-2" href={p.href}>{p.label}</Link></span>
        ))}
      </p>
    </section>
    <WorkbenchPlatformDetails />
    </Fragment>
  );
}
