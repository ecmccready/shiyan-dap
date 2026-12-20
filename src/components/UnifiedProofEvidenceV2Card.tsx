"use client";
/**
 * Read-only Unified Proof & Acceptance Evidence v2 card (aethel.unified-proof-evidence/2, M177).
 *
 * Mounted once in the root layout beside UnifiedProofEvidenceCard and strictly route-gated to
 * /workbench/proof and /workbench/acceptance. Renders nothing on /, /workspace, /workbench,
 * /robotics, /telematics, or /medicare.
 *
 * Pane 1 (CPU_LIVE, liveCustomerEligible: true): Sealed M175 Cross-Family Generalization v2
 *   and host CPU calibration reference (explicitly labelled as calibration evidence, never
 *   achieved customer savings).
 * Pane 2 (VIRTUAL_SILICON_SIMULATION_ONLY, liveCustomerEligible: false): Sealed M176 Virtual
 *   Silicon Foundry & Reusable Design Network (Research & Added Evidence Only, zero
 *   physical-board prerequisite) with Compute/Silicon primary champions and cleanly separated
 *   Robotics and Telematics vertical descriptors.
 *
 * Read-only: zero fetch, zero writes, zero mutations, zero node: imports.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ALLOWED_EVIDENCE_V2_ROUTES,
  UNIFIED_PROOF_EVIDENCE_V2_CONTRACT,
  UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL,
  UNIFIED_PROOF_EVIDENCE_V2_SNAPSHOT,
} from "@/lib/unified-proof-evidence-v2";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const shortHash = (h: string): string => h.slice(0, 12);

export function UnifiedProofEvidenceV2Card() {
  const pathname = usePathname();
  if (!ALLOWED_EVIDENCE_V2_ROUTES.includes(pathname)) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const snapshot = UNIFIED_PROOF_EVIDENCE_V2_SNAPSHOT;
  const cpu = snapshot.cpuLiveGeneralization;
  const foundry = snapshot.virtualSiliconFoundry;
  const cal = cpu.hostCalibrationReference;

  return (
    <div
      className="bg-black text-white"
      data-unified-proof-evidence-v2="snapshot"
      data-unified-proof-evidence-v2-step={step}
    >
      <section className="mx-auto max-w-3xl space-y-3 px-6 pb-8 text-sm text-zinc-300">
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400">
                Unified {step} evidence v2 · {UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL}
              </p>
              <h2 className="text-lg font-semibold text-zinc-100">
                Unified Proof &amp; Acceptance Evidence v2 ({UNIFIED_PROOF_EVIDENCE_V2_CONTRACT})
              </h2>
            </div>
            <span
              className="rounded bg-zinc-800 px-2 py-1 font-mono text-xs text-zinc-100"
              data-unified-proof-evidence-v2-readonly
            >
              {UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL}
            </span>
          </div>

          <p className="text-xs text-zinc-400">
            Surfaces sealed M175 cross-family generalization and host CPU calibration alongside sealed M176
            Virtual Silicon Foundry &amp; Reusable Design Network evidence, preserving strict separation between{" "}
            <span className="font-mono text-emerald-300">CPU_LIVE</span> and{" "}
            <span className="font-mono text-amber-200">VIRTUAL_SILICON_SIMULATION_ONLY</span>.
          </p>

          {/* Pane 1: CPU_LIVE (M175) */}
          <div
            className="space-y-3 rounded-lg border border-emerald-900/60 bg-black/50 p-4"
            data-unified-proof-evidence-v2-cpu-live
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-zinc-100">Pane 1 — {cpu.title}</h3>
              <span className="rounded bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                {cpu.providerClass}
              </span>
              <span className="rounded bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                liveCustomerEligible: true
              </span>
              <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                {cpu.gatesSummary}
              </span>
            </div>

            <p className="text-xs text-emerald-200/90" data-unified-proof-evidence-v2-calibration-notice>
              {cpu.calibrationNotice}
            </p>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Disjoint split</p>
                <p className="font-mono text-sm text-zinc-100">
                  {cpu.trainFamilyIds.length} train / {cpu.heldOutFamilyIds.length} held-out
                </p>
                <p className="font-mono text-[11px] text-zinc-400">{cpu.unseenHeldOutInstances} unseen shapes</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Zero-shot transfer</p>
                <p className="font-mono text-sm text-emerald-300">
                  {cpu.meanImprovementRatioVsBaseline.toFixed(2)}x mean
                </p>
                <p className="font-mono text-[11px] text-zinc-400">
                  min {cpu.minImprovementRatioVsBaseline.toFixed(2)}x · regret {cpu.maxRegretVsOracleBest}
                </p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Independent oracle</p>
                <p className="font-mono text-sm text-zinc-100">
                  {cpu.independentOraclePassCount}/{cpu.independentOracleTotalCount} exact
                </p>
                <p className="font-mono text-[11px] text-zinc-400">
                  {cpu.oracleBestHits}/{cpu.unseenHeldOutInstances} oracle-best
                </p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Host CPU reference</p>
                <p className="font-mono text-sm text-emerald-300">
                  {cal.wallSpeedupRatio.toFixed(3)}x wall / {cal.cpuSpeedupRatio.toFixed(3)}x CPU
                </p>
                <p className="font-mono text-[11px] text-zinc-400">
                  {cal.baselineWallMs} ms → {cal.zeroShotWallMs} ms
                </p>
              </div>
            </div>

            <div className="space-y-1 text-xs text-zinc-400">
              <p>
                Spearman rank correlation{" "}
                <span className="font-mono text-zinc-200">{cal.spearmanRankCorrelation}</span> · pairwise
                concordance <span className="font-mono text-zinc-200">{cal.pairwiseMonotonicConcordance}</span> ·{" "}
                <span className="font-mono text-zinc-200">
                  {cal.beatsOrMatchesBaselineCount}/{cal.totalHeldOutInstances}
                </span>{" "}
                held-out shapes beat or match baseline · oracle{" "}
                <span className="font-mono text-zinc-200">{cpu.independentOracleId}</span>.
              </p>
              <p>
                Persistence: {cpu.cpuLiveReceiptCount} CPU_LIVE receipts + {cpu.virtualResearchReceiptCount}{" "}
                research receipts · cross-ledger contamination {cpu.crossLedgerContaminationCount} · cold restart
                exact match.
              </p>
              <p>{cal.referenceNote}</p>
            </div>

            <div className="space-y-1 break-all font-mono text-xs text-zinc-400">
              <p>M175 bundleSha256: {cpu.bundleSha256}</p>
              <p>Frozen transferModelSha256: {cpu.transferModelSha256}</p>
            </div>
          </div>

          {/* Pane 2: VIRTUAL_SILICON_SIMULATION_ONLY (M176) */}
          <div
            className="space-y-3 rounded-lg border border-dashed border-amber-900/70 bg-black/50 p-4"
            data-unified-proof-evidence-v2-foundry
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-zinc-100">Pane 2 — {foundry.title}</h3>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                {foundry.providerClass}
              </span>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                liveCustomerEligible: false
              </span>
              <span className="rounded bg-amber-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                physicalBoardRequired: false
              </span>
              <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                {foundry.gatesSummary}
              </span>
            </div>

            <p className="text-xs text-amber-200/90" data-unified-proof-evidence-v2-foundry-label>
              {foundry.separationLabel}. Shown strictly as added research and virtual-silicon design evidence,
              never live customer execution.
            </p>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Published assets</p>
                <p className="font-mono text-sm text-zinc-100">{foundry.publishedAssetCount} sealed</p>
                <p className="font-mono text-[11px] text-zinc-400">zero board prereq</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Foundry oracle</p>
                <p className="font-mono text-sm text-zinc-100">
                  {foundry.independentOraclePassCount}/{foundry.independentOracleTotalCount} certified
                </p>
                <p className="font-mono text-[11px] text-zinc-400">{foundry.independentOracleId}</p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Fail-closed guards</p>
                <p className="font-mono text-sm text-zinc-100">
                  {foundry.tamperRejectionsPassed}/{foundry.tamperRejectionsTotal} tamper
                </p>
                <p className="font-mono text-[11px] text-zinc-400">
                  {foundry.unboundedWorkloadRejectionsPassed}/{foundry.unboundedWorkloadRejectionsTotal} unbounded
                </p>
              </div>
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">CPU_LIVE isolation</p>
                <p className="font-mono text-sm text-zinc-100">
                  {foundry.cpuLiveContaminationCount} contamination
                </p>
                <p className="font-mono text-[11px] text-zinc-400">cold-restart verified</p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Compute / Silicon primary arena champions (vs flat_mesh_baseline)
              </p>
              <div className="overflow-x-auto">
                <table
                  className="w-full border-collapse text-left font-mono text-xs"
                  data-unified-proof-evidence-v2-compute-champions
                >
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="py-1.5 pr-3">Asset</th>
                      <th className="py-1.5 pr-3">Workload</th>
                      <th className="py-1.5 pr-3">Topology</th>
                      <th className="py-1.5 pr-3">Gain</th>
                      <th className="py-1.5">License</th>
                    </tr>
                  </thead>
                  <tbody>
                    {foundry.computeSiliconPrimaryChampions.map((row) => (
                      <tr key={row.assetId} className="border-b border-zinc-900 text-zinc-200">
                        <td className="py-1.5 pr-3">{row.assetId}</td>
                        <td className="py-1.5 pr-3">{row.workloadId}</td>
                        <td className="py-1.5 pr-3">
                          {row.topologyFamily} (d={row.recursionDepth}, {row.nodeCount}n)
                        </td>
                        <td className="py-1.5 pr-3 text-amber-200">
                          {row.efficiencyRatioVsBaseline.toFixed(2)}x
                        </td>
                        <td className="py-1.5">{row.licenseTerms}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="font-mono text-xs text-zinc-400" data-unified-proof-evidence-v2-lineage>
                Verified fork lineage DAG (depth {foundry.forkLineage.forkDepth}): {foundry.forkLineage.lineagePath}{" "}
                ({foundry.forkLineage.childEfficiencyRatioVsBaseline.toFixed(2)}x vs flat_mesh_baseline)
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Separated vertical descriptors (kept out of Compute/Silicon front page)
              </p>
              <div className="overflow-x-auto">
                <table
                  className="w-full border-collapse text-left font-mono text-xs"
                  data-unified-proof-evidence-v2-vertical-descriptors
                >
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="py-1.5 pr-3">Vertical</th>
                      <th className="py-1.5 pr-3">Asset</th>
                      <th className="py-1.5 pr-3">Workload</th>
                      <th className="py-1.5 pr-3">Gain</th>
                      <th className="py-1.5">License</th>
                    </tr>
                  </thead>
                  <tbody>
                    {foundry.separatedVerticalDescriptors.map((row) => (
                      <tr key={row.assetId} className="border-b border-zinc-900 text-zinc-300">
                        <td className="py-1.5 pr-3">{row.vertical}</td>
                        <td className="py-1.5 pr-3">{row.assetId}</td>
                        <td className="py-1.5 pr-3">{row.workloadId}</td>
                        <td className="py-1.5 pr-3 text-amber-200">
                          {row.efficiencyRatioVsBaseline.toFixed(2)}x
                        </td>
                        <td className="py-1.5">{row.licenseTerms}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-1 break-all font-mono text-xs text-zinc-400">
              <p>M176 bundleSha256: {foundry.bundleSha256}</p>
              <p>Registry manifestSha256: {foundry.registryManifestSha256}</p>
            </div>
          </div>

          {/* Cross-Milestone Seal Continuity Index */}
          <div
            className="space-y-2 rounded-lg border border-zinc-800 bg-black/50 p-4"
            data-unified-proof-evidence-v2-continuity
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
              Cross-Milestone Seal Continuity Index (M172–M176 · V1.5 · Tetrix · PR #169)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="py-1 pr-3">Milestone</th>
                    <th className="py-1 pr-3">Substrate</th>
                    <th className="py-1 pr-3">Gates</th>
                    <th className="py-1">Sealed SHA-256</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.sealContinuityIndex.map((entry) => (
                    <tr key={entry.id} className="border-b border-zinc-900 text-zinc-300">
                      <td className="py-1 pr-3 text-zinc-100">{entry.id}</td>
                      <td className="py-1 pr-3">{entry.substrateClass}</td>
                      <td className="py-1 pr-3">{entry.gates}</td>
                      <td className="py-1" title={entry.sha256}>
                        {shortHash(entry.sha256)}…
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p
            className="break-words font-mono text-[11px] text-zinc-500"
            data-unified-proof-evidence-v2-snapshot-sha256
          >
            {snapshot.contractVersion} · snapshotSha256: {snapshot.snapshotSha256}
          </p>
          <p className="text-xs text-zinc-400" data-unified-proof-evidence-v2-boundary>
            {snapshot.hardwareBoundaries.strip}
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
