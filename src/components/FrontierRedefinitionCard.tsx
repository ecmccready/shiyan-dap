import Link from "next/link";
import { buildM643FrontierRedefinitionResponse } from "@/lib/frontier-redefinition/m643-frontier-redefinition-payload";

/**
 * M643 - Calm Frontier Redefinition Executive Studio Card.
 *
 * Designed for a premium compute product aesthetic rather than a cluttered
 * engineering dashboard: clear strategic trajectory, three standing rules,
 * honest CPU_LIVE vs SIMULATION_ONLY full-system economics, and sealed Merkle verification.
 */

export interface FrontierRedefinitionCardView {
  readonly milestone: "M643";
  readonly equation: string;
  readonly ledgerStatus: string;
  readonly merkleRootShort: string;
  readonly merkleRootFull: string;
  readonly payloadSha256Short: string;
  readonly payloadSha256Full: string;
  readonly trajectory: readonly string[];
  readonly standingRules: readonly {
    readonly number: number;
    readonly title: string;
    readonly statement: string;
  }[];
  readonly cpuAmortization: {
    readonly substrate: "MODELED";
    readonly evidenceClass: "MODELED";
    readonly claimStatus: "UNPROVEN";
    readonly liveHardwareMeasured: false;
    readonly n1Verdict: string;
    readonly n1NetAdvantagePct: number;
    readonly breakEvenNStar: number | null;
    readonly n10Verdict: string;
    readonly n10NetAdvantagePct: number;
  };
  readonly multiscaleEnvelope: readonly {
    readonly scale: string;
    readonly valueRatio: number;
    readonly totalCostUnits: number;
    readonly verifiedUsefulUnits: number;
  }[];
  readonly pillars: readonly string[];
  readonly probeSummary: {
    readonly m640: string;
    readonly m641: string;
    readonly m642: string;
  };
  readonly customerSavingsStatus: string;
}

export function buildFrontierRedefinitionCardView(): FrontierRedefinitionCardView {
  const payload = buildM643FrontierRedefinitionResponse(null);
  const delta = payload.delta!;
  const economics = payload.economics!;
  const ledger = payload.ledger!;
  const summary = payload.summary!;

  return {
    milestone: "M643",
    equation: "A_{n+1} = A_n + Δ_frontier",
    ledgerStatus: ledger.status,
    merkleRootShort: ledger.frontierRedefinitionMerkleRoot.slice(0, 12) + "…",
    merkleRootFull: ledger.frontierRedefinitionMerkleRoot,
    payloadSha256Short: payload.payloadSha256.slice(0, 12) + "…",
    payloadSha256Full: payload.payloadSha256,
    trajectory: [
      "Frontier",
      "Autonomous",
      "Computational advantage",
      "Proprietary infrastructure",
      "Enterprise scale",
    ],
    standingRules: delta.standingRules.map((r) => ({
      number: r.number,
      title: r.title,
      statement: r.statement,
    })),
    cpuAmortization: {
      substrate: economics.cpuAmortization.substrate,
      evidenceClass: economics.cpuAmortization.evidenceClass,
      claimStatus: economics.cpuAmortization.claimStatus,
      liveHardwareMeasured: economics.cpuAmortization.liveHardwareMeasured,
      n1Verdict: economics.cpuAmortization.singleRunN1.verdict,
      n1NetAdvantagePct: economics.cpuAmortization.singleRunN1.netAdvantagePct,
      breakEvenNStar: economics.cpuAmortization.breakEvenRunsNStar,
      n10Verdict: economics.cpuAmortization.tenRunN10.verdict,
      n10NetAdvantagePct: economics.cpuAmortization.tenRunN10.netAdvantagePct,
    },
    multiscaleEnvelope: economics.multiscaleEnvelope.map((p) => ({
      scale: p.scale,
      valueRatio: p.fullSystemValueRatio,
      totalCostUnits: p.totalSystemCostUnits,
      verifiedUsefulUnits: p.verifiedUsefulComputationUnits,
    })),
    pillars: economics.pillars,
    probeSummary: {
      m640: summary.m640AdversarialRejected,
      m641: summary.m641AdversarialRejected,
      m642: summary.m642TamperRejected,
    },
    customerSavingsStatus: economics.customerSavingsStatus,
  };
}

