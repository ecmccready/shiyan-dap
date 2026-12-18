"use client";
/**
 * Read-only Live CPU Autonomous Convergence Evidence Card (aethel.convergence-evidence/1).
 *
 * Mounted once in the root layout and path-gated strictly to
 * /workbench/proof and /workbench/acceptance so both pages and layouts remain byte-identical.
 *
 * Strictly separated from the SIMULATION_ONLY Virtual Silicon / STUB_ONLY 4D-SCP card:
 * executes real software-native CPU integer workloads in-browser, verifies every output
 * through BarrierNode, and reports real measured CPU timings with zero silicon performance
 * claims and zero achieved-savings claims.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
  CONVERGENCE_EVIDENCE_LABELS,
  composeConvergenceEvidence,
  type ConvergenceEvidenceOutcome,
} from "@/lib/autonomous-convergence";

const CARD_PATHS: readonly string[] = ["/workbench/proof", "/workbench/acceptance"];
const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export function ConvergenceEvidenceCard() {
  const pathname = usePathname();
  const isTargetPath = CARD_PATHS.includes(pathname);
  const [outcome, setOutcome] = useState<ConvergenceEvidenceOutcome | null>(null);
  const [runCount, setRunCount] = useState<number>(0);

  const runLiveCheck = useCallback(() => {
    const next = composeConvergenceEvidence();
    setOutcome(next);
    setRunCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!isTargetPath) return;
    let active = true;
    const id = window.setTimeout(() => {
      if (!active) return;
      runLiveCheck();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [isTargetPath, runLiveCheck]);

  if (!isTargetPath) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const labels = outcome
    ? outcome.ok
      ? outcome.bundle.labels
      : outcome.labels
    : CONVERGENCE_EVIDENCE_LABELS;

  return (
    <div
      className="bg-black text-white"
      data-convergence-evidence={outcome ? (outcome.ok ? "bundle" : "rejected") : "pending"}
      data-convergence-evidence-step={step}
    >
      <section className="mx-auto max-w-3xl space-y-3 px-6 pb-8 text-sm text-zinc-300">
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400">
                Live software-native CPU evidence · {step} step
              </p>
              <h2 className="text-lg font-semibold text-zinc-100">
                Live CPU Autonomous Convergence Evidence ({CONVERGENCE_EVIDENCE_CONTRACT_VERSION})
              </h2>
            </div>
            <button
              type="button"
              onClick={runLiveCheck}
              className="rounded-md border border-emerald-500/50 bg-emerald-950/60 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:border-emerald-400 hover:bg-emerald-900/60"
              data-convergence-evidence-rerun
            >
              Re-run Live CPU Check{runCount > 0 ? ` (#${runCount})` : ""}
            </button>
          </div>

          <p className="text-xs text-zinc-400">
            Strictly separated from the SIMULATION_ONLY Virtual Silicon and STUB_ONLY 4D-SCP card above.
            Every run below executes on this browser&apos;s live CPU across all 5 integer workload families,
            verifies outputs with BarrierNode, and records real measured CPU timings.
          </p>

          <ul className="flex flex-wrap gap-2 font-mono text-xs" data-convergence-evidence-labels>
            {labels.map((label) => (
              <li key={label} className="rounded bg-zinc-800 px-2 py-1 text-zinc-100">
                {label}
              </li>
            ))}
          </ul>

          {outcome === null ? (
            <p className="font-mono text-xs text-zinc-400" data-convergence-evidence-loading>
              Running live CPU convergence check across 5 integer workload families...
            </p>
          ) : outcome.ok ? (
            <>
              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                data-convergence-evidence-metrics
              >
                <div className="rounded-lg border border-zinc-800 bg-black/60 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Verified useful outcomes / CPU ms
                  </p>
                  <p className="mt-1 font-mono text-sm text-emerald-300">
                    Convergence: {outcome.bundle.convergenceVerifiedPerCpuMs.toFixed(6)}
                  </p>
                  <p className="font-mono text-xs text-zinc-400">
                    Baseline: {outcome.bundle.baselineVerifiedPerCpuMs.toFixed(6)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    CPU ms: {outcome.bundle.convergenceTotalCpuMs.toFixed(3)} vs{" "}
                    {outcome.bundle.baselineTotalCpuMs.toFixed(3)}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-800 bg-black/60 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    BarrierNode verification
                  </p>
                  <p className="mt-1 font-mono text-sm text-zinc-100">
                    {outcome.bundle.verifiedCount}/{outcome.bundle.totalRuns} verified (
                    {outcome.bundle.verifiedRatePct.toFixed(1)}%)
                  </p>
                  <p className="font-mono text-xs text-zinc-400">
                    Tampered probes rejected: {outcome.bundle.tamperedProbesRejected}/
                    {outcome.bundle.tamperedProbesTotal}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-800 bg-black/60 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Cross-workload memory
                  </p>
                  <p className="mt-1 font-mono text-sm text-zinc-100">
                    Transfer-prior decisions: {outcome.bundle.transferPriorDecisions}
                  </p>
                  <p className="font-mono text-xs text-zinc-400">
                    Substrate: {outcome.bundle.substrate}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto" data-convergence-evidence-families>
                <p className="mb-1 font-semibold text-zinc-100">
                  Per-family CPU execution &amp; arm selection
                </p>
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="py-1.5 pr-3">Family</th>
                      <th className="py-1.5 pr-3">Verified</th>
                      <th className="py-1.5 pr-3">Selected Arm</th>
                      <th className="py-1.5 pr-3">Reason</th>
                      <th className="py-1.5 pr-3">Baseline ms</th>
                      <th className="py-1.5">Convergence ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outcome.bundle.familySummaries.map((row) => (
                      <tr
                        key={row.family}
                        className="border-b border-zinc-900 text-zinc-200"
                        data-convergence-family={row.family}
                      >
                        <td className="py-1.5 pr-3">{row.family}</td>
                        <td className="py-1.5 pr-3">
                          {row.verifiedCount}/{row.totalRuns}
                        </td>
                        <td className="py-1.5 pr-3">{row.selectedArm}</td>
                        <td className="py-1.5 pr-3">
                          {row.decisionReason}
                          {row.transferPriorUsed ? " (prior)" : ""}
                        </td>
                        <td className="py-1.5 pr-3">{row.baselineCpuMs.toFixed(3)}</td>
                        <td className="py-1.5">{row.convergenceCpuMs.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 break-all font-mono text-xs text-zinc-400" data-convergence-evidence-hashes>
                <p>convergenceTraceHash: {outcome.bundle.convergenceTraceHash}</p>
                <p>memorySnapshotHash: {outcome.bundle.memorySnapshotHash}</p>
                <p>
                  {outcome.bundle.contract} · bundleSha256: {outcome.bundle.bundleSha256}
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs text-amber-200" data-convergence-evidence-rejection>
              Convergence evidence unavailable ({outcome.code}): {outcome.problems.join("; ")}
            </p>
          )}

          <p className="text-xs text-zinc-400" data-convergence-evidence-boundary>
            {outcome && outcome.ok
              ? outcome.bundle.boundaryStatement
              : CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT}
          </p>

          <p className="text-xs text-zinc-400">
            The customer journey stays primary:{" "}
            <Link href="/workspace" className={linkClass}>
              Workspace A
            </Link>
            {" · "}
            <Link href="/workbench" className={linkClass}>
              Workbench B
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
