/**
 * M527 - Recursive Architecture Explorer (Compute / Silicon First Vertical).
 * Pass 4, PR 2 of 5 in the M511-M530 Shiyan Virtual Silicon Foundry -
 * Blackwell Reference Architecture & Recursive Architecture Builder sequence.
 *
 * Progressive-disclosure executive explorer presenting:
 *   1. The "Machine That Builds the Machine" update rule A_(n+1) = A_n + dA_verified
 *   2. B200-class and GB300 NVL72-class reference-envelope bottleneck modeling
 *      (REFERENCE_ENVELOPE_SIMULATION_ONLY)
 *   3. Honest rollback and non-win disclosures
 *   4. Links to read-only Studio APIs already on main
 *
 * This surface states the foundry contract. It does not publish generation-level
 * benchmark numbers, and it makes no claim that Blackwell, GPU, or physical-chip hardware is live.
 */

export const M527_MILESTONE = "M527" as const;

export const RECURSIVE_UPDATE_RULE = "A(n+1) = A(n) + ΔA_verified" as const;

export interface RecursiveStep {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly detail: string;
}

export const RECURSIVE_STEPS: readonly RecursiveStep[] = Object.freeze([
  {
    id: "genome",
    index: "01",
    title: "Describe A(n)",
    detail:
      "A virtual architecture genome records tile ratio, cache split, KV-cache allocation, fabric weight, and scheduler policy, sealed with SHA-256.",
  },
  {
    id: "propose",
    index: "02",
    title: "Propose ΔA",
    detail:
      "A candidate change is proposed from local sensitivities of the Equivalent-Linear model. A proposal is only a hypothesis.",
  },
  {
    id: "verify",
    index: "03",
    title: "Verify on CPU_LIVE",
    detail:
      "The candidate is checked against CPU_LIVE-calibrated evidence. It becomes ΔA_verified only when the improvement is verified.",
  },
  {
    id: "commit-or-rollback",
    index: "04",
    title: "Commit or roll back",
    detail:
      "A verified change advances A(n+1). An unverified change is rolled back, and the rejected ΔA is kept as learning evidence.",
  },
]);

export interface ReferenceEnvelope {
  readonly id: "b200-class" | "gb300-nvl72-class";
  readonly name: string;
  readonly scale: string;
  readonly mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
  readonly modeledFocus: string;
  readonly boundary: string;
}

export const REFERENCE_ENVELOPES: readonly ReferenceEnvelope[] = Object.freeze([
  {
    id: "b200-class",
    name: "B200-class reference envelope",
    scale: "Single-node reference",
    mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY",
    modeledFocus:
      "Modeled balance between compute, memory movement, and KV-cache pressure for one accelerator node.",
    boundary: "Published reference characteristics only. No B200 hardware is run or measured.",
  },
  {
    id: "gb300-nvl72-class",
    name: "GB300 NVL72-class reference envelope",
    scale: "Rack-scale reference",
    mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY",
    modeledFocus:
      "Modeled balance between node-local memory and rack-scale collective fabric coordination.",
    boundary: "Published reference characteristics only. No GB300 NVL72 hardware is run or measured.",
  },
]);

export interface FoundryDisclosure {
  readonly id: string;
  readonly label: string;
  readonly status: string;
  readonly detail: string;
}

export const FOUNDRY_HONEST_DISCLOSURES: readonly FoundryDisclosure[] = Object.freeze([
  {
    id: "rollback",
    label: "Rejected architecture deltas",
    status: "ROLLED BACK · PRESERVED",
    detail:
      "Any ΔA that fails verification is rolled back to A(n) and preserved as learning evidence rather than discarded.",
  },
  {
    id: "extrapolation",
    label: "Out-of-range extrapolation (M449 / M479)",
    status: "NOT_PROMOTED",
    detail:
      "M479 reached 0.3028 RMSE outside the calibrated range but did not beat both pure linear (0.1360) and global nonlinear (0.0354), so it stays NOT_PROMOTED.",
  },
  {
    id: "reference-only",
    label: "Blackwell reference envelopes",
    status: "SIMULATION_ONLY",
    detail:
      "Reference-envelope modeling is added evidence for proof and acceptance. It is not a live hardware result and cannot override the CPU gate.",
  },
  {
    id: "customer",
    label: "Customer outcomes",
    status: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    detail:
      "No customer savings are claimed. The acquisition gate stays LOCKED (0 of 5) until verified on customer runs.",
  },
]);

export interface FoundryStudioApiEndpoint {
  readonly id: string;
  readonly label: string;
  readonly method: "GET";
  readonly href: string;
  readonly scope: string;
}

