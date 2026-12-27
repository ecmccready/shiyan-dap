"use client";

/**
 * M489 portable accumulated-experience evaluation studio.
 * Outside evaluators supply a CPU_LIVE workload, run Cold Start vs Persisted
 * Experience, inspect full cost accounting and non-wins, and verify a receipt.
 */

import Link from "next/link";
import { useEffect, useId, useState } from "react";

export const M489_UI_MILESTONE = "M489" as const;
export const M489_UI_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains 'needs real board'." as const;

type FamilyId = "int-matmul" | "int-gram" | "int-sort" | "modp-convolution" | "modp-poly-square";
type WorkloadRole = "EXPERIENCE_WIN_CANDIDATE" | "HONEST_NON_WIN_CANDIDATE";

interface CatalogResponse {
  readonly ok: boolean;
  readonly catalog?: {
    readonly presets: Record<string, readonly unknown[]>;
    readonly familyBounds: readonly { familyId: FamilyId; minSize: number; maxSize: number }[];
  };
}

interface CostAccounting {
  readonly baselineExecutionCpuMs: number;
  readonly candidateExecutionCpuMs: number;
  readonly fingerprintCpuMs: number;
  readonly lookupCpuMs: number;
  readonly selectionCpuMs: number;
  readonly reloadCpuMs: number;
  readonly verificationCpuMs: number;
  readonly coordinationCpuMs: number;
  readonly armAFullCostCpuMs: number;
  readonly armBFullCostCpuMs: number;
  readonly netCostDeltaCpuMs: number;
  readonly netCostReductionPct: number;
  readonly speedupRatio: number;
  readonly calibrationErrorDelta: number;
}

interface WorkloadResult {
  readonly workloadId: string;
  readonly familyId: string;
  readonly size: number;
  readonly seed: number;
  readonly role: string;
  readonly verdict: string;
  readonly baselineRetained: boolean;
  readonly nonWinReason: string | null;
  readonly armA: { readonly selectedStrategyId: string; readonly bitExactParity: boolean };
  readonly armB: { readonly selectedStrategyId: string; readonly bitExactParity: boolean };
  readonly costAccounting: CostAccounting;
}

interface EvaluationReceipt {
  readonly receiptSha256: string;
  readonly boundaryMode: string;
  readonly winCount: number;
  readonly nonWinCount: number;
  readonly allParity: boolean;
  readonly nonWinRegistry: readonly string[];
  readonly results: readonly WorkloadResult[];
}

interface EvaluateResponse {
  readonly ok: boolean;
  readonly receipt?: EvaluationReceipt;
  readonly reason?: string;
  readonly reasons?: readonly string[];
  readonly errorCode?: string;
}

const FAMILIES: readonly FamilyId[] = [
  "int-sort",
  "int-matmul",
  "int-gram",
  "modp-convolution",
  "modp-poly-square",
];

