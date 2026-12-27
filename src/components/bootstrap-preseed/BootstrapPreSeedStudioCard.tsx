/**
 * M542 - Bootstrap -> Pre-Seed Studio Card (Compute / Silicon First Vertical).
 * Pass 3, PR 2 of 5 in the M531-M546 Compute / Silicon First-Vertical Shoring-Up,
 * Bootstrap -> Pre-Seed Commercial Trajectory & README sequence.
 *
 * Calm executive card presenting the Bootstrap -> Pre-Seed commercial trajectory:
 *   - VERIFIED_NOW: CPU_LIVE compounding proof, standalone outside evaluator,
 *     Merkle proof chain, Virtual Silicon Foundry (SIMULATION_ONLY).
 *   - GATED_ON_CUSTOMER_RUN: repeatable independently verified net compute
 *     improvement and Stage-1 license conversion.
 *   - IP / licensing boundary: billingWritesEnabled: false, read-only.
 *   - Explicit Profile A / B / C honesty footer.
 *
 * Static, server-safe, progressive disclosure for technical diligence details.
 */

export const M542_MILESTONE = "M542" as const;

export type PreSeedEvidenceStatus = "VERIFIED_NOW" | "GATED_ON_CUSTOMER_RUN" | "NOT_ESTABLISHED";

export interface PreSeedPosturePill {
  readonly id: string;
  readonly label: string;
  readonly tone: "live" | "sim" | "locked";
}

export const PRESEED_POSTURE_PILLS: readonly PreSeedPosturePill[] = Object.freeze([
  { id: "cpu-live", label: "CPU_LIVE \u00b7 SOLE LIVE SUBSTRATE", tone: "live" },
  { id: "sim-only", label: "VIRTUAL SILICON SIMULATION_ONLY", tone: "sim" },
  { id: "billing", label: "billingWritesEnabled: false", tone: "locked" },
  { id: "gate", label: "ACQUISITION GATE LOCKED (0 OF 5)", tone: "locked" },
]);

export interface PreSeedTrajectoryStage {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly question: string;
  readonly summary: string;
  readonly status: PreSeedEvidenceStatus;
}

export const PRESEED_TRAJECTORY_STAGES: readonly PreSeedTrajectoryStage[] = Object.freeze([
  {
    id: "asset-consolidation",
    index: "01",
    title: "Asset consolidation",
    question: "What has been built, and where does it live?",
    summary:
      "One Compute / Silicon technology asset: five-term Value accounting, the CPU_LIVE evaluation path, and the Studio surfaces that present it.",
    status: "VERIFIED_NOW",
  },
  {
    id: "self-contained-evaluation",
    index: "02",
    title: "Self-contained evaluation",
    question: "Can an outside evaluator check it without us?",
    summary:
      "A deterministic CPU_LIVE evaluation with a portable SHA-256 / Merkle receipt that replays identically, runnable outside this repository.",
    status: "VERIFIED_NOW",
  },
  {
    id: "compounding-proof",
    index: "03",
    title: "Compounding proof",
    question: "Does verified experience carry forward?",
    summary:
      "Persisted verified experience is compared against a cold start on CPU_LIVE, and every non-win stays disclosed beside the wins.",
    status: "VERIFIED_NOW",
  },
  {
    id: "ip-licensing-foundation",
    index: "04",
    title: "IP and licensing foundation",
    question: "What would a Stage-1 license cover?",
    summary:
      "A read-only licensing boundary for Stage-1 Compute / Silicon conversion. No billing writes occur, and conversion waits for a customer run.",
    status: "GATED_ON_CUSTOMER_RUN",
  },
]);

export interface PreSeedEvidenceItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly status: PreSeedEvidenceStatus;
}

export const PRESEED_VERIFIED_NOW: readonly PreSeedEvidenceItem[] = Object.freeze([
  {
    id: "compounding-proof",
    title: "CPU_LIVE compounding proof",
    detail:
      "Cold Start vs. Persisted Experience measured on CPU_LIVE, with a SHA-256 verifiable receipt (M488\u2013M490).",
    status: "VERIFIED_NOW",
  },
  {
    id: "outside-evaluator",
    title: "Standalone outside evaluator",
    detail:
      "Self-contained deterministic CPU_LIVE evaluation runner and portable receipt replay (M474\u2013M476), checkable by an independent auditor.",
    status: "VERIFIED_NOW",
  },
  {
    id: "merkle-chain",
    title: "Merkle proof chain",
    detail:
      "Hash-linked lineage across the launch, asset, and foundry milestones, with inclusion proofs that fail closed on tamper.",
    status: "VERIFIED_NOW",
  },
  {
    id: "virtual-silicon-foundry",
    title: "Virtual Silicon Foundry",
    detail:
      "Blackwell reference architecture envelopes and the recursive builder A(n+1) = A(n) + verified delta, held as SIMULATION_ONLY added evidence.",
    status: "VERIFIED_NOW",
  },
]);

export const PRESEED_GATED_ON_CUSTOMER_RUN: readonly PreSeedEvidenceItem[] = Object.freeze([
  {
    id: "net-compute-improvement",
    title: "Repeatable, independently verified net compute improvement",
    detail:
      "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN until a customer run shows a repeatable net improvement that an independent party verifies.",
    status: "GATED_ON_CUSTOMER_RUN",
  },
  {
    id: "stage-1-license",
    title: "Stage-1 license conversion",
    detail:
      "A Stage-1 Compute / Silicon license follows customer-run acceptance. The acquisition gate stays LOCKED (0 of 5) until then.",
    status: "GATED_ON_CUSTOMER_RUN",
  },
]);

