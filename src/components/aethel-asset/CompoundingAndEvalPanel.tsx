/**
 * M484 - Compounding & Self-Contained Evaluation Panel (Compute / Silicon First Vertical).
 * Pass 4, PR 2 of 5 in the M468-M487 Aethel Node Asset Consolidation & Computational Advantage sequence.
 *
 * Progressive-disclosure executive panel surfacing:
 *   1. Verified compounding progression (Cold Baseline -> Verified Playbook -> Recursive self() -> Cross-Regime Transfer)
 *   2. Headline M434 / M435 / M449 proof metrics including explicit EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED disclosure
 *   3. Self-contained deterministic CPU_LIVE evaluation reproducibility & read-only Studio API links
 */

export const M484_MILESTONE = "M484" as const;

export interface CompoundingStageItem {
  readonly id: string;
  readonly stage: string;
  readonly posture: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly headline: string;
  readonly evidence: string;
}

export const COMPOUNDING_PROGRESSION_STAGES: readonly CompoundingStageItem[] = Object.freeze([
  {
    id: "cold-baseline",
    stage: "01 · Cold Baseline",
    posture: "CPU_LIVE",
    headline: "Pure Linear Cost RMSE 0.1777 · Rank tau-b 0.7857",
    evidence: "Unoptimized M254 CPU_LIVE baseline before regime calibration (3/28 rank inversions, top-1 miss).",
  },
  {
    id: "verified-playbook",
    stage: "02 · Verified Playbook",
    posture: "CPU_LIVE",
    headline: "Secant-Modulus RMSE 0.0149 (-91.6%) · Rank tau-b 1.0000",
    evidence: "M434 & M435 held-out probes across 5/5 scopes PROMOTED (0/28 inversions, memory-hierarchy ~3.5e-13).",
  },
  {
    id: "recursive-self",
    stage: "03 · Recursive self()",
    posture: "CPU_LIVE",
    headline: "38 / 39 Tangent Steps Verified on CPU_LIVE",
    evidence: "M436 accepted 38/39 steps and rolled back llm 48 -> 64 fail-closed; M418 V_0 -> V_5 Value 11.1953 -> 15.6569 (SIMULATION_ONLY).",
  },
  {
    id: "cross-regime-transfer",
    stage: "04 · Cross-Regime Transfer",
    posture: "CPU_LIVE",
    headline: "9 / 12 Cross-Class Warm Starts · 2 / 3 OOD Regimes PROMOTED",
    evidence: "M439 promoted 9/12 warm starts; M449 promoted SHIFTED_WORKLOAD_MIX (0.0103) and BOUNDED_CPU_JITTER (0.0181).",
  },
]);

export interface ProofAndGeneralizationMetric {
  readonly id: string;
  readonly milestone: string;
  readonly label: string;
  readonly value: string;
  readonly verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly detail: string;
}

export const PROOF_AND_GENERALIZATION_METRICS: readonly ProofAndGeneralizationMetric[] = Object.freeze([
  {
    id: "m434-rmse",
    milestone: "M434",
    label: "Held-out CPU_LIVE Cost RMSE",
    value: "0.0149",
    verdict: "PROMOTED",
    detail: "-91.6% vs. pure linear (0.1777) · -74.6% vs. global nonlinear (0.0587) across 20 held-out probes.",
  },
  {
    id: "m435-rank",
    milestone: "M435",
    label: "Held-out Strategy Rank (Kendall tau-b)",
    value: "1.0000",
    verdict: "PROMOTED",
    detail: "0/28 inversions, top-1 hit on held-out strategies; full catalog 0.9500 vs. linear 0.6333.",
  },
  {
    id: "m449-shifted",
    milestone: "M449",
    label: "OOD Shifted Workload Mix (84-probe suite)",
    value: "0.0103 RMSE",
    verdict: "PROMOTED",
    detail: "Composite multi-class mixes with unseen cross-class coupling passed CPU_LIVE verification.",
  },
  {
    id: "m449-jitter",
    milestone: "M449",
    label: "OOD Bounded CPU Jitter (+/-2% to +/-8%)",
    value: "0.0181 RMSE",
    verdict: "PROMOTED",
    detail: "Deterministic bounded multi-tenant CPU jitter remained within promotion threshold.",
  },
  {
    id: "m449-extrapolated",
    milestone: "M449",
    label: "EXTRAPOLATED_OUT_OF_RANGE (Honest Non-Win)",
    value: "0.3109 RMSE",
    verdict: "NOT_PROMOTED",
    detail: "Scales strictly outside [minTrain, maxTrain] did not pass promotion; preserved verbatim in learningEvidence.",
  },
]);

export interface StudioApiEndpoint {
  readonly id: string;
  readonly label: string;
  readonly method: "GET";
  readonly href: string;
  readonly scope: string;
}

