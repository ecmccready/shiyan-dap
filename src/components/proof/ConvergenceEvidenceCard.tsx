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
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
  CONVERGENCE_EVIDENCE_LABELS,
  composeConvergenceEvidence,
  type ConvergenceEvidenceOutcome,
} from "@/lib/autonomous-convergence";

const CARD_PATHS: readonly string[] = ["/workbench/proof", "/workbench/acceptance"];
const linkClass = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";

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
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-convergence-evidence={outcome ? (outcome.ok ? "bundle" : "rejected") : "pending"}
      data-convergence-evidence-step={step}
    >
      <section className="mx-auto max-w-5xl px-6 pb-4 text-sm text-[#b6c0ce]">
        <CalmDisclosure
          title={`Live CPU Autonomous Convergence Evidence (${CONVERGENCE_EVIDENCE_CONTRACT_VERSION})`}
          meta={`Live software-native CPU · ${step} step`}
          badge="CPU_LIVE"
          tone="verified"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-2xl text-xs leading-relaxed text-[#9aa6b8]">
                Strictly separated from the SIMULATION_ONLY Virtual Silicon and STUB_ONLY 4D-SCP bundle above. Every
                run executes on this browser&apos;s live CPU across all 5 integer workload families, verifies outputs
                with BarrierNode, and records real measured CPU timings.
              </p>
              <button
                type="button"
                onClick={runLiveCheck}
                className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/12 px-3.5 text-xs font-medium text-[#2dd4bf] transition-colors hover:border-[#2dd4bf]/60 hover:bg-[#2dd4bf]/20"
                data-convergence-evidence-rerun
              >
                Re-run Live CPU Check{runCount > 0 ? ` (#${runCount})` : ""}
              </button>
            </div>

            <ul className="flex flex-wrap gap-2 font-mono text-xs" data-convergence-evidence-labels>
              {labels.map((label) => (
                <li
                  key={label}
                  className="rounded-full border border-white/[0.1] bg-[#0c0f14] px-2.5 py-0.5 text-[11px] text-[#9aa6b8]"
                >
                  {label}
                </li>
              ))}
            </ul>

            {outcome === null ? (
              <p className="font-mono text-xs text-[#8b96a6]" data-convergence-evidence-loading>
                Running live CPU convergence check across 5 integer workload families...
              </p>
            ) : outcome.ok ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-convergence-evidence-metrics>
                  <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-3.5">
                    <p className="text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      Verified useful outcomes / CPU ms
                    </p>
                    <p className="mt-1 font-mono text-sm text-[#2dd4bf]">
                      Convergence: {outcome.bundle.convergenceVerifiedPerCpuMs.toFixed(6)}
                    </p>
                    <p className="font-mono text-xs text-[#9aa6b8]">
                      Baseline: {outcome.bundle.baselineVerifiedPerCpuMs.toFixed(6)}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#8b96a6]">
                      CPU ms: {outcome.bundle.convergenceTotalCpuMs.toFixed(3)} vs{" "}
                      {outcome.bundle.baselineTotalCpuMs.toFixed(3)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-3.5">
                    <p className="text-[11px] uppercase tracking-wider text-[#8b96a6]">BarrierNode verification</p>
                    <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                      {outcome.bundle.verifiedCount}/{outcome.bundle.totalRuns} verified (
                      {outcome.bundle.verifiedRatePct.toFixed(1)}%)
                    </p>
                    <p className="font-mono text-xs text-[#9aa6b8]">
                      Tampered probes rejected: {outcome.bundle.tamperedProbesRejected}/
                      {outcome.bundle.tamperedProbesTotal}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-3.5">
                    <p className="text-[11px] uppercase tracking-wider text-[#8b96a6]">Cross-workload memory</p>
                    <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                      Transfer-prior decisions: {outcome.bundle.transferPriorDecisions}
                    </p>
                    <p className="font-mono text-xs text-[#9aa6b8]">Substrate: {outcome.bundle.substrate}</p>
                  </div>
                </div>

                <div className="overflow-x-auto" data-convergence-evidence-families>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#f3f5f8]">
                    Per-family CPU execution &amp; arm selection
                  </p>
                  <table className="w-full border-collapse text-left font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[#8b96a6]">
                        <th className="py-1.5 pr-3 font-medium">Family</th>
                        <th className="py-1.5 pr-3 font-medium">Verified</th>
                        <th className="py-1.5 pr-3 font-medium">Selected Arm</th>
                        <th className="py-1.5 pr-3 font-medium">Reason</th>
                        <th className="py-1.5 pr-3 font-medium">Baseline ms</th>
                        <th className="py-1.5 font-medium">Convergence ms</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outcome.bundle.familySummaries.map((row) => (
                        <tr
                          key={row.family}
                          className="border-b border-white/[0.06] text-[#b6c0ce]"
                          data-convergence-family={row.family}
                        >
                          <td className="py-1.5 pr-3 text-[#f3f5f8]">{row.family}</td>
                          <td className="py-1.5 pr-3 text-[#2dd4bf]">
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

                <div
                  className="space-y-1 break-all font-mono text-xs text-[#8b96a6]"
                  data-convergence-evidence-hashes
                >
                  <p>convergenceTraceHash: {outcome.bundle.convergenceTraceHash}</p>
                  <p>memorySnapshotHash: {outcome.bundle.memorySnapshotHash}</p>
                  <p>
                    {outcome.bundle.contract} · bundleSha256: {outcome.bundle.bundleSha256}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#9aa6b8]" data-convergence-evidence-rejection>
                Convergence evidence unavailable ({outcome.code}): {outcome.problems.join("; ")}
              </p>
            )}

            <p className="text-xs text-[#8b96a6]" data-convergence-evidence-boundary>
              {outcome && outcome.ok
                ? outcome.bundle.boundaryStatement
                : CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT}
            </p>

            <p className="text-xs text-[#8b96a6]">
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
        </CalmDisclosure>
      </section>
    </div>
  );
}
