import Link from "next/link";
import { buildHeterogeneousComputeCardView } from "@/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

/**
 * M648 / M653 - Calm, executive Consolidated Autonomous Compute Optimization Card.
 * Server-safe, zero client fetching, strict CPU_LIVE vs SIMULATION_ONLY boundary.
 */

export function HeterogeneousComputeCard() {
  const view = buildHeterogeneousComputeCardView();

  return (
    <section
      data-heterogeneous-compute-card={view.milestone}
      data-consolidated-core={view.consolidationMilestone}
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
            Modelled M645 reference profiles across 6 workloads, not M655 measured costs
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#2dd4bf]">
            Unified Loop Value Gain
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            +{view.coreLoopMeanValueGainPct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            Modelled M650/M651 figures. Residual {view.coreLoopMeanResidualAbsErrorPct.toFixed(2)}% · Held-out lift +{view.heldOutValueCompoundingLiftPct.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Full-Cost Amortization
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            +{view.coreLoopN10NetImprovementPct.toFixed(1)}%{" "}
            <span className="text-sm font-normal text-[#94a3b8]">at N=10</span>
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            N=1: {view.coreLoopN1NetImprovementPct.toFixed(1)}% ({view.coreLoopN1Decision}) · N* ={" "}
            {view.coreLoopBreakEvenNStar}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7b8798]">
            Consolidated Core Root
          </p>
          <p className="mt-2 font-mono text-lg font-semibold text-[#2dd4bf]">
            {view.consolidatedMerkleRootShort}…
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {view.consolidatedLeavesVerified} leaves · {view.consolidatedTamperRejected} tamper rejected
          </p>
        </div>
      </div>

      {/* M650 Unified Decision-and-Execution Optimization Loop */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M650 · Consolidated Decision &amp; Execution Core
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">
              Residual-Calibrated Strategy Selection &amp; Sealed Experience Chain
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            MODELLED · NOT M655 MEASURED
          </span>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase text-[#7b8798]">
                <th className="py-2.5 pr-4">Workload</th>
                <th className="py-2.5 pr-4">Selected Strategy</th>
                <th className="py-2.5 pr-4">Predicted</th>
                <th className="py-2.5 pr-4">Actual</th>
                <th className="py-2.5 pr-4">Residual Error</th>
                <th className="py-2.5 pr-4">Value Gain</th>
                <th className="py-2.5">Sealed Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[#cbd5e1]">
              {view.experienceRecords.map((rec) => (
                <tr key={rec.workloadId}>
                  <td className="py-3 pr-4 font-mono text-[#f3f5f8]">{rec.workloadId}</td>
                  <td className="py-3 pr-4 font-mono text-[11px] text-[#94a3b8]">
                    {rec.selectedStrategyId}
                  </td>
                  <td className="py-3 pr-4">{rec.predictedTotalCost.toFixed(2)}</td>
                  <td className="py-3 pr-4">{rec.actualTotalCost.toFixed(2)}</td>
                  <td className="py-3 pr-4">{rec.relativeAbsErrorPct.toFixed(2)}%</td>
                  <td className="py-3 pr-4 font-mono text-[#2dd4bf]">
                    +{rec.valueGainPct.toFixed(1)}%
                  </td>
                  <td className="py-3 font-mono text-[11px] text-[#7b8798]">
                    {rec.recordSha256.slice(0, 10)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* M651 Held-Out Generalization & SIMULATION_ONLY Blackwell Framing */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M651 · Held-Out Asset Utility
            </p>
            <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#2dd4bf]">
              MODELLED COSTS · ID-DISJOINT ONLY
            </span>
          </div>
          <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Unseen Generalization &amp; OOD Fail-Closed Abstention
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#94a3b8]">
            Sealed experience lifts mean full-system Value by +{view.heldOutValueCompoundingLiftPct.toFixed(1)}%
            and cuts wasted exploration by {view.heldOutExplorationReductionPct.toFixed(1)}% across 4 unseen
            workload families (lookup cost charged in full), while abstaining on {view.oodAbstentionsVerified}/2
            OOD controls.
          </p>
          <div className="mt-5 space-y-2.5">
            {view.heldOutEvaluations.map((ev) => (
              <div
                key={ev.workloadId}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3"
              >
                <div>
                  <p className="font-mono text-xs font-medium text-[#f3f5f8]">{ev.workloadId}</p>
                  <p className="mt-0.5 text-[11px] text-[#7b8798]">
                    {ev.selectedStrategyId} · Exploration -{ev.wastedExplorationReductionPct.toFixed(1)}%
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#2dd4bf]">
                  +{ev.valueCompoundingLiftPct.toFixed(1)}% Value
                </span>
              </div>
            ))}
            {view.oodControlEvaluations.map((ood) => (
              <div
                key={ood.workloadId}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-2.5"
              >
                <p className="font-mono text-[11px] text-[#94a3b8]">{ood.workloadId}</p>
                <span className="font-mono text-[10px] text-amber-300">{ood.decision}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#94a3b8]">
              M651 · Full-System Bottleneck Framing
            </p>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
              SIMULATION_ONLY · NO GPU TELEMETRY
            </span>
          </div>
          <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Incumbent Peak-FLOPS vs Full-System Efficiency
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#94a3b8]">
            {view.blackwellPositioningStatement}
          </p>
          <div className="mt-5 space-y-3">
            {view.blackwellRegimes.map((r) => (
              <div
                key={r.regimeId}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3"
              >
                <div>
                  <p className="text-xs font-medium text-[#f3f5f8]">{r.regimeLabel}</p>
                  <p className="mt-0.5 text-[11px] text-[#7b8798]">
                    Non-compute bottleneck {r.modeledNonComputeBottleneckSharePct.toFixed(0)}% · GPU/TPU NOT_AVAILABLE
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-amber-300">
                  {r.modeledValueRatio.toFixed(2)}x
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5-Term CPU_LIVE Instrumentation Table (M645) */}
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
            MODELLED REFERENCE PROFILES · GPU/TPU NOT_AVAILABLE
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
            M645–M652 · Fail-Closed Controls &amp; Audit
          </p>
          <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Rollback, Storage &amp; Sealed Lineage
          </h3>
          <ul className="mt-4 space-y-3 text-xs text-[#cbd5e1]">
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">Online Calibration Rollback:</span>{" "}
              {view.rollbacksVerified}/3 M646 and 3/3 M650 regression, oracle, and weight-drift
              checks rejected fail-closed.
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">Vercel Storage Guard:</span>{" "}
              {view.vercelZeroSilentTmpFallback
                ? "Verified — commercial progression returns 503 STORAGE_NOT_CONFIGURED on Vercel instead of falling back to /tmp."
                : "Unverified"}
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-[#0c1016] px-4 py-3">
              <span className="font-medium text-[#f3f5f8]">M647 Parent → M652 Consolidated Root:</span>{" "}
              <code className="font-mono text-[#94a3b8]">{view.merkleRootShort}…</code> →{" "}
              <code className="font-mono text-[#2dd4bf]">{view.consolidatedMerkleRootShort}…</code>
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

      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M655–M658 · Measured three-way ablation
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">
              Baseline vs cold start vs Material Z memory
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            MEASURED CPU RECEIPT · GPU {view.measuredAdvantage.gpuStatus}
          </span>
        </div>
        <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
          <span className="font-semibold text-amber-100">Correction (Optuna win withdrawn; memory-only vs defaults): </span>
          {view.llmInferenceAdvantage.correctionNotice}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#94a3b8]">
          {view.measuredAdvantage.modelledFigureNotice} Host {view.measuredAdvantage.hostCpuModel} on{" "}
          {view.measuredAdvantage.hostDateIso}. Receipt {view.measuredAdvantage.cpuReceiptSha256.slice(0, 12)}….
          Material Z memory conclusion: {view.measuredAdvantage.memoryConclusion}. Existing M583/M595
          snapshots were not linked: {view.measuredAdvantage.m583M595Reason}
        </p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase text-[#7b8798]">
                <th className="py-2.5 pr-4">Held-out workload</th>
                <th className="py-2.5 pr-4">Baseline median [CI]</th>
                <th className="py-2.5 pr-4">Cold execution</th>
                <th className="py-2.5 pr-4">Memory execution</th>
                <th className="py-2.5 pr-4">Cold N=1 total</th>
                <th className="py-2.5">Memory N=1 total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[#cbd5e1]">
              {view.measuredAdvantage.heldOut.map((row) => (
                <tr key={row.workloadId}>
                  <td className="py-3 pr-4 font-mono text-[#f3f5f8]">{row.workloadId}</td>
                  <td className="py-3 pr-4">
                    {row.baselineStrategyId} {row.baselineMedian.toFixed(2)} [{row.baselineCiLow.toFixed(2)},{" "}
                    {row.baselineCiHigh.toFixed(2)}]
                  </td>
                  <td className="py-3 pr-4">
                    {row.coldStrategyId} {row.coldExecutionMedian.toFixed(2)} [{row.coldCiLow.toFixed(2)},{" "}
                    {row.coldCiHigh.toFixed(2)}] {row.coldVerdict}
                  </td>
                  <td className="py-3 pr-4">
                    {row.memoryStrategyId} {row.memoryExecutionMedian.toFixed(2)} [{row.memoryCiLow.toFixed(2)},{" "}
                    {row.memoryCiHigh.toFixed(2)}] {row.memoryVerdict}
                  </td>
                  <td className="py-3 pr-4">{row.coldTotalN1Ms.toFixed(1)}</td>
                  <td className="py-3">{row.memoryTotalN1Ms.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[#94a3b8]">
          Search and construction cost are reported separately from execution cost. GPU three-way arms
          remain NOT_AVAILABLE until an owner runs bash hw/nvidia-gpu-runner/run.sh on a real NVIDIA GPU.
          Hashing shows integrity, not that hardware was genuine. An owner-run receipt is not independent
          validation. Network on this host is loopback IPC, not cluster networking.
        </p>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M660–M663 · CPU LLM-inference advantage
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">
              llama.cpp tuning, virtual-chip proposals, and memory curve
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            MEASURED CPU RECEIPT · CHIP {view.llmInferenceAdvantage.virtualChipRecommendation}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#94a3b8]">
          Host {view.llmInferenceAdvantage.hostCpuModel} on {view.llmInferenceAdvantage.hostDateIso}. Receipt{" "}
          {view.llmInferenceAdvantage.receiptSha256.slice(0, 12)}…. Noise floor{" "}
          {(view.llmInferenceAdvantage.noiseFloor * 100).toFixed(2)}%. Shiyan beat expert:{" "}
          {String(view.llmInferenceAdvantage.shiyanBeatExpert)}. Historic receipt Optuna flag:{" "}
          {String(view.llmInferenceAdvantage.shiyanBeatOptuna)} (WITHDRAWN due to unstable quality check); N=1 total beat Optuna:{" "}
          {String(view.llmInferenceAdvantage.shiyanBeatOptunaOnN1)}; N=1 total beat expert:{" "}
          {String(view.llmInferenceAdvantage.shiyanBeatExpertOnN1)}. Virtual chip reduced real runs:{" "}
          {String(view.llmInferenceAdvantage.virtualChipReducedRealRuns)}. Memory compounding:{" "}
          {view.llmInferenceAdvantage.compounding}. Machine transfer: {view.llmInferenceAdvantage.machineTransfer}.
          Virtual-chip scores are SIMULATION_ONLY and are not measurements.
        </p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase text-[#7b8798]">
                <th className="py-2.5 pr-4">Arm</th>
                <th className="py-2.5 pr-4">Setup</th>
                <th className="py-2.5 pr-4">Cost median [CI]</th>
                <th className="py-2.5 pr-4">Tok/s</th>
                <th className="py-2.5 pr-4">N=1 total</th>
                <th className="py-2.5">Vs expert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[#cbd5e1]">
              {view.llmInferenceAdvantage.test1.map((row) => (
                <tr key={row.arm}>
                  <td className="py-3 pr-4 font-mono text-[#f3f5f8]">{row.arm}</td>
                  <td className="py-3 pr-4 font-mono">{row.setupId}</td>
                  <td className="py-3 pr-4">
                    {row.executionMedian === null
                      ? "UNAVAILABLE"
                      : `${row.executionMedian.toFixed(2)} [${row.ciLow?.toFixed(2)}, ${row.ciHigh?.toFixed(2)}]`}
                  </td>
                  <td className="py-3 pr-4">{row.genTps === null ? "UNAVAILABLE" : row.genTps.toFixed(1)}</td>
                  <td className="py-3 pr-4">{row.totalN1 === null ? "UNAVAILABLE" : row.totalN1.toFixed(1)}</td>
                  <td className="py-3">{row.vsExpert ?? (row.arm === "DEFAULTS_REPORT_ONLY" ? "REPORT_ONLY" : "BASELINE")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[#94a3b8]">
          Test 2 mean runs to target: no memory{" "}
          {view.llmInferenceAdvantage.test2MeanRunsToTarget.noMemory?.toFixed(2) ?? "UNAVAILABLE"}, Material Z{" "}
          {view.llmInferenceAdvantage.test2MeanRunsToTarget.materialZ?.toFixed(2) ?? "UNAVAILABLE"}, scrambled{" "}
          {view.llmInferenceAdvantage.test2MeanRunsToTarget.scrambledZ?.toFixed(2) ?? "UNAVAILABLE"}, Optuna warm-start{" "}
          {view.llmInferenceAdvantage.test2MeanRunsToTarget.optunaWarm?.toFixed(2) ?? "UNAVAILABLE"}. Search and
          execution costs are reported separately. Reproduce with bash hw/llama-cpu-inference-runner/run.sh.
        </p>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              M666–M669 · Measured C Kernel Search (CPU_LIVE)
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#f3f5f8]">
              Generated C Kernels vs LIBXSMM, OpenBLAS &amp; Fixed-Size Plain C
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            {view.measuredKernelSearch.evolutionaryPromotedCount}/{view.measuredKernelSearch.workloadsEvaluated} PROMOTED · {view.measuredKernelSearch.overallOutcome}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#94a3b8]">
          Host {view.measuredKernelSearch.hostCpuModel} · {view.measuredKernelSearch.gccVersion} ·{" "}
          {view.measuredKernelSearch.openblasVersion} · {view.measuredKernelSearch.libxsmmVersion}.
          Held-out seed {view.measuredKernelSearch.heldOutSeed} drawn after policy hash{" "}
          {view.measuredKernelSearch.policySha256.slice(0, 12)}…. Receipt{" "}
          {view.measuredKernelSearch.receiptSha256.slice(0, 12)}…. Evolutionary beat random control on{" "}
          {view.measuredKernelSearch.evolutionaryBeatRandomCount}/{view.measuredKernelSearch.workloadsEvaluated} workloads;
          A/A false positives: {view.measuredKernelSearch.aaFalsePositivesCount}.
        </p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase text-[#7b8798]">
                <th className="py-2.5 pr-4">Held-out workload</th>
                <th className="py-2.5 pr-4">Strongest baseline [95% CI]</th>
                <th className="py-2.5 pr-4">Evolutionary [95% CI]</th>
                <th className="py-2.5 pr-4">Random ctrl [95% CI]</th>
                <th className="py-2.5 pr-4">Search cost</th>
                <th className="py-2.5">Break-even</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[#cbd5e1]">
              {view.measuredKernelSearch.workloads.map((row) => (
                <tr key={row.workloadId}>
                  <td className="py-3 pr-4 font-mono text-[#f3f5f8]">{row.workloadId}</td>
                  <td className="py-3 pr-4">
                    {row.bestBaselineId} {row.bestBaselineMedianMs.toFixed(3)}ms [{row.bestBaselineCiLowMs.toFixed(3)},{" "}
                    {row.bestBaselineCiHighMs.toFixed(3)}]
                  </td>
                  <td className="py-3 pr-4">
                    {row.evolutionaryMedianMs.toFixed(3)}ms [{row.evolutionaryCiLowMs.toFixed(3)},{" "}
                    {row.evolutionaryCiHighMs.toFixed(3)}] {row.evolutionaryVerdict}
                  </td>
                  <td className="py-3 pr-4">
                    {row.randomMedianMs.toFixed(3)}ms [{row.randomCiLowMs.toFixed(3)},{" "}
                    {row.randomCiHighMs.toFixed(3)}] {row.randomVerdict}
                  </td>
                  <td className="py-3 pr-4">{row.evolutionarySearchCostMs.toFixed(1)}ms</td>
                  <td className="py-3 font-mono">{String(row.evolutionaryBreakEvenRuns)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[#94a3b8]">
          {view.measuredKernelSearch.integrityNote} Rerun: {view.measuredKernelSearch.rerunCommand}.
        </p>
      </div>
    </section>
  );
}

export default HeterogeneousComputeCard;