export function FrontierRedefinitionCard() {
  const view = buildFrontierRedefinitionCardView();

  return (
    <section
      aria-label="Frontier Redefinition Architecture and Verification"
      data-frontier-redefinition-card={view.milestone}
      className="space-y-8"
    >
      {/* 1. Strategic Trajectory & Iteration Law */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Iteration Law · {view.equation}
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#f3f5f8]">
              Every iteration adds capability, improves capability, or removes a constraint.
            </h2>
          </div>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            {view.ledgerStatus}
          </span>
        </div>

        <ol className="mt-6 grid gap-3 sm:grid-cols-5">
          {view.trajectory.map((step, idx) => (
            <li
              key={step}
              className="rounded-xl border border-white/[0.08] bg-[#161c25] px-4 py-3"
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7b8798]">
                Stage 0{idx + 1}
              </span>
              <p className="mt-1 text-sm font-medium text-[#f3f5f8]">{step}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* 2. Three Standing Development Rules */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
          Enforced Programmatically · M640
        </p>
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#f3f5f8]">
          Three standing development rules
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {view.standingRules.map((rule) => (
            <article
              key={rule.number}
              className="rounded-xl border border-white/[0.08] bg-[#161c25] p-5"
            >
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
                Rule 0{rule.number}
              </span>
              <h3 className="mt-2 text-base font-medium text-[#f3f5f8]">{rule.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{rule.statement}</p>
            </article>
          ))}
        </div>
      </div>

      {/* 3. Competitive Advantage vs Conformity: CPU_LIVE + SIMULATION_ONLY */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              MODELED · UNPROVEN · NOT MEASURED · M641
            </p>
            <span className="rounded-full border border-white/[0.14] bg-[#161c25] px-2.5 py-0.5 font-mono text-[10px] text-[#b6c0ce]">
              FULL COST CHARGED
            </span>
          </div>
          <h2 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Recursive optimization with honest break-even
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">
            Construction and lookup costs are charged in full. Single-run execution stays honestly{" "}
            <span className="font-mono text-[#f3f5f8]">{view.cpuAmortization.n1Verdict}</span>;
            modeled from fixed reference parameters (evidenceClass: MODELED, liveHardwareMeasured: false; not hardware-measured).
          </p>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
                N = 1
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold text-[#f3f5f8]">
                {view.cpuAmortization.n1NetAdvantagePct}%
              </dd>
              <p className="mt-1 font-mono text-[10px] text-[#b6c0ce]">
                {view.cpuAmortization.n1Verdict}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
                Break-even N*
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold text-[#2dd4bf]">
                {view.cpuAmortization.breakEvenNStar} runs
              </dd>
              <p className="mt-1 font-mono text-[10px] text-[#b6c0ce]">CROSSOVER</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
                N = 10
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold text-[#2dd4bf]">
                +{view.cpuAmortization.n10NetAdvantagePct}%
              </dd>
              <p className="mt-1 font-mono text-[10px] text-[#b6c0ce]">
                {view.cpuAmortization.n10Verdict}
              </p>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Full-System Value · SIMULATION_ONLY
            </p>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
              EVIDENCE_ONLY
            </span>
          </div>
          <h2 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
            Competitive advantage, not peak-throughput conformity
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">
            Modeled full-system Value = Verified useful computation / (Compute + Memory + Network +
            Coordination + Overhead). Cannot override CPU gates; customer savings remain{" "}
            <span className="font-mono text-[#f3f5f8]">{view.customerSavingsStatus}</span>.
          </p>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {view.multiscaleEnvelope.map((point) => (
              <div
                key={point.scale}
                className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4"
              >
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
                  {point.scale}
                </dt>
                <dd className="mt-1 font-mono text-base font-semibold text-[#f3f5f8]">
                  {point.valueRatio.toFixed(2)}x
                </dd>
                <p className="mt-1 font-mono text-[10px] text-[#7b8798]">SIMULATION_ONLY</p>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* 4. Sealed Verification & API Contract */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
              Canonical Merkle Seal · M642–M643
            </p>
            <h2 className="mt-2 text-lg font-semibold text-[#f3f5f8]">
              Deterministic proofs and adversarial rejection
            </h2>
          </div>
          <Link
            href="/api/v1/orchestrator/frontier-redefinition"
            className="rounded-xl border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-4 py-2 font-mono text-xs text-[#2dd4bf] transition-colors hover:bg-[#2dd4bf]/15"
          >
            Inspect Read-Only JSON API →
          </Link>
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
              Merkle Root
            </dt>
            <dd
              title={view.merkleRootFull}
              className="mt-1 font-mono text-sm font-medium text-[#f3f5f8]"
            >
              {view.merkleRootShort}
            </dd>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
              Payload SHA-256
            </dt>
            <dd
              title={view.payloadSha256Full}
              className="mt-1 font-mono text-sm font-medium text-[#f3f5f8]"
            >
              {view.payloadSha256Short}
            </dd>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
              M640 / M641 Probes
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#2dd4bf]">
              {view.probeSummary.m640} · {view.probeSummary.m641} rejected
            </dd>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#161c25] p-4">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">
              M642 Tamper Probes
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#2dd4bf]">
              {view.probeSummary.m642} rejected (100%)
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

export default FrontierRedefinitionCard;
