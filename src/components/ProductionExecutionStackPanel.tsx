import { renderIsolatedWorkbenchPanel } from "@/components/commercial/WorkbenchServerPanel";

import Link from "next/link";
import { buildCommercialExecutionSnapshot } from "@/lib/production-execution/commercial-execution-api";

function ProductionExecutionStackPanelContent() {
  const snapshot = buildCommercialExecutionSnapshot();
  const manifestPrefix = snapshot.commercialManifestSha256.slice(0, 16);

  return (
    <section
      data-testid="production-execution-stack-panel"
      className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950 text-zinc-300"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-emerald-400">
            M253–M262 Production Execution Stack · {snapshot.verticalOwnership}
          </div>
          <h2 className="text-base font-medium text-white mt-1">
            Commercial Compute/Silicon Execution Surface
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 font-mono text-zinc-300">
            manifest:{manifestPrefix}
          </span>
          <Link
            href="/api/v1/orchestrator/production-execution-commercial"
            className="px-2 py-0.5 rounded border border-emerald-800 bg-emerald-950/60 font-mono text-emerald-300 hover:bg-emerald-900/60"
          >
            GET /api/v1/orchestrator/production-execution-commercial
          </Link>
        </div>
      </div>

      <div className="text-xs text-zinc-400 mb-3">
        <span className="text-zinc-200 font-medium">Core metric:</span>{" "}
        {snapshot.coreMetric}
      </div>

      <div className="mb-4 rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-300">
        <span className="text-zinc-400 uppercase tracking-wider mr-2">Customer pipeline:</span>
        {snapshot.customerPipeline.join(" → ")}
      </div>

      <div className="flex flex-wrap gap-2 mb-4 text-[11px] font-mono">
        <span className="px-2 py-0.5 rounded border border-emerald-800 bg-emerald-950/50 text-emerald-300">
          CPU_LIVE sole live substrate
        </span>
        <span className="px-2 py-0.5 rounded border border-amber-800 bg-amber-950/40 text-amber-300">
          GPU/TPU NOT_AVAILABLE
        </span>
        <span className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 text-zinc-300">
          Virtual Silicon SIMULATION_ONLY
        </span>
        <span className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 text-zinc-300">
          4D-SCP STUB_ONLY
        </span>
        <span className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 text-zinc-300">
          Physical chip NOT_ESTABLISHED
        </span>
        <span className="px-2 py-0.5 rounded border border-rose-900 bg-rose-950/40 text-rose-300">
          Acquisition gate LOCKED (0 of 5)
        </span>
      </div>

      <div className="overflow-x-auto mb-3">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400">
              <th className="py-2 pr-3 font-medium">Class</th>
              <th className="py-2 pr-3 font-medium text-right">Initial J</th>
              <th className="py-2 pr-3 font-medium text-right">Final J</th>
              <th className="py-2 pr-3 font-medium text-right">Model ΔJ %</th>
              <th className="py-2 pr-3 font-medium">Exactness</th>
              <th className="py-2 font-medium">Monotone Gate</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.classes.map((row) => (
              <tr key={row.classId} className="border-b border-zinc-900 text-zinc-300">
                <td className="py-2 pr-3 font-mono text-zinc-200">{row.classId}</td>
                <td className="py-2 pr-3 font-mono text-right">{row.initialJ.toFixed(4)}</td>
                <td className="py-2 pr-3 font-mono text-right">{row.finalJ.toFixed(4)}</td>
                <td className="py-2 pr-3 font-mono text-right text-emerald-300">
                  -{row.modelDeltaJPct.toFixed(2)}%
                </td>
                <td className="py-2 pr-3 font-mono">
                  {row.exactnessVerified ? "VERIFIED" : "FAILED"}
                </td>
                <td className="py-2 font-mono">
                  {row.monotoneGatePassed ? "PASS" : "FAIL"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-zinc-400 mb-3">
        Note: Initial J, Final J, and Model ΔJ % are deterministic CPU harness cost-model units
        (UNMEASURED_UNTIL_CUSTOMER_RUN) — not achieved customer savings or GPU hardware
        measurements.
      </p>

      <div className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
        {snapshot.honestyFooter}
      </div>
    </section>
  );
}

export default function ProductionExecutionStackPanel() {
  return renderIsolatedWorkbenchPanel("ProductionExecutionStackPanel", ProductionExecutionStackPanelContent);
}
