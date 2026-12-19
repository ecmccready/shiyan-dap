"use client";
/**
 * Read-only Unified Proof & Acceptance evidence card (aethel.unified-proof-evidence/1, M174).
 *
 * Mounted once in the root layout, after the earlier read-only evidence cards, and path-gated strictly to
 * /workbench/proof and /workbench/acceptance (the same exact route check as the earlier read-only evidence cards).
 * It renders nothing on the front page Commercial Entry or any other route.
 *
 * Panel 1 shows live CPU_LIVE aethel.execution/1 customer receipts (Verified useful outcomes / Total compute cost).
 * Panel 2 shows separate Virtual Silicon SIMULATION_ONLY research evidence (V1.5 G1-G7, Sierpinski tetrix, tetrahedral),
 * labelled Not Live Customer Execution.
 *
 * Nothing here executes a customer workload, writes storage, calls an API, or feeds metering, BYOB or arm selection.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  UNIFIED_PROOF_EVIDENCE_PATHS,
  UNIFIED_PROOF_EVIDENCE_READ_ONLY_LABEL,
  UNIFIED_PROOF_EVIDENCE_VERSION,
  buildUnifiedProofEvidenceSnapshot,
} from "@/lib/unified-proof-evidence";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const fmt = (n: number): string => n.toLocaleString("en-US");
const metric = (n: number): string => n.toFixed(6);

export function UnifiedProofEvidenceCard() {
  const pathname = usePathname();
  if (!UNIFIED_PROOF_EVIDENCE_PATHS.includes(pathname)) return null;
  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const snapshot = buildUnifiedProofEvidenceSnapshot();
  const cpu = snapshot.cpuLiveEvidence;
  const vr = snapshot.virtualResearchEvidence;

  return (
    <div className="bg-black text-white" data-unified-proof-evidence="snapshot" data-unified-proof-evidence-step={step}>
      <section className="mx-auto max-w-3xl space-y-3 px-6 pb-8 text-sm text-zinc-300">
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400">
                Unified {step} evidence · {UNIFIED_PROOF_EVIDENCE_READ_ONLY_LABEL}
              </p>
              <h2 className="text-lg font-semibold text-zinc-100">
                Unified Proof &amp; Acceptance Evidence ({UNIFIED_PROOF_EVIDENCE_VERSION})
              </h2>
            </div>
            <span className="rounded bg-zinc-800 px-2 py-1 font-mono text-xs text-zinc-100" data-unified-proof-evidence-readonly>
              {UNIFIED_PROOF_EVIDENCE_READ_ONLY_LABEL}
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            Solves the compute cost problem with verified execution: every figure below is {cpu.metricName}, sealed in
            SHA-256 certification bundles. Live CPU customer execution and virtual-silicon research evidence are kept
            strictly separate.
          </p>

          <div className="space-y-3 rounded-lg border border-emerald-900/60 bg-black/50 p-4" data-unified-proof-evidence-cpu-live>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-zinc-100">Panel 1 — {cpu.title}</h3>
              <span className="rounded bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] text-emerald-200">{cpu.providerClass}</span>
              <span className="rounded bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] text-emerald-200">liveCustomerEligible: true</span>
            </div>
            <p className="font-mono text-xs text-zinc-400" data-unified-proof-evidence-stages>
              {cpu.protocolVersion}: {cpu.stageOrder.join(" → ")}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-unified-proof-evidence-ledger>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Verified receipts</p>
                <p className="font-mono text-sm text-zinc-100">{cpu.ledgerVerifiedReceipts}</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Verified useful outcomes</p>
                <p className="font-mono text-sm text-zinc-100">{fmt(cpu.ledgerVerifiedUsefulOutcomes)}</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Total compute cost</p>
                <p className="font-mono text-sm text-zinc-100">{fmt(cpu.ledgerTotalComputeCost)}</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">{cpu.metricName}</p>
                <p className="font-mono text-sm text-emerald-300">{metric(cpu.ledgerVerifiedUsefulOutcomesPerTotalComputeCost)}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-mono text-xs" data-unified-proof-evidence-families>
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="py-1.5 pr-3">Family</th>
                    <th className="py-1.5 pr-3">Verified runs</th>
                    <th className="py-1.5 pr-3">Outcomes</th>
                    <th className="py-1.5 pr-3">Cost</th>
                    <th className="py-1.5 pr-3">Outcomes / cost</th>
                    <th className="py-1.5 pr-3">Round 1 (cold)</th>
                    <th className="py-1.5">Round 2 (Workspace A self())</th>
                  </tr>
                </thead>
                <tbody>
                  {cpu.families.map((row) => (
                    <tr key={row.familyId} className="border-b border-zinc-900 text-zinc-200" data-unified-proof-family={row.familyId}>
                      <td className="py-1.5 pr-3">{row.familyId}</td>
                      <td className="py-1.5 pr-3">{row.verifiedRuns}</td>
                      <td className="py-1.5 pr-3">{fmt(row.verifiedUsefulOutcomes)}</td>
                      <td className="py-1.5 pr-3">{fmt(row.totalComputeCost)}</td>
                      <td className="py-1.5 pr-3">{metric(row.verifiedUsefulOutcomesPerTotalComputeCost)}</td>
                      <td className="py-1.5 pr-3">{row.round1StrategyId} · {metric(row.round1Metric)}</td>
                      <td className="py-1.5">{row.round2StrategyId} · {metric(row.round2Metric)}{row.improved ? " · improved" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-zinc-400">
              Cost unit: deterministic operation cost. M173 persistence {cpu.m173PersistenceGates}. {cpu.m173PersistenceSummary}
            </p>
            <div className="space-y-1 break-all font-mono text-xs text-zinc-400" data-unified-proof-evidence-cpu-hashes>
              <p>{cpu.ledgerSchema} · ledgerSha256: {cpu.ledgerSha256}</p>
              {cpu.sealedBundles.map((b) => (
                <p key={b.id}>{b.id} · {b.contractVersion} · {b.gates} · bundle: {b.sha256}</p>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-dashed border-amber-900/70 bg-black/50 p-4" data-unified-proof-evidence-virtual-research>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-zinc-100">Panel 2 — {vr.title}</h3>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">SIMULATION_ONLY</span>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">Not Live Customer Execution</span>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">liveCustomerEligible: false</span>
            </div>
            <p className="text-xs text-amber-200/90">{vr.separationLabel}. Shown beside the live CPU run as added evidence only.</p>

            <div className="space-y-1" data-unified-proof-evidence-v15>
              <p className="font-semibold text-zinc-100">
                V1.5 4D-SCP virtual sufficiency proof ({vr.v15.contractVersion}) · {vr.v15.passedGates}/{vr.v15.totalGates} gates PASS
              </p>
              <ul className="flex flex-wrap gap-2 font-mono text-xs">
                {vr.v15.gates.map((g) => (
                  <li key={g.gateId} className="rounded bg-zinc-800 px-2 py-1 text-zinc-100" title={g.detail} data-unified-proof-v15-gate={g.gateId}>
                    {g.gateId} {g.name}: {g.status}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-zinc-400">
                {vr.v15.rtlCoSim} · {vr.v15.coldRestartPersistence} · {vr.v15.cleanEnvReproducibility} · {vr.v15.physicalTestingBoundaries}
              </p>
              <p className="break-all font-mono text-xs text-zinc-400">V1.5 bundle: {vr.v15.bundleSha256}</p>
            </div>

            <div className="space-y-1" data-unified-proof-evidence-tetrix>
              <p className="font-semibold text-zinc-100">
                Recursive Sierpiński tetrix ({vr.tetrix.contractVersion}) · {vr.tetrix.depths}
              </p>
              <p className="text-xs text-zinc-400">{vr.tetrix.matrixVerified} · {vr.tetrix.faultRecovery}</p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="py-1.5 pr-3">Regime</th>
                      <th className="py-1.5 pr-3">Best cost depth</th>
                      <th className="py-1.5 pr-3">Cost selection (cycles)</th>
                      <th className="py-1.5 pr-3">Latency selection (critical path)</th>
                      <th className="py-1.5 pr-3">Shallow d=1,2</th>
                      <th className="py-1.5">d=3 winner</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vr.tetrix.crossoverRows.map((row) => (
                      <tr key={row.regime} className="border-b border-zinc-900 text-zinc-200" data-unified-proof-tetrix-regime={row.regime}>
                        <td className="py-1.5 pr-3">{row.regime}</td>
                        <td className="py-1.5 pr-3">d={row.bestCostDepth}</td>
                        <td className="py-1.5 pr-3">{row.costSelection} ({fmt(row.costSelectionTotalCostCycles)})</td>
                        <td className="py-1.5 pr-3">{row.latencySelection} ({fmt(row.latencySelectionCriticalPathCycles)} cyc)</td>
                        <td className="py-1.5 pr-3">{row.shallowDepthWinner}</td>
                        <td className="py-1.5">{row.depth3Winner}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-zinc-400">{vr.tetrix.crossoverSummary}</p>
              <p className="break-all font-mono text-xs text-zinc-400">
                Tetrix bundle: {vr.tetrix.bundleSha256}
              </p>
              <p className="break-all font-mono text-xs text-zinc-400">
                Tetrahedral {vr.tetrahedral.chipRange} ({vr.tetrahedral.contractVersion}) · {vr.tetrahedral.gates} · bundle: {vr.tetrahedral.bundleSha256}
              </p>
              <p className="break-all font-mono text-xs text-zinc-400">
                {vr.researchLedger.schema} · {vr.researchLedger.verifiedReceipts} verified research receipts · {fmt(vr.researchLedger.totalCycleCost)} cycle cost · liveCustomerEligible: false · ledger: {vr.researchLedger.ledgerSha256}
              </p>
            </div>
            <p className="text-xs text-amber-200/90" data-unified-proof-evidence-physical>
              Physical testing boundaries: physicalHardwareExcludedFromAcceptance: true · physical chip NOT_ESTABLISHED · physical board: {vr.physicalBoardStatus}.
            </p>
          </div>

          <p className="break-words font-mono text-[11px] text-zinc-500" data-unified-proof-evidence-snapshot-sha256>
            {snapshot.contractVersion} · snapshotSha256: {snapshot.snapshotSha256}
          </p>
          <p className="text-xs text-zinc-400" data-unified-proof-evidence-boundary>
            {snapshot.hardwareBoundaries.strip}
          </p>
          <p className="text-xs text-zinc-400">
            The customer journey stays primary:{" "}
            <Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}
            <Link href="/workbench" className={linkClass}>Workbench B</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
