"use client";
/**
 * Read-only M196 Multiscale Virtual Silicon Differentiation evidence card
 * (aethel.first-vertical-ci-and-ui/1).
 *
 * Mounted once in src/app/layout.tsx and strictly route-gated to /workbench/proof and
 * /workbench/acceptance. Renders a static, read-only snapshot of the controlled CPU_LIVE
 * baselines paired with the SIMULATION_ONLY (evidenceOnly: true) CELL -> CLUSTER -> GLOBAL
 * multiscale differentiation model (M194) and the M193 multi-instance cloud readiness
 * record, with all details inside three closed CalmDisclosure drawers.
 */
import { usePathname } from "next/navigation";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  MULTISCALE_EVIDENCE_SNAPSHOT,
  MULTISCALE_SNAPSHOT_LABEL,
} from "@/lib/first-vertical-ci-and-ui/snapshot";
import { isMultiscaleEvidenceRoute } from "@/lib/first-vertical-ci-and-ui/contract";

function fmt(n: number): string {
  return n.toFixed(3);
}

export function MultiscaleVirtualChipEvidenceCard() {
  const pathname = usePathname();
  if (!isMultiscaleEvidenceRoute(pathname)) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const snap = MULTISCALE_EVIDENCE_SNAPSHOT;
  const ms = snap.multiscaleDifferentiation;
  const cloud = snap.cloudReadiness;
  const hw = snap.hardwarePathway;
  const base = ms.cpuLiveBaseline;

  return (
    <div
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-multiscale-virtual-chip-evidence="snapshot"
      data-multiscale-virtual-chip-evidence-step={step}
    >
      <section className="mx-auto max-w-5xl px-6 pb-10 text-sm text-[#b6c0ce]">
        <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
                Multiscale {step.toLowerCase()} evidence · {snap.contract}
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
                Multiscale Virtual Silicon Differentiation (SIMULATION_ONLY · evidenceOnly)
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
                SIMULATION_ONLY · evidenceOnly
              </span>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
                Physical chip NOT_ESTABLISHED
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                CPU_LIVE baseline families
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {base.verifiedBitExactFamilies}/{base.familiesEvaluated} bit-exact
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {base.verifiedOutcomes} verified outcomes / {fmt(base.totalComputeCostCpuMs)} CPU ms ={" "}
                {fmt(base.outcomesPerComputeSecond)} outcomes/s
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Scale model</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{ms.scaleTiers.join(" → ")}</dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {ms.profileCount} modeled profiles · normalized to CELL = 1.0
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Cloud handoff readiness (M193)
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">
                {cloud.rows.filter((r) => r.instanceAToInstanceBHandoff === "VERIFIED").length}/{cloud.rows.length} subsystems
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Instance A → Instance B · DDL awaiting Neon walkthrough</dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Hardware pathway</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{hw.physicalChip}</dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Physical board remains &quot;{hw.physicalBoard}&quot;</dd>
            </div>
          </dl>

          <p className="text-xs leading-relaxed text-[#9aa6b8]" data-multiscale-virtual-chip-evidence-label>
            {MULTISCALE_SNAPSHOT_LABEL}
          </p>

          <div className="space-y-3">
            <CalmDisclosure
              title="Multiscale Differentiation (CELL → CLUSTER → GLOBAL, SIMULATION_ONLY)"
              meta={ms.profileCount + " modeled profiles"}
              badge="SIMULATION_ONLY"
              tone="simulation"
            >
              <div className="space-y-4 text-xs" data-multiscale-virtual-chip-evidence-table>
                <p className="leading-relaxed text-[#9aa6b8]">
                  {ms.normalization}. Modeled factors are {ms.modelLabel} values ({ms.benchmarkClass}); they are paired
                  with bit-exact CPU_LIVE baselines and are never hardware measurements.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Family</th>
                        <th className="py-2 pr-3 font-medium">CELL</th>
                        <th className="py-2 pr-3 font-medium">CLUSTER</th>
                        <th className="py-2 pr-3 font-medium">GLOBAL</th>
                        <th className="py-2 pr-3 font-medium">Bottleneck CELL / CLUSTER / GLOBAL</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {ms.rows.map((row) => (
                        <tr key={row.workloadFamily} className="border-b border-white/[0.05]">
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8] whitespace-nowrap">{row.workloadFamily}</td>
                          <td className="py-2 pr-3 font-mono">{row.cellModeledFactor.toFixed(2)}</td>
                          <td className="py-2 pr-3 font-mono">{row.clusterModeledFactor.toFixed(2)}</td>
                          <td className="py-2 pr-3 font-mono">{row.globalModeledFactor.toFixed(2)}</td>
                          <td className="py-2 font-mono text-[11px]">
                            {row.bottleneckByTier.CELL} / {row.bottleneckByTier.CLUSTER} / {row.bottleneckByTier.GLOBAL}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="leading-relaxed text-[#9aa6b8]">
                  GLOBAL below CLUSTER at default problem sizes: {ms.globalBelowClusterFamilies}/{ms.rows.length} families.{" "}
                  {ms.overheadNote}
                </p>
                <p className="font-mono text-[11px] text-[#8b96a6] break-all">
                  Deterministic model projection SHA-256: {ms.deterministicModelProjectionSha256}
                </p>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Cloud Persistence & Hardware Pathway Readiness (M193 + M194)"
              meta={cloud.liveNeonPostgres}
              badge="READ-ONLY"
              tone="neutral"
            >
              <div className="space-y-4 text-xs" data-multiscale-virtual-chip-evidence-readiness>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Subsystem</th>
                        <th className="py-2 pr-3 font-medium">A → B handoff</th>
                        <th className="py-2 pr-3 font-medium">Seal preserved</th>
                        <th className="py-2 pr-3 font-medium">Epoch fencing</th>
                        <th className="py-2 font-medium">1-byte tamper</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {cloud.rows.map((row) => (
                        <tr key={row.subsystem} className="border-b border-white/[0.05]">
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8] whitespace-nowrap">{row.subsystem}</td>
                          <td className="py-2 pr-3 font-mono">{row.instanceAToInstanceBHandoff}</td>
                          <td className="py-2 pr-3 font-mono">{row.sealPreserved ? "yes" : "no"}</td>
                          <td className="py-2 pr-3 font-mono">{row.optimisticEpochFencing}</td>
                          <td className="py-2 font-mono">{row.oneByteTamperDetection}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="leading-relaxed text-[#9aa6b8]">{cloud.note}</p>
                <ul className="space-y-1.5 leading-relaxed text-[#b6c0ce]">
                  {hw.items.map((item) => (
                    <li key={item.requirementId}>
                      <span className="font-mono text-[#8b96a6]">{item.requirementId}</span> {item.requirement} —{" "}
                      <span className="font-mono">{item.status}</span>
                    </li>
                  ))}
                </ul>
                <p className="leading-relaxed text-[#9aa6b8]">
                  Physical chip {hw.physicalChip}; physical board remains &quot;{hw.physicalBoard}&quot;.
                </p>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Honest Substrate & Scope Boundaries"
              meta={snap.contract}
              badge="READ-ONLY"
              tone="simulation"
            >
              <div className="space-y-3 text-xs text-[#b6c0ce]" data-multiscale-virtual-chip-evidence-limits>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>CPU_LIVE is the sole live customer execution substrate.</li>
                  <li>GPU/TPU NOT_AVAILABLE.</li>
                  <li>Virtual Silicon SIMULATION_ONLY, evidence-only in Proof and Acceptance.</li>
                  <li>4D-SCP STUB_ONLY.</li>
                  <li>Physical chip NOT_ESTABLISHED.</li>
                  <li>Acquisition gate LOCKED (0 of 5).</li>
                  <li>Physical board remains &quot;needs real board&quot;.</li>
                  <li>Multiscale differentiation models are architectural references toward hardware, not silicon results.</li>
                  <li>No savings or hardware performance claims are made.</li>
                </ul>
                <p className="border-t border-white/[0.08] pt-3 font-mono text-[11px] text-[#8b96a6] break-all">
                  Snapshot SHA-256: {snap.snapshotSha256}
                </p>
              </div>
            </CalmDisclosure>
          </div>

          <p
            className="border-t border-white/[0.08] pt-4 font-mono text-xs text-[#8b96a6]"
            data-multiscale-virtual-chip-evidence-boundary
          >
            {snap.boundaryStrip}
          </p>
        </div>
      </section>
    </div>
  );
}
