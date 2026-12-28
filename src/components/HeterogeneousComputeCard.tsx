import Link from "next/link";
import { buildHeterogeneousComputeCardView } from "@/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

/**
 * M648 - Calm, executive Autonomous Heterogeneous Compute Intelligence Card.
 * Server-safe, zero client fetching, strict CPU_LIVE vs SIMULATION_ONLY boundary.
 */

export function HeterogeneousComputeCard() {
  const view = buildHeterogeneousComputeCardView();

  return (
    <section
      data-heterogeneous-compute-card={view.milestone}
      className="space-y-8"
    >
      {/* Top KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Non-Compute Cost Share
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            {view.meanNonComputeCostSharePct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            Memory, IPC, coordination &amp; overhead across 6 CPU_LIVE workloads
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#2dd4bf]">
            Held-Out Residual Drop
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            -{view.heldOutErrorReductionPct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            MAPE {view.initialHeldOutMapePct.toFixed(2)}% → {view.finalHeldOutMapePct.toFixed(2)}% (CPU_LIVE)
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Full-Cost Amortization
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            +{view.n10NetImprovementPct.toFixed(1)}% <span className="text-sm font-normal text-[#94a3b8]">at N=10</span>
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            N=1: {view.n1NetImprovementPct.toFixed(1)}% ({view.n1Decision}) · N* = {view.breakEvenNStar}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Sealed Merkle Proof
          </p>
          <p className="mt-2 font-mono text-lg font-semibold text-[#2dd4bf]">
            {view.merkleRootShort}…
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {view.ledgerLeavesVerified} leaves · {view.ledgerTamperRejected} tamper rejected
          </p>
        </div>
      </div>

      {/* 5-Term CPU_LIVE Instrumentation Table */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M645 · Live Execution Substrate
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">
              Five-Term Full-System Cost Decomposition
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            CPU_LIVE · GPU/TPU NOT_AVAILABLE
          </span>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase text-[#7b8798]">
                <th className="py-2.5 pr-4">Workload</th>
                <th className="py-2.5 pr-4">Compute</th>
                <th className="py-2.5 pr-4">Memory</th>
                <th className="py-2.5 pr-4">Network/IPC</th>
                <th className="py-2.5 pr-4">Coord</th>
                <th className="py-2.5 pr-4">Overhead</th>
                <th className="py-2.5 pr-4">Non-Compute</th>
                <th className="py-2.5">Dominant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[#cbd5e1]">
              {view.workloads.map((w) => (
                <tr key={w.workloadId}>
                  <td className="py-3 pr-4 font-mono text-[#f3f5f8]">{w.workloadId}</td>
                  <td className="py-3 pr-4">{w.costs.computeCostUnits.toFixed(1)}</td>
                  <td className="py-3 pr-4">{w.costs.memoryCostUnits.toFixed(1)}</td>
                  <td className="py-3 pr-4">{w.costs.networkIpcCostUnits.toFixed(1)}</td>
                  <td className="py-3 pr-4">{w.costs.coordinationCostUnits.toFixed(1)}</td>
                  <td className="py-3 pr-4">{w.costs.overheadCostUnits.toFixed(1)}</td>
                  <td className="py-3 pr-4 font-mono text-[#2dd4bf]">
                    {w.nonComputeCostSharePct.toFixed(1)}%
                  </td>
                  <td className="py-3 font-mono text-[11px] text-[#94a3b8]">
                    {w.dominantBottleneckTerm}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Heterogeneous Topology (SIMULATION_ONLY) & Storage/Rollback Guardrails */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#94a3b8]">
              M647 · Multiscale Topology
            </p>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
              SIMULATION_ONLY · EVIDENCE ONLY
            </span>
          </div>
          <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Accelerator &amp; Fleet Scaling Models
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#94a3b8]">
            Modeled multiscale full-system Value ratios. Cannot override live CPU_LIVE gates
            and carries zero fabricated GPU/TPU telemetry.
          </p>
          <div className="mt-5 space-y-3">
            {view.simulatedProfiles.map((p) => (
              <div
                key={p.profileId}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3"
              >
                <div>
                  <p className="font-mono text-xs font-medium text-[#f3f5f8]">
                    {p.tier} · {p.modeledAcceleratorClass}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7b8798]">
                    Non-compute share {p.modeledNonComputeCostSharePct.toFixed(1)}% · Physical chip NOT_ESTABLISHED
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-amber-300">
                  {p.modeledFullSystemValueRatio.toFixed(2)}x
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            M645–M647 · Fail-Closed Controls
          </p>
          <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Rollback, Storage &amp; Audit Verification
          </h3>
          <ul className="mt-4 space-y-3 text-xs text-[#cbd5e1]">
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">Online Calibration Rollback:</span>{" "}
              {view.rollbacksVerified}/3 regression, OOD-overfit, and out-of-bounds weight candidates
              rejected fail-closed with prior weights preserved.
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">Vercel Storage Guard:</span>{" "}
              {view.vercelZeroSilentTmpFallback
                ? "Verified — commercial progression returns 503 STORAGE_NOT_CONFIGURED on Vercel instead of falling back to /tmp."
                : "Unverified"}
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">Canonical Payload SHA-256:</span>{" "}
              <code className="font-mono text-[#2dd4bf]">{view.payloadSha256Short}…</code>
            </li>
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/api/v1/orchestrator/heterogeneous-compute"
              className="rounded-full border border-[#2dd4bf]/40 bg-[#2dd4bf]/10 px-4 py-2 text-xs font-medium text-[#2dd4bf] transition-colors hover:bg-[#2dd4bf]/20"
            >
              Inspect Read-Only JSON API
            </Link>
            <Link
              href="/frontier-redefinition"
              className="rounded-full border border-white/[0.12] px-4 py-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:bg-white/[0.05]"
            >
              Frontier Redefinition
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeterogeneousComputeCard;