export const ASSET_READ_ONLY_STUDIO_APIS: readonly StudioApiEndpoint[] = Object.freeze([
  {
    id: "equivalent-linear-api",
    label: "Equivalent-Linear Material Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/equivalent-linear-material",
    scope: "Canonical M440 Merkle root (24a3535d...), 3-way RMSE, rank tau-b, tangent & tamper audits.",
  },
  {
    id: "vgpu-trajectory-api",
    label: "Virtual GPU Trajectory Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/virtual-gpu-trajectory",
    scope: "Read-only M422 bottleneck plane (SIMULATION_ONLY, canOverrideCpuGate: false) & M421 Merkle root.",
  },
  {
    id: "commercial-launch-api",
    label: "Commercial Launch Orchestrator API",
    method: "GET",
    href: "/api/v1/orchestrator/commercial-launch",
    scope: "Read-only Compute / Silicon launch posture and evidence boundary inspection.",
  },
]);

export interface CompoundingAndEvalPanelProps {
  readonly defaultExpanded?: boolean;
}

export function CompoundingAndEvalPanel({
  defaultExpanded = false,
}: CompoundingAndEvalPanelProps) {
  return (
    <section
      aria-label="Compounding Proof and Self-Contained Evaluation"
      data-compounding-eval-panel={M484_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Compounding Advantage &amp; Reproducible Evaluation
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Verified compounding from cold baseline to cross-regime transfer
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Every promotion is verified against deterministic{" "}
            <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span> replay. Every
            non-win—including out-of-range extrapolation—is disclosed openly rather than hidden.
          </p>
        </div>

        <span className="rounded-full border border-white/[0.12] bg-[#090b0e] px-3 py-1 font-mono text-[11px] text-[#b6c0ce]">
          M434 · M435 · M436 · M449
        </span>
      </div>

      <div className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {COMPOUNDING_PROGRESSION_STAGES.map((item) => (
          <div
            key={item.id}
            data-compounding-stage={item.id}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#2dd4bf]">{item.stage}</span>
                <span className="rounded border border-white/[0.1] bg-[#090b0e] px-1.5 py-0.5 font-mono text-[10px] text-[#b6c0ce]">
                  {item.posture}
                </span>
              </div>
              <p className="text-sm font-medium leading-snug text-[#f3f5f8]">{item.headline}</p>
            </div>
            <p className="mt-3 border-t border-white/[0.06] pt-2.5 text-xs leading-relaxed text-[#7b8798]">
              {item.evidence}
            </p>
          </div>
        ))}
      </div>

      <details
        open={defaultExpanded}
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3.5"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Inspect M434 / M435 / M449 proof metrics &amp; honest EXTRAPOLATED_OUT_OF_RANGE disclosure
        </summary>
        <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
          {PROOF_AND_GENERALIZATION_METRICS.map((row) => {
            const isPromoted = row.verdict === "PROMOTED";
            return (
              <div
                key={row.id}
                data-proof-metric={row.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#11151c] px-4 py-3"
              >
                <div className="max-w-2xl space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-[#2dd4bf]">{row.milestone}</span>
                    <span className="text-sm font-medium text-[#f3f5f8]">{row.label}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#b6c0ce]">{row.detail}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-medium text-[#f3f5f8]">{row.value}</span>
                  <span
                    className={
                      isPromoted
                        ? "rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#2dd4bf]"
                        : "rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] text-amber-300"
                    }
                  >
                    {row.verdict}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </details>

      <details
        open={defaultExpanded}
        className="mt-4 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3.5"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Self-contained evaluation reproducibility &amp; read-only Studio APIs
        </summary>
        <div className="mt-4 space-y-4 border-t border-white/[0.06] pt-4">
          <p className="text-xs leading-relaxed text-[#b6c0ce]">
            Every benchmark and lineage manifest is deterministically replayable on{" "}
            <span className="font-mono text-[#f3f5f8]">CPU_LIVE</span> with SHA-256 digests and
            cross-plane Merkle anchors (<span className="font-mono text-[#f3f5f8]">M380</span>,{" "}
            <span className="font-mono text-[#f3f5f8]">M400</span>,{" "}
            <span className="font-mono text-[#f3f5f8]">M421</span>,{" "}
            <span className="font-mono text-[#f3f5f8]">M440</span>). All endpoints below are
            strictly read-only <span className="font-mono text-[#f3f5f8]">GET</span> routes.
          </p>

          <div className="grid gap-3 md:grid-cols-3">
            {ASSET_READ_ONLY_STUDIO_APIS.map((api) => (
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
                <p className="mt-1 font-mono text-[10px] text-[#7b8798] break-all">{api.href}</p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{api.scope}</p>
              </a>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}

export default CompoundingAndEvalPanel;
