/**
 * M507 - Generalization & Telemetry Panel (Compute / Silicon First Vertical).
 * Pass 4, PR 2 of 5 in the M491-M510 Production-Grade Extrapolation Closure,
 * Pilot Evaluation Kit, Telemetry & /evaluate UX sequence.
 *
 * Progressive-disclosure panel presenting:
 *   1. Verified within-family accuracy (0.0149 held-out RMSE, 1.0000 held-out tau-b)
 *   2. Honest out-of-range extrapolation disclosure (M449 / M479 NOT_PROMOTED preserved)
 *   3. Horizontal Telemetry / Governance posture (read-only, evidence-only)
 *   4. Links to the read-only Studio APIs
 */

export const M507_MILESTONE = "M507" as const;

export interface GeneralizationMetric {
  readonly id: string;
  readonly milestone: string;
  readonly label: string;
  readonly value: string;
  readonly verdict: "PROMOTED" | "NOT_PROMOTED" | "DISCLOSED";
  readonly detail: string;
}

export const WITHIN_FAMILY_METRICS: readonly GeneralizationMetric[] = Object.freeze([
  {
    id: "m434-rmse",
    milestone: "M434",
    label: "Within-family held-out CPU_LIVE cost RMSE",
    value: "0.0149",
    verdict: "PROMOTED",
    detail: "-91.6% vs. pure linear (0.1777) and -74.6% vs. global nonlinear (0.0587) on held-out probes.",
  },
  {
    id: "m435-rank",
    milestone: "M435",
    label: "Within-family held-out strategy rank (Kendall tau-b)",
    value: "1.0000",
    verdict: "PROMOTED",
    detail: "0/28 rank inversions and a top-1 hit on held-out strategies.",
  },
  {
    id: "m449-shifted",
    milestone: "M449",
    label: "Out-of-distribution shifted workload mix",
    value: "0.0103 RMSE",
    verdict: "PROMOTED",
    detail: "Unseen cross-class workload mixes passed CPU_LIVE verification.",
  },
  {
    id: "m449-jitter",
    milestone: "M449",
    label: "Out-of-distribution bounded CPU jitter",
    value: "0.0181 RMSE",
    verdict: "PROMOTED",
    detail: "Deterministic bounded multi-tenant CPU jitter stayed within the promotion threshold.",
  },
]);

export const EXTRAPOLATION_DISCLOSURES: readonly GeneralizationMetric[] = Object.freeze([
  {
    id: "m449-extrapolated",
    milestone: "M449",
    label: "EXTRAPOLATED_OUT_OF_RANGE (honest non-win)",
    value: "0.3109 RMSE",
    verdict: "NOT_PROMOTED",
    detail:
      "Scales strictly outside the calibrated training range did not pass promotion; preserved verbatim as learning evidence.",
  },
  {
    id: "m479-guard",
    milestone: "M479",
    label: "Bounded out-of-range extrapolation guard",
    value: "0.3028 RMSE",
    verdict: "NOT_PROMOTED",
    detail:
      "Reduced out-of-range RMSE from 0.3109 to 0.3028 (-2.63%) with exact zero interior drift, but did not beat both pure linear (0.1360) and global nonlinear (0.0354); honestly NOT_PROMOTED.",
  },
]);

export interface TelemetryPostureItem {
  readonly id: string;
  readonly title: string;
  readonly posture: string;
  readonly detail: string;
}

export const TELEMETRY_GOVERNANCE_POSTURE: readonly TelemetryPostureItem[] = Object.freeze([
  {
    id: "horizontal",
    title: "Horizontal Telemetry / Governance",
    posture: "READ-ONLY · EVIDENCE-ONLY",
    detail:
      "Telemetry and governance run horizontally across the Compute / Silicon pipeline without adding a new vertical or changing any customer execution path.",
  },
  {
    id: "lineage",
    title: "Cross-plane Merkle lineage",
    posture: "SHA-256 · FAIL-CLOSED",
    detail:
      "Canonical anchors M380, M400, M421, M440, M456, and M481 bind every published result to a replayable provenance chain.",
  },
  {
    id: "drift",
    title: "Drift & regression assurance",
    posture: "ZERO-DRIFT GATES",
    detail:
      "Convergence gates re-verify upstream results and sealed ACV invariants; any tamper or overclaim is rejected fail-closed.",
  },
]);

export interface EvaluateStudioApiEndpoint {
  readonly id: string;
  readonly label: string;
  readonly method: "GET";
  readonly href: string;
  readonly scope: string;
}

