/**
 * M459 - Verified Value Summary Card (Compute / Silicon First Vertical).
 * Pass 3, PR 2 of 5 in the M448-M467 Commercial Launch Readiness sequence.
 *
 * Premium progressive-disclosure executive card surfacing the headline Equivalent-Linear
 * and Tangent-Modulus wins calibrated from CPU_LIVE, with an expandable technical breakdown
 * and explicit within-family interpolation scope disclosure.
 */

export const M459_MILESTONE = "M459" as const;

export interface HeadlineValueMetric {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly comparison: string;
  readonly source: string;
  readonly status: string;
}

export const VERIFIED_VALUE_HEADLINE_METRICS: readonly HeadlineValueMetric[] = Object.freeze([
  {
    id: "held-out-rmse",
    label: "Held-out CPU_LIVE Cost RMSE",
    value: "0.0149",
    comparison: "-91.6% vs. pure linear (0.1777) · -74.6% vs. global nonlinear (0.0587)",
    source: "M434 · 20 held-out probes · 5/5 scopes PROMOTED",
    status: "PROMOTED",
  },
  {
    id: "held-out-rank",
    label: "Held-out Strategy Rank (Kendall tau-b)",
    value: "1.0000",
    comparison: "0/28 inversions, top-1 hit · vs. linear 0.7857 (3/28) & nonlinear 0.9286 (1/28)",
    source: "M435 · held-out S02-S16 split · full catalog 0.9500",
    status: "PROMOTED",
  },
  {
    id: "tangent-steps",
    label: "Tangent self() Steps Verified on CPU_LIVE",
    value: "38 / 39",
    comparison: "1 rollback preserved as permanent learning evidence (llm 48 -> 64)",
    source: "M436 · fail-closed CPU_LIVE verifier",
    status: "VERIFIED",
  },
]);

export interface ThreeWayRmseScopeRow {
  readonly scope: string;
  readonly equivalentLinear: string;
  readonly pureLinear: string;
  readonly globalNonlinear: string;
  readonly vsLinear: string;
  readonly vsNonlinear: string;
  readonly verdict: "PROMOTED";
}

export const THREE_WAY_RMSE_SCOPES: readonly ThreeWayRmseScopeRow[] = Object.freeze([
  {
    scope: "Overall (20 held-out probes)",
    equivalentLinear: "0.0149",
    pureLinear: "0.1777",
    globalNonlinear: "0.0587",
    vsLinear: "-91.6%",
    vsNonlinear: "-74.6%",
    verdict: "PROMOTED",
  },
  {
    scope: "matrix-mult",
    equivalentLinear: "0.0021",
    pureLinear: "0.2108",
    globalNonlinear: "0.0469",
    vsLinear: "-99.0%",
    vsNonlinear: "-95.5%",
    verdict: "PROMOTED",
  },
  {
    scope: "memory-hierarchy",
    equivalentLinear: "~3.5e-13",
    pureLinear: "0.0345",
    globalNonlinear: "0.0728",
    vsLinear: "~-100%",
    vsNonlinear: "~-100%",
    verdict: "PROMOTED",
  },
  {
    scope: "interconnect-network",
    equivalentLinear: "0.0291",
    pureLinear: "0.1448",
    globalNonlinear: "0.0533",
    vsLinear: "-79.9%",
    vsNonlinear: "-45.4%",
    verdict: "PROMOTED",
  },
  {
    scope: "llm-inference-runtime",
    equivalentLinear: "0.0130",
    pureLinear: "0.2145",
    globalNonlinear: "0.0621",
    vsLinear: "-93.9%",
    vsNonlinear: "-79.0%",
    verdict: "PROMOTED",
  },
]);

export const INTERPOLATION_SCOPE_NOTE =
  "Scope note: Held-out probes lie between training points on deterministic M254 CPU_LIVE model-unit curves. This verifies within-family interpolation accuracy; out-of-distribution transfer to unseen customer workloads and noisy multi-tenant runs remains to be proved on customer hardware." as const;

export interface VerifiedValueSummaryCardProps {
  readonly defaultExpanded?: boolean;
}

