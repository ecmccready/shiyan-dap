"use client";
/**
 * Read-only M187 Live Commercial Evidence card (aethel.live-commercial-evidence/1).
 *
 * Mounted once in src/app/layout.tsx and strictly route-gated to /workbench/proof and
 * /workbench/acceptance. Renders static, read-only verified orchestration evidence for
 * M181-M186 with all detail tables and scope limits inside closed CalmDisclosure drawers.
 */
import { usePathname } from "next/navigation";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  ENTERPRISE_ORCHESTRATION_EVIDENCE_VIEW,
  isEnterpriseEvidenceRoute,
} from "@/lib/enterprise-orchestration-evidence/view-model";

export function EnterpriseOrchestrationEvidenceCard() {
  const pathname = usePathname();
  if (!isEnterpriseEvidenceRoute(pathname)) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const view = ENTERPRISE_ORCHESTRATION_EVIDENCE_VIEW;
  const gatesMeta = String(view.totalGatesPassed) + "/" + String(view.totalGates) + " gates";

  return (
    <div
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-enterprise-orchestration-evidence="snapshot"
      data-enterprise-orchestration-evidence-step={step}
    >
      <section className="mx-auto max-w-5xl px-6 pb-10 text-sm text-[#b6c0ce]">
        <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
                Commercial orchestration {step.toLowerCase()} evidence · {view.contractId}
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
                Enterprise Multi-Workbench Orchestration Evidence
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
                {view.substrateBadge} · {view.modeBadge}
              </span>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
                {view.acquisitionGateStatus}
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Verified stages
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.totalStages} stages (M181–M186)
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {view.totalGatesPassed}/{view.totalGates} gates verified
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Additive API surface
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.totalAdditiveRoutes} additive routes
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                Sealed /api/v1/runs &amp; /api/v1/exec/** untouched
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Containment integrity
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {view.unverifiedAdmissions} unverified · {view.nonCommittedChargeMs} bad charge
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                Atomic epochs, tamper rejection &amp; rollback
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Core metric
              </dt>
              <dd className="mt-1.5 font-mono text-xs leading-snug text-[#f3f5f8]">
                {view.coreMetric}
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {view.acquisitionGateStatus}
              </dd>
            </div>
          </dl>

          <div className="space-y-3">
            <CalmDisclosure
              title="Verified Orchestration Stack (M181–M186)"
              meta={gatesMeta}
              badge="CPU_LIVE"
              tone="verified"
            >
              <div className="space-y-3" data-enterprise-orchestration-evidence-stack>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Stage</th>
                        <th className="py-2 pr-3 font-medium">Contract ID</th>
                        <th className="py-2 pr-3 font-medium">Gates</th>
                        <th className="py-2 font-medium">Verified capabilities (CPU_LIVE)</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {view.milestones.map((m) => (
                        <tr key={m.milestoneId} className="border-b border-white/[0.05] align-top">
                          <td className="py-2.5 pr-3 font-mono text-[#f3f5f8] whitespace-nowrap">
                            <div>{m.milestoneId}</div>
                            <div className="font-sans text-[11px] text-[#8b96a6]">{m.title}</div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-[#9aa6b8] whitespace-nowrap">
                            {m.contractId}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#2dd4bf] whitespace-nowrap">
                            {m.gateRange} ({m.gatesPassed}/{m.gatesTotal})
                          </td>
                          <td className="py-2.5 leading-relaxed">{m.capabilities}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Additive Agent & Lifecycle API Surface (9 routes)"
              meta="M184 + M186"
              badge="FAIL-CLOSED"
              tone="neutral"
            >
              <div className="space-y-4" data-enterprise-orchestration-evidence-routes>
                <p className="text-xs leading-relaxed text-[#9aa6b8]">{view.sealedRoutesNotice}</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Stage</th>
                        <th className="py-2 pr-3 font-medium">Method &amp; Route</th>
                        <th className="py-2 pr-3 font-medium">Auth / RBAC Guard</th>
                        <th className="py-2 font-medium">Role</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {view.additiveRoutes.map((r) => (
                        <tr key={r.method + "-" + r.path} className="border-b border-white/[0.05] align-top">
                          <td className="py-2 pr-3 font-mono text-[#9aa6b8] whitespace-nowrap">{r.milestoneId}</td>
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8] whitespace-nowrap">
                            <span className="text-[#2dd4bf]">{r.method}</span> {r.path}
                          </td>
                          <td className="py-2 pr-3 text-[#9aa6b8]">{r.authPolicy}</td>
                          <td className="py-2 leading-relaxed">{r.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="space-y-1.5 border-t border-white/[0.08] pt-3 text-xs text-[#b6c0ce]">
                  {view.authRules.map((rule) => (
                    <li key={rule} className="flex gap-2">
                      <span aria-hidden="true" className="text-[#2dd4bf]">
                        ✓
                      </span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Honest Scope Limits & Substrate Boundaries"
              meta={view.contractId}
              badge="READ-ONLY"
              tone="simulation"
            >
              <div className="space-y-3 text-xs text-[#b6c0ce]" data-enterprise-orchestration-evidence-limits>
                <ul className="space-y-1.5 leading-relaxed">
                  {view.scopeLimits.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span aria-hidden="true" className="text-[#8b96a6]">
                        •
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CalmDisclosure>
          </div>

          <p
            className="border-t border-white/[0.08] pt-4 font-mono text-xs text-[#8b96a6]"
            data-enterprise-orchestration-evidence-boundary
          >
            {view.boundaryStrip}
          </p>
        </div>
      </section>
    </div>
  );
}