export interface PreSeedProfile {
  readonly id: "profile-a" | "profile-b" | "profile-c";
  readonly name: string;
  readonly status: "CPU_LIVE" | "SIMULATION_ONLY" | "NOT_ESTABLISHED";
  readonly meaning: string;
}

export const PRESEED_PROFILES: readonly PreSeedProfile[] = Object.freeze([
  {
    id: "profile-a",
    name: "Profile A",
    status: "CPU_LIVE",
    meaning: "Live customer execution on CPU. The only source of live evidence.",
  },
  {
    id: "profile-b",
    name: "Profile B",
    status: "SIMULATION_ONLY",
    meaning: "Virtual Silicon and Blackwell reference envelopes. Added evidence only; cannot override the CPU gate.",
  },
  {
    id: "profile-c",
    name: "Profile C",
    status: "NOT_ESTABLISHED",
    meaning: 'Physical chip and physical board. Physical board remains "needs real board".',
  },
]);

export const PRESEED_HONESTY_FOOTER =
  'Profile A CPU_LIVE \u00b7 Profile B SIMULATION_ONLY (canOverrideCpuGate: false) \u00b7 Profile C NOT_ESTABLISHED \u00b7 CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 billingWritesEnabled: false \u00b7 Physical board remains "needs real board".' as const;

export interface BootstrapPreSeedStudioCardProps {
  readonly defaultExpanded?: boolean;
}

function pillClasses(tone: PreSeedPosturePill["tone"]): string {
  if (tone === "live") return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (tone === "sim") return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

function statusClasses(status: PreSeedEvidenceStatus): string {
  if (status === "VERIFIED_NOW") return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (status === "GATED_ON_CUSTOMER_RUN") return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

function EvidenceList({ items }: { readonly items: readonly PreSeedEvidenceItem[] }) {
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.id}
          data-preseed-evidence={item.id}
          data-preseed-status={item.status}
          className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-medium text-[#f3f5f8]">{item.title}</h4>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.06em] ${statusClasses(item.status)}`}
            >
              {item.status}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}

export function BootstrapPreSeedStudioCard({ defaultExpanded = false }: BootstrapPreSeedStudioCardProps) {
  return (
    <section
      aria-label="Bootstrap to Pre-Seed commercial trajectory"
      data-bootstrap-preseed-studio-card={M542_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Bootstrap → Pre-Seed · Compute / Silicon First Vertical
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            From a verified compute asset to a pre-seed diligence case
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            The trajectory consolidates the Compute / Silicon asset, keeps evaluation self-contained,
            compounds verified proof, and sets a read-only IP and licensing foundation. What is verified
            today is shown separately from what still depends on a customer run.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESEED_POSTURE_PILLS.map((pill) => (
            <span
              key={pill.id}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] ${pillClasses(pill.tone)}`}
            >
              {pill.label}
            </span>
          ))}
        </div>
      </div>

      <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PRESEED_TRAJECTORY_STAGES.map((stage) => (
          <li
            key={stage.id}
            data-preseed-stage={stage.id}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#2dd4bf]">{stage.index}</span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[9px] tracking-[0.06em] ${statusClasses(stage.status)}`}
                >
                  {stage.status}
                </span>
              </div>
              <h3 className="text-base font-medium text-[#f3f5f8]">{stage.title}</h3>
              <p className="text-xs italic leading-relaxed text-[#7b8798]">{stage.question}</p>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">{stage.summary}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-8">
        <h3 className="text-sm font-medium text-[#f3f5f8]">Verified now</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#7b8798]">
          Evidence that exists today and can be replayed independently.
        </p>
        <EvidenceList items={PRESEED_VERIFIED_NOW} />
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-medium text-[#f3f5f8]">Gated on a customer run</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#7b8798]">
          Commercial outcomes that are not claimed until a customer run verifies them.
        </p>
        <EvidenceList items={PRESEED_GATED_ON_CUSTOMER_RUN} />
      </div>

      <details
        open={defaultExpanded}
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View the IP and licensing boundary
        </summary>
        <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          The licensing foundation is read-only diligence material. It records{" "}
          <span className="font-mono text-[#f3f5f8]">billingWritesEnabled: false</span>, performs no
          billing writes, and does not create a license. Stage-1 conversion stays{" "}
          <span className="font-mono text-[#f3f5f8]">GATED_ON_CUSTOMER_RUN</span>.
        </p>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View Profile A / B / C separation
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 md:grid-cols-3">
          {PRESEED_PROFILES.map((profile) => (
            <div
              key={profile.id}
              data-preseed-profile={profile.id}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#2dd4bf]">{profile.name}</p>
              <p className="mt-1.5 font-mono text-xs text-[#f3f5f8]">{profile.status}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{profile.meaning}</p>
            </div>
          ))}
        </div>
      </details>

      <footer
        aria-label="Profile A/B/C honesty boundary"
        data-preseed-honesty-footer
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{PRESEED_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default BootstrapPreSeedStudioCard;
