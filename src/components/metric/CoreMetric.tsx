export const CORE_PROBLEM = "The problem: compute cost." as const;
export const CORE_PROBLEM_LINE =
  "Shiyan DAP works on the compute cost problem: raising verified useful outcomes per unit of compute cost. This is the problem and how it is measured, not a result; savings remain hypotheses until shown with external customers." as const;
export const CORE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const CORE_METRIC_NUMERATOR =
  "Verified useful outcomes: runs whose hash chain is VERIFIED and whose exact outputs were checked against the reference." as const;
export const CORE_METRIC_DENOMINATOR =
  "Total compute cost: metered CPU time at the configured rate (USD per CPU-second), the same formula as the operator usage statement." as const;
export const CORE_METRIC_UNVERIFIED =
  "Unverified runs still use compute, so they add to the cost but never count as outcomes (and they are never charged)." as const;
export const CORE_METRIC_NO_VALUES = "No value is shown here. It is computed only from real verified runs." as const;

export default function CoreMetric({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-xs text-[#7b8798]" data-core-metric="compact">
        <span className="font-mono text-[#2dd4bf]">Core metric:</span> {CORE_METRIC}. Outcomes are verified runs; cost is metered CPU time at the
        configured rate. Unverified runs add cost, never outcomes.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-[#2dd4bf]/25 bg-[#0c0f14] p-6" data-core-metric="full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">Core metric</p>
        <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
          CPU_LIVE DEFINITION
        </span>
      </div>
      <p className="mt-3 text-lg font-medium text-[#f3f5f8]" data-core-problem>
        {CORE_PROBLEM}
      </p>
      <p className="mt-1 text-base font-medium text-[#f3f5f8]">
        Our measure: <span className="font-mono text-[#2dd4bf]">Verified useful outcomes ÷ Total compute cost</span>
      </p>
      <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">{CORE_PROBLEM_LINE}</p>
      <ul className="mt-4 space-y-1.5 border-t border-white/[0.08] pt-4 text-sm text-[#b6c0ce]">
        <li>{CORE_METRIC_NUMERATOR}</li>
        <li>{CORE_METRIC_DENOMINATOR}</li>
        <li>{CORE_METRIC_UNVERIFIED}</li>
      </ul>
      <p className="mt-3 font-mono text-xs text-[#7b8798]">{CORE_METRIC_NO_VALUES}</p>
    </div>
  );
}