export function PortableExperienceEvalStudio() {
  const formId = useId();
  const [catalogOk, setCatalogOk] = useState(false);
  const [presetId, setPresetId] = useState("portable-pack");
  const [familyId, setFamilyId] = useState<FamilyId>("modp-convolution");
  const [size, setSize] = useState(768);
  const [seed, setSeed] = useState(48934);
  const [role, setRole] = useState<WorkloadRole>("EXPERIENCE_WIN_CANDIDATE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<EvaluationReceipt | null>(null);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/orchestrator/experience-evaluation")
      .then(async (res) => {
        const body = (await res.json()) as CatalogResponse;
        if (!cancelled) setCatalogOk(res.ok && body.ok === true);
      })
      .catch(() => {
        if (!cancelled) setCatalogOk(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function runPreset(): Promise<void> {
    setBusy(true);
    setError(null);
    setVerifyNote(null);
    try {
      const res = await fetch("/api/v1/orchestrator/experience-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "evaluate", presetId }),
      });
      const body = (await res.json()) as EvaluateResponse;
      if (!res.ok || !body.ok || !body.receipt) {
        setReceipt(null);
        setError(body.reason ?? body.errorCode ?? ((body.reasons ?? []).join("; ") || "Evaluation failed closed"));
        return;
      }
      setReceipt(body.receipt);
    } catch {
      setError("Evaluation request failed closed");
    } finally {
      setBusy(false);
    }
  }

  async function runCustom(): Promise<void> {
    setBusy(true);
    setError(null);
    setVerifyNote(null);
    try {
      const res = await fetch("/api/v1/orchestrator/experience-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate",
          workloads: [
            {
              workloadId: "ui-custom-" + familyId,
              familyId,
              size,
              seed,
              role,
              label: "UI custom " + familyId,
            },
            {
              workloadId: "ui-ood-nonwin",
              familyId: "int-matmul",
              size: 36,
              seed: 48922,
              role: "HONEST_NON_WIN_CANDIDATE",
              label: "UI OOD non-win probe",
            },
          ],
        }),
      });
      const body = (await res.json()) as EvaluateResponse;
      if (!res.ok || !body.ok || !body.receipt) {
        setReceipt(null);
        setError(body.reason ?? body.errorCode ?? ((body.reasons ?? []).join("; ") || "Evaluation failed closed"));
        return;
      }
      setReceipt(body.receipt);
    } catch {
      setError("Evaluation request failed closed");
    } finally {
      setBusy(false);
    }
  }

  async function verifyReceipt(): Promise<void> {
    if (!receipt) return;
    setBusy(true);
    setVerifyNote(null);
    try {
      const res = await fetch("/api/v1/orchestrator/experience-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", receipt }),
      });
      const body = (await res.json()) as { accepted?: boolean; rejectionCodes?: readonly string[] };
      setVerifyNote(
        body.accepted === true
          ? "Receipt accepted. Seal, parity, cost conservation, and honesty markers verified."
          : "Receipt rejected fail-closed: " + (body.rejectionCodes ?? []).join(", "),
      );
    } catch {
      setVerifyNote("Verifier request failed closed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-m489-eval-studio={M489_UI_MILESTONE}
      className="mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:py-16"
    >
      <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
            Aethel Node · Portable Accumulated-Experience Evaluation
          </p>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            CPU_LIVE · OUTSIDE EVALUATOR
          </span>
        </div>
        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
            Supply a workload. Compare cold start with persisted experience.
          </h1>
          <p className="text-base leading-relaxed text-[#b6c0ce]">
            Arm A runs an uncalibrated cold start. Arm B reloads a sealed experience artifact
            across a stateless fresh-evaluator boundary. Every run checks bit-exact independent-oracle
            parity, full cost accounting, and honest non-wins. Customer production savings remain
            UNMEASURED_UNTIL_CUSTOMER_RUN.
          </p>
        </div>
        <nav aria-label="Evaluation studio navigation" className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/asset"
            className="rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25"
          >
            Asset Studio (/asset)
          </Link>
          <Link
            href="/launch"
            className="rounded-xl border border-white/[0.12] bg-[#161c25] px-4 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
          >
            Commercial Launch (/launch)
          </Link>
        </nav>
        <p className="font-mono text-[11px] text-[#7b8798]">
          Catalog {catalogOk ? "ready" : "unavailable"} · Acquisition gate LOCKED (0 of 5)
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6">
          <h2 className="text-lg font-semibold text-[#f3f5f8]">Preset workload pack</h2>
          <label className="block text-sm text-[#b6c0ce]" htmlFor={formId + "-preset"}>
            Built-in pack
          </label>
          <select
            id={formId + "-preset"}
            value={presetId}
            onChange={(e) => setPresetId(e.target.value)}
            className="w-full rounded-xl border border-white/[0.12] bg-[#161c25] px-3 py-2 text-sm text-[#f3f5f8]"
          >
            <option value="portable-pack">portable-pack</option>
            <option value="custom-win-probe">custom-win-probe</option>
            <option value="ood-nonwin-pack">ood-nonwin-pack</option>
            <option value="m488-pack">m488-pack</option>
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runPreset()}
            className="rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] disabled:opacity-50"
          >
            {busy ? "Running CPU_LIVE evaluation…" : "Run Cold Start vs Persisted Experience"}
          </button>
        </div>

        <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6">
          <h2 className="text-lg font-semibold text-[#f3f5f8]">Custom workload</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-[#b6c0ce]">
              Family
              <select
                value={familyId}
                onChange={(e) => setFamilyId(e.target.value as FamilyId)}
                className="mt-1 w-full rounded-xl border border-white/[0.12] bg-[#161c25] px-3 py-2 text-sm text-[#f3f5f8]"
              >
                {FAMILIES.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-[#b6c0ce]">
              Role
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as WorkloadRole)}
                className="mt-1 w-full rounded-xl border border-white/[0.12] bg-[#161c25] px-3 py-2 text-sm text-[#f3f5f8]"
              >
                <option value="EXPERIENCE_WIN_CANDIDATE">EXPERIENCE_WIN_CANDIDATE</option>
                <option value="HONEST_NON_WIN_CANDIDATE">HONEST_NON_WIN_CANDIDATE</option>
              </select>
            </label>
            <label className="text-sm text-[#b6c0ce]">
              Size
              <input
                type="number"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-white/[0.12] bg-[#161c25] px-3 py-2 text-sm text-[#f3f5f8]"
              />
            </label>
            <label className="text-sm text-[#b6c0ce]">
              Seed
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-white/[0.12] bg-[#161c25] px-3 py-2 text-sm text-[#f3f5f8]"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runCustom()}
            className="rounded-xl border border-white/[0.12] bg-[#161c25] px-5 py-2.5 text-sm font-medium text-[#f3f5f8] disabled:opacity-50"
          >
            Evaluate custom workload plus OOD probe
          </button>
        </div>
      </section>

      {error ? (
        <p className="rounded-2xl border border-white/[0.08] bg-[#11151c] px-5 py-4 text-sm text-[#f3f5f8]">{error}</p>
      ) : null}

      {receipt ? (
        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[#f3f5f8]">Verifiable result</h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => void verifyReceipt()}
              className="rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-4 py-2 text-sm text-[#f3f5f8] disabled:opacity-50"
            >
              Verify receipt
            </button>
          </div>
          <p className="font-mono text-xs text-[#b6c0ce] break-all">receiptSha256={receipt.receiptSha256}</p>
          <p className="text-sm text-[#b6c0ce]">
            {receipt.boundaryMode} · wins {String(receipt.winCount)} · non-wins {String(receipt.nonWinCount)} ·
            parity {String(receipt.allParity)}
          </p>
          {verifyNote ? <p className="text-sm text-[#f3f5f8]">{verifyNote}</p> : null}

          <details className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <summary className="cursor-pointer text-sm font-medium text-[#f3f5f8]">
              Inspect full cost accounting
            </summary>
            <div className="mt-4 space-y-4">
              {receipt.results.map((row) => (
                <div key={row.workloadId} className="rounded-lg border border-white/[0.06] p-3">
                  <p className="font-mono text-xs text-[#2dd4bf]">{row.workloadId}</p>
                  <p className="mt-1 text-sm text-[#b6c0ce]">
                    Arm A {row.armA.selectedStrategyId} · {row.costAccounting.armAFullCostCpuMs.toFixed(4)} ms · Arm B{" "}
                    {row.armB.selectedStrategyId} · {row.costAccounting.armBFullCostCpuMs.toFixed(4)} ms
                  </p>
                  <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#7b8798]">
                    baseline {row.costAccounting.baselineExecutionCpuMs.toFixed(4)} · candidate{" "}
                    {row.costAccounting.candidateExecutionCpuMs.toFixed(4)} · fingerprint{" "}
                    {row.costAccounting.fingerprintCpuMs.toFixed(4)} · lookup {row.costAccounting.lookupCpuMs.toFixed(4)} ·
                    selection {row.costAccounting.selectionCpuMs.toFixed(4)} · reload{" "}
                    {row.costAccounting.reloadCpuMs.toFixed(4)} · verification{" "}
                    {row.costAccounting.verificationCpuMs.toFixed(4)} · coordination{" "}
                    {row.costAccounting.coordinationCpuMs.toFixed(4)} · net delta{" "}
                    {row.costAccounting.netCostDeltaCpuMs.toFixed(4)} · speedup{" "}
                    {row.costAccounting.speedupRatio.toFixed(3)} · calibration delta{" "}
                    {row.costAccounting.calibrationErrorDelta.toFixed(4)}
                  </p>
                </div>
              ))}
            </div>
          </details>

          <details className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <summary className="cursor-pointer text-sm font-medium text-[#f3f5f8]">
              Inspect non-wins and fail-closed retention
            </summary>
            <ul className="mt-3 space-y-2 text-sm text-[#b6c0ce]">
              {receipt.results
                .filter((row) => row.verdict !== "EXPERIENCE_ADVANTAGE_VERIFIED")
                .map((row) => (
                  <li key={row.workloadId}>
                    {row.workloadId}: {row.verdict}
                    {row.nonWinReason ? " · " + row.nonWinReason : ""} · baseline retained{" "}
                    {String(row.baselineRetained)}
                  </li>
                ))}
              {receipt.nonWinRegistry.map((entry) => (
                <li key={entry} className="font-mono text-xs text-[#7b8798]">
                  {entry}
                </li>
              ))}
            </ul>
          </details>
        </section>
      ) : null}

      <footer aria-label="Evidence boundaries" className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4">
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{M489_UI_FOOTER}</p>
      </footer>
    </div>
  );
}

export default PortableExperienceEvalStudio;
