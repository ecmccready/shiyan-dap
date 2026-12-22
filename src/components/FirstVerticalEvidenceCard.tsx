"use client";
/**
 * Read-only M192 First-Vertical Compute Ecosystem Proof card
 * (aethel.first-vertical-production-proof/1).
 *
 * Mounted once in src/app/layout.tsx and strictly route-gated to /workbench/proof and
 * /workbench/acceptance. Renders a static, read-only snapshot of the controlled CPU_LIVE
 * integration evidence across M188, M189, M190 and the M191 commercial progression
 * governance record, with all details inside three closed CalmDisclosure drawers.
 */
import { usePathname } from "next/navigation";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  FIRST_VERTICAL_EVIDENCE_SNAPSHOT,
  FIRST_VERTICAL_SNAPSHOT_LABEL,
  isFirstVerticalEvidenceRoute,
} from "@/lib/first-vertical-production-proof/snapshot";

function fmt(n: number): string {
  return n.toFixed(3);
}

export function FirstVerticalEvidenceCard() {
  const pathname = usePathname();
  if (!isFirstVerticalEvidenceRoute(pathname)) return null;

  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";
  const snap = FIRST_VERTICAL_EVIDENCE_SNAPSHOT;
  const m188 = snap.interWorkbenchEcosystem;
  const m189 = snap.externalOnboarding;
  const m190 = snap.acquisitionIntelligence;
  const m191 = snap.commercialProgression;
  const portfolio = snap.portfolio;

  return (
    <div
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-first-vertical-evidence="snapshot"
      data-first-vertical-evidence-step={step}
    >
      <section className="mx-auto max-w-5xl px-6 pb-10 text-sm text-[#b6c0ce]">
        <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
                First-vertical {step.toLowerCase()} evidence · {snap.contract}
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
                First-Vertical Compute Ecosystem Proof (CPU_LIVE)
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
                CPU_LIVE · Read-only
              </span>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
                Acquisition gate LOCKED (0 of 5)
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">
                Verified useful outcomes / total compute cost
              </dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {fmt(portfolio.outcomesPerComputeSecond)} outcomes/s
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {portfolio.verifiedUsefulOutcomes} verified outcomes / {fmt(portfolio.totalComputeCostCpuMs)} CPU ms
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Closed ecosystem</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">{m188.workbenches.length} Workbenches</dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">
                {m188.eightStageLoops}/{m188.committedLoops} loops completed all 8 stages
              </dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">Containment integrity</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {portfolio.unverifiedAdmissions} unverified admissions
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">{portfolio.nonCommittedCharges} non-committed charges</dd>
            </div>
            <div className="bg-[#0c0f14] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#8b96a6]">External actions</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#2dd4bf]">
                {portfolio.unauthorizedExternalActions} unauthorized
              </dd>
              <dd className="mt-1 text-xs text-[#9aa6b8]">Human approval required; nothing sent or billed</dd>
            </div>
          </dl>

          <p className="text-xs leading-relaxed text-[#9aa6b8]" data-first-vertical-evidence-label>
            {FIRST_VERTICAL_SNAPSHOT_LABEL}
          </p>

          <div className="space-y-3">
            <CalmDisclosure
              title="Inter-Workbench Loop & Recursive Priors (M188 + M190)"
              meta={m188.bitExactCommittedLoops + "/" + m188.committedLoops + " bit-exact"}
              badge="CPU_LIVE"
              tone="verified"
            >
              <div className="space-y-4 text-xs" data-first-vertical-evidence-loop>
                <p className="leading-relaxed text-[#9aa6b8]">
                  Workspace A coordinates {m188.workbenches.length} persistent Workbenches through{" "}
                  {m188.loopStages.join(" -> ")}.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Workbench</th>
                        <th className="py-2 pr-3 font-medium">Role</th>
                        <th className="py-2 pr-3 font-medium">Substrate</th>
                        <th className="py-2 font-medium">Manifest</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {m188.workbenches.map((w) => (
                        <tr key={w.workbenchId} className="border-b border-white/[0.05]">
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8] whitespace-nowrap">{w.workbenchId}</td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-[#9aa6b8] whitespace-nowrap">{w.role}</td>
                          <td className="py-2 pr-3 font-mono whitespace-nowrap">
                            {w.substrate}
                            {w.evidenceOnly ? " · evidence-only" : ""}
                          </td>
                          <td className="py-2 font-mono text-[#2dd4bf]">{w.manifestVerified ? "verified" : "unverified"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Learned rank</th>
                        <th className="py-2 pr-3 font-medium">Family</th>
                        <th className="py-2 font-medium">M190 verified outcomes/s</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {m190.priorsAfterRound1.map((p) => (
                        <tr key={p.familyId} className="border-b border-white/[0.05]">
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8]">#{p.rank}</td>
                          <td className="py-2 pr-3 font-mono whitespace-nowrap">{p.familyId}</td>
                          <td className="py-2 font-mono text-[#2dd4bf]">{p.outcomesPerSec.toFixed(6)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="space-y-1.5 border-t border-white/[0.08] pt-3 leading-relaxed">
                  <li>
                    M188: {m188.verifiedUsefulOutcomes} verified outcomes / {fmt(m188.totalComputeCostCpuMs)} CPU ms ={" "}
                    {m188.outcomesPerComputeSecond.toFixed(6)} outcomes/s; silicon advisory attached in{" "}
                    {m188.siliconAdvisoryLoops} loops as SIMULATION_ONLY evidence-only.
                  </li>
                  <li>
                    M190: Agent A discovered {m190.round1Discovered} opportunities; Agent B validated{" "}
                    {m190.round1BitExactPromoted}/{m190.round1Discovered} bit-exact; Workspace A promoted them and the
                    recursive priors reordered the next discovery queue to {m190.round2QueueOrder.join(" > ")}.
                  </li>
                  <li>
                    Rejected validations ({m190.rejectedValidations.map((r) => r.failureReason).join(", ")}) caused{" "}
                    {m190.zeroPriorInflation ? "0 prior inflation" : "prior changes"}.
                  </li>
                </ul>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="External Sandbox & Human-Approval Controls (M189 + Progression)"
              meta={m191.invariantsHeld + "/" + m191.invariantsTotal + " progression invariants"}
              badge="FAIL-CLOSED"
              tone="neutral"
            >
              <div className="space-y-4 text-xs" data-first-vertical-evidence-controls>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>
                    M189 honest external candidate: sandbox {m189.honestCandidateSandboxState}, bit-exact{" "}
                    {m189.honestCandidateBitExact ? "yes" : "no"}, signed report {m189.sandboxReportSigned ? "verified" : "unverified"}.
                  </li>
                  <li>Admission without human approval: {m189.admissionWithoutApproval}; after scoped human approval: {m189.admittedState}.</li>
                  <li>
                    Faulty candidates contained:{" "}
                    {m189.faultyCandidates.map((f) => f.profile + " -> " + f.state).join("; ")}; admitted:{" "}
                    {m189.faultyCandidatesAdmitted}.
                  </li>
                  <li>
                    Terminal revocation immutable: {m189.revokedTerminal ? "yes" : "no"}; forged manifest:{" "}
                    {m189.forgedManifestRejected}; unsupported substrate: {m189.unsupportedSubstrateRejected}.
                  </li>
                  <li>
                    M190 outreach: without approval {m190.outreachWithoutApproval}; forged approval{" "}
                    {m190.outreachWithForgedApproval}; valid approval {m190.outreachWithValidApproval} (executed: false, 0
                    outbound calls).
                  </li>
                </ul>
                <div className="overflow-x-auto border-t border-white/[0.08] pt-3">
                  <p className="mb-2 leading-relaxed text-[#9aa6b8]">
                    Commercial progression ({m191.contract},{" "}
                    {m191.mode === "LIVE_M191_SERVICE" ? "live M191 service" : "contract invariant verification"}):{" "}
                    {m191.pipeline.join(" -> ")}.
                  </p>
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                      <tr className="border-b border-white/[0.08]">
                        <th className="py-2 pr-3 font-medium">Invariant</th>
                        <th className="py-2 pr-3 font-medium">Statement</th>
                        <th className="py-2 font-medium">Observed</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#b6c0ce]">
                      {m191.invariants.map((inv) => (
                        <tr key={inv.id} className="border-b border-white/[0.05] align-top">
                          <td className="py-2 pr-3 font-mono text-[#f3f5f8]">{inv.id}</td>
                          <td className="py-2 pr-3 leading-relaxed">{inv.statement}</td>
                          <td className="py-2 font-mono text-[11px] text-[#9aa6b8]">
                            {inv.held ? "held" : "not held"} · {inv.observed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </CalmDisclosure>

            <CalmDisclosure
              title="Honest Substrate & Scope Boundaries"
              meta={snap.contract}
              badge="READ-ONLY"
              tone="simulation"
            >
              <div className="space-y-3 text-xs text-[#b6c0ce]" data-first-vertical-evidence-limits>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>CPU_LIVE is the sole live customer execution substrate.</li>
                  <li>GPU/TPU NOT_AVAILABLE.</li>
                  <li>Virtual Silicon SIMULATION_ONLY, evidence-only in Proof and Acceptance.</li>
                  <li>4D-SCP STUB_ONLY.</li>
                  <li>Physical chip NOT_ESTABLISHED.</li>
                  <li>Acquisition gate LOCKED (0 of 5).</li>
                  <li>Physical board remains &quot;needs real board&quot;.</li>
                  <li>
                    External candidates are signed declared sandbox profiles running real CPU_LIVE kernels; no arbitrary
                    third-party code or outbound calls are executed.
                  </li>
                  <li>No savings or hardware performance claims are made.</li>
                </ul>
                <p className="border-t border-white/[0.08] pt-3 font-mono text-[11px] text-[#8b96a6] break-all">
                  Recorded bundle SHA-256: {snap.bundleSha256}
                </p>
              </div>
            </CalmDisclosure>
          </div>

          <p
            className="border-t border-white/[0.08] pt-4 font-mono text-xs text-[#8b96a6]"
            data-first-vertical-evidence-boundary
          >
            {snap.boundaryStrip}
          </p>
        </div>
      </section>
    </div>
  );
}
