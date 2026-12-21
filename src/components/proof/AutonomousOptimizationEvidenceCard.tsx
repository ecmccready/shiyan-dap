"use client";
/**
 * Read-only M180 Autonomous Optimization Proof customer evidence card
 * (aethel.autonomous-optimization-proof/1).
 *
 * Mounted once in the root layout and strictly route-gated to /workbench/proof and
 * /workbench/acceptance. Renders a recorded, frozen snapshot only: zero fetch, zero writes,
 * zero mutations, zero benchmark execution, zero node: imports.
 *
 * Summary strip stays visible; the five-family table, ledger checks, scope limits and hashes
 * sit in closed CalmDisclosure drawers. CPU_LIVE measured execution is kept separate from
 * Virtual Silicon (SIMULATION_ONLY) and physical hardware (NOT_ESTABLISHED).
 */
import { usePathname } from "next/navigation";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES,
  AUTONOMOUS_OPTIMIZATION_EVIDENCE_VIEW,
  AUTONOMOUS_OPTIMIZATION_SCOPE_LIMIT,
} from "@/lib/autonomous-optimization-proof/view-model";

const ms = (v: number): string => v.toFixed(3);
const shortHash = (h: string): string => h.slice(0, 12);

export function AutonomousOptimizationEvidenceCard() {
  const pathname = usePathname();
  if (!AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES.includes(pathname)) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const view = AUTONOMOUS_OPTIMIZATION_EVIDENCE_VIEW;

  return (
    <div className="bg-[#090b0e] text-[#f3f5f8]" data-autonomous-optimization-evidence="snapshot" data-autonomous-optimization-evidence-step={step}>
      <section className="mx-auto max-w-5xl px-6 pb-10 text-sm text-[#b6c0ce]">
        <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
                Autonomous optimization {step.toLowerCase()} evidence · added evidence
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
                Autonomous Optimization Proof ({view.contract})
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
                CPU_LIVE
              </span>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
                READ-ONLY EVIDENCE
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-3">
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Run 2 better than Run 1</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.familiesImproved}/{view.families.length} families
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Run 2 reused Run 1&rsquo;s persisted verified strategy</dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Independent verification</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.candidateExecutionsVerifiedBitExact}/{view.candidateExecutionsTotal} bit-exact
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Every candidate output matched the reference oracle</dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Causal ablation</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.familiesAblationReturnedToCold}/{view.families.length} back to cold
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Run 1 experience cleared or disabled</dd>
            </div>
          </dl>

          <p className="text-xs leading-relaxed text-[#9aa6b8]" data-autonomous-optimization-evidence-scope>
            Scope: {AUTONOMOUS_OPTIMIZATION_SCOPE_LIMIT}
          </p>

          <div className="space-y-3">
            <CalmDisclosure
              title="Run 1 vs Run 2 measured CPU_LIVE results and ablation (5 families)"
              meta={`bundle ${shortHash(view.bundleSha256)}…`}
              badge="CPU_LIVE"
              tone="verified"
            >
              <div className="space-y-3" data-autonomous-optimization-evidence-table>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Family</th>
                        <th className="py-2 pr-3 font-medium">Size</th>
                        <th className="py-2 pr-3 text-right font-medium">Run 1 CPU ms</th>
                        <th className="py-2 pr-3 font-medium">Run 2 strategy</th>
                        <th className="py-2 pr-3 text-right font-medium">Run 2 CPU ms</th>
                        <th className="py-2 pr-3 text-right font-medium">Metric Run 2 / Run 1</th>
                        <th className="py-2 pr-3 text-right font-medium">Ablation cleared ms</th>
                        <th className="py-2 pr-3 text-right font-medium">Ablation disabled ms</th>
                        <th className="py-2 font-medium">Verified</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono text-[#b6c0ce]">
                      {view.families.map((f) => (
                        <tr key={f.familyId} className="border-b border-white/[0.05]">
                          <td className="py-2 pr-3 text-[#f3f5f8]">{f.familyId}</td>
                          <td className="py-2 pr-3">{f.size}</td>
                          <td className="py-2 pr-3 text-right">{ms(f.run1TotalComputeCostCpuMs)}</td>
                          <td className="py-2 pr-3">{f.run2StrategyId}</td>
                          <td className="py-2 pr-3 text-right text-[#2dd4bf]">{ms(f.run2TotalComputeCostCpuMs)}</td>
                          <td className="py-2 pr-3 text-right">{f.run2VsRun1MetricRatio.toFixed(3)}x</td>
                          <td className="py-2 pr-3 text-right">{ms(f.ablationClearedCpuMs)}</td>
                          <td className="py-2 pr-3 text-right">{ms(f.ablationDisabledCpuMs)}</td>
                          <td className="py-2 text-[#2dd4bf]">bit-exact</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs leading-relaxed text-[#9aa6b8]">
                  Run 1 characterized every candidate strategy cold; Run 2 received a new input in the same family
                  and size, reloaded the persisted experience after a cold restart, and executed only the verified
                  strategy. Total compute cost is measured host CPU time for every strategy execution plus every
                  independent verification. Metric: {view.metric}.
                </p>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Bounded experience ledger verification"
              meta={`capacity ${view.ledger.capacity} · ${view.ledger.retainedRecords} retained`}
              badge="TAMPER-EVIDENT"
              tone="neutral"
            >
              <ul className="space-y-1.5 text-xs text-[#b6c0ce]" data-autonomous-optimization-evidence-ledger>
                {view.ledgerChecks.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span aria-hidden="true" className="text-[#2dd4bf]">
                      ✓
                    </span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </CalmDisclosure>

            <CalmDisclosure title="Scope limits, truth boundaries and recorded hashes" meta={view.source} badge="READ-ONLY">
              <div className="space-y-3 text-xs text-[#b6c0ce]" data-autonomous-optimization-evidence-limits>
                <ul className="space-y-1.5">
                  {view.scopeLimits.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <div className="space-y-1 break-all border-t border-white/[0.08] pt-3 font-mono text-[11px] text-[#8b96a6]">
                  <p>Experience ledger head SHA-256: {view.ledger.headSha256}</p>
                  <p>Evidence bundle SHA-256: {view.bundleSha256}</p>
                </div>
              </div>
            </CalmDisclosure>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[#2dd4bf]">
              CPU_LIVE measured
            </span>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[#9aa6b8]">
              Virtual Silicon: SIMULATION_ONLY · not used here
            </span>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[#9aa6b8]">
              Physical chip: NOT_ESTABLISHED
            </span>
          </div>

          <p className="border-t border-white/[0.08] pt-4 font-mono text-xs text-[#8b96a6]" data-autonomous-optimization-evidence-boundary>
            {view.boundaryStrip}
          </p>
        </div>
      </section>
    </div>
  );
}
