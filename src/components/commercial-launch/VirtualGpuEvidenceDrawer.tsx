/**
 * M460 - Virtual GPU Bottleneck Evidence Drawer (Compute / Silicon First Vertical).
 * Pass 3, PR 3 of 5 in the M448-M467 Commercial Launch Readiness sequence.
 *
 * Calm, collapsed-by-default progressive-disclosure drawer presenting the Virtual GPU
 * bottleneck plane (M413-M418) strictly as added evidence in Proof and Acceptance.
 * Explicitly badged SIMULATION_ONLY · evidenceOnly · canOverrideCpuGate: false.
 */

export const M460_MILESTONE = "M460" as const;

export const VGPU_EVIDENCE_BOUNDARY_BADGES: readonly string[] = Object.freeze([
  "SIMULATION_ONLY",
  "evidenceOnly: true",
  "canOverrideCpuGate: false",
]);

export interface VirtualGpuBottleneckCard {
  readonly milestone: string;
  readonly title: string;
  readonly scope: string;
  readonly detail: string;
}

export const VGPU_BOTTLENECK_MODULES: readonly VirtualGpuBottleneckCard[] = Object.freeze([
  {
    milestone: "M413",
    title: "Canonical Virtual GPU Metric Plane",
    scope: "CELL -> CLUSTER -> GLOBAL",
    detail: "Unified bottleneck schema anchored strictly to verified CPU_LIVE baselines without claiming physical GPU execution.",
  },
  {
    milestone: "M414",
    title: "Virtual Roofline & Arithmetic Intensity",
    scope: "Compute vs. memory knee",
    detail: "Separates compute-bound and memory-bandwidth-bound regimes to expose utilization ceilings prior to hardware commitment.",
  },
  {
    milestone: "M415",
    title: "Virtual KV-Cache & Attention Decode Pressure",
    scope: "54-cell context x batch grid",
    detail: "Models how growing context length and batching shift LLM decode workloads into memory-bandwidth saturation.",
  },
  {
    milestone: "M416",
    title: "Virtual Collective & Fabric Saturation",
    scope: "30-cell all-reduce grid",
    detail: "Quantifies simulated collective communication and coordination overhead across multi-node cluster scale.",
  },
]);

export interface VirtualGpuTrajectoryMetric {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly note: string;
}

export const VGPU_TRAJECTORY_SUMMARY: readonly VirtualGpuTrajectoryMetric[] = Object.freeze([
  {
    id: "v0-v5-value",
    label: "Compounding Top-3 Value (V_0 -> V_5)",
    value: "11.1953 -> 15.6569",
    note: "M418 simulated self() trajectory calibrated from CPU_LIVE",
  },
  {
    id: "vgpu-headroom",
    label: "Simulated Virtual-GPU Headroom",
    value: "0.3639 -> 0.4300",
    note: "SIMULATION_ONLY projection; zero live GPU kernels executed",
  },
  {
    id: "overclaim-guard",
    label: "Overclaim & Gate-Override Rejection",
    value: "31 / 31 blocked",
    note: "M417 fail-closed guard rejects live-GPU & CPU-gate overrides",
  },
]);

export interface VirtualGpuEvidenceDrawerProps {
  readonly defaultOpen?: boolean;
}

export function VirtualGpuEvidenceDrawer({ defaultOpen = false }: VirtualGpuEvidenceDrawerProps) {
  return (
    <section
      aria-label="Virtual GPU bottleneck evidence drawer"
      data-virtual-gpu-evidence-drawer={M460_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c]"
    >
      <details className="calm-disclosure !border-0 !bg-transparent" open={defaultOpen || undefined}>
        <summary className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7b8798]">
                Added Evidence · M413-M418
              </span>
              {VGPU_EVIDENCE_BOUNDARY_BADGES.map((badge) => (
                <span
                  key={badge}
                  className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] tracking-wide text-amber-200"
                >
                  {badge}
                </span>
              ))}
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#f3f5f8]">
              Virtual GPU Bottleneck &amp; Value Trajectory Evidence
            </h2>
            <p className="text-sm leading-relaxed text-[#b6c0ce]">
              Collapsed by default to keep live CPU proof primary. Expand to inspect roofline,
              54-cell KV-cache decode pressure, 30-cell collective saturation, and the V_0 to V_5
              simulated trajectory.
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-lg border border-white/[0.10] bg-[#161c25] px-3 py-1.5 font-mono text-xs text-[#b6c0ce]">
            <span>Inspect evidence</span>
            <span
              aria-hidden="true"
              className="calm-disclosure-chevron text-[11px] text-[#7b8798] transition-transform duration-150"
            >
              &#9656;
            </span>
          </span>
        </summary>

        <div className="space-y-6 border-t border-white/[0.08] px-6 py-6 sm:px-7">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {VGPU_TRAJECTORY_SUMMARY.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-white/[0.08] bg-[#090b0e]/80 p-4"
              >
                <p className="text-xs text-[#7b8798]">{item.label}</p>
                <p className="tabular-mono mt-2 text-lg font-semibold tracking-tight text-[#f3f5f8]">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{item.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {VGPU_BOTTLENECK_MODULES.map((mod) => (
              <article
                key={mod.milestone}
                className="rounded-xl border border-white/[0.08] bg-[#090b0e]/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] tracking-wider text-amber-200">
                    {mod.milestone}
                  </span>
                  <span className="font-mono text-[11px] text-[#7b8798]">{mod.scope}</span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-[#f3f5f8]">{mod.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{mod.detail}</p>
              </article>
            ))}
          </div>

          <p className="rounded-xl border border-white/[0.06] bg-[#090b0e]/60 px-4 py-3 font-mono text-[11px] leading-relaxed text-[#7b8798]">
            Boundary: Virtual GPU results are calibrated projections from deterministic CPU_LIVE
            traces. They surface exclusively as added evidence in Proof and Acceptance, never
            override the CPU verification gate, and do not represent live GPU or hardware execution.
          </p>
        </div>
      </details>
    </section>
  );
}

export default VirtualGpuEvidenceDrawer;
