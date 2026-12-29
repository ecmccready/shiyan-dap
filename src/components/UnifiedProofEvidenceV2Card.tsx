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
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  ALLOWED_EVIDENCE_V2_ROUTES,
  UNIFIED_PROOF_EVIDENCE_V2_CONTRACT,
  UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL,
  UNIFIED_PROOF_EVIDENCE_V2_SNAPSHOT,
} from "@/lib/unified-proof-evidence-v2";

const linkClass = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";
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
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-unified-proof-evidence-v2="snapshot"
      data-unified-proof-evidence-v2-step={step}
    >
      <section className="mx-auto max-w-5xl space-y-6 px-6 pb-14 text-sm text-[#b6c0ce]">
        <div className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#7b8798]">
                Unified {step} evidence v2 · {UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL}
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
                Unified Proof &amp; Acceptance Evidence v2 ({UNIFIED_PROOF_EVIDENCE_V2_CONTRACT})
              </h2>
            </div>
            <span
              className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]"
              data-unified-proof-evidence-v2-readonly
            >
              {UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL}
            </span>
          </div>

          <p className="max-w-3xl text-xs leading-relaxed text-[#7b8798]">
            Surfaces sealed M175 cross-family generalization and host CPU calibration alongside sealed M176
            Virtual Silicon Foundry &amp; Reusable Design Network evidence, preserving strict separation between{" "}
            <span className="font-mono text-[#2dd4bf]">CPU_LIVE</span> and{" "}
            <span className="font-mono text-[#b6c0ce]">VIRTUAL_SILICON_SIMULATION_ONLY</span>.
          </p>

          {/* Pane 1: CPU_LIVE (M175) */}
          <div
            className="space-y-4 rounded-xl border border-[#2dd4bf]/30 bg-[#0c0f14] p-5"
            data-unified-proof-evidence-v2-cpu-live
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#f3f5f8]">Shiyan&apos;s own demonstration — not your result · {cpu.title}</h3>
              <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/12 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
                {cpu.providerClass}
              </span>
              <span className="rounded-full border border-[#2dd4bf]/25 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
                liveCustomerEligible: true
              </span>
              <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#b6c0ce]">
                {cpu.gatesSummary}
              </span>
            </div>

            <p className="text-xs text-[#2dd4bf]/90" data-unified-proof-evidence-v2-calibration-notice>
              {cpu.calibrationNotice}
            </p>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Disjoint split</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                  {cpu.trainFamilyIds.length} train / {cpu.heldOutFamilyIds.length} held-out
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">{cpu.unseenHeldOutInstances} unseen shapes</p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Zero-shot transfer</p>
                <p className="mt-1 font-mono text-sm text-[#2dd4bf]">
                  {cpu.meanImprovementRatioVsBaseline.toFixed(2)}x mean
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">
                  min {cpu.minImprovementRatioVsBaseline.toFixed(2)}x · regret {cpu.maxRegretVsOracleBest}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]" data-transfer-baseline-caveat>
                  Against Shiyan&apos;s own scalar-scan baseline, not strong libraries.
                </p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Independent oracle</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                  {cpu.independentOraclePassCount}/{cpu.independentOracleTotalCount} exact
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">
                  {cpu.oracleBestHits}/{cpu.unseenHeldOutInstances} oracle-best
                </p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Host CPU reference</p>
                <p className="mt-1 font-mono text-sm text-[#2dd4bf]">
                  {cal.wallSpeedupRatio.toFixed(3)}x wall / {cal.cpuSpeedupRatio.toFixed(3)}x CPU
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">
                  {cal.baselineWallMs} ms → {cal.zeroShotWallMs} ms
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#b6c0ce]" data-transfer-baseline-explanation>
              The zero-shot transfer figure is the average ratio of verified useful outcomes per compute cost across
              Shiyan&apos;s 8 held-out test cases, compared with Shiyan&apos;s own scalar scan. In a separate set of earlier
              Shiyan tests, none of 12 wins over simple code survived against strong libraries.
            </p>

            <CalmDisclosure
              title="M175 calibration metrics, persistence &amp; SHA-256 digests"
              meta={`bundle ${shortHash(cpu.bundleSha256)}…`}
              badge="CPU_LIVE"
              tone="verified"
            >
              <div className="space-y-3 text-xs text-[#b6c0ce]">
                <p>
                  Spearman rank correlation{" "}
                  <span className="font-mono text-[#f3f5f8]">{cal.spearmanRankCorrelation}</span> · pairwise
                  concordance <span className="font-mono text-[#f3f5f8]">{cal.pairwiseMonotonicConcordance}</span> ·{" "}
                  <span className="font-mono text-[#f3f5f8]">
                    {cal.beatsOrMatchesBaselineCount}/{cal.totalHeldOutInstances}
                  </span>{" "}
                  held-out shapes beat or match baseline · oracle{" "}
                  <span className="font-mono text-[#f3f5f8]">{cpu.independentOracleId}</span>.
                </p>
                <p>
                  Persistence: {cpu.cpuLiveReceiptCount} CPU_LIVE receipts + {cpu.virtualResearchReceiptCount}{" "}
                  research receipts · cross-ledger contamination {cpu.crossLedgerContaminationCount} · cold restart
                  exact match.
                </p>
                <p className="text-[#7b8798]">{cal.referenceNote}</p>
                <div className="space-y-1 break-all border-t border-white/[0.08] pt-3 font-mono text-xs text-[#7b8798]">
                  <p>M175 bundleSha256: {cpu.bundleSha256}</p>
                  <p>Frozen transferModelSha256: {cpu.transferModelSha256}</p>
                </div>
              </div>
            </CalmDisclosure>
          </div>

          {/* Pane 2: VIRTUAL_SILICON_SIMULATION_ONLY (M176) */}
          <div
            className="space-y-4 rounded-xl border border-dashed border-white/[0.14] bg-[#0c0f14] p-5"
            data-unified-proof-evidence-v2-foundry
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#f3f5f8]">Pane 2 — {foundry.title}</h3>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
                {foundry.providerClass}
              </span>
              <span className="rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
                liveCustomerEligible: false
              </span>
              <span className="rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
                physicalBoardRequired: false
              </span>
              <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#b6c0ce]">
                {foundry.gatesSummary}
              </span>
            </div>

            <p className="text-xs text-[#9aa6b8]" data-unified-proof-evidence-v2-foundry-label>
              {foundry.separationLabel}. Shown strictly as added research and virtual-silicon design evidence,
              never live customer execution or physical hardware claims.
            </p>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Published assets</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">{foundry.publishedAssetCount} sealed</p>
                <p className="font-mono text-[11px] text-[#7b8798]">zero board prereq</p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Foundry oracle</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                  {foundry.independentOraclePassCount}/{foundry.independentOracleTotalCount} certified
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">{foundry.independentOracleId}</p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">Fail-closed guards</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                  {foundry.tamperRejectionsPassed}/{foundry.tamperRejectionsTotal} tamper
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">
                  {foundry.unboundedWorkloadRejectionsPassed}/{foundry.unboundedWorkloadRejectionsTotal} unbounded
                </p>
              </div>
              <div className="bg-[#11151c] p-3">
                <p className="text-[11px] uppercase tracking-wider text-[#7b8798]">CPU_LIVE isolation</p>
                <p className="mt-1 font-mono text-sm text-[#f3f5f8]">
                  {foundry.cpuLiveContaminationCount} contamination
                </p>
                <p className="font-mono text-[11px] text-[#7b8798]">cold-restart verified</p>
              </div>
            </div>

            <CalmDisclosure
              title="Arena champions, separated vertical descriptors &amp; M176 SHA-256 digests"
              meta={`${foundry.computeSiliconPrimaryChampions.length} Compute/Silicon · ${foundry.separatedVerticalDescriptors.length} separated verticals`}
              badge="SIMULATION_ONLY"
              tone="simulation"
            >
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#b6c0ce]">
                    Compute / Silicon primary arena champions (vs flat_mesh_baseline)
                  </p>
                  <div className="overflow-x-auto">
                    <table
                      className="w-full border-collapse text-left font-mono text-xs"
                      data-unified-proof-evidence-v2-compute-champions
                    >
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[#7b8798]">
                          <th className="py-1.5 pr-3">Asset</th>
                          <th className="py-1.5 pr-3">Workload</th>
                          <th className="py-1.5 pr-3">Topology</th>
                          <th className="py-1.5 pr-3">Gain</th>
                          <th className="py-1.5">License</th>
                        </tr>
                      </thead>
                      <tbody>
                        {foundry.computeSiliconPrimaryChampions.map((row) => (
                          <tr key={row.assetId} className="border-b border-white/[0.06] text-[#f3f5f8]">
                            <td className="py-1.5 pr-3">{row.assetId}</td>
                            <td className="py-1.5 pr-3">{row.workloadId}</td>
                            <td className="py-1.5 pr-3">
                              {row.topologyFamily} (d={row.recursionDepth}, {row.nodeCount}n)
                            </td>
                            <td className="py-1.5 pr-3 text-[#b6c0ce]">
                              {row.efficiencyRatioVsBaseline.toFixed(2)}x
                            </td>
                            <td className="py-1.5">{row.licenseTerms}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="font-mono text-xs text-[#7b8798]" data-unified-proof-evidence-v2-lineage>
                    Verified fork lineage DAG (depth {foundry.forkLineage.forkDepth}): {foundry.forkLineage.lineagePath}{" "}
                    ({foundry.forkLineage.childEfficiencyRatioVsBaseline.toFixed(2)}x vs flat_mesh_baseline)
                  </p>
                </div>

                <div className="space-y-2 border-t border-white/[0.08] pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#7b8798]">
                    Separated vertical descriptors (kept out of Compute/Silicon front page)
                  </p>
                  <div className="overflow-x-auto">
                    <table
                      className="w-full border-collapse text-left font-mono text-xs"
                      data-unified-proof-evidence-v2-vertical-descriptors
                    >
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[#7b8798]">
                          <th className="py-1.5 pr-3">Vertical</th>
                          <th className="py-1.5 pr-3">Asset</th>
                          <th className="py-1.5 pr-3">Workload</th>
                          <th className="py-1.5 pr-3">Gain</th>
                          <th className="py-1.5">License</th>
                        </tr>
                      </thead>
                      <tbody>
                        {foundry.separatedVerticalDescriptors.map((row) => (
                          <tr key={row.assetId} className="border-b border-white/[0.06] text-[#b6c0ce]">
                            <td className="py-1.5 pr-3">{row.vertical}</td>
                            <td className="py-1.5 pr-3">{row.assetId}</td>
                            <td className="py-1.5 pr-3">{row.workloadId}</td>
                            <td className="py-1.5 pr-3 text-[#b6c0ce]">
                              {row.efficiencyRatioVsBaseline.toFixed(2)}x
                            </td>
                            <td className="py-1.5">{row.licenseTerms}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-1 break-all border-t border-white/[0.08] pt-3 font-mono text-xs text-[#7b8798]">
                  <p>M176 bundleSha256: {foundry.bundleSha256}</p>
                  <p>Registry manifestSha256: {foundry.registryManifestSha256}</p>
                </div>
              </div>
            </CalmDisclosure>
          </div>

          {/* Cross-Milestone Seal Continuity Index inside progressive disclosure */}
          <div data-unified-proof-evidence-v2-continuity>
            <CalmDisclosure
              title="Cross-Milestone Seal Continuity Index (M172–M176 · V1.5 · Tetrix · PR #169)"
              meta={`${snapshot.sealContinuityIndex.length} sealed entries · snapshot ${shortHash(snapshot.snapshotSha256)}…`}
            >
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[#7b8798]">
                        <th className="py-1.5 pr-3">Milestone</th>
                        <th className="py-1.5 pr-3">Substrate</th>
                        <th className="py-1.5 pr-3">Gates</th>
                        <th className="py-1.5">Sealed SHA-256</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.sealContinuityIndex.map((entry) => (
                        <tr key={entry.id} className="border-b border-white/[0.06] text-[#b6c0ce]">
                          <td className="py-1.5 pr-3 text-[#f3f5f8]">{entry.id}</td>
                          <td className="py-1.5 pr-3">{entry.substrateClass}</td>
                          <td className="py-1.5 pr-3">{entry.gates}</td>
                          <td className="py-1.5" title={entry.sha256}>
                            {shortHash(entry.sha256)}…
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p
                  className="break-words font-mono text-[11px] text-[#7b8798]"
                  data-unified-proof-evidence-v2-snapshot-sha256
                >
                  {snapshot.contractVersion} · snapshotSha256: {snapshot.snapshotSha256}
                </p>
              </div>
            </CalmDisclosure>
          </div>

          <p className="border-t border-white/[0.08] pt-4 font-mono text-xs text-[#7b8798]" data-unified-proof-evidence-v2-boundary>
            {snapshot.hardwareBoundaries.strip}
          </p>
          <p className="text-xs text-[#7b8798]">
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
