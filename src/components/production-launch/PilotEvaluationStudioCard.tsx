/**
 * M506 - Pilot Evaluation Studio Card (Compute / Silicon First Vertical).
 * Pass 4, PR 1 of 5 in the M491-M510 Production-Grade Extrapolation Closure,
 * Pilot Evaluation Kit, Telemetry & /evaluate UX sequence.
 *
 * Calm executive card guiding Compute / Silicon buyers through the self-contained
 * CPU_LIVE evaluation path:
 *   Assessment -> Proof Pilot -> Acceptance Gate -> Commercial License
 *
 * Surfaces portable SHA-256 / Merkle receipts (M474-M476, M488-M490) and keeps
 * customer savings UNMEASURED_UNTIL_CUSTOMER_RUN with the acquisition gate
 * LOCKED (0 of 5).
 */

export const M506_MILESTONE = "M506" as const;

export interface PilotPosturePill {
  readonly id: string;
  readonly label: string;
  readonly tone: "live" | "sim" | "locked";
}

export const PILOT_POSTURE_PILLS: readonly PilotPosturePill[] = Object.freeze([
  { id: "cpu-live", label: "CPU_LIVE · SOLE LIVE SUBSTRATE", tone: "live" },
  { id: "sim-only", label: "SIMULATION_ONLY · canOverrideCpuGate: false", tone: "sim" },
  { id: "unmeasured", label: "UNMEASURED_UNTIL_CUSTOMER_RUN", tone: "locked" },
  { id: "gate", label: "ACQUISITION GATE LOCKED (0 OF 5)", tone: "locked" },
]);

export interface PilotJourneyStage {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly buyerQuestion: string;
  readonly outcome: string;
  readonly evidence: string;
}

export const PILOT_JOURNEY_STAGES: readonly PilotJourneyStage[] = Object.freeze([
  {
    id: "assessment",
    index: "01",
    title: "Assessment",
    buyerQuestion: "Which workloads and cost terms matter for this deployment?",
    outcome:
      "Scope the Compute / Silicon workload mix and agree on the five-term Value accounting before any run.",
    evidence:
      "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)",
  },
  {
    id: "proof-pilot",
    index: "02",
    title: "Proof Pilot",
    buyerQuestion: "Can the evaluation be reproduced independently?",
    outcome:
      "Run the self-contained deterministic CPU_LIVE evaluation on the agreed workload pack and keep the receipt.",
    evidence: "Deterministic CPU_LIVE evaluation runner (M474) · held-out RMSE 0.0149 · tau-b 1.0000",
  },
  {
    id: "acceptance-gate",
    index: "03",
    title: "Acceptance Gate",
    buyerQuestion: "Does the receipt verify, and are non-wins disclosed?",
    outcome:
      "Replay the SHA-256 / Merkle receipt, confirm exact replay, and review every preserved non-win before acceptance.",
    evidence: "Portable proof receipt & replay verifier (M475) · independent auditor verifier (M476)",
  },
  {
    id: "commercial-license",
    index: "04",
    title: "Commercial License",
    buyerQuestion: "What is licensed, and what remains unmeasured?",
    outcome:
      "Move to a Stage 1 Compute / Silicon license only after customer-run acceptance. No billing writes occur on this surface.",
    evidence: "Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5)",
  },
]);

export interface PortableReceiptAnchor {
  readonly id: string;
  readonly milestone: string;
  readonly title: string;
  readonly detail: string;
}

export const PORTABLE_RECEIPT_ANCHORS: readonly PortableReceiptAnchor[] = Object.freeze([
  {
    id: "m474-runner",
    milestone: "M474",
    title: "Deterministic CPU_LIVE evaluation runner",
    detail: "Self-contained evaluation with no external service dependency; identical inputs replay identically.",
  },
  {
    id: "m475-receipt",
    milestone: "M475",
    title: "Portable SHA-256 + Merkle proof receipt",
    detail: "8/8 inclusion proofs verified with exactReplayMatch: true on replay.",
  },
  {
    id: "m476-auditor",
    milestone: "M476",
    title: "Independent auditor & acquisition-agent verifier",
    detail: "VERIFIED_AUDIT_PASS on 5/5 checks; tampered or overclaiming receipts fail closed.",
  },
  {
    id: "m488-m490-experience",
    milestone: "M488–M490",
    title: "Portable accumulated-experience evaluation",
    detail:
      "Cold Start vs. Persisted Experience on CPU_LIVE with a SHA-256 verifiable receipt, available as a standalone outside-the-repository evaluator.",
  },
]);

export interface PilotEvaluationStudioCardProps {
  readonly defaultExpanded?: boolean;
}

function pillClasses(tone: PilotPosturePill["tone"]): string {
  if (tone === "live") {
    return "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  }
  if (tone === "sim") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  return "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";
}

export function PilotEvaluationStudioCard({
  defaultExpanded = false,
}: PilotEvaluationStudioCardProps) {
  return (
    <section
      aria-label="Compute / Silicon Pilot Evaluation"
      data-pilot-evaluation-studio-card={M506_MILESTONE}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Pilot Evaluation · Compute / Silicon First Vertical
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Evaluate Aethel Node yourself, on CPU_LIVE, with a receipt you can replay
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            A self-contained evaluation path for Compute / Silicon buyers and independent auditors.
            Each stage produces evidence that can be checked without trusting a dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PILOT_POSTURE_PILLS.map((pill) => (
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
        {PILOT_JOURNEY_STAGES.map((stage) => (
          <li
            key={stage.id}
            data-pilot-stage={stage.id}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#2dd4bf]">{stage.index}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
                  CPU_LIVE
                </span>
              </div>
              <h3 className="text-base font-medium text-[#f3f5f8]">{stage.title}</h3>
              <p className="text-xs italic leading-relaxed text-[#7b8798]">{stage.buyerQuestion}</p>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">{stage.outcome}</p>
            </div>
            <p className="mt-4 border-t border-white/[0.06] pt-3 font-mono text-[11px] leading-relaxed text-[#7b8798]">
              {stage.evidence}
            </p>
          </li>
        ))}
      </ol>

      <details
        open={defaultExpanded}
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3"
      >
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View portable receipt anchors (M474–M476, M488–M490)
        </summary>
        <div className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
          {PORTABLE_RECEIPT_ANCHORS.map((anchor) => (
            <div
              key={anchor.id}
              data-receipt-anchor={anchor.id}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#2dd4bf]">
                {anchor.milestone}
              </p>
              <p className="mt-1.5 text-sm font-medium text-[#f3f5f8]">{anchor.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{anchor.detail}</p>
            </div>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View commercial measurement boundaries
        </summary>
        <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          Evaluation receipts measure reproducible{" "}
          <span className="font-mono text-[#f3f5f8]">CPU_LIVE</span> computation on the evaluation
          pack. They are not customer outcomes: real customer savings remain{" "}
          <span className="font-mono text-[#f3f5f8]">UNMEASURED_UNTIL_CUSTOMER_RUN</span>, and the
          acquisition gate stays <span className="font-mono text-[#f3f5f8]">LOCKED (0 of 5)</span>{" "}
          until verified on customer hardware. Virtual Silicon stays{" "}
          <span className="font-mono text-[#f3f5f8]">SIMULATION_ONLY</span> and cannot override the
          CPU gate. Physical board remains &ldquo;needs real board&rdquo;.
        </p>
      </details>
    </section>
  );
}

export default PilotEvaluationStudioCard;
