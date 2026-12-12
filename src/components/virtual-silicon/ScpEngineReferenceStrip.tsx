/**
 * 4D-SCP engine-reference stub lineage strip (aethel.scp-stub/1; docs/scp4d-engine-reference-stub.md).
 * Read-only and additive, mounted inside the software-model shadow advisory panel. It shows the lineage from the immutable sealed
 * ACV-2.7-SCP baseline to the sealed ACV-2.8 MET reference and the callable software-model stub, with every boundary label.
 * Nothing executes on 4D-SCP, RTL, an FPGA or a board. 4D-SCP stays STUB_ONLY; timing_ms is null; power needs real board.
 */
import Link from "next/link";
import { getScpEngineReference } from "@/lib/aethel-scp-stub";

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

export function ScpEngineReferenceStrip() {
  const ref = getScpEngineReference();
  const base = ref.historical_baseline;
  const ver = ref.verified_reference;
  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 p-3 text-xs" data-scp4d-stub-strip>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-zinc-100">Engine Reference Stub</p>
        <p className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-zinc-100">{ref.contract_version}</p>
        <p className="rounded bg-sky-900 px-2 py-0.5 font-semibold text-sky-100">ADVISORY — SOFTWARE MODEL ONLY</p>
      </div>
      <ol className="grid gap-2 sm:grid-cols-3" data-scp4d-stub-lineage>
        <li className="min-w-0 rounded border border-zinc-700 bg-zinc-950 p-2" data-scp4d-stub-baseline>
          <p className="font-semibold text-zinc-300">1 · Historical baseline (immutable)</p>
          <p className="font-mono text-zinc-200">{base.milestone} {base.status}</p>
          <p className="break-all font-mono text-zinc-500">{base.seal_path} · {base.seal_sha256.slice(0, 8)}…</p>
          <p className="text-zinc-400">
            Dev: {fmt(base.dev.clocks_hybrid)} hybrid vs {fmt(base.dev.clocks_pure_n4)} pure N=4 clocks · worst-family regret {base.dev.worst_family_regret} ({base.dev.worst_regret_family}) ·{" "}
            {base.dev.families_positive}/{base.dev.families_measured} positive · held-out not opened.
          </p>
        </li>
        <li className="min-w-0 rounded border border-emerald-900 bg-emerald-950/20 p-2" data-scp4d-stub-verified>
          <p className="font-semibold text-emerald-200">2 · Verified reference</p>
          <p className="font-mono text-zinc-200">{ver.milestone} {ver.status}</p>
          <p className="break-all font-mono text-zinc-500">{ver.seal_path} · {ver.seal_sha256.slice(0, 8)}…</p>
          <p className="text-zinc-400">
            Held-out: {fmt(ver.heldout.clocks_predictive)} predictive vs {fmt(ver.heldout.clocks_pure_n4)} pure N=4 (+{(ver.heldout.net_saving_vs_pure_n4 * 100).toFixed(1)}%) vs{" "}
            {fmt(ver.heldout.clocks_hybrid_ff)} scp4d_hybrid_ff RTL simulation clocks · {ver.heldout.families_positive}/{ver.heldout.families_measured} positive ·{" "}
            {ver.heldout.bit_mismatches} mismatches.
          </p>
        </li>
        <li className="min-w-0 rounded border border-sky-900 bg-sky-950/20 p-2" data-scp4d-stub-callable>
          <p className="font-semibold text-sky-200">3 · Callable software-model reference</p>
          <p className="font-mono text-zinc-200">{ver.software_paths.shadow.contract_version} → {ver.software_paths.stub.contract_version}</p>
          <p className="font-mono text-zinc-500">{ver.software_paths.stub.entry}() · {ver.software_paths.exec.route}</p>
          <p className="break-all font-mono text-zinc-500">reference_sha256 {ref.reference_sha256}</p>
        </li>
      </ol>
      <p className="font-mono text-amber-100" data-scp4d-stub-boundary>
        advisory: true · executed: false · executed_on: &quot;software-model&quot; · 4D-SCP: STUB_ONLY · timing_ms: null · power: &quot;needs real board&quot; ·
        acquisition gate: LOCKED (0 of 5) · CPU is the only substrate that executes customer workloads
      </p>
      <p className="text-zinc-500">
        Every figure is cited from a sealed file, not re-measured. Promotion out of STUB_ONLY needs the four criteria in docs/scp4d-engine-reference-stub.md.
        Back to the journey: <Link href="/workspace" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">Workspace A</Link>
        {" · "}
        <Link href="/workbench" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">Workbench B</Link>
      </p>
    </div>
  );
}

export default ScpEngineReferenceStrip;
