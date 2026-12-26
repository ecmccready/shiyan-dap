/**
 * M483 - Aethel Node Consolidated Asset Overview Card (Compute / Silicon First Vertical).
 * Pass 4, PR 1 of 5 in the M468-M487 Aethel Node Asset Consolidation & Computational Advantage sequence.
 *
 * Calm executive card presenting the consolidated Aethel Node technology asset:
 *   1. Core Verification Protocol (CPU_LIVE deterministic replay & Merkle lineage)
 *   2. Five-Term Value Equation (CELL -> CLUSTER -> GLOBAL compute economics)
 *   3. Consolidated Verified Playbook (M388-M447 equivalent-linear & tangent regimes)
 *   4. Compute / Silicon Stage 1 Pilot & Licensing Structure (read-only posture)
 *
 * Strictly enforces CPU_LIVE / SIMULATION_ONLY / UNMEASURED_UNTIL_CUSTOMER_RUN boundaries.
 */

export const M483_MILESTONE = "M483" as const;

export const AETHEL_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export interface AssetPosturePill {
  readonly id: string;
  readonly label: string;
  readonly tone: "live" | "sim" | "locked";
}

export const AETHEL_ASSET_POSTURE_PILLS: readonly AssetPosturePill[] = Object.freeze([
  { id: "cpu-live", label: "CPU_LIVE · SOLE LIVE SUBSTRATE", tone: "live" },
  { id: "sim-only", label: "SIMULATION_ONLY · canOverrideCpuGate: false", tone: "sim" },
  { id: "unmeasured", label: "UNMEASURED_UNTIL_CUSTOMER_RUN", tone: "locked" },
]);

export interface ConsolidatedAssetPillar {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly posture: string;
  readonly summary: string;
  readonly verifiedAnchor: string;
}

export const CONSOLIDATED_ASSET_PILLARS: readonly ConsolidatedAssetPillar[] = Object.freeze([
  {
    id: "verification-protocol",
    index: "01",
    title: "Core Verification Protocol",
    posture: "CPU_LIVE · FAIL-CLOSED",
    summary:
      "Deterministic CPU_LIVE execution with SHA-256 replay verification, canonical cross-plane Merkle lineage (M380 -> M400 -> M421 -> M440), and fail-closed overclaim and tamper rejection.",
    verifiedAnchor: "31/31 overclaim probes rejected (M417) · 12/12 tamper probes rejected (M437) · 16/16 launch probes rejected (M456)",
  },
  {
    id: "five-term-value",
    index: "02",
    title: "Five-Term Value Accounting",
    posture: "CELL -> CLUSTER -> GLOBAL",
    summary:
      "Separates verified useful computation from Compute, Memory, Network, Coordination, and Overhead so optimization decisions target real bottlenecks rather than theoretical peak throughput.",
    verifiedAnchor: "Canonical formula anchored across Virtual Silicon (M413-M427), Equivalent-Linear (M428-M447), and Commercial Launch (M448-M467)",
  },
  {
    id: "consolidated-playbook",
    index: "03",
    title: "Consolidated Verified Playbook",
    posture: "CPU_LIVE CALIBRATED · SIMULATION_ONLY MODELS",
    summary:
      "Piecewise secant-modulus and local tangent-step regime catalog unifying M388-M447 calibration wins alongside every rollback preserved verbatim as permanent learning evidence.",
    verifiedAnchor: "0.0149 held-out RMSE (-91.6% vs. linear, M434) · 1.0000 held-out Kendall tau-b (M435) · 38/39 tangent steps verified (M436)",
  },
  {
    id: "stage1-pilot-licensing",
    index: "04",
    title: "Compute / Silicon Stage 1 Pilot & Licensing",
    posture: "READ-ONLY · GATE LOCKED (0 OF 5)",
    summary:
      "Structured Compute / Silicon buyer path (Assessment -> Proof -> Acceptance -> Pilot / License) with zero billing writes and strict customer-run measurement gating before any savings claim.",
    verifiedAnchor: "Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · No new verticals added",
  },
]);

export interface AethelAssetOverviewCardProps {
  readonly defaultExpanded?: boolean;
}

function pillClasses(tone: AssetPosturePill["tone"]): string {
  if (tone === "live") {
    return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  }
  if (tone === "sim") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

export function AethelAssetOverviewCard({
  defaultExpanded = false,
}: AethelAssetOverviewCardProps) {
  return (
    <section
      aria-label="Aethel Node Consolidated Technology Asset"
      data-aethel-asset-overview={M483_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Consolidated Technology Asset · Compute / Silicon First Vertical
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            One verifiable asset plane from CPU_LIVE replay to commercial pilot
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Aethel Node consolidates verification protocol, five-term compute economics, regime
            playbook, and Stage 1 pilot posture into a single auditable Compute / Silicon asset.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {AETHEL_ASSET_POSTURE_PILLS.map((pill) => (
            <span
              key={pill.id}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] ${pillClasses(pill.tone)}`}
            >
              {pill.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/85 px-4 py-3.5">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
          Canonical Five-Term Value Equation
        </p>
        <p className="mt-1 font-mono text-xs leading-relaxed text-[#f3f5f8] sm:text-sm">
          {AETHEL_VALUE_EQUATION}
        </p>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {CONSOLIDATED_ASSET_PILLARS.map((pillar) => (
          <article
            key={pillar.id}
            data-asset-pillar={pillar.id}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#2dd4bf]">{pillar.index}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
                  {pillar.posture}
                </span>
              </div>
              <h3 className="text-base font-medium text-[#f3f5f8]">{pillar.title}</h3>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">{pillar.summary}</p>
            </div>
            <p className="mt-4 border-t border-white/[0.06] pt-3 font-mono text-[11px] leading-relaxed text-[#7b8798]">
              {pillar.verifiedAnchor}
            </p>
          </article>
        ))}
      </div>

      <details
        open={defaultExpanded}
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View hardware &amp; commercial entitlement boundaries
        </summary>
        <div className="mt-3 grid gap-3 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce] sm:grid-cols-2">
          <div>
            <p className="font-mono text-[11px] text-[#f3f5f8]">Execution &amp; Hardware Scope</p>
            <p className="mt-1">
              Server CPU (<span className="font-mono text-[#f3f5f8]">CPU_LIVE</span>) is the sole
              live customer execution substrate. Virtual Silicon and equivalent-linear models are{" "}
              <span className="font-mono text-[#f3f5f8]">SIMULATION_ONLY</span> (
              <span className="font-mono text-[#f3f5f8]">canOverrideCpuGate: false</span>). 4D-SCP
              is <span className="font-mono text-[#f3f5f8]">STUB_ONLY</span>; physical chip is{" "}
              <span className="font-mono text-[#f3f5f8]">NOT_ESTABLISHED</span>; physical board
              remains &ldquo;needs real board&rdquo;.
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] text-[#f3f5f8]">Commercial &amp; Savings Gate</p>
            <p className="mt-1">
              Zero GPU, TPU, or physical hardware performance claims are made. Real customer savings
              remain <span className="font-mono text-[#f3f5f8]">UNMEASURED_UNTIL_CUSTOMER_RUN</span>{" "}
              and the acquisition gate stays{" "}
              <span className="font-mono text-[#f3f5f8]">LOCKED (0 of 5)</span> until verified on
              customer hardware.
            </p>
          </div>
        </div>
      </details>
    </section>
  );
}

export default AethelAssetOverviewCard;