export const EVALUATE_READ_ONLY_STUDIO_APIS: readonly EvaluateStudioApiEndpoint[] = Object.freeze([
  {
    id: "aethel-asset-api",
    label: "Aethel Asset Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/aethel-asset",
    scope: "Consolidated asset manifest, M481 lineage root, and honesty boundary.",
  },
  {
    id: "commercial-launch-dossier-api",
    label: "Commercial Launch Dossier API",
    method: "GET",
    href: "/api/v1/orchestrator/commercial-launch-dossier",
    scope: "Read-only Compute / Silicon launch dossier and disclosure ledger.",
  },
  {
    id: "equivalent-linear-api",
    label: "Equivalent-Linear Material Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/equivalent-linear-material",
    scope: "Canonical M440 Merkle root, held-out RMSE, rank tau-b, and tamper audits.",
  },
  {
    id: "experience-evaluation-api",
    label: "Portable Experience Evaluation API",
    method: "GET",
    href: "/api/v1/orchestrator/experience-evaluation",
    scope: "Read-only catalog for the portable accumulated-experience evaluation (M489).",
  },
  {
    id: "experience-reuse-api",
    label: "Experience Reuse API",
    method: "GET",
    href: "/api/v1/orchestrator/experience-reuse",
    scope: "Read-only verified experience reuse evidence.",
  },
  {
    id: "vgpu-trajectory-api",
    label: "Virtual GPU Trajectory Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/virtual-gpu-trajectory",
    scope: "M421 Merkle root and bottleneck evidence; SIMULATION_ONLY, canOverrideCpuGate: false.",
  },
]);

export interface GeneralizationAndTelemetryPanelProps {
  readonly defaultExpanded?: boolean;
}

function verdictClasses(verdict: GeneralizationMetric["verdict"]): string {
  if (verdict === "PROMOTED") {
    return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  }
  if (verdict === "NOT_PROMOTED") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

function MetricRow({ metric }: { readonly metric: GeneralizationMetric }) {
  return (
    <div
      data-generalization-metric={metric.id}
      className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">{metric.milestone}</p>
        <p className="text-sm font-medium text-[#f3f5f8]">{metric.label}</p>
        <p className="text-xs leading-relaxed text-[#b6c0ce]">{metric.detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
        <span className="font-mono text-sm text-[#f3f5f8]">{metric.value}</span>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.08em] ${verdictClasses(metric.verdict)}`}
        >
          {metric.verdict}
        </span>
      </div>
    </div>
  );
}

export function GeneralizationAndTelemetryPanel({
  defaultExpanded = false,
}: GeneralizationAndTelemetryPanelProps) {
  return (
    <section
      aria-label="Generalization Evidence and Telemetry Posture"
      data-generalization-telemetry-panel={M507_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Generalization &amp; Telemetry · Evidence You Can Audit
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Strong within-family accuracy, with the extrapolation gap disclosed
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Within-family held-out results are verified on{" "}
            <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span>. Out-of-range
            extrapolation remains{" "}
            <span className="font-mono text-xs text-amber-300">NOT_PROMOTED</span> and is shown
            openly rather than hidden.
          </p>
        </div>
        <span className="rounded-full border border-white/[0.12] bg-[#090b0e] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
          M434 · M435 · M449 · M479
        </span>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {WITHIN_FAMILY_METRICS.slice(0, 2).map((metric) => (
          <div
            key={metric.id}
            data-generalization-headline={metric.id}
            className="rounded-xl border border-white/[0.08] bg-[#090b0e]/85 p-5"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">{metric.label}</p>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-3xl font-semibold tracking-tight text-[#f3f5f8]">{metric.value}</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.08em] ${verdictClasses(metric.verdict)}`}
              >
                {metric.verdict}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{metric.detail}</p>
          </div>
        ))}
      </div>

      <div
        data-extrapolation-disclosure
        className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-[#f3f5f8]">Out-of-range extrapolation: honest non-win</p>
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-amber-300">
            NOT_PROMOTED
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
          M449 measured <span className="font-mono text-[#f3f5f8]">0.3109</span> RMSE outside the
          calibrated range. The M479 guard improved this to{" "}
          <span className="font-mono text-[#f3f5f8]">0.3028</span> RMSE, but promotion requires
          beating both baselines, so the result stays NOT_PROMOTED and is preserved as learning
          evidence.
        </p>
      </div>

      <details
        open={defaultExpanded}
        className="mt-4 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View all generalization probes and extrapolation disclosures
        </summary>
        <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
          {WITHIN_FAMILY_METRICS.map((metric) => (
            <MetricRow key={metric.id} metric={metric} />
          ))}
          {EXTRAPOLATION_DISCLOSURES.map((metric) => (
            <MetricRow key={metric.id} metric={metric} />
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View horizontal Telemetry / Governance posture
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-3">
          {TELEMETRY_GOVERNANCE_POSTURE.map((item) => (
            <div
              key={item.id}
              data-telemetry-posture={item.id}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#2dd4bf]">{item.posture}</p>
              <p className="mt-1.5 text-sm font-medium text-[#f3f5f8]">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{item.detail}</p>
            </div>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View read-only Studio APIs
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-3">
          {EVALUATE_READ_ONLY_STUDIO_APIS.map((api) => (
            <a
              key={api.id}
              href={api.href}
              className="group rounded-lg border border-white/[0.08] bg-[#11151c] p-3.5 transition-colors hover:border-[#2dd4bf]/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-[#2dd4bf]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#2dd4bf]">
                  {api.method}
                </span>
                <span className="font-mono text-[10px] text-[#7b8798] group-hover:text-[#2dd4bf]">
                  Inspect &rarr;
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-[#f3f5f8]">{api.label}</p>
              <p className="mt-1 break-all font-mono text-[10px] text-[#7b8798]">{api.href}</p>
              <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{api.scope}</p>
            </a>
          ))}
        </div>
      </details>
    </section>
  );
}

export default GeneralizationAndTelemetryPanel;
