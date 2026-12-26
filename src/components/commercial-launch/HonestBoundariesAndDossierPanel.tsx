/**
 * M461 - Honest Boundaries & Agent Dossier Panel (Compute / Silicon First Vertical).
 * Pass 3, PR 4 of 5 in the M448-M467 Commercial Launch Readiness sequence.
 *
 * Buyer-trust panel surfacing verified non-wins preserved as learning evidence,
 * strict hardware and commercial boundaries (zero live GPU, Blackwell, or physical
 * silicon claims), and read-only Studio API endpoints for agent acquisition handoff.
 */

export const M461_MILESTONE = "M461" as const;

export interface VerifiedNonWinEntry {
  readonly milestone: string;
  readonly component: string;
  readonly finding: string;
  readonly disposition: string;
}

export const VERIFIED_NON_WIN_DISCLOSURES: readonly VerifiedNonWinEntry[] = Object.freeze([
  {
    milestone: "M431",
    component: "Asymptotic Regime Blender",
    finding: "Overshot held-out error on interconnect-network and llm-inference-runtime.",
    disposition: "Kept unpromoted; excluded from headline promotion claim.",
  },
  {
    milestone: "M436",
    component: "Tangent-Step CPU_LIVE Verifier",
    finding: "Rolled back llm-inference-runtime segment 48 -> 64 (predicted +1.2625 vs. live -1.0420).",
    disposition: "Rolled back fail-closed; preserved as permanent learning evidence.",
  },
  {
    milestone: "M438",
    component: "Tangent-Accelerated Recursive self()",
    finding: "Promoted cycles T_1-T_2; rolled back T_3-T_5 when live verification did not improve.",
    disposition: "Only verified improvements retained; rollbacks logged verbatim.",
  },
]);

export interface HardwareBoundaryItem {
  readonly label: string;
  readonly status: string;
  readonly detail: string;
}

export const HARDWARE_AND_COMMERCIAL_BOUNDARIES: readonly HardwareBoundaryItem[] = Object.freeze([
  {
    label: "Live Execution Substrate",
    status: "CPU_LIVE",
    detail: "Server CPU is the sole live customer execution substrate today.",
  },
  {
    label: "GPU / Blackwell / Physical Silicon",
    status: "NOT_AVAILABLE",
    detail: 'Zero live GPU, TPU, Blackwell, or physical silicon performance claims; physical board remains "needs real board".',
  },
  {
    label: "Virtual Silicon & 4D-SCP",
    status: "SIMULATION_ONLY / STUB_ONLY",
    detail: "Virtual Silicon is SIMULATION_ONLY (canOverrideCpuGate: false); 4D-SCP remains STUB_ONLY.",
  },
  {
    label: "Customer Savings & Gate",
    status: "LOCKED (0 of 5)",
    detail: "Real customer dollar savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate is LOCKED (0 of 5).",
  },
]);

export interface ReadOnlyStudioApiLink {
  readonly id: string;
  readonly label: string;
  readonly method: "GET";
  readonly href: string;
  readonly description: string;
}

export const READ_ONLY_STUDIO_APIS: readonly ReadOnlyStudioApiLink[] = Object.freeze([
  {
    id: "vgpu-trajectory",
    label: "Virtual GPU Trajectory Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/virtual-gpu-trajectory",
    description: "Read-only M422 bottleneck plane, V_0 -> V_5 trajectory, and Merkle lineage.",
  },
  {
    id: "equivalent-linear",
    label: "Equivalent-Linear Material Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/equivalent-linear-material",
    description: "Read-only M442 3-way benchmark scores, tangent verification, and tamper audit.",
  },
  {
    id: "commercial-launch",
    label: "Commercial Launch Dossier API",
    method: "GET",
    href: "/api/v1/orchestrator/commercial-launch",
    description: "Read-only Compute/Silicon value position, boundary ledger, and agent handoff bundle.",
  },
]);

export function HonestBoundariesAndDossierPanel() {
  return (
    <section
      aria-labelledby="honest-boundaries-heading"
      data-honest-boundaries-panel={M461_MILESTONE}
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="max-w-2xl space-y-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7b8798]">
          Buyer Trust &amp; Agent-Ready Dossier
        </p>
        <h2
          id="honest-boundaries-heading"
          className="text-2xl font-semibold tracking-tight text-[#f3f5f8]"
        >
          Radical evidence honesty: non-wins disclosed, hardware boundaries enforced.
        </h2>
        <p className="text-sm leading-relaxed text-[#b6c0ce]">
          Every rollback and non-promotion is preserved alongside verified wins so enterprise buyers
          and acquisition agents can inspect the exact scope of what is live today.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#f3f5f8]">Strict Hardware &amp; Commercial Boundaries</h3>
            <span className="rounded-full border border-white/[0.10] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] text-[#b6c0ce]">
              FAIL-CLOSED
            </span>
          </div>
          <ul className="space-y-3">
            {HARDWARE_AND_COMMERCIAL_BOUNDARIES.map((item) => (
              <li
                key={item.label}
                className="rounded-lg border border-white/[0.06] bg-[#11151c]/80 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#f3f5f8]">{item.label}</span>
                  <span className="font-mono text-[11px] text-[#2dd4bf]">{item.status}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{item.detail}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#f3f5f8]">Read-Only Studio &amp; Dossier APIs</h3>
            <span className="rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#2dd4bf]">
              MACHINE-READABLE
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#7b8798]">
            Deterministic JSON endpoints for buyer diligence and automated agent verification.
          </p>
          <ul className="space-y-3">
            {READ_ONLY_STUDIO_APIS.map((api) => (
              <li key={api.id}>
                <a
                  href={api.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-lg border border-white/[0.08] bg-[#11151c]/80 p-3.5 transition-colors hover:border-[#2dd4bf]/40 hover:bg-[#161c25]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#f3f5f8] group-hover:text-[#2dd4bf]">
                      {api.label}
                    </span>
                    <span className="rounded border border-white/[0.10] px-1.5 py-0.5 font-mono text-[10px] text-[#7b8798]">
                      {api.method}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#2dd4bf]">{api.href}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{api.description}</p>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <details className="calm-disclosure">
        <summary className="flex items-center justify-between gap-4 px-5 py-4 text-sm font-medium text-[#f3f5f8]">
          <span>Inspect disclosed non-wins &amp; preserved rollbacks (M431, M436, M438)</span>
          <span
            aria-hidden="true"
            className="calm-disclosure-chevron font-mono text-xs text-[#7b8798] transition-transform duration-150"
          >
            &#9656;
          </span>
        </summary>

        <div className="grid grid-cols-1 gap-3 border-t border-white/[0.08] p-5 md:grid-cols-3">
          {VERIFIED_NON_WIN_DISCLOSURES.map((entry) => (
            <article
              key={entry.milestone}
              className="rounded-xl border border-white/[0.08] bg-[#090b0e]/70 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-amber-200">{entry.milestone}</span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#7b8798]">
                  Disclosed
                </span>
              </div>
              <h3 className="mt-2 text-xs font-semibold text-[#f3f5f8]">{entry.component}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{entry.finding}</p>
              <p className="mt-2 border-t border-white/[0.06] pt-2 text-[11px] text-[#7b8798]">
                {entry.disposition}
              </p>
            </article>
          ))}
        </div>
      </details>
    </section>
  );
}

export default HonestBoundariesAndDossierPanel;