export function VerifiedValueSummaryCard({ defaultExpanded = false }: VerifiedValueSummaryCardProps) {
  return (
    <section
      aria-labelledby="verified-value-summary-heading"
      data-verified-value-summary={M459_MILESTONE}
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Verified Value Position · Equivalent-Linear &amp; Tangent Modulus
          </p>
          <h2
            id="verified-value-summary-heading"
            className="text-2xl font-semibold tracking-tight text-[#f3f5f8]"
          >
            Measurable accuracy and ranking gains over both linear and global nonlinear baselines.
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Piecewise secant-modulus modeling calibrated strictly from deterministic{" "}
            <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> runs. Models are promoted
            only where they strictly beat both alternatives, and remain{" "}
            <span className="font-mono text-xs text-amber-200">SIMULATION_ONLY</span> with{" "}
            <span className="font-mono text-xs text-[#f3f5f8]">canOverrideCpuGate: false</span>.
          </p>
        </div>

        <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] tracking-wide text-[#2dd4bf]">
          6 / 6 PROMOTED · M437 AUDIT PASSED
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {VERIFIED_VALUE_HEADLINE_METRICS.map((metric) => (
          <article
            key={metric.id}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#090b0e]/80 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#b6c0ce]">{metric.label}</p>
              <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2 py-0.5 font-mono text-[10px] tracking-wider text-[#2dd4bf]">
                {metric.status}
              </span>
            </div>

            <p className="tabular-mono mt-4 text-3xl font-semibold tracking-tight text-[#f3f5f8]">
              {metric.value}
            </p>

            <div className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3">
              <p className="text-xs leading-relaxed text-[#b6c0ce]">{metric.comparison}</p>
              <p className="font-mono text-[11px] text-[#7b8798]">{metric.source}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-4 py-3 text-xs leading-relaxed text-[#b6c0ce]">
        <span className="font-mono font-medium text-amber-200">Within-family interpolation · </span>
        {INTERPOLATION_SCOPE_NOTE.replace(/^Scope note:s*/, "")}
      </div>

      <details className="calm-disclosure" open={defaultExpanded || undefined}>
        <summary className="flex items-center justify-between gap-4 px-5 py-4 text-sm font-medium text-[#f3f5f8]">
          <span>Inspect 3-way held-out RMSE breakdown &amp; full-catalog rank table</span>
          <span
            aria-hidden="true"
            className="calm-disclosure-chevron font-mono text-xs text-[#7b8798] transition-transform duration-150"
          >
            &#9656;
          </span>
        </summary>

        <div className="space-y-5 border-t border-white/[0.08] px-5 py-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono text-[11px] uppercase tracking-wider text-[#7b8798]">
                  <th className="py-2.5 pr-4 font-normal">Scope (M434)</th>
                  <th className="py-2.5 pr-4 text-right font-normal text-[#2dd4bf]">Equivalent-Linear</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Pure Linear</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Global Nonlinear</th>
                  <th className="py-2.5 pr-4 text-right font-normal">vs. Linear</th>
                  <th className="py-2.5 pr-4 text-right font-normal">vs. Nonlinear</th>
                  <th className="py-2.5 text-right font-normal">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {THREE_WAY_RMSE_SCOPES.map((row) => (
                  <tr key={row.scope} className="text-[#b6c0ce]">
                    <td className="py-2.5 pr-4 font-medium text-[#f3f5f8]">{row.scope}</td>
                    <td className="tabular-mono py-2.5 pr-4 text-right font-semibold text-[#2dd4bf]">
                      {row.equivalentLinear}
                    </td>
                    <td className="tabular-mono py-2.5 pr-4 text-right">{row.pureLinear}</td>
                    <td className="tabular-mono py-2.5 pr-4 text-right">{row.globalNonlinear}</td>
                    <td className="tabular-mono py-2.5 pr-4 text-right text-[#f3f5f8]">{row.vsLinear}</td>
                    <td className="tabular-mono py-2.5 pr-4 text-right text-[#f3f5f8]">{row.vsNonlinear}</td>
                    <td className="py-2.5 text-right">
                      <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2 py-0.5 font-mono text-[10px] text-[#2dd4bf]">
                        {row.verdict}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/[0.06] pt-4 text-xs text-[#b6c0ce] sm:grid-cols-2">
            <div className="rounded-lg border border-white/[0.06] bg-[#090b0e]/60 p-3.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#7b8798]">
                Full-Catalog Strategy Rank (M435)
              </p>
              <p className="mt-1.5 leading-relaxed">
                Secant-modulus reached <span className="tabular-mono font-semibold text-[#2dd4bf]">0.9500</span>{" "}
                Kendall tau-b across the full catalog vs.{" "}
                <span className="tabular-mono text-[#f3f5f8]">0.6333</span> pure linear and{" "}
                <span className="tabular-mono text-[#f3f5f8]">0.8167</span> global nonlinear.
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#090b0e]/60 p-3.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#7b8798]">
                Fail-Closed Tamper Audit (M437)
              </p>
              <p className="mt-1.5 leading-relaxed">
                <span className="tabular-mono font-semibold text-[#f3f5f8]">12 / 12</span> tamper probes
                rejected, <span className="tabular-mono text-[#f3f5f8]">24 / 24</span> calibration training
                SHA-256 hashes exact, and <span className="tabular-mono text-[#f3f5f8]">9 / 12</span>{" "}
                cross-class warm starts promoted (M439).
              </p>
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}

export default VerifiedValueSummaryCard;
