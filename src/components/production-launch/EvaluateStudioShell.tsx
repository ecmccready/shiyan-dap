import Link from "next/link";
import PilotEvaluationStudioCard from "@/components/production-launch/PilotEvaluationStudioCard";
import GeneralizationAndTelemetryPanel from "@/components/production-launch/GeneralizationAndTelemetryPanel";

/**
 * M508 - Compute / Silicon Pilot Evaluation Studio Shell.
 * Pass 4, PR 3 of 5 in the M491-M510 Production-Grade Extrapolation Closure,
 * Pilot Evaluation Kit, Telemetry & /evaluate UX sequence.
 *
 * Composes M506 (PilotEvaluationStudioCard) and M507 (GeneralizationAndTelemetryPanel)
 * into the calm, premium /evaluate surface with cross-route navigation across the
 * Compute / Silicon commercial routes and strict evidence boundary framing.
 */

export const M508_MILESTONE = "M508" as const;

export const EVALUATE_HERO_TITLE =
  "Evaluate the compute-verification asset on your own terms." as const;

export const EVALUATE_EVIDENCE_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (canOverrideCpuGate: false) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Out-of-range extrapolation NOT_PROMOTED · Physical board remains "needs real board".' as const;

export interface EvaluateNavDestination {
  readonly href: string;
  readonly label: string;
  readonly emphasis: "primary" | "secondary";
}

export const EVALUATE_CROSS_ROUTE_NAV: readonly EvaluateNavDestination[] = Object.freeze([
  { href: "/eval", label: "Run Portable Evaluation (/eval)", emphasis: "primary" },
  { href: "/asset", label: "Asset Studio (/asset)", emphasis: "secondary" },
  { href: "/launch", label: "Commercial Launch (/launch)", emphasis: "secondary" },
  { href: "/workbench", label: "Workbench B (/workbench)", emphasis: "secondary" },
  {
    href: "/workbench/equivalent-linear",
    label: "Equivalent-Linear Studio",
    emphasis: "secondary",
  },
  { href: "/", label: "Front Page (/)", emphasis: "secondary" },
]);

export function EvaluateStudioShell() {
  return (
    <div
      data-evaluate-studio={M508_MILESTONE}
      className="mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:py-16"
    >
      <header className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-7 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#2dd4bf]">
            Aethel Node · Pilot Evaluation Studio
          </p>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-1 font-mono text-[11px] text-[#2dd4bf]">
            COMPUTE / SILICON FIRST VERTICAL · CPU_LIVE
          </span>
        </div>

        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
            {EVALUATE_HERO_TITLE}
          </h1>
          <p className="text-base leading-relaxed text-[#b6c0ce]">
            Follow the self-contained{" "}
            <span className="font-mono text-sm text-[#f3f5f8]">CPU_LIVE</span> evaluation from
            assessment to commercial license, inspect portable SHA-256 / Merkle receipts, and review
            verified results alongside every honestly preserved non-win.
          </p>
        </div>

        <nav aria-label="Compute / Silicon Evaluation Navigation" className="flex flex-wrap items-center gap-3 pt-1">
          {EVALUATE_CROSS_ROUTE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                item.emphasis === "primary"
                  ? "rounded-xl border border-[#2dd4bf]/45 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25"
                  : "rounded-xl border border-white/[0.12] bg-[#161c25] px-4 py-2.5 text-sm font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
              }
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <PilotEvaluationStudioCard />

      <GeneralizationAndTelemetryPanel />

      <footer
        aria-label="Evidence boundaries"
        className="rounded-2xl border border-white/[0.08] bg-[#090b0e] px-5 py-4"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">
          {EVALUATE_EVIDENCE_FOOTER}
        </p>
      </footer>
    </div>
  );
}

export default EvaluateStudioShell;
