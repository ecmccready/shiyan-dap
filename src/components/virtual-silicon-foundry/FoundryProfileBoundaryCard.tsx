/**
 * M526 - Foundry Profile Boundary Card (Compute / Silicon First Vertical).
 * Pass 4, PR 1 of 5 in the M511-M530 Shiyan Virtual Silicon Foundry -
 * Blackwell Reference Architecture & Recursive Architecture Builder sequence.
 *
 * Calm executive card that separates the three foundry profiles:
 *   Profile A - CPU_LIVE sole live execution substrate
 *   Profile B - SIMULATION_ONLY Virtual Silicon and Blackwell reference envelopes
 *   Profile C - NOT_ESTABLISHED future physical silicon ("needs real board")
 *
 * Presents the multiscale five-term Value equation (CELL -> CLUSTER -> GLOBAL)
 * and the strict evidenceOnly: true / canOverrideCpuGate: false boundary.
 */

export const M526_MILESTONE = "M526" as const;

export const FOUNDRY_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export interface FoundryBoundaryBadge {
  readonly id: string;
  readonly label: string;
  readonly tone: "live" | "sim" | "future";
}

export const FOUNDRY_BOUNDARY_BADGES: readonly FoundryBoundaryBadge[] = Object.freeze([
  { id: "evidence-only", label: "evidenceOnly: true", tone: "live" },
  { id: "no-override", label: "canOverrideCpuGate: false", tone: "sim" },
  { id: "gpu-tpu", label: "GPU/TPU NOT_AVAILABLE", tone: "future" },
  { id: "board", label: 'Physical board remains "needs real board"', tone: "future" },
]);

export interface FoundryProfile {
  readonly id: "profile-a" | "profile-b" | "profile-c";
  readonly letter: "A" | "B" | "C";
  readonly name: string;
  readonly status: "CPU_LIVE" | "SIMULATION_ONLY" | "NOT_ESTABLISHED";
  readonly headline: string;
  readonly summary: string;
  readonly guarantees: readonly string[];
}

export const FOUNDRY_PROFILES: readonly FoundryProfile[] = Object.freeze([
  {
    id: "profile-a",
    letter: "A",
    name: "Profile A · Live Execution",
    status: "CPU_LIVE",
    headline: "CPU_LIVE is the sole live execution substrate",
    summary:
      "Every customer-facing result is measured, replayed, and verified on CPU_LIVE with SHA-256 exact replay. Nothing in the foundry can replace or override this gate.",
    guarantees: [
      "Deterministic CPU_LIVE replay with SHA-256 receipts",
      "Held-out within-family cost RMSE 0.0149 · rank tau-b 1.0000",
      "Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN",
    ],
  },
  {
    id: "profile-b",
    letter: "B",
    name: "Profile B · Virtual Silicon",
    status: "SIMULATION_ONLY",
    headline: "Virtual Silicon and Blackwell reference envelopes",
    summary:
      "B200-class and GB300 NVL72-class architectures are used only as published reference envelopes for modeled bottleneck reasoning. No Blackwell or GPU hardware is run, and modeled results are added evidence only.",
    guarantees: [
      "REFERENCE_ENVELOPE_SIMULATION_ONLY",
      "Modeled bottlenecks never count as live hardware results",
      "Added evidence in proof and acceptance; cannot override the CPU gate",
    ],
  },
  {
    id: "profile-c",
    letter: "C",
    name: "Profile C · Physical Silicon",
    status: "NOT_ESTABLISHED",
    headline: "Future physical silicon, not yet established",
    summary:
      "Physical chip claims stay deferred until backed by real hardware validation. Physical board remains \"needs real board\".",
    guarantees: [
      "Physical chip NOT_ESTABLISHED",
      "4D-SCP STUB_ONLY",
      "Acquisition gate LOCKED (0 of 5)",
    ],
  },
]);

export interface MultiscaleValueScope {
  readonly id: "cell" | "cluster" | "global";
  readonly scope: "CELL" | "CLUSTER" | "GLOBAL";
  readonly question: string;
  readonly accounting: string;
}

