import type { Metadata } from "next";
import Link from "next/link";
import EquivalentLinearStudioMount from "@/components/equivalent-linear-material/EquivalentLinearStudioMount";

/**
 * M446 / M463 - Dedicated conflict-free Equivalent-Linear Studio route.
 * Route: /workbench/equivalent-linear
 * Calm, progressive-disclosure Compute / Silicon virtual material evidence surface.
 */

export const metadata: Metadata = {
  title: "Equivalent-Linear Studio | Shiyan DAP",
  description:
    "Read-only Equivalent-Linear and Tangent-Modulus Virtual Material studio. CPU_LIVE is the sole live substrate. The equivalent-linear model is SIMULATION_ONLY and cannot override the CPU gate.",
};

const HELD_OUT_SCOPE_ROWS = [
  {
    scope: "Overall (20 held-out probes)",
    equivalentLinear: "0.0149",
    pureLinear: "0.1777",
    globalNonlinear: "0.0587",
    status: "PROMOTED",
  },
  {
    scope: "matrix-mult",
    equivalentLinear: "0.0021",
    pureLinear: "0.2108",
    globalNonlinear: "0.0469",
    status: "PROMOTED",
  },
  {
    scope: "memory-hierarchy",
    equivalentLinear: "~3.5e-13",
    pureLinear: "0.0345",
    globalNonlinear: "0.0728",
    status: "PROMOTED",
  },
  {
    scope: "interconnect-network",
    equivalentLinear: "0.0291",
    pureLinear: "0.1448",
    globalNonlinear: "0.0533",
    status: "PROMOTED",
  },
  {
    scope: "llm-inference-runtime",
    equivalentLinear: "0.0130",
    pureLinear: "0.2145",
    globalNonlinear: "0.0621",
    status: "PROMOTED",
  },
] as const;

export default function EquivalentLinearStudioPage() {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <header className="border-b border-white/[0.08] bg-[#0c0f14]/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 text-xs">
            <Link
              href="/"
              className="font-semibold tracking-tight text-[#f3f5f8] transition hover:text-[#2dd4bf]"
            >
              Shiyan DAP
            </Link>
            <span className="text-white/20">/</span>
            <Link
              href="/workbench"
              className="text-[#8b96a6] transition hover:text-[#f3f5f8]"
            >
              Workbench
            </Link>
            <span className="text-white/20">/</span>
            <span className="font-mono text-[#2dd4bf]">Equivalent-Linear</span>
          </div>

          <nav
            aria-label="Compute / Silicon surface navigation"
            className="flex flex-wrap items-center gap-2 text-xs"
          >
            <Link
              href="/"
              className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-[#b6c0ce] transition hover:border-white/[0.18] hover:text-[#f3f5f8]"
            >
              Compute / Silicon
            </Link>
            <Link
              href="/launch"
              className="rounded-lg border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1.5 font-medium text-[#5eead4] transition hover:border-[#2dd4bf]/60 hover:bg-[#2dd4bf]/15"
            >
              Commercial Launch Brief
            </Link>
            <Link
              href="/workbench"
              className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-[#b6c0ce] transition hover:border-white/[0.18] hover:text-[#f3f5f8]"
            >
              Back to Workbench
            </Link>
          </nav>
        </div>
      </header>

      <main
        data-equivalent-linear-route
        className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10 sm:px-6"
      >
        <section
          aria-label="Equivalent-Linear executive summary"
          className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
                Compute / Silicon · Virtual Material Evidence
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-[#f3f5f8] sm:text-3xl">
                Equivalent-Linear &amp; Tangent-Modulus Studio
              </h1>
              <p className="text-sm leading-relaxed text-[#b6c0ce]">
                Piecewise secant-modulus (<code className="font-mono text-[#e2e8f0]">E_eff(X)</code>) and
                local tangent-modulus (<code className="font-mono text-[#e2e8f0]">J(X_0)</code>) modeling
                calibrated strictly from deterministic <code className="font-mono text-[#e2e8f0]">CPU_LIVE</code>{" "}
                runs. Surfaces as added proof evidence only and never overrides the live CPU gate.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                CPU_LIVE calibrated
              </span>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-300">
                SIMULATION_ONLY
              </span>
              <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-[#b6c0ce]">
                canOverrideCpuGate: false
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                Held-out Cost RMSE (M434)
              </div>
              <div className="mt-1.5 text-2xl font-semibold text-[#f3f5f8]">0.0149</div>
              <div className="mt-1 text-xs text-[#8b96a6]">
                vs. 0.1777 pure linear (-91.6%) and 0.0587 global nonlinear (-74.6%)
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                Held-out Strategy Rank (M435)
              </div>
              <div className="mt-1.5 text-2xl font-semibold text-[#f3f5f8]">1.0000 tau-b</div>
              <div className="mt-1 text-xs text-[#8b96a6]">
                0/28 inversions on held-out S02-S16 vs. 0.7857 linear and 0.9286 nonlinear
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#8b96a6]">
                CPU_LIVE Tangent Steps (M436)
              </div>
              <div className="mt-1.5 text-2xl font-semibold text-[#f3f5f8]">38 / 39 accepted</div>
              <div className="mt-1 text-xs text-[#8b96a6]">
                1 rollback (llm 48→64) preserved fail-closed as permanent learning evidence
              </div>
            </div>
          </div>

          <details className="group rounded-xl border border-white/[0.08] bg-[#0c0f14]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-[#d1d8e3] transition hover:text-white">
              <span>Inspect 3-way held-out RMSE table &amp; scientific boundaries</span>
              <span className="font-mono text-[11px] text-[#8b96a6] group-open:hidden">
                Expand details
              </span>
              <span className="hidden font-mono text-[11px] text-[#2dd4bf] group-open:inline">
                Hide details
              </span>
            </summary>

            <div className="space-y-4 border-t border-white/[0.08] px-4 py-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] font-mono text-[11px] text-[#8b96a6]">
                      <th className="py-2 pr-4 font-medium">Scope</th>
                      <th className="py-2 pr-4 font-medium">Equivalent-Linear</th>
                      <th className="py-2 pr-4 font-medium">Pure Linear</th>
                      <th className="py-2 pr-4 font-medium">Global Nonlinear</th>
                      <th className="py-2 font-medium">Gate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] font-mono">
                    {HELD_OUT_SCOPE_ROWS.map((row) => (
                      <tr key={row.scope}>
                        <td className="py-2 pr-4 text-[#f3f5f8]">{row.scope}</td>
                        <td className="py-2 pr-4 font-semibold text-[#5eead4]">
                          {row.equivalentLinear}
                        </td>
                        <td className="py-2 pr-4 text-[#8b96a6]">{row.pureLinear}</td>
                        <td className="py-2 pr-4 text-[#8b96a6]">{row.globalNonlinear}</td>
                        <td className="py-2 text-emerald-300">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-xs leading-relaxed text-[#8b96a6]">
                <span className="font-medium text-[#d1d8e3]">Honest boundary:</span> Held-out
                probes lie between training points on deterministic M254 CPU_LIVE curves
                (interpolation accuracy, not unseen customer workload transfer yet). Customer
                savings remain <code className="font-mono text-[#b6c0ce]">UNMEASURED_UNTIL_CUSTOMER_RUN</code>.
                Acquisition gate LOCKED (0 of 5). Physical board: needs real board.
              </p>
            </div>
          </details>
        </section>

        <EquivalentLinearStudioMount />
      </main>
    </div>
  );
}
