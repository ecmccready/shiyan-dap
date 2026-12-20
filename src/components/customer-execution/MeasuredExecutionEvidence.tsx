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
  const cls =
    status === "settled"
      ? "border-[#2dd4bf]/35 bg-[#2dd4bf]/12 text-[#2dd4bf]"
      : status === "provisional"
        ? "border-white/[0.16] bg-white/[0.05] text-[#f3f5f8]"
        : "border-white/[0.1] bg-[#0c0f14] text-[#9aa6b8]";
  return (
    <span className={"inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase " + cls}>
      {status}
    </span>
  );
}

function KeyForm({ ev, tone }: { ev: Evidence; tone: Tone }) {
  const input =
    tone === "dark"
      ? "mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090b0e] px-3 py-1.5 font-mono text-xs text-[#f3f5f8] placeholder:text-[#8b96a6] focus:border-[#2dd4bf]/50 focus:outline-none"
      : "mt-1 w-full rounded-lg border border-white/[0.12] bg-[#090b0e] px-3 py-1.5 font-mono text-xs text-[#f3f5f8] placeholder:text-[#8b96a6] focus:border-[#2dd4bf]/50 focus:outline-none";
  return (
    <form onSubmit={ev.load} className="space-y-3" autoComplete="off">
      <label className="block text-xs text-[#b6c0ce]">
        Workload id
        <input
          className={input}
          value={ev.workloadId}
          onChange={(e) => ev.setWorkloadId(e.target.value)}
          placeholder="wl-…"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label className="block text-xs text-[#b6c0ce]">
        Tenant API key (kept in this page only; sent only as an Authorization header)
        <input
          className={input}
          type="password"
          value={ev.tenantKey}
          onChange={(e) => ev.setTenantKey(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={ev.loading}
          className="inline-flex h-8 items-center rounded-full bg-[#2dd4bf] px-4 text-xs font-medium text-[#061311] transition-colors hover:bg-[#5eead4] disabled:opacity-50"
        >
          {ev.loading ? "Loading…" : "Show evidence"}
        </button>
        <button
          type="button"
          onClick={ev.clear}
          className="inline-flex h-8 items-center rounded-full border border-white/[0.12] bg-[#0c0f14] px-4 text-xs text-[#b6c0ce] transition-colors hover:border-white/[0.24] hover:text-[#f3f5f8]"
        >
          Clear
        </button>
      </div>
      {ev.error ? (
        <p role="alert" className="text-xs text-rose-400">
          {ev.error}
        </p>
      ) : null}
    </form>
  );
}

function BoundaryStrip({ tone: _tone }: { tone: Tone }) {
  void _tone;
  return (
    <ul
      className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-white/[0.08] bg-[#0c0f14] p-3 font-mono text-[11px] text-[#8b96a6]"
      data-boundary-strip
    >
      {BOUNDARY_LINES.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  );
}

function PipelineLinks({ tone: _tone }: { tone: Tone }) {
  void _tone;
  const link = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";
  return (
    <p className="text-xs text-[#9aa6b8]">
      Customer pipeline:{" "}
      {PIPELINE_LINKS.map((p, i) => (
        <span key={p.label}>
          {i > 0 ? <span className="text-[#8b96a6]"> → </span> : ""}
          <Link className={link} href={p.href}>
            {p.label}
          </Link>
        </span>
      ))}
    </p>
  );
}

function CopyFull({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="ml-2 rounded border border-white/[0.14] bg-[#0c0f14] px-1.5 py-0.5 text-[10px] text-[#b6c0ce] transition-colors hover:border-white/[0.26] hover:text-[#f3f5f8]"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => setCopied(true));
      }}
    >
      {copied ? "copied" : "copy full"}
    </button>
  );
}

function EvidenceDetails({ v }: { v: EvidenceView }) {
  const cell = "border-b border-white/[0.06] px-2 py-1.5 text-right font-mono text-[#b6c0ce]";
  const c = v.comparison;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <div className="text-[#8b96a6]">Workload</div>
          <div className="break-all font-mono text-[#f3f5f8]">{v.workloadId}</div>
        </div>
        <div>
          <div className="text-[#8b96a6]">Spec</div>
          <div className="font-mono text-[#f3f5f8]">
            {v.family} · size {fmt(v.size)} · seed {fmt(v.seed)}
            {v.distribution ? " · " + v.distribution : ""}
          </div>
        </div>
        <div>
          <div className="text-[#8b96a6]">Runs</div>
          <div className="text-[#f3f5f8]">
            {v.runCount} recorded · {v.verifiedRuns} verified
          </div>
        </div>
        <div>
          <div className="text-[#8b96a6]">Chain</div>
          <div className={v.chain.verified ? "text-[#2dd4bf]" : "text-[#f3f5f8]"}>
            {v.chain.verified ? "verified" : "not verified"} · length {v.chain.length}
          </div>
        </div>
        <div className="col-span-2">
          <div className="text-[#8b96a6]">record_sha256</div>
          <div className="break-all font-mono text-[11px] text-[#2dd4bf]">{v.recordSha256}</div>
        </div>
      </div>
      {v.unavailableReason ? <p className="text-xs text-[#9aa6b8]">{v.unavailableReason}</p> : null}
      {v.latest ? (
        <div className="space-y-1 rounded-lg border border-white/[0.08] bg-[#0c0f14] p-3 text-xs">
          <div className="text-[#8b96a6]">
            Latest run {fmt(v.latest.runIndex)} · {v.latest.state}
            {v.latest.mode ? " · mode " + v.latest.mode : ""}
          </div>
          <div className="text-[#f3f5f8]">
            Arm <span className="font-mono">{v.latest.arm}</span> · execution {fmt(v.latest.executionMs, " ms")} ·
            metered CPU {fmt(v.latest.meteredCpuMs, " ms")} · cost {v.latest.costLabel}
          </div>
          <div className="text-[#b6c0ce]">
            output_sha256 <span className="font-mono text-[#f3f5f8]">{v.latest.outputShort ?? NOT_RECORDED}</span>
            {v.latest.outputSha256 ? <CopyFull value={v.latest.outputSha256} /> : null}
          </div>
          <div className="text-[#8b96a6]">
            {MEASURED_LABEL}
            {v.latest.host ? " · recorded host: " + v.latest.host : ""}
          </div>
        </div>
      ) : v.runCount === 0 && !v.unavailableReason ? (
        <p className="text-xs text-[#9aa6b8]">No run recorded yet for this workload.</p>
      ) : null}
      {c ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#f3f5f8]">
              Best arm <span className="font-mono">{c.bestArm ?? NOT_RECORDED}</span>
            </span>
            <StatusBadge status={c.bestArmStatus} />
            <span className="text-[#8b96a6]">policy {c.policy}</span>
            {c.nextSelection ? (
              <span className="text-[#8b96a6]">
                next: {c.nextSelection.mode}
                {c.nextSelection.trigger ? " (" + c.nextSelection.trigger + ")" : ""} →{" "}
                <span className="font-mono text-[#f3f5f8]">{c.nextSelection.arm}</span>
              </span>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="text-[#8b96a6]">
                <tr className="border-b border-white/[0.08]">
                  <th className="px-2 py-1.5 text-left font-medium">Arm</th>
                  <th className="px-2 py-1.5 text-right font-medium">Verified samples</th>
                  <th className="px-2 py-1.5 text-right font-medium">Median ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Min ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Max ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Median CPU ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Min CPU ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Max CPU ms</th>
                  <th className="px-2 py-1.5 text-right font-medium">Overlaps best</th>
                </tr>
              </thead>
              <tbody>
                {c.rows.map((r) => (
                  <tr key={r.arm}>
                    <td className="border-b border-white/[0.06] px-2 py-1.5 font-mono text-[#f3f5f8]">
                      {r.arm}
                      {r.eligible === false ? " (excluded)" : ""}
                    </td>
                    <td className={cell}>{fmt(r.samples)}</td>
                    <td className={cell}>{fmt(r.medianMs)}</td>
                    <td className={cell}>{fmt(r.minMs)}</td>
                    <td className={cell}>{fmt(r.maxMs)}</td>
                    <td className={cell}>{fmt(r.medianCpuMs)}</td>
                    <td className={cell}>{fmt(r.minCpuMs)}</td>
                    <td className={cell}>{fmt(r.maxCpuMs)}</td>
                    <td className={cell}>{r.overlapsBest === null ? NOT_RECORDED : r.overlapsBest ? "yes" : "no"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#8b96a6]">
            Min/max are the observed range of verified samples; overlaps best compares observed ranges and is not a
            significance test.
            {c.hasSpread ? "" : " This record predates the spread fields, so min/max are not recorded."}
          </p>
        </div>
      ) : v.runCount > 0 ? (
        <p className="text-xs text-[#9aa6b8]">This record predates arm comparison (single reference arm).</p>
      ) : null}
    </div>
  );
}

/** Full panel for the proof step (/workbench/proof). */
export function MeasuredExecutionEvidencePanel() {
  const ev = useWorkloadEvidence();
  const origin = useLocationValue(() => window.location.origin) || "https://shiyan-dap.vercel.app";
  return (
    <section
      id={EVIDENCE_PANEL_ID}
      aria-label="Measured execution evidence"
      className="mt-10 space-y-4 rounded-xl border border-white/[0.08] bg-[#11151c] p-6 text-[#f3f5f8]"
    >
      <div className="font-mono text-xs uppercase tracking-[0.18em] text-[#2dd4bf]">
        Measured execution evidence · CPU_LIVE
      </div>
      <p className="text-sm leading-relaxed text-[#b6c0ce]">
        Added evidence for this proof step: the measured, verified CPU runs of your own workload, read live from your
        tenant&apos;s records. {MEASURED_LABEL}.
      </p>
      <KeyForm ev={ev} tone="dark" />
      {ev.view ? <EvidenceDetails v={ev.view} /> : null}
      <BoundaryStrip tone="dark" />
      <details className="calm-disclosure">
        <summary className="flex items-center gap-2 px-4 py-3 text-xs font-medium text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          <span aria-hidden="true" className="calm-disclosure-chevron text-[#8b96a6]">
            ›
          </span>
          How to verify independently
        </summary>
        <div className="space-y-2 border-t border-white/[0.08] px-4 py-3 text-xs text-[#9aa6b8]">
          <p>
            Fetch the same record yourself (set TENANT_API_KEY in your shell first; never paste the key into a page
            URL):
          </p>
          <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#090b0e] p-3 font-mono text-[11px] text-[#b6c0ce]">
            {curlTemplate(origin, ev.workloadId.trim())}
          </pre>
          <p>
            record_sha256 is the SHA-256 of the canonical JSON of your submitted record; every run event carries it.
            Each event also carries the SHA-256 of the previous event (prev_event_sha256), so the history is one hash
            chain from SELECTED → EXECUTED → VERIFIED; chain.verified means the server re-checked every link.
            output_sha256 is the SHA-256 of the computed output and must equal the reference arm&apos;s output for the
            same input.
          </p>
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
  const link = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";
  return (
    <section
      aria-label="Measured execution evidence summary"
      className="space-y-4 rounded-xl border border-white/[0.08] bg-[#11151c] p-5 text-sm text-[#f3f5f8]"
    >
      <div className="font-mono text-xs uppercase tracking-[0.18em] text-[#2dd4bf]">
        Measured execution evidence · CPU_LIVE
      </div>
      <p className="text-xs leading-relaxed text-[#9aa6b8]">
        Added evidence for acceptance: verified runs, the measured best CPU arm and chain status of your workload.{" "}
        {MEASURED_LABEL}.
      </p>
      <KeyForm ev={ev} tone="dark" />
      {s ? (
        <ul className="space-y-1.5 text-xs text-[#b6c0ce]">
          <li>
            Verified runs: <span className="font-mono text-[#f3f5f8]">{s.verifiedRuns}</span> of{" "}
            <span className="font-mono text-[#f3f5f8]">{s.runCount}</span>
          </li>
          <li>
            Best arm: <span className="font-mono text-[#f3f5f8]">{s.arm}</span> <StatusBadge status={s.armStatus} />
          </li>
          <li>
            Chain:{" "}
            <span className={s.chainVerified ? "font-mono text-[#2dd4bf]" : "font-mono text-[#f3f5f8]"}>
              {s.chainVerified ? "verified" : "not verified"}
            </span>{" "}
            · length <span className="font-mono text-[#f3f5f8]">{s.chainLength}</span>
          </li>
        </ul>
      ) : null}
      <BoundaryStrip tone="dark" />
      <p className="text-xs text-[#9aa6b8]">
        <Link className={link} href={proofPanelHref(ev.workloadId.trim())}>
          Full evidence on the proof step
        </Link>
        {" · "}Next in the pipeline:{" "}
        <Link className={link} href="/workbench/convert">
          Paid conversion
        </Link>{" "}
        (a human decision)
        <span className="text-[#8b96a6]"> → </span>
        <Link className={link} href="/workspace">
          back to Workspace A
        </Link>
      </p>
    </section>
  );
}