export const MULTISCALE_VALUE_SCOPES: readonly MultiscaleValueScope[] = Object.freeze([
  {
    id: "cell",
    scope: "CELL",
    question: "Is each unit of work verified and useful?",
    accounting: "Compute and memory terms for a single workload cell, measured on CPU_LIVE.",
  },
  {
    id: "cluster",
    scope: "CLUSTER",
    question: "Does coordination waste grow as cells are composed?",
    accounting: "Adds network and coordination terms across a cluster of cells.",
  },
  {
    id: "global",
    scope: "GLOBAL",
    question: "Does the same accounting hold across the whole deployment?",
    accounting: "Rolls all five terms up, including overhead, with the same Value definition.",
  },
]);

export interface FoundryProfileBoundaryCardProps {
  readonly defaultExpanded?: boolean;
}

function badgeClasses(tone: FoundryBoundaryBadge["tone"]): string {
  if (tone === "live") {
    return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  }
  if (tone === "sim") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

function statusClasses(status: FoundryProfile["status"]): string {
  if (status === "CPU_LIVE") {
    return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  }
  if (status === "SIMULATION_ONLY") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

export function FoundryProfileBoundaryCard({
  defaultExpanded = false,
}: FoundryProfileBoundaryCardProps) {
  return (
    <section
      aria-label="Virtual Silicon Foundry Profile A, B, and C Boundary"
      data-foundry-profile-boundary-card={M526_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Shiyan Virtual Silicon Foundry · Profile Boundary
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Three profiles, kept strictly separate
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Live execution, simulated reference modeling, and future physical silicon are shown as
            distinct profiles so a modeled result can never be read as a hardware result.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FOUNDRY_BOUNDARY_BADGES.map((badge) => (
            <span
              key={badge.id}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] ${badgeClasses(badge.tone)}`}
            >
              {badge.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {FOUNDRY_PROFILES.map((profile) => (
          <article
            key={profile.id}
            data-foundry-profile={profile.id}
            className="flex flex-col rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#2dd4bf]">PROFILE {profile.letter}</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.08em] ${statusClasses(profile.status)}`}
              >
                {profile.status}
              </span>
            </div>
            <h3 className="mt-3 text-base font-medium text-[#f3f5f8]">{profile.headline}</h3>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              {profile.name}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#b6c0ce]">{profile.summary}</p>
            <ul className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3">
              {profile.guarantees.map((item) => (
                <li key={item} className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
                  {item}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div
        data-foundry-value-equation
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/85 p-5"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">
          Multiscale five-term Value · CELL → CLUSTER → GLOBAL
        </p>
        <p className="mt-2 font-mono text-sm leading-relaxed text-[#f3f5f8] sm:text-base">
          {FOUNDRY_VALUE_EQUATION}
        </p>
      </div>

      <details
        open={defaultExpanded}
        className="mt-4 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View multiscale Value scopes (CELL, CLUSTER, GLOBAL)
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-3">
          {MULTISCALE_VALUE_SCOPES.map((scope) => (
            <div
              key={scope.id}
              data-multiscale-scope={scope.id}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#2dd4bf]">{scope.scope}</p>
              <p className="mt-1.5 text-sm font-medium text-[#f3f5f8]">{scope.question}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{scope.accounting}</p>
            </div>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View why the profiles cannot be merged
        </summary>
        <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          Profile B reference envelopes describe how a modeled architecture would shift bottlenecks.
          They are <span className="font-mono text-[#f3f5f8]">SIMULATION_ONLY</span>, carry{" "}
          <span className="font-mono text-[#f3f5f8]">evidenceOnly: true</span>, and hold{" "}
          <span className="font-mono text-[#f3f5f8]">canOverrideCpuGate: false</span>. Profile C
          remains <span className="font-mono text-[#f3f5f8]">NOT_ESTABLISHED</span>. Only Profile A{" "}
          <span className="font-mono text-[#f3f5f8]">CPU_LIVE</span> results are live customer
          execution evidence. Physical board remains &ldquo;needs real board&rdquo;.
        </p>
      </details>
    </section>
  );
}

export default FoundryProfileBoundaryCard;