export const FOUNDRY_READ_ONLY_STUDIO_APIS: readonly FoundryStudioApiEndpoint[] = Object.freeze([
  {
    id: "aethel-asset-api",
    label: "Aethel Asset Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/aethel-asset",
    scope: "Consolidated asset manifest, M481 lineage root, and honesty boundary.",
  },
  {
    id: "equivalent-linear-api",
    label: "Equivalent-Linear Material Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/equivalent-linear-material",
    scope: "Canonical M440 Merkle root, held-out RMSE, and rank tau-b.",
  },
  {
    id: "vgpu-trajectory-api",
    label: "Virtual GPU Trajectory Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/virtual-gpu-trajectory",
    scope: "M421 Merkle root and modeled bottleneck evidence; SIMULATION_ONLY.",
  },
  {
    id: "multiscale-chip-api",
    label: "Multiscale Chip Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/multiscale-chip-studio",
    scope: "Read-only multiscale virtual chip evidence across CELL, CLUSTER, and GLOBAL scopes.",
  },
  {
    id: "nonlinear-foundry-api",
    label: "Nonlinear Foundry Studio API",
    method: "GET",
    href: "/api/v1/orchestrator/nonlinear-foundry",
    scope: "Read-only nonlinear foundry dynamics evidence; SIMULATION_ONLY.",
  },
  {
    id: "commercial-launch-dossier-api",
    label: "Commercial Launch Dossier API",
    method: "GET",
    href: "/api/v1/orchestrator/commercial-launch-dossier",
    scope: "Read-only Compute / Silicon launch dossier and disclosure ledger.",
  },
]);

export interface RecursiveArchitectureExplorerProps {
  readonly defaultExpanded?: boolean;
}

export function RecursiveArchitectureExplorer({
  defaultExpanded = false,
}: RecursiveArchitectureExplorerProps) {
  return (
    <section
      aria-label="Recursive Architecture Explorer"
      data-recursive-architecture-explorer={M527_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Machine That Builds the Machine · Recursive Architecture
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            An architecture advances only by a verified change
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            The foundry proposes changes to a virtual architecture, verifies each one against{" "}
            <span className="font-mono text-xs text-[#f3f5f8]">CPU_LIVE</span>-calibrated evidence,
            and keeps every rejected change on record.
          </p>
        </div>
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[11px] text-amber-300">
          REFERENCE_ENVELOPE_SIMULATION_ONLY
        </span>
      </div>

      <div
        data-recursive-update-rule
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/85 p-5"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">
          Recursive update rule
        </p>
        <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#f3f5f8]">
          A<sub>n+1</sub> = A<sub>n</sub> + ΔA<sub>verified</sub>
        </p>
        <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
          Written as <span className="font-mono text-[#f3f5f8]">{RECURSIVE_UPDATE_RULE}</span>. The
          subscript <span className="font-mono text-[#f3f5f8]">verified</span> is the gate: an
          unverified delta never enters the next architecture.
        </p>
      </div>

      <ol className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {RECURSIVE_STEPS.map((step) => (
          <li
            key={step.id}
            data-recursive-step={step.id}
            className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
          >
            <span className="font-mono text-[11px] text-[#2dd4bf]">{step.index}</span>
            <h3 className="mt-2 text-base font-medium text-[#f3f5f8]">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{step.detail}</p>
          </li>
        ))}
      </ol>

      <details
        open={defaultExpanded}
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View Blackwell reference envelopes (B200-class, GB300 NVL72-class)
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-2">
          {REFERENCE_ENVELOPES.map((envelope) => (
            <div
              key={envelope.id}
              data-reference-envelope={envelope.id}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#f3f5f8]">{envelope.name}</p>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
                  {envelope.scale}
                </span>
              </div>
              <p className="mt-2 font-mono text-[10px] tracking-[0.08em] text-amber-300">{envelope.mode}</p>
              <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{envelope.modeledFocus}</p>
              <p className="mt-2 border-t border-white/[0.06] pt-2 font-mono text-[11px] leading-relaxed text-[#7b8798]">
                {envelope.boundary}
              </p>
            </div>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View rollback and non-win disclosures
        </summary>
        <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
          {FOUNDRY_HONEST_DISCLOSURES.map((item) => (
            <div
              key={item.id}
              data-foundry-disclosure={item.id}
              className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-[#f3f5f8]">{item.label}</p>
                <p className="text-xs leading-relaxed text-[#b6c0ce]">{item.detail}</p>
              </div>
              <span className="shrink-0 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] tracking-[0.08em] text-amber-300">
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View read-only Studio APIs
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-3">
          {FOUNDRY_READ_ONLY_STUDIO_APIS.map((api) => (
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

export default RecursiveArchitectureExplorer;
