import Link from "next/link";

/**
 * M458 - Commercial Value-Flow Bar (Compute / Silicon First Vertical).
 * Pass 3, PR 1 of 5 in the M448-M467 Commercial Launch Readiness sequence.
 *
 * Calm, executive 4-stage buyer journey bar (Assessment -> Proof -> Acceptance -> Pilot / License)
 * with explicit live evidence posture pills and clean cross-route navigation.
 */

export const M458_MILESTONE = "M458" as const;

export type BuyerJourneyStageId = "assessment" | "proof" | "acceptance" | "pilot";

export interface BuyerJourneyStage {
  readonly id: BuyerJourneyStageId;
  readonly step: string;
  readonly label: string;
  readonly summary: string;
  readonly href: string;
}

export const BUYER_JOURNEY_STAGES: readonly BuyerJourneyStage[] = Object.freeze([
  {
    id: "assessment",
    step: "01",
    label: "Assessment",
    summary: "Scope workload & baseline",
    href: "/assess",
  },
  {
    id: "proof",
    step: "02",
    label: "Proof",
    summary: "Deterministic CPU_LIVE replay",
    href: "/workbench/proof",
  },
  {
    id: "acceptance",
    step: "03",
    label: "Acceptance",
    summary: "Evidence audit & sign-off",
    href: "/workbench/acceptance",
  },
  {
    id: "pilot",
    step: "04",
    label: "Pilot / License",
    summary: "Commercial conversion",
    href: "/workbench/pilot",
  },
]);

export interface EvidencePosturePill {
  readonly id: string;
  readonly label: string;
  readonly tone: "verified" | "simulation" | "neutral";
}

export const LIVE_EVIDENCE_PILLS: readonly EvidencePosturePill[] = Object.freeze([
  { id: "cpu-live", label: "CPU_LIVE", tone: "verified" },
  { id: "simulation-only", label: "SIMULATION_ONLY", tone: "simulation" },
  { id: "unmeasured-savings", label: "UNMEASURED_UNTIL_CUSTOMER_RUN", tone: "neutral" },
  { id: "acquisition-gate", label: "Acquisition gate 0 of 5", tone: "neutral" },
]);

export interface CommercialNavLink {
  readonly label: string;
  readonly href: string;
}

export const COMMERCIAL_NAV_LINKS: readonly CommercialNavLink[] = Object.freeze([
  { label: "Overview", href: "/" },
  { label: "Workbench B", href: "/workbench" },
  { label: "Equivalent-Linear Studio", href: "/workbench/equivalent-linear" },
]);

export interface CommercialValueFlowBarProps {
  readonly activeStage?: BuyerJourneyStageId;
}

const PILL_TONE_CLASSES: Readonly<Record<EvidencePosturePill["tone"], string>> = Object.freeze({
  verified: "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]",
  simulation: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  neutral: "border-white/[0.10] bg-white/[0.03] text-[#b6c0ce]",
});

export function CommercialValueFlowBar({ activeStage = "assessment" }: CommercialValueFlowBarProps) {
  return (
    <section
      aria-label="Compute and Silicon commercial buyer journey"
      data-commercial-value-flow-bar={M458_MILESTONE}
      className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#11151c] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7b8798]">
            Compute / Silicon · Buyer Pipeline
          </p>
          <p className="text-sm text-[#b6c0ce]">
            Verification-first path from baseline scoping to commercial deployment.
          </p>
        </div>

        <nav aria-label="Primary commercial surfaces" className="flex flex-wrap items-center gap-2">
          {COMMERCIAL_NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg border border-white/[0.08] bg-[#161c25] px-3 py-1.5 text-xs font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.16] hover:text-[#f3f5f8]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {BUYER_JOURNEY_STAGES.map((stage) => {
          const isActive = stage.id === activeStage;
          return (
            <li key={stage.id}>
              <Link
                href={stage.href}
                aria-current={isActive ? "step" : undefined}
                className={
                  isActive
                    ? "group flex h-full flex-col justify-between rounded-xl border border-[#2dd4bf]/35 bg-[#2dd4bf]/[0.07] p-4 transition-colors hover:border-[#2dd4bf]/55"
                    : "group flex h-full flex-col justify-between rounded-xl border border-white/[0.08] bg-[#090b0e]/70 p-4 transition-colors hover:border-white/[0.16] hover:bg-[#161c25]/70"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={
                      isActive
                        ? "font-mono text-[11px] font-medium tracking-[0.14em] text-[#2dd4bf]"
                        : "font-mono text-[11px] tracking-[0.14em] text-[#7b8798]"
                    }
                  >
                    STAGE {stage.step}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      isActive
                        ? "text-xs text-[#2dd4bf] transition-transform group-hover:translate-x-0.5"
                        : "text-xs text-[#7b8798] transition-transform group-hover:translate-x-0.5 group-hover:text-[#b6c0ce]"
                    }
                  >
                    &rarr;
                  </span>
                </div>
                <div className="mt-3 space-y-1">
                  <p className="text-sm font-semibold tracking-tight text-[#f3f5f8]">{stage.label}</p>
                  <p className="text-xs leading-relaxed text-[#7b8798] group-hover:text-[#b6c0ce]">
                    {stage.summary}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-2 pt-1" aria-label="Live evidence posture">
        {LIVE_EVIDENCE_PILLS.map((pill) => (
          <span
            key={pill.id}
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] tracking-wide ${PILL_TONE_CLASSES[pill.tone]}`}
          >
            {pill.label}
          </span>
        ))}
      </div>
    </section>
  );
}

export default CommercialValueFlowBar;
