import { renderIsolatedWorkbenchPanel } from "@/components/commercial/WorkbenchServerPanel";

import Link from "next/link";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "@/lib/virtual-competitiveness/independent-evidence-pack";

function VirtualCompetitivenessProofPanelContent() {
  const pack = buildIndependentEvidencePack();
  const verification = verifyIndependentEvidencePack(pack);

  return (
    <section
      data-testid="virtual-competitiveness-proof-panel"
      className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-5 text-zinc-100 mt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-sky-400">
            M263–M267 · Virtual Competitive Benchmarking Proof Surface
          </p>
          <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">
            Virtual Competitiveness Evidence Pack (Compute/Silicon)
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {pack.vcFormula} · Relative VC vs M254 Blackwell-reference envelope (reference, not
            imitation).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-mono">
          <span className="rounded-md border border-emerald-700/60 bg-emerald-950/50 px-2.5 py-1 text-emerald-300">
            CPU_LIVE SOLE SUBSTRATE
          </span>
          <span className="rounded-md border border-amber-700/60 bg-amber-950/50 px-2.5 py-1 text-amber-300">
            VS: SIMULATION_ONLY
          </span>
          <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-300">
            GPU/TPU: NOT_AVAILABLE
          </span>
          <span className="rounded-md border border-sky-700/60 bg-sky-950/50 px-2.5 py-1 text-sky-300">
            VERIFIER: {verification.verified ? "PASS" : "FAIL"}
          </span>
        </div>
      </div>

      {/* 3-Plane Architecture Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        {pack.architecturePlanes.map((plane) => (
          <div
            key={plane.planeId}
            className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-zinc-200">{plane.title}</span>
              <span className="text-[10px] font-mono rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                {plane.mode}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">{plane.role}</p>
          </div>
        ))}
      </div>

      {/* 4-Class Virtual Competitiveness Table */}
      <div className="overflow-x-auto mb-3">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400">
              <th className="py-2 pr-3 font-medium">Class</th>
              <th className="py-2 pr-3 font-medium text-right">Baseline J</th>
              <th className="py-2 pr-3 font-medium text-right">Optimized J</th>
              <th className="py-2 pr-3 font-medium text-right">VC Gain</th>
              <th className="py-2 pr-3 font-medium text-right">Relative VC</th>
              <th className="py-2 font-medium">Verified</th>
            </tr>
          </thead>
          <tbody>
            {pack.classes.map((row) => (
              <tr key={row.classId} className="border-b border-zinc-900 text-zinc-300">
                <td className="py-2 pr-3 font-mono text-zinc-200">{row.classId}</td>
                <td className="py-2 pr-3 font-mono text-right">{row.baselineJ.toFixed(4)}</td>
                <td className="py-2 pr-3 font-mono text-right">{row.optimizedJ.toFixed(4)}</td>
                <td className="py-2 pr-3 font-mono text-right text-emerald-300">
                  {row.vcGainRatio.toFixed(3)}x
                </td>
                <td className="py-2 pr-3 font-mono text-right text-sky-300">
                  {row.relativeVC.toFixed(4)}
                </td>
                <td className="py-2 font-mono">
                  {row.exactnessVerified && row.monotoneGatePassed ? "VERIFIED" : "FAILED"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-zinc-400 mb-4">
        Note: Baseline J, Optimized J, VC Gain (mean {pack.summary.meanVcGainRatio.toFixed(3)}x),
        and Relative VC (mean {pack.summary.meanRelativeVC.toFixed(4)}) are deterministic CPU
        cost-model units ({pack.honestyPosture.customerSavingsStatus}) — not achieved customer
        savings or GPU hardware measurements ({pack.honestyPosture.referenceEnvelopeStatus}).
      </p>

      {/* Upstream SHA-256 Chain Strip & API Link */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 mb-3 text-[11px] font-mono text-zinc-300">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span>
            evidencePackSha256:{" "}
            <strong className="text-sky-300">{pack.evidencePackSha256.slice(0, 16)}…</strong>
          </span>
          <Link
            href="/api/v1/orchestrator/virtual-competitiveness"
            className="text-sky-400 hover:text-sky-300 underline"
          >
            GET /api/v1/orchestrator/virtual-competitiveness
          </Link>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-zinc-400">
          <span>M253: {pack.upstreamAnchors.m253HarnessManifestSha256.slice(0, 12)}…</span>
          <span>M254: {pack.upstreamAnchors.m254SuiteManifestSha256.slice(0, 12)}…</span>
          <span>M256: {pack.upstreamAnchors.m256LedgerManifestSha256.slice(0, 12)}…</span>
          <span>M257: {pack.upstreamAnchors.m257RegistryManifestSha256.slice(0, 12)}…</span>
          <span>M258: {pack.upstreamAnchors.m258ReuseManifestSha256.slice(0, 12)}…</span>
        </div>
      </div>

      <div className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
        {pack.honestyFooter}
      </div>
    </section>
  );
}

export default function VirtualCompetitivenessProofPanel() {
  return renderIsolatedWorkbenchPanel("VirtualCompetitivenessProofPanel", VirtualCompetitivenessProofPanelContent);
}
