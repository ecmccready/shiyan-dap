/**
 * The core metric of Shiyan DAP (owner, 2026-12-16): Verified useful outcomes / Total compute cost.
 * Problem statement (owner, 2026-12-16): solving the compute cost problem. Stated as the problem and its measure, never as achieved savings.
 * Static definition only: no values, no API calls. Values exist only for real verified runs, on Workbench B and in Proof.
 * Today's mapping: numerator = verified runs (hash chain VERIFIED, exact outputs checked against the reference);
 * denominator = metered CPU time at the configured rate, the same formula as the operator usage statement (Phase 8).
 */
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
      <p className="text-xs text-zinc-400" data-core-metric="compact">
        <span className="font-medium text-emerald-400">Core metric:</span> {CORE_METRIC}. Outcomes are verified runs; cost is metered CPU time at the
        configured rate. Unverified runs add cost, never outcomes.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-emerald-800/70 bg-black/40 p-4" data-core-metric="full">
      <p className="text-xs uppercase tracking-widest text-emerald-400">Core metric</p>
      <p className="mt-1 text-lg font-semibold text-white" data-core-problem>{CORE_PROBLEM}</p>
      <p className="text-lg font-semibold text-white">
        Our measure: <span className="text-emerald-300">Verified useful outcomes ÷ Total compute cost</span>
      </p>
      <p className="mt-1 text-sm text-zinc-400">{CORE_PROBLEM_LINE}</p>
      <ul className="mt-2 space-y-1 text-sm text-zinc-300">
        <li>{CORE_METRIC_NUMERATOR}</li>
        <li>{CORE_METRIC_DENOMINATOR}</li>
        <li>{CORE_METRIC_UNVERIFIED}</li>
      </ul>
      <p className="mt-2 text-xs text-zinc-500">{CORE_METRIC_NO_VALUES}</p>
    </div>
  );
}
